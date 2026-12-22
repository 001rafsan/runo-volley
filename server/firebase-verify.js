// Lightweight Firebase ID Token (RS256 JWT) verifier using Web Crypto API.
// Works identically on Node 24 and Cloudflare Workers with zero external dependencies.
const PROJECT_ID = 'runo-no-mercy-3d';
const JWK_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const EMAIL_DOMAIN = '@users.runomercy.app';

let cachedKeys = null;
let cacheUntil = 0;

function b64urlToBytes(str) {
  const pad = '='.repeat((4 - (str.length % 4)) % 4);
  const bin = atob((str + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, c => c.charCodeAt(0));
}

function decodeJson(part) {
  return JSON.parse(new TextDecoder().decode(b64urlToBytes(part)));
}

async function getPublicKeys() {
  const now = Date.now();
  if (cachedKeys && now < cacheUntil) return cachedKeys;
  const res = await fetch(JWK_URL);
  if (!res.ok) throw new Error(`Failed to fetch Firebase JWKs (${res.status})`);
  const cc = res.headers.get('cache-control') || '';
  const match = cc.match(/max-age=(\d+)/);
  const ttl = match ? Number(match[1]) * 1000 : 3600_000;
  const { keys } = await res.json();
  const map = new Map();
  for (const jwk of keys || []) {
    const key = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );
    map.set(jwk.kid, key);
  }
  cachedKeys = map;
  cacheUntil = now + Math.max(60_000, ttl);
  return map;
}

export async function verifyFirebaseToken(idToken, projectId = PROJECT_ID) {
  if (typeof idToken !== 'string') return null;
  const parts = idToken.split('.');
  if (parts.length !== 3) return null;
  let header, payload;
  try {
    header = decodeJson(parts[0]);
    payload = decodeJson(parts[1]);
  } catch {
    return null;
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (header.alg !== 'RS256' || !header.kid) return null;
  if (payload.aud !== projectId) return null;
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) return null;
  if (typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 128) return null;
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) return null;

  let keys;
  try {
    keys = await getPublicKeys();
  } catch {
    return null;
  }
  const key = keys.get(header.kid);
  if (!key) return null;

  const data = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
  const sig = b64urlToBytes(parts[2]);
  const valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, sig, data);
  if (!valid) return null;

  const email = typeof payload.email === 'string' ? payload.email.toLowerCase() : '';
  const user = email.endsWith(EMAIL_DOMAIN) ? email.slice(0, -EMAIL_DOMAIN.length) : payload.sub.slice(0, 20);
  return { uid: payload.sub, user, email };
}
