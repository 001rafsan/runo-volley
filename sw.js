// RUNO as an app: works offline against the bots once opened. Pages come from the network first (always the newest
// version when online); the build's files never change name-for-content, so they are served from the cache.
// Works at the site root and under a sub-folder (GitHub Pages: /runo-no-mercy/) alike.
const CACHE = 'runo-volley-v1', B = new URL(self.registration.scope).pathname, at = p => B + p.replace(/^\//, ''),
  rel = u => '/' + u.pathname.slice(B.length), FILE = /^\/(assets|fonts|chars)\/|\.(png|webp|webmanifest)$/,
  SHELL = ['', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'mascots.webp'].map(at);
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {})); });
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
const mine = u => u.origin === location.origin && u.pathname.startsWith(B);
// the page tells which files it loaded before this worker took over, so the first visit is cached too
self.addEventListener('message', e => {
  const list = (e.data?.cache || []).filter(s => { try { const u = new URL(s); return mine(u) && FILE.test(rel(u)); } catch { return false; } });
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(list.map(u => c.match(u).then(hit => hit || c.add(u).catch(() => {}))))));
});
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || !mine(u)) return;
  const p = rel(u); if (p === '/ws' || p === '/sw.js') return;
  if (r.mode === 'navigate') { // network first, the saved page when offline (any game link opens the game)
    const admin = p.startsWith('/admin');
    e.respondWith((async () => {
      try { const res = await fetch(r.url, { cache: 'no-cache' }); if (res.ok && !admin) (await caches.open(CACHE)).put(at(''), res.clone()); return res; }
      catch { return (await caches.match(at(admin ? 'admin/' : ''))) || Response.error(); }
    })()); return;
  }
  if (FILE.test(p)) e.respondWith(caches.match(r).then(hit => hit || fetch(r).then(res => { if (res.ok) caches.open(CACHE).then(c => c.put(r, res.clone())); return res; })));
});
