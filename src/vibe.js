// The menu, one look for every game (META.vibe names its colour and letters): full-screen picture, a title, one start
// button, the tables or worlds as words under a thin line, a garage if the game has one. The parts are the menu's own parts
// (same ids), only set out differently, so everything that worked before still works.
import './vibe.css';
import { motifs } from './motif.js';
const $ = id => document.getElementById(id), mk = (tag, cls, html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; e.innerHTML = html; return e; };
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private window */ } } };

export function createVibe(root, V, { show, onCar }) {
  document.body.classList.add('vibe', 'v-' + V.name); if (show) document.body.classList.add('v-film');
  for (const [k, v] of Object.entries(V.vars || {})) document.body.style.setProperty('--v-' + k, v);
  const shade = mk('div', 'v-shade'); root.prepend(shade);
  // left: small line, title, sentence, start + level
  const main = mk('section', 'v-main chrome'), go = mk('div', 'v-go'), line = mk('p', 'v-line'), kick = mk('div', 'v-kick');
  const play = $('play'), sw = $('rules-switch'), content = root.querySelector('.content'), rooms = root.querySelector('.room-bar'), modes = $('modes'), facts = $('mode-facts');
  play.innerHTML = `<svg viewBox="0 0 24 24"><path d="M6 3.6v16.8a1 1 0 0 0 1.500.86l14-8.400a1 1 0 0 0 0-1.720l-14-8.400A1 1 0 0 0 6 3.600z"/></svg><b>${V.start || 'এখনই খেলো'}</b>`; sw.classList.remove('chrome'); rooms.classList.remove('chrome'); modes.classList.remove('chrome'); $('title').classList.add('v-title');
  kick.append($('chip')); main.append(kick, $('title'), line, go); go.append(play, rooms, sw); content.remove(); root.append(main);
  // bottom: strip, garage, keys
  const foot = mk('section', 'v-foot chrome'), row = mk('div', 'v-row'), side = mk('div', 'v-side'), keys = mk('div', 'v-keys', (V.keys || [['Enter', 'শুরু'], ['← →', 'বদলাও']]).map(([k, t]) => `<span><kbd>${k}</kbd>${t}</span>`).join(''));
  row.append(modes, side); foot.append(row, keys); side.append(facts); root.append(foot);
  let G = null, car = null;
  if (V.garage) {
    const { key, list, bars, title } = V.garage, ids = Object.keys(list); car = ids.includes(store.get(key)) ? store.get(key) : ids[0];
    G = mk('div', 'v-garage'); G.setAttribute('role', 'radiogroup'); G.setAttribute('aria-label', title);
    const info = mk('div', 'v-info', `<div><b></b><i></i><small></small></div><dl>${bars.map(b => `<dt>${b}</dt><dd><i></i></dd>`).join('')}</dl>`), bay = mk('div', 'v-bay');
    ids.forEach((id, i) => { const b = mk('button', 'v-car', `<img alt="" src="${show?.pics[i] || ''}"><span>${list[id].name}</span>`); b.type = 'button'; b.dataset.car = id; b.setAttribute('role', 'radio'); b.onclick = () => pick(id); bay.append(b); });
    G.append(info, bay); side.append(G);
    const paint = () => { const C = list[car]; info.querySelector('b').textContent = C.name; info.querySelector('i').textContent = C.word; info.querySelector('small').textContent = C.line; info.querySelectorAll('dd i').forEach((e, i) => e.style.setProperty('--v', (C.stats[i] - 60) / 40)); for (const b of bay.children) { const on = b.dataset.car === car; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); } };
    const pick = id => { if (id === car) return; car = id; store.set(key, id); paint(); info.classList.remove('new'); void info.offsetWidth; info.classList.add('new'); onCar?.(id); }; paint();
    G.step = d => pick(ids[(ids.indexOf(car) + d + ids.length) % ids.length]);
  }
  const M = show || matchMedia('(prefers-reduced-motion:reduce)').matches ? null : motifs[V.motif]?.();
  // a long title gets smaller letters rather than a cut edge
  const T = $('title'), fit = () => { T.style.removeProperty('font-size'); const w = T.scrollWidth, room = innerWidth < innerHeight ? T.clientWidth : innerWidth * .56; if (w > room && room > 60) T.style.setProperty('font-size', Math.floor(parseFloat(getComputedStyle(T).fontSize) * room / w * .985 * 10) / 10 + 'px', 'important'); };
  addEventListener('resize', fit); document.fonts?.addEventListener?.('loadingdone', fit); document.fonts?.ready.then(fit);
  let skip = 0, was = -1;
  return {
    // which: { n, look, label, sub, i, of }
    render(w) {
      document.body.style.setProperty('--v-a', w.look.light[0]); document.body.style.setProperty('--v-b', w.look.light[1]); line.textContent = w.look.line || (show ? w.look.chip : '') || V.line || '';
      if (show) $('chip').textContent = w.news || `${w.look.en || w.label} · ${show.info(w.n).name}`; if (G) G.hidden = V.garage.only && !V.garage.only.includes(+w.n); side.classList.toggle('alone', !G || G.hidden); const s = $('title').textContent; $('title').style.setProperty('--n', Math.max(4, s.length)); $('title').dataset.t = s; fit();
      for (const b of modes.children) { const t = mk('b'); t.textContent = b.firstChild.data; b.firstChild.replaceWith(t); }
      requestAnimationFrame(() => { const a = modes.querySelector('.active'); if (a && modes.scrollWidth > modes.clientWidth + 4) modes.scrollTo({ left: a.offsetLeft - modes.clientWidth / 2 + a.offsetWidth / 2, behavior: 'smooth' }); });
    },
    draw(g, W, H, dt, s) {
      if (s.veil !== was) { shade.style.setProperty('--veil', (was = s.veil).toFixed(3)); } show?.move(s.x * .7, -s.y * .5, 1.05 + s.expansion * .12);
      if (!M) return; skip += dt; if (skip < 24) return; const q = Math.min(60, skip) / 1000; skip = 0; g.clearRect(0, 0, W, H); if (s.expansion < 1) { g.globalAlpha = (1 - s.expansion) * .5; M(g, W, H, q, s); g.globalAlpha = 1; }
    },
    key(e) { if (G && !G.hidden && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { G.step(e.key === 'ArrowDown' ? 1 : -1); return true; } return false; },
    load(p) { root.style.setProperty('--p', p); },
  };
}
