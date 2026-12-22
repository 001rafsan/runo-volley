// Create a room, join a room, wait for friends. Everything here talks to the room server.
import { renderSVG } from 'uqr';
import { net, on, send } from './net.js';
import { faceUrl } from './characters.js';

const $ = id => document.getElementById(id), bn = x => String(x).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[d]);
const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter(k => k != null)); return e; };
const button = (cls, text, onclick) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = onclick; return b; };
const face = c => { const i = el('i', 'face'); i.style.backgroundImage = `url(${faceUrl(c)})`; i.dataset.c = c; return i; };

// stepper: what the host's - / + changes in the lobby: player count ('size') or match length ('mode')
export function createRooms({ note, sound, size, mode = () => undefined, rules = () => 'normal', min = 2, stepper = { key: 'size', list: [2, 3, 4, 5, 6, 7], label: n => `${n} জন` } }) {
  const dlg = $('d-room'), body = $('room-body'); let view = null, room = null, near = [], asked = null, expires = 0, life = 60_000, seen = new Set(), codeShown = '';
  const offline = () => { if (net.up) return false; note('রুম সার্ভার পাওয়া যাচ্ছে না। ইন্টারনেট বা ওয়াইফাই দেখে আবার চেষ্টা করো।'); return true; };
  // Address friends can open. A phone cannot reach "localhost", so use this computer's Wi-Fi address.
  const address = () => import.meta.env.VITE_SITE || (/^(localhost|127\.|\[::1\])/.test(location.hostname) ? net.lan[0] : location.origin + import.meta.env.BASE_URL.replace(/\/$/, ''));

  function open(v) { view = v; sound.tick(); if (!dlg.open) dlg.showModal(); send({ t: 'near', on: v === 'join' }); draw(); }
  function close() { if (dlg.open) dlg.close(); }
  dlg.addEventListener('close', () => { send({ t: 'near', on: false }); if (asked) { send({ t: 'cancel' }); asked = null; } view = null; });
  $('room-x').onclick = $('room-back').onclick = close;

  function draw() {
    if (!view) return; dlg.dataset.view = asked ? 'wait' : view === 'join' ? 'join' : room ? 'lobby' : view; $('room-mic').hidden = !room;
    if (asked) return waiting(); if (view === 'join') return join(); if (room) return lobby();
  }

  // ---- lobby
  function lobby() {
    const host = room.host === net.me?.uid, seats = Math.max(room.size, room.players.length), kids = [];
    $('room-title').textContent = host ? 'তোমার রুম' : `${room.players.find(p => p.uid === room.host)?.name || ''}-এর রুম`;
    if (host) {
      const link = address(), code = el('div', 'code'); [...room.code].forEach((d, i) => { const s = el('span', '', d); s.style.animationDelay = i * 45 + 'ms'; code.append(s); }); if (room.code === codeShown) code.classList.add('still'); codeShown = room.code;
      const ring = el('div', 'ring'); ring.id = 'ring'; ring.innerHTML = '<svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="19"/><circle cx="22" cy="22" r="19" pathLength="100"/></svg><b></b>';
      const share = async () => { const url = link ? `${link}/?room=${room.code}` : '', text = `RUNO ভলিবল খেলি! কোড: ${room.code}${url ? '\n' + url : ''}`; if (navigator.share) { try { await navigator.share({ title: 'RUNO', text }); } catch { /* closed */ } } else copy(text); };
      const acts = el('div', 'acts', button('main', 'শেয়ার করো', share), button('', 'কোড কপি', () => copy(room.code)), button('', 'নতুন কোড', () => { sound.tick(); send({ t: 'code' }); }));
      const top = el('div', 'code-box', el('small', '', 'রুমের কোড, ৬০ সেকেন্ড চলবে'), el('div', 'code-row', code, ring), acts);
      const qr = link ? el('div', 'qr') : null; if (qr) { qr.innerHTML = renderSVG(`${link}/?room=${room.code}`, { border: 1, blackColor: '#0a0a0a', whiteColor: '#fff' }); qr.append(el('small', '', link.replace(/^https?:\/\//, ''))); }
      kids.push(el('div', 'room-top', top, qr));
      if (room.asks.length) kids.push(el('div', 'asks', ...room.asks.map(a => el('div', 'ask', face(a.char), el('span', '', el('b', '', a.name), ' ঢুকতে চায়'), button('no', 'না', () => send({ t: 'answer', uid: a.uid, yes: false })), button('main', 'ঢুকতে দাও', () => { sound.uno(); send({ t: 'answer', uid: a.uid, yes: true }); })))));
    }
    const list = el('div', 'seats'); for (let i = 0; i < seats; i++) {
      const p = room.players[i]; if (!p) { list.append(el('div', 'seat-card empty', el('i', 'face'), el('b', '', room.bots ? 'বট' : 'খালি'), el('small', '', room.bots ? 'কেউ না এলে খেলবে' : 'অপেক্ষা…'))); continue; }
      const c = el('div', 'seat-card' + (p.on ? '' : ' off') + (seen.has(p.uid) ? ' still' : ''), face(p.char), el('b', '', p.name), el('small', '', p.uid === room.host ? 'হোস্ট' : p.uid === net.me?.uid ? 'তুমি' : p.on ? 'তৈরি' : 'সংযোগ গেছে'));
      if (host && p.uid !== room.host) { const x = button('kick', '×', () => send({ t: 'kick', uid: p.uid })); x.setAttribute('aria-label', `${p.name}-কে বের করো`); c.append(x); } list.append(c); seen.add(p.uid);
    }
    kids.push(list);
    if (host) {
      const L = stepper.list, now = room[stepper.key], i = L.indexOf(now), to = d => send({ t: 'setup', [stepper.key]: L[Math.max(0, Math.min(L.length - 1, i + d))] });
      const step = el('div', 'step', button('', '−', () => to(-1)), el('b', '', bn(stepper.label(now))), button('', '+', () => to(1)));
      step.firstChild.disabled = i <= 0 || (stepper.key === 'size' && now <= room.players.length); step.lastChild.disabled = i >= L.length - 1;
      step.firstChild.setAttribute('aria-label', 'কমাও'); step.lastChild.setAttribute('aria-label', 'বাড়াও');
      const bots = Object.assign(document.createElement('input'), { type: 'checkbox', checked: room.bots, onchange: e => send({ t: 'setup', bots: e.target.checked }) });
      const go = button('main go', 'খেলা শুরু', () => { send({ t: 'start' }); }); go.disabled = !room.bots && room.players.length < min;
      kids.push(el('div', 'room-foot', step, el('label', '', bots, 'খালি আসনে বট'), button('', 'রুম ছাড়ি', leave), go));
    } else kids.push(el('div', 'room-foot', el('p', 'dots', 'হোস্ট শুরু করলেই খেলা খুলবে'), button('', 'রুম ছাড়ি', leave)));
    body.replaceChildren(...kids); clock();
  }
  function clock() { // the 60 second code
    const r = $('ring'); if (!r) return; const left = Math.max(0, expires - performance.now()), s = Math.ceil(left / 1000), box = r.closest('.code-box');
    r.querySelector('b').textContent = bn(s); r.querySelectorAll('circle')[1].style.strokeDashoffset = 100 - left / life * 100; box.classList.toggle('late', s <= 10 && s > 0); box.classList.toggle('dead', !s);
    box.querySelector('small').textContent = s ? 'রুমের কোড, ৬০ সেকেন্ড চলবে' : 'কোডের মেয়াদ শেষ। নতুন কোড নাও';
  }
  setInterval(clock, 200);
  function leave() { send({ t: 'leave' }); room = null; close(); }
  async function copy(t) { // clipboard API needs https, so fall back on a plain http hotspot address
    try { await navigator.clipboard.writeText(t); } catch { const a = Object.assign(document.createElement('textarea'), { value: t }); dlg.append(a); a.select(); document.execCommand('copy'); a.remove(); }
    note('কপি হয়েছে'); sound.tick();
  }

  // ---- join
  function join() {
    $('room-title').textContent = 'জয়েন রুম';
    if (!$('code-in')) {
      const inp = Object.assign(document.createElement('input'), { id: 'code-in', inputMode: 'numeric', autocomplete: 'one-time-code', maxLength: 6, ariaLabel: '৬ সংখ্যার কোড' }), cells = el('div', 'cells', ...Array.from({ length: 6 }, () => el('span')));
      const paint = () => { const v = inp.value = inp.value.replace(/[০-৯]/g, d => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/\D/g, '').slice(0, 6); [...cells.children].forEach((c, i) => { if (v[i] && c.textContent !== v[i]) { c.classList.remove('in'); void c.offsetWidth; c.classList.add('in'); } c.textContent = v[i] || ''; c.classList.toggle('at', i === v.length); }); cells.classList.remove('bad'); go.disabled = v.length < 6; };
      const ask = () => { if (inp.value.length === 6 && !offline()) send({ t: 'join', code: inp.value }); };
      const go = button('main', 'জয়েন রিকোয়েস্ট পাঠাও', ask); go.disabled = true;
      inp.oninput = () => { sound.tick(); paint(); if (inp.value.length === 6) ask(); }; inp.onkeydown = e => { if (e.key === 'Enter') ask(); }; inp.setCode = v => { inp.value = v; paint(); ask(); };
      const paste = button('', 'পেস্ট', async () => { try { inp.value = await navigator.clipboard.readText(); inp.oninput(); } catch { inp.focus(); note('কোডের ঘরে চেপে ধরে পেস্ট করো'); } });
      body.replaceChildren(el('div', 'join', el('section', '', el('h3', '', 'কাছাকাছি রুম'), el('div', 'radar', el('i'), el('i'), el('i')), Object.assign(el('div', 'near'), { id: 'near' })), el('section', '', el('h3', '', 'কোড দিয়ে'), el('label', 'code-in', inp, cells), el('div', 'acts', go, paste), Object.assign(el('p', 'err'), { id: 'join-err' }))));
      paint(); if (matchMedia('(pointer:fine)').matches) inp.focus();
    }
    $('own-room')?.remove(); // already have a room of my own: say so, but still show the join screen
    if (room) body.prepend(el('div', 'own-room', el('span', '', room.host === net.me?.uid ? 'তোমার নিজের রুম খোলা আছে' : 'তুমি এখন একটা রুমে আছো'), Object.assign(button('', 'রুমে ফিরে যাও', () => { view = 'lobby'; draw(); }), {}))), body.firstChild.id = 'own-room';
    $('near').replaceChildren(...near.length ? near.map(r => { const b = button('near-room', '', () => { if (!offline()) send({ t: 'join', id: r.id }); }); b.append(face(r.char), el('span', '', el('b', '', `${r.name}-এর রুম`), el('small', '', `${bn(r.count)}/${bn(r.size)} জন`)), el('em', '', 'ঢুকি')); return b; }) : [el('p', 'none', net.up ? 'একই ওয়াইফাই বা হটস্পটে কেউ রুম খুললে এখানে নিজে থেকেই চলে আসবে।' : 'সার্ভারে যুক্ত হচ্ছে…')]);
  }
  function waiting() {
    $('room-title').textContent = 'অনুমতির অপেক্ষা';
    body.replaceChildren(el('div', 'wait', el('div', 'deal', el('i'), el('i'), el('i'), el('i')), el('p', 'dots', `${asked}-কে রিকোয়েস্ট পাঠানো হয়েছে`), button('', 'বাতিল', () => { send({ t: 'cancel' }); asked = null; draw(); })));
  }

  on('room', m => {
    const fresh = !room || room.id !== m.id, more = m.asks.length > (room?.asks.length || 0); if (fresh) { seen = new Set(); if (view === 'join') view = 'lobby'; } room = m; expires = performance.now() + m.left; life = m.life; asked = null;
    if (more) { sound.special(); if (!dlg.open) note(`${m.asks.at(-1).name} রুমে ঢুকতে চায়`); } if (!m.playing && fresh && !dlg.open && document.body.matches('.intro-ready.menu-on')) open('lobby'); else draw();
  });
  on('near', m => { near = m.rooms; if (view === 'join' && !room && !asked) join(); });
  on('asked', m => { asked = m.name; draw(); });
  on('joined', () => { sound.uno(); });
  on('denied', m => { asked = null; sound.no(); if (dlg.open) { draw(); const e = $('join-err'); if (e) { e.textContent = m.text; const c = dlg.querySelector('.cells'); c.classList.remove('bad'); void c.offsetWidth; c.classList.add('bad'); } } else note(m.text); });
  on('closed', m => { room = null; close(); note(m.text); });
  on('left', () => { room = null; });
  on('note', m => note(m.text));
  on('me', () => { room = null; draw(); if (view === 'join') send({ t: 'near', on: true }); });
  on('down', () => { room = null; asked = null; draw(); if (dlg.open && dlg.dataset.view !== 'join') close(); });
  on('start', close);

  return {
    create() { if (offline()) return; if (!room) send({ t: 'create', size: size(), mode: mode(), rules: rules() }); else open('lobby'); },
    join(code) { open('join'); if (code) $('code-in')?.setCode(code); },
    lobby() { if (room) open('lobby'); }, leave, get room() { return room; }, get view() { return dlg.open ? view : null; }, get host() { return !!room && room.host === net.me?.uid; },
  };
}
