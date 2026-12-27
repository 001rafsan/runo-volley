// Preloader, landing menu and the portal into the game.
// The portal is a hole punched in this canvas: the live game table shows through it, screen-locked.
import { cardMaterial, rng } from './cards.js';
import META from './meta.js';
import { L } from './scene.js';
import { createShow } from './show.js';
import { createVibe } from './vibe.js';

const $ = id => document.getElementById(id), PI = Math.PI;
const ease = t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
const wait = ms => new Promise(r => setTimeout(r, ms));
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const animate = (set, ms) => new Promise(done => {
  if (calm) ms = 1; const t0 = performance.now();
  const f = now => { const t = Math.min(1, Math.max(0, (now - t0) / ms)); set(ease(t)); t < 1 ? requestAnimationFrame(f) : done(); }; requestAnimationFrame(f);
});
const replay = (el, c) => { el.classList.remove(c); void el.offsetWidth; el.classList.add(c); };

const SOFT = { willReadFrequently: true }; // painted once on the CPU: keeps the GPU free for the counter while loading
const bn = x => String(x).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[d]);
// One look per table size, in each rule set; the words come from the game (meta.js)
const MODES = Object.fromEntries(Object.entries(META.modes).map(([n, sub]) => [n, { sub }]));
const LOOK = META.look, RULES = META.variants, VARIANTS = Object.keys(RULES);
Object.entries(MODES).forEach(([n, M]) => { M.label = META.labels?.[n] || `${bn(n)} জন`; M.seats = META.foe?.[n] || Array.from({ length: n - 1 }, (_, i) => i + 1); });

function sprite(c, v, style = 'classic') { // rounded card picture, sharp and out of focus
  const src = cardMaterial(c, v, style).map.image, w = 200, h = 310, cut = document.createElement('canvas'); cut.width = w; cut.height = h;
  const g = cut.getContext('2d', SOFT); g.beginPath(); g.roundRect(0, 0, w, h, 15); g.clip(); g.drawImage(src, 0, 0, w, h);
  const soft = document.createElement('canvas'); soft.width = 130; soft.height = 185; const s = soft.getContext('2d', SOFT); s.filter = 'blur(5px)'; s.drawImage(cut, 15, 15, 100, 155);
  return { cut, soft };
}
let grain;
function paintGrain() {
  const k = document.createElement('canvas'); k.width = k.height = 160; const g = k.getContext('2d', SOFT), R = rng(4), d = g.createImageData(160, 160);
  for (let i = 0; i < d.data.length; i += 4) { const n = R() - .5; d.data[i] = d.data[i + 1] = d.data[i + 2] = n > 0 ? 255 : 0; d.data[i + 3] = Math.abs(n) * (n > 0 ? 17 : 60); }
  g.putImageData(d, 0, 0); return k;
}
function paintLight([a, b]) { // smoky studio light with film grain
  const k = document.createElement('canvas'); k.width = 1200; k.height = 675; const g = k.getContext('2d', SOFT);
  g.fillStyle = '#070607'; g.fillRect(0, 0, 1200, 675);
  const glow = (x, y, rx, ry, rot, c, o) => { g.save(); g.translate(x, y); g.rotate(rot); g.scale(rx, ry); const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, c); q.addColorStop(.45, c + '66'); q.addColorStop(1, c + '00'); g.globalAlpha = o; g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore(); };
  glow(60, 90, 640, 330, .5, a, .8); glow(1160, 520, 640, 330, .5, b, .75); glow(600, 300, 430, 330, 0, a, .3); glow(120, 60, 330, 150, .5, '#ffffff', .1); glow(1130, 560, 330, 150, .5, '#ffffff', .09);
g.fillStyle = g.createPattern(grain ??= paintGrain(), 'repeat'); g.fillRect(0, 0, 1200, 675);
  return k;
}
function windowPath(g, cx, cy, w, h, r, rx, ry) { // rounded rect tilted in fake perspective, focal 850
  r = Math.min(r, w / 2, h / 2); const ax = rx * PI / 180, ay = ry * PI / 180, X = w / 2 - r, Y = h / 2 - r;
  g.beginPath();
  for (const [ox, oy, a0] of [[X, -Y, -PI / 2], [X, Y, 0], [-X, Y, PI / 2], [-X, -Y, PI]]) for (let i = 0; i <= 10; i++) {
    const a = a0 + PI / 2 * i / 10, x = ox + Math.cos(a) * r, y = oy + Math.sin(a) * r, z = x * Math.sin(ay) - y * Math.sin(ax), p = 850 / (850 + z);
    g.lineTo(cx + x * Math.cos(ay) * p, cy + y * Math.cos(ax) * p);
  }
  g.closePath();
}

export function createIntro({ S, onCar, mode, show: film = null, rules: rules0 = 'classic', names, preview, onPick, onPlay, onArrive, onMenu, onLogin, onRules, sound, news = () => '' }) {
  const root = $('intro'), cv = $('portal-canvas'), g = cv.getContext('2d'), portal = $('portal'), cursor = $('cursor');
  const show = film && createShow(film); if (show) for (const [id, t] of [['m-home', film.home], ['next-label', film.label], ['rs-label', film.level]]) if (t && $(id)) $(id).textContent = t;
  const vibe = META.vibe && createVibe(root, META.vibe, { show, onCar }), order = META.vibe?.order || Object.keys(MODES).map(Number), at = n => order.indexOf(n);
  let m = MODES[mode] ? +mode : +Object.keys(MODES).pop(), rules = LOOK[rules0] ? rules0 : 'classic', open = true, busy = true, ready = false, W = 0, H = 0;
  let maskScale = 0, expansion = 0, glow = 0, rush = 1, rotX = 0, rotY = 0, toX = 0, toY = 0, shot = 0, shotAt = 0;
  const lights = {}, light = (k, r = rules) => lights[r + k] ??= paintLight(LOOK[r][k].light), coarse = matchMedia('(pointer: coarse)').matches; let from = light(m), to = from, fade = 1;

  // the flying cards are painted one per frame, never all at once; until then a card shows its back
  const LISTS = { classic: [['r', '6'], ['g', '5'], ['y', '6'], ['b', '4'], ['r', '1'], ['g', '6'], ['y', '3'], ['b', '6'], ['r', '2'], ['g', '6']], quick: [['b', '6'], ['r', '1'], ['y', '6'], ['g', '1'], ['b', '5'], ['r', '6'], ['y', '1'], ['g', '4'], ['b', '1'], ['r', '6']] };
  const decks = {}, backs = {}, deckOf = r => decks[r] ??= LISTS[r].map(() => null), paintOne = () => { const d = decks[rules], i = d.indexOf(null); if (i >= 0) d[i] = sprite(...LISTS[rules][i], rules); };
  let deck = deckOf(rules);
  const R = rng(31), spawn = (c, z) => { const a = R() * PI * 2, q = .34 + R() * .75; return Object.assign(c, { x: Math.cos(a) * q * 1.5, y: Math.sin(a) * q, z, rot: R() * 7, vr: (R() - .5) * .5, flip: R() * 7, vf: .25 + R() * .7, face: Math.floor(R() * 10) }); };
  const cards = Array.from({ length: coarse ? 12 : 16 }, (_, i, n = coarse ? 12 : 16) => spawn({ n: i }, .15 + i / n * 1.7));

  let portalBox = null; // with a mood the "window" is only where the picture's hero should stand: right of the title
  function measurePortal() { portalBox = vibe ? (innerWidth <= 640 ? { left: innerWidth * .14, top: innerHeight * .24, width: innerWidth * .72, height: innerHeight * .4 } : { left: innerWidth * .56, top: innerHeight * .15, width: Math.min(innerWidth * .36, innerHeight * .62), height: innerHeight * .62 }) : portal.getBoundingClientRect(); return portalBox; }
  function resize() { const d = vibe ? Math.min(devicePixelRatio || 1, 1) : Math.min(devicePixelRatio || 1, 1.25); W = innerWidth; H = innerHeight; cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); measurePortal(); }
  addEventListener('resize', resize); resize();

  // cards fade out where there is text, once the menu has settled
  const step = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  function clearOfText(x, y) {
    if (!ready) return 1; const u = x / W, v = y / H;
    const hide = W <= 640 ? Math.max(step(.5, .62, v), 1 - step(.12, .24, v)) : Math.max((1 - step(.26, .42, u)) * step(.24, .4, v), step(.56, .68, u) * step(.58, .74, v), step(.8, .88, u) * step(.3, .38, v) * (1 - step(.62, .7, v)), 1 - step(.08, .2, v), (1 - step(.12, .2, Math.abs(u - .5))) * (1 - step(.24, .34, v)));
    return 1 - hide * (1 - Math.min(1, rush * 1.4));
  }
  function drawCards(dt, near, alpha) {
    const u = Math.min(W * .62, H) * .5;
    for (const c of cards) {
      if ((c.z < .55) !== near) continue; if (show && c.n > 10) continue;
      const s = 1 / c.z, x = W / 2 + (c.x * u - rotY * 1.5 * s) * s, y = H / 2 + (c.y * u + rotX * 1.5 * s) * s, h = u * .3 * s, f = Math.cos(c.flip), soft = c.z < .42 || c.z > 1.45;
      const a = clearOfText(x, y); if (a < .02) continue;
      if (show) { const p = show.cars[c.n % show.cars.length], w = u * .78 * s; if (!p) continue; g.save(); g.globalAlpha = a * alpha * Math.min(1, (1.9 - c.z) * 1.6) * Math.min(1, Math.max(0, (c.z - .1) * 6)) * (soft && !near ? .55 : 1); g.translate(x, y); g.rotate(Math.sin(c.rot * .7) * .24); g.drawImage(soft ? p.soft : p.cut, -w / 2, -w * p.r / 2, w, w * p.r); g.restore(); continue; }
      g.save(); g.globalAlpha = a * alpha * Math.min(1, (1.9 - c.z) * 1.6) * Math.min(1, Math.max(0, (c.z - .1) * 6)) * (soft && !near ? .5 : .92); g.translate(x, y); g.rotate(c.rot); g.scale(Math.abs(f) < .04 ? .04 : Math.abs(f), 1);
      const p = (f > 0 && deck[c.face]) || backs[rules]; if (!p) { g.restore(); continue; } if (soft) g.drawImage(p.soft, -h * .42, -h * .597, h * .84, h * 1.194); else g.drawImage(p.cut, -h * .323, -h * .5, h * .645, h); g.restore();
    }
  }
  let raf = 0;
  const startLoop = () => { measurePortal(); if (!raf) { frame.t = undefined; raf = requestAnimationFrame(frame); } };
  function frame(now) {
    if (!open) { raf = 0; return; }
    raf = requestAnimationFrame(frame);
    if (document.hidden) return;
    if (vibe || show) { /* no cards to paint */ } else if (!backs[rules]) backs[rules] = sprite('x', 'back', rules); else paintOne(); const dt = Math.min(40, now - (frame.t ?? now)); frame.t = now;
    const k = Math.min(1, dt * .009); rotX += (toX - rotX) * k; rotY += (toY - rotY) * k; fade = Math.min(1, fade + dt / 800);
    if (vibe) { vibe.draw(g, W, H, dt, { x: rotY, y: rotX, rush, expansion, veil: 1 - glow, a: LOOK[rules][m].light[0], b: LOOK[rules][m].light[1] }); if (ready && !busy && !show && now - shotAt > 4200 && MODES[m].seats.length > 1) nextShot(now); aim(); return; }
    for (const c of cards) { c.z -= dt / 1000 * (calm ? 0 : .012 + rush * .95); c.rot += c.vr * dt / 1000 * (1 + rush * 3); c.flip += c.vf * dt / 1000 * (1 + rush * 3); if (c.z < .1) spawn(c, 1.85); }

    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    const z = Math.max(W / 1200, H / 675) * (1.06 + expansion * .5), cover = (img, a) => { g.globalAlpha = a; g.drawImage(img, (W - 1200 * z) / 2 + rotY * .6, (H - 675 * z) / 2 - rotX * .6, 1200 * z, 675 * z); };
    cover(from, glow); if (fade < 1 || from !== to) cover(to, glow * fade); if (fade === 1) from = to; g.globalAlpha = 1;
    drawCards(dt, false, 1);
    const sh = g.createLinearGradient(0, H * .52, 0, H); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.88)'); g.fillStyle = sh; g.fillRect(0, H * .52, W, H * .48);

    const b = portalBox || measurePortal(), e = expansion, cx = b.left + b.width / 2, cy = b.top + b.height / 2, bw = b.width * maskScale, bh = b.height * maskScale;
    const w = bw + (W - bw) * e, h = bh + (H - bh) * e, s = maskScale, x = cx + (W / 2 - cx) * e, y = cy + (H / 2 - cy) * e;

    if (w > 1 && h > 1) {
      windowPath(g, x, y, w, h, b.width * .25 * (1 - e) * Math.max(s, e), rotX * (1 - e), rotY * (1 - e));
      if (e < 1) { g.save(); g.lineJoin = 'round'; g.strokeStyle = LOOK[rules][m].light[0]; for (let i = 1; i <= 4; i++) { g.globalAlpha = .16 * (1 - e) / i; g.lineWidth = i * i * 5.2 * Math.min(1, b.width / 300); g.stroke(); } g.restore(); }
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.fill(); g.globalCompositeOperation = 'source-over';
      if (e < 1) { const q = g.createLinearGradient(x - w / 2, y - h / 2, x + w / 2, y + h / 2); q.addColorStop(0, `rgba(255,255,255,${.6 * (1 - e)})`); q.addColorStop(.45, `rgba(255,255,255,${.08 * (1 - e)})`); q.addColorStop(1, `rgba(255,255,255,${.4 * (1 - e)})`); g.strokeStyle = q; g.lineWidth = 1.5; g.stroke(); }
    }
    drawCards(dt, true, 1 - e * .3);
    if (ready && !busy && now - shotAt > 4200 && MODES[m].seats.length > 1) nextShot(now);
    aim();
    if (mouse.on) { orbit.x += (mouse.x - orbit.x) * .2; orbit.y += (mouse.y - orbit.y) * .2; cursor.children[1].style.translate = `${mouse.x}px ${mouse.y}px`; cursor.children[0].style.translate = `${orbit.x}px ${orbit.y}px`; cursor.children[2].style.translate = `${orbit.x}px ${orbit.y}px`; }
  }
  // keep the featured character centred in the window at every window size
  function aim(now) {
    if (show?.on) return;
    if (leaving) return S.home(5);
    // with a mood the whole table is the picture: it stands right of the words and breathes a little
    if (vibe) { const t = performance.now() / 1000, tall = L.tall, z = (tall ? .96 : .90) + .018 * Math.sin(t * .19); return S.view(L.W / 2, L.H * (tall ? .5 : .46), z, tall ? 0 : W * .165 + rotY * .5 + 7 * Math.sin(t * .23), (tall ? H * .015 : H * .005) - rotX * .4, now ? 0 : 5); }
    const b = portalBox || measurePortal(), q = S.slots[MODES[m].seats[shot]] || S.slots[0], size = q.h * 1.13;
    S.view(q.x, q.y - q.h * .49, b.width * 1.12 / (size * L.k), b.left + b.width / 2 - W / 2, b.top + b.height / 2 - H / 2, now ? 0 : 5);
  }
  let leaving = false, changing = false, wanted = false, later = null; const catchUp = () => { const l = later; later = null; if (l) change(...l); }; // a choice made while the menu was still moving comes next
  function heading() {
    if (show) { $('next-number').textContent = ''; $('next-name').textContent = show.info(m).name; if (ready) replay(root, 'caption'); return; }
    const seat = MODES[m].seats[shot]; $('next-number').textContent = `[0${seat}]`; $('next-name').textContent = names()[seat]; if (ready) replay(root, 'caption');
  }
  function nextShot(now) { shot = (shot + 1) % MODES[m].seats.length; shotAt = now; heading(); setTimeout(() => S.chars.act(MODES[m].seats[shot], Math.random() < .5 ? 'toss' : 'joy', .8), 900); }

  function render(switching) {
    const M = MODES[m], K = LOOK[rules][m], R = RULES[rules]; root.dataset.mode = m; root.dataset.rules = rules; $('title').textContent = K.title; $('chip').textContent = news() || K.chip; shot = 0; shotAt = performance.now(); heading();
    document.querySelectorAll('.wordmark b').forEach(b => { b.textContent = R.word; });
    portal.setAttribute('aria-label', `${M.label}, ${R.name} নিয়মে খেলা শুরু`);
    const facts = K.facts || [['প্রতিপক্ষ', M.seats.map(s => names()[s]).join(', ')], [META.piece || 'গুটি', R.cards], K.extra, R.last];
    $('mode-facts').replaceChildren(...facts.map(([k, v]) => { const d = document.createElement('div'); d.className = 'fact'; d.append(Object.assign(document.createElement('dt'), { textContent: k }), Object.assign(document.createElement('dd'), { textContent: v })); return d; }));
    $('modes').replaceChildren(...order.map(n => { const b = document.createElement('button'); b.dataset.n = n; b.className = 'mode' + (n === m ? ' active' : ''); b.type = 'button'; b.setAttribute('aria-pressed', n === m); b.append(MODES[n].label, Object.assign(document.createElement('small'), { textContent: MODES[n].sub })); b.onclick = () => choose(n); return b; }));
    document.querySelectorAll('#rules-switch button').forEach(b => { const on = b.dataset.rules === rules; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
    if (switching) replay($('modes'), 'is-switching');
    vibe?.render({ n: m, look: K, label: M.label, sub: M.sub, news: news() });
    if (show) { show.set(m); onPick?.(m); } else { preview(m); if (vibe) S.chars.hide?.(0, true); }
  }
  const revealMask = () => { replay(root, 'mask-revealing'); maskScale = 0; if (!calm) sound.portalOpen?.(); return animate(v => { maskScale = v; }, 1050); };
  const revealContent = () => { replay(root, 'content-revealing'); if (!calm) sound.uiReveal?.(); };

  // a new table size slides the text up (bigger table) or down (smaller); a new rule set flips the whole look
  async function change(n, r, dir) {
    if (busy && open && !leaving && (changing || !ready)) later = [n, r, dir]; if (busy || (n === m && r === rules)) return; busy = changing = true; toX = toY = 0; root.dataset.dir = dir; sound.special(); root.classList.remove('content-revealing', 'mask-revealing', 'caption'); root.classList.add('is-leaving-mode');
    if (r !== rules) { replay(root, 'rules-flip'); replay($('rules-switch'), 'flip'); } else root.classList.remove('rules-flip');
    await animate(v => { maskScale = 1 - v; rush = v * (r !== rules ? .9 : .5); }, 480);
    if (r !== rules) { rules = r; deck = deckOf(r); for (const c of cards) c.face = Math.floor(R() * 10); onRules?.(r); }
    m = n; from = to; to = light(n); fade = 0; render(true); aim(true); root.classList.remove('is-leaving-mode');
    const open_ = revealMask(); animate(v => { rush = .5 * (1 - v); }, 900); await wait(100); revealContent(); await open_; busy = changing = false; if (wanted) { wanted = false; play(); } else catchUp();
  }
  const choose = n => change(n, rules, at(n) > at(m) ? 'up' : 'down');
  const setRules = r => change(m, r, r === VARIANTS[1] ? 'up' : 'down');
  document.querySelectorAll('#rules-switch button').forEach(b => { b.onclick = () => setRules(b.dataset.rules); });
  // phones: the switch sits with the title; wider screens: its own column on the right
  const sw = $('rules-switch'), narrow = matchMedia('(max-width: 640px)'), place = () => { if (vibe) { /* it stays by the start button */ } else
    if (narrow.matches) root.querySelector('.content > div').prepend(sw); else root.querySelector('.content').before(sw);
    requestAnimationFrame(() => { const [a, b] = sw.querySelectorAll('button'), t = sw.querySelector('.rs-track'); t.style.setProperty('--w0', a.offsetWidth + 'px'); t.style.setProperty('--w1', b.offsetWidth + 'px'); t.style.setProperty('--x1', b.offsetLeft - a.offsetLeft + 'px'); });
  };
  narrow.addEventListener('change', place); place();
  // The window swallows the screen; whatever is behind it (the table, or the login world) is then the page
  async function expand(ms = 1000) {
    busy = true; toX = toY = 0; sound.whoosh(); root.classList.remove('content-revealing', 'mask-revealing', 'caption'); root.classList.add('is-transitioning'); cursor.classList.remove('is-enter', 'is-visible');
    await animate(v => { expansion = v; rush = Math.sin(v * PI) * 1.5; }, ms); open = false; root.hidden = true; document.body.classList.remove('menu-on');
  }
  async function shrink(ms = 900) {
    root.hidden = false; document.body.classList.add('menu-on'); root.classList.add('is-transitioning'); expansion = 1; maskScale = 1; open = true; busy = true; startLoop(); sound.whoosh();
    await animate(v => { expansion = 1 - v; rush = Math.sin(v * PI); }, ms); rush = 0; expansion = 0; root.classList.remove('is-transitioning'); replay(root, 'mask-revealing'); revealContent(); busy = false; shotAt = performance.now();
  }
  async function play(n) { // n: match length of an online game
    if (busy && open && changing && n == null) wanted = true; // pressed while the menu was still changing: goes in right after
    if (busy || !open) return false; busy = true; if (n && MODES[n] && n !== m) { m = n; render(); }
    leaving = true; onPlay(m); await expand(); if (!show) replay($('flash'), 'go'); (sound.gameOpen || sound.boom)(); S.home(0); onArrive(m); return true;
  }
  async function back_() { if (open) return; onMenu(); show?.open(); render(); leaving = false; aim(true); await shrink(); }
  async function visit(world, done = onLogin, beforeExpand) { // open the login or profile world through the same portal window
    if (busy || !open) return; busy = true; root.classList.add('is-transitioning'); await animate(v => { maskScale = 1 - v; rush = v; }, 300);
    if (show) { show.close(); S.pause(false); }
    if (world) { S.world(world); document.body.classList.add('login-on'); }
    beforeExpand?.();
    await expand(1000); done();
  }
  async function home(onClosed) { document.body.classList.remove('login-on'); await shrink(850); await animate(v => { maskScale = 1 - v; }, 260); onClosed?.(); S.world(null); if (show) { show.open(); S.pause(true, true); } render(); aim(true); await revealMask(); }

  // ---- pointer
  const mouse = { x: -200, y: -200, on: false }, orbit = { x: -200, y: -200 };
  addEventListener('pointermove', e => {
    if (!open || !ready || e.pointerType === 'touch') return;
    if (!mouse.on) { orbit.x = e.clientX; orbit.y = e.clientY; for (const el of cursor.children) el.style.translate = `${e.clientX}px ${e.clientY}px`; }
    Object.assign(mouse, { x: e.clientX, y: e.clientY, on: true }); cursor.classList.add('is-visible');
    if (!busy && !calm) { toY = (e.clientX / innerWidth - .5) * 37.4; toX = (e.clientY / innerHeight - .5) * -33; }
  });
  document.documentElement.addEventListener('mouseleave', () => { cursor.classList.remove('is-visible'); toX = toY = 0; });
  portal.addEventListener('pointerenter', e => e.pointerType !== 'touch' && cursor.classList.add('is-enter')); portal.addEventListener('pointerleave', () => cursor.classList.remove('is-enter'));
  portal.onclick = $('play').onclick = () => play();
  addEventListener('keydown', e => { if (vibe && open && ready && !busy && !document.querySelector('dialog[open], #account.on') && !e.target.closest?.('input,select,textarea')) { if (vibe.key(e)) return e.preventDefault(); if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); return choose(order[(at(m) + (e.key === 'ArrowRight' ? 1 : -1) + order.length) % order.length]); } } if (e.key === 'Enter' && open && ready && !document.querySelector('dialog[open]') && (!e.target.closest?.('button,a') || vibe && e.target.closest('.mode,.v-car,[data-rules][aria-checked=true]'))) { e.preventDefault(); play(); } });

  // ---- preloader: smooth 1% -> 100% ramp with rising tick + completion chime
  async function preload(load) {
    show?.load();
    render(); aim(true); startLoop(); requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('live'))); // the count appears once frames flow
    sound.unlock?.();
    const quick = performance.getEntriesByType?.('navigation')[0]?.type === 'back_forward';
    if (quick) {
      load(() => {});
      $('preloader-count')?.remove();
      const fl = $('floating-logo'); fl.style.transition = 'none'; fl.classList.add('is-docked'); requestAnimationFrame(() => { fl.style.transition = ''; });
      glow = 1; rush = 0; maskScale = 1; ready = true; busy = false;
      document.body.classList.add('preload-complete', 'intro-ready');
      root.classList.add('mask-revealing', 'content-revealing');
      shotAt = performance.now();
      return;
    }
    if (show) { const go = load; load = f => { let p = 0, q = 0; const t = () => f(Math.min(p, .9) + q * .1); show.ready.then(() => { q = 1; t(); }); go(v => { p = v; t(); }); }; }
    let loaded = 0, shown = .01, last = performance.now(), lastTickAt = 0, lastPct = 0;
    load(v => { loaded = v; });
    const t0 = performance.now(), total = calm ? 1 : 1550;
    const valEl = $('preloader-value');
    valEl.textContent = '1';
    await new Promise(done => {
      const f = now => {
        const dt = Math.max(0, Math.min(34, now - last)); last = now;
        const t = Math.min(1, Math.max(0, (now - t0) / total));
        const eased = 1 - (1 - t) ** 2.4;
        const target = Math.min(eased, .12 + loaded * .88, 1);
        const stepCap = (dt / total) * 1.45;
        shown = Math.min(1, shown + Math.min(stepCap, (target - shown) * (1 - Math.exp(-dt * .014)) + (t >= 1 && loaded >= 1 ? stepCap : 0)));
        const pct = Math.max(1, Math.min(100, Math.round(shown * 100)));
        if (pct !== lastPct) {
          valEl.textContent = pct; vibe?.load(pct / 100);
          if (!calm && pct < 100 && now - lastTickAt >= 55) { lastTickAt = now; sound.loadTick?.(pct / 100); }
          lastPct = pct;
        }
        glow = shown * shown * .9; rush = .35 + shown * .9;
        if (shown < .999) requestAnimationFrame(f);
        else { valEl.textContent = '100'; done(); }
      };
      requestAnimationFrame(f);
    });
    if (!calm) sound.loadDone?.();
    animate(v => { rush = 1.25 * (1 - v); glow = .9 + v * .1; }, 1300);
    $('preloader-count').classList.add('is-leaving'); $('floating-logo').classList.add('is-docked'); document.body.classList.add('preload-complete');
    setTimeout(() => $('preloader-count')?.remove(), 500); ready = true;
    await wait(calm ? 0 : 60); await revealMask(); document.body.classList.add('intro-ready'); shotAt = performance.now(); busy = false; await wait(calm ? 0 : 120); revealContent(); catchUp();
  }
  return { preload, show, back: back_, play, visit, home, setRules, get rules() { return rules; }, get size() { return m; }, get busy() { return busy; }, get open() { return open; }, refresh: () => open && render(), chip: () => { if (vibe && show && !news()) return; $('chip').textContent = news() || LOOK[rules][m].chip; } };
}
