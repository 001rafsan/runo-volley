// One WebSocket to the room server. Reconnects by itself, syncs Firebase Auth identity, and gets your seat back.
const fbToken = async () => (await import('./firebase.js')).fbToken();

const KEY = 'runo-volley-session', handlers = {}, base = import.meta.env.VITE_SERVER || location.origin;
let ws, closing = false, tries = 0, token = null, fbAuth = null, hello = {}, profile = () => ({}), beat;
try { token = localStorage.getItem(KEY); } catch { /* private window */ }

const emit = (t, m) => (handlers[t] || []).forEach(f => f(m));
export const on = (t, f) => { (handlers[t] ??= []).push(f); };
export const send = o => { if (ws?.readyState !== 1) return false; ws.send(JSON.stringify(o)); return true; };
export const net = { me: null, cfg: { voice: true, maintenance: false, news: '', turn: 60 }, get up() { return ws?.readyState === 1 && !!net.me; }, get lan() { return hello.lan || []; } };

async function identify() {
  if (ws?.readyState !== 1) return;
  if (fbAuth) {
    const idToken = (await fbToken().catch(() => null)) || fbAuth.idToken;
    if (idToken) return send({ t: 'firebase', idToken, name: fbAuth.name, char: fbAuth.char });
  }
  send(token ? { t: 'resume', token, ...profile() } : { t: 'guest', ...profile() });
}

export function setFirebaseAuth(data) {
  fbAuth = data;
  if (data) {
    net.me = { uid: 'f_' + data.uid, user: data.user, name: data.name, char: data.char };
    emit('me', net.me);
    if (ws?.readyState === 1 && data.idToken) send({ t: 'firebase', idToken: data.idToken, name: data.name, char: data.char });
  } else {
    net.me = null;
    if (ws?.readyState === 1) send({ t: 'guest', ...profile() });
  }
}

const STATIC_ONLY = !import.meta.env.VITE_SERVER && /\.github\.io$/i.test(location.hostname);
export function connect(who) {
  if (who) profile = who;
  if (STATIC_ONLY) return;
  if (ws && ws.readyState < 2) return;
  closing = false;
  ws = new WebSocket(base.replace(/^http/, 'ws') + '/ws');
  ws.onopen = () => { tries = 0; identify(); clearInterval(beat); beat = setInterval(() => send({ t: 'ping' }), 20_000); };
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.t === 'hello') hello = m;
    if (m.t === 'me') {
      net.me = m;
      if (m.token) { token = m.token; try { localStorage.setItem(KEY, token); } catch { /* not remembered */ } }
    }
    if (m.t === 'cfg') Object.assign(net.cfg, m);
    if (m.t === 'saved' && net.me) Object.assign(net.me, { name: m.name, char: m.char });
    emit(m.t, m);
  };
  ws.onclose = () => { clearInterval(beat); const was = net.me; net.me = fbAuth ? { uid: 'f_' + fbAuth.uid, user: fbAuth.user, name: fbAuth.name, char: fbAuth.char } : null; if (was) emit('down'); if (!closing) setTimeout(connect, Math.min(8000, 600 * 2 ** tries++)); };
}
export const logout = () => { const t = token; token = null; fbAuth = null; net.me = null; try { localStorage.removeItem(KEY); } catch {} emit('logout'); send({ t: 'logout', token: t, ...profile() }); };

// Closing the tab says goodbye at once; a minimised app keeps its seat (the server waits 5 minutes).
addEventListener('pagehide', e => { if (e.persisted) return; send({ t: 'bye' }); closing = true; try { ws?.close(); } catch {} });
addEventListener('pageshow', e => { if (e.persisted && closing) connect(); });
// Minimised: keep playing for up to 5 minutes, then give the seat back and sleep. Coming back wakes it up again.
const NAP = 5 * 60_000; let nap = 0;
document.addEventListener('visibilitychange', () => {
  clearTimeout(nap);
  if (document.hidden) { nap = setTimeout(() => { net.slept = true; send({ t: 'bye' }); closing = true; try { ws?.close(); } catch {} emit('slept'); }, NAP); return; }
  if (!ws || ws.readyState > 1) { tries = 0; connect(); }
  if (net.slept) { net.slept = false; emit('woke'); }
});
