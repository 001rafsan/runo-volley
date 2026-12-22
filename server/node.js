// Runs the hub on this computer, for everyone on the same Wi-Fi or hotspot
import { WebSocketServer } from 'ws';
import { homedir, networkInterfaces } from 'node:os';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Hub } from './hub.js';
import { openDb } from './db.js';

export const addresses = port => Object.entries(networkInterfaces())
  .filter(([n]) => !/vEthernet|VirtualBox|VMware|WSL|WARP|Loopback|Tailscale/i.test(n)).flatMap(([, l]) => l)
  .filter(i => i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254')).map(i => `http://${i.address}:${port}`);

// The admin panel asks for this key once, to make your account an admin. Kept next to the database, never served.
export function adminKey(dir = process.env.RUNO_DATA || join(homedir(), '.runo')) {
  if (process.env.RUNO_ADMIN_KEY) return process.env.RUNO_ADMIN_KEY;
  const f = join(dir, 'admin-key.txt'); if (existsSync(f)) return readFileSync(f, 'utf8').trim();
  mkdirSync(dir, { recursive: true }); const k = Array.from(crypto.getRandomValues(new Uint8Array(9)), b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
  writeFileSync(f, k + '\n'); return k;
}

// The admin ID and password. RUNO_ADMIN_USER / RUNO_ADMIN_PASS win; otherwise one is made once and kept next to the database.
export function adminLogin(dir = process.env.RUNO_DATA || join(homedir(), '.runo')) {
  if (process.env.RUNO_ADMIN_PASS) return { user: process.env.RUNO_ADMIN_USER || 'admin', pass: process.env.RUNO_ADMIN_PASS };
  const f = join(dir, 'admin-login.json'); if (existsSync(f)) try { const j = JSON.parse(readFileSync(f, 'utf8')); if (j.user && j.pass) return j; } catch {}
  mkdirSync(dir, { recursive: true }); const pass = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 55]).join('');
  const j = { user: 'admin', pass }; writeFileSync(f, JSON.stringify(j, null, 2) + '\n'); return j;
}

export function attach(server, options = {}) {
  const store = options.store || openDb(), key = options.adminKey ?? adminKey();
  const login = options.adminLogin ?? adminLogin();
  const hub = new Hub({ store, adminKey: key, adminLogin: login, hello: () => ({ lan: addresses(server.address()?.port) }), ...options });
  console.log(`  Admin panel: /admin/login  ID: ${login.user}  password: ${login.pass}`);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 16384 });
  server.on('upgrade', (req, sock, head) => {
    if (new URL(req.url, 'http://x').pathname !== '/ws') return;
    wss.handleUpgrade(req, sock, head, ws => {
      const far = /^(::1|::ffff:127\.|127\.)/.test(req.socket.remoteAddress) && req.headers['cf-connecting-ip']; // came through a tunnel
      const c = hub.open(s => ws.send(s), far || 'lan', far || req.socket.remoteAddress); let up = true; if (c.refused) return ws.close(1013);
      const beat = setInterval(() => { if (!up) return ws.terminate(); up = false; ws.ping(); }, 15_000);
      ws.on('pong', () => { up = true; }); ws.on('error', () => {}); ws.on('close', () => { clearInterval(beat); c.close(); });
      ws.on('message', d => c.message(String(d)).catch(e => console.error(e)));
    });
  });
  return hub;
}
