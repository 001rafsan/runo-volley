// RUNO admin panel: live numbers, rooms, players, game settings and announcements. Everything goes through the room server.
import '@fontsource-variable/onest';
import '@fontsource-variable/anek-bangla';
import '@fontsource/lilita-one/latin-400.css';
import '@fontsource/rajdhani/latin-700.css';
import './admin.css';
import * as net from './net.js';
import { faceUrl } from './characters.js';
import { installGuard } from './guard.js';
installGuard();

const $ = id => document.getElementById(id), bn = x => String(x).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[d]);
const num = x => bn(Math.round(+x || 0).toLocaleString('en-US'));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ico = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ago = ms => { const s = Math.max(0, Math.round(ms / 1000)); return s < 60 ? bn(s) + ' সে' : s < 3600 ? bn(Math.floor(s / 60)) + ' মি' : s < 86400 ? bn(Math.floor(s / 3600)) + ' ঘ ' + bn(Math.floor(s % 3600 / 60)) + ' মি' : bn(Math.floor(s / 86400)) + ' দিন'; };
const when = t => t ? ago(Date.now() - t) + ' আগে' : '—';

const SECTIONS = [
  ['dash', 'ড্যাশবোর্ড', 'সার্ভারের এখনকার অবস্থা', '<path d="M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-3H4zM14 4v3h6V4z"/>'],
  ['rooms', 'লাইভ রুম', 'চলমান খেলা ও রুম', '<path d="M3 10.5 12 4l9 6.5V20H3z"/><path d="M9 20v-6h6v6"/>'],
  ['players', 'খেলোয়াড়', 'অ্যাকাউন্ট, কয়েন, ব্যান', '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6.5 6.5 0 0 1 3.5 6"/>'],
  ['online', 'অনলাইন', 'এই মুহূর্তে যারা আছে', '<circle cx="12" cy="12" r="3"/><path d="M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7"/>'],
  ['settings', 'গেম সেটিংস', 'সময়, কয়েন, ভয়েস, মেইনটেন্যান্স', '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>'],
  ['news', 'ঘোষণা', 'সবাইকে বার্তা পাঠাও', '<path d="M3 11v2a2 2 0 0 0 2 2h2l5 4V5L7 9H5a2 2 0 0 0-2 2zM16 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>'],
  ['system', 'সিস্টেম', 'আপটাইম, মেমোরি, সংযোগ', '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>'],
];
const LABEL = { turn: ['এক চালের সময়', 'সেকেন্ড'], code: ['রুম কোডের মেয়াদ', 'সেকেন্ড'], startCoins: ['নতুন খেলোয়াড়ের কয়েন', 'কয়েন'], winMax: ['রাউন্ড জয়ে সর্বোচ্চ', 'কয়েন'], loseCoins: ['রাউন্ড হারলে কাটা যাবে', 'কয়েন'], matchBonus: ['ম্যাচ জয়ের বোনাস', 'কয়েন'], soloWin: ['বটের সঙ্গে জিতলে', 'কয়েন'] };

// each section has its own address: /admin/dashboard, /admin/rooms, /admin/players …
const slug = s => s === 'dash' ? 'dashboard' : s, fromPath = () => { const p = location.pathname.slice(import.meta.env.BASE_URL.length - 1).replace(/^\/admin\/?/, '').replace(/\/$/, '') || location.hash.slice(1); return p === 'dashboard' || p === 'login' || !p ? 'dash' : p; };
let snap = null, section = fromPath(), players = [], pq = '', psort = 'coins', admin = false, sent = [], draft = null;
const send = o => net.send({ t: 'admin', ...o });
let toastT; function toast(t, bad) { const e = $('toast'); e.textContent = t; e.className = 'on' + (bad ? ' bad' : ''); clearTimeout(toastT); toastT = setTimeout(() => { e.className = ''; }, 3000); }

// ---- sign in: the admin page's own ID and password (set on the server). The session is kept for 7 days.
import { createFibres } from './fibres.js';
import { cardMaterial } from './cards.js';
const KEY = 'runo-volley-admin', calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let token = null; try { token = localStorage.getItem(KEY); } catch {}
let busy = false, opened = null, adminName = 'admin';
const err = t => { $('gate-err').textContent = t || ''; if (t) { const f = $('gate-form'); f.classList.remove('shake'); void f.offsetWidth; f.classList.add('shake'); } };
const wait = on => { busy = on; $('g-go').classList.toggle('busy', on); $('g-go').disabled = on; };
function scramble(root = document) { // each glyph resolves left to right; unresolved ones show random letters
  const pool = 'ABCDEFGHIJKLMNOPQRSTUVWXYZঅআকখগঘচছজঝটঠডঢতথদধনপফবভমযরলশসহ';
  root.querySelectorAll('[data-scramble]').forEach(el => {
    const text = el.dataset.text ??= el.textContent, chars = [...text], start = performance.now() + (el.hasAttribute('data-late') ? 270 : 130);
    const tick = now => { const n = Math.floor((now - start) / 28); el.innerHTML = chars.map((c, i) => i < n || c === ' ' ? esc(c) : `<em>${pool[Math.floor(Math.random() * pool.length)]}</em>`).join(''); if (n < chars.length) requestAnimationFrame(tick); };
    if (calm) el.textContent = text; else requestAnimationFrame(tick);
  });
}
// Opening: the gold fibres fill the screen, gather into one beam, and the page comes up behind them
function opening() {
  const el = $('opening'); $('boot').hidden = true;
  if (calm) { el.remove(); return Promise.resolve(); }
  let f = null; try { f = createFibres($('fibres')); } catch (e) { console.warn('fibres', e); }
  scramble(el);
  return new Promise(done => setTimeout(() => { el.classList.add('out'); f?.collapse(); setTimeout(done, 450); setTimeout(() => { f?.stop(); el.remove(); }, 1500); }, f ? 1900 : 700));
}
// The login card's picture: a little RUNO table with real cards and three of the characters
function tableArt() {
  const box = $('art-cards'); if (box.childElementCount) return;
  [['s', 'A'], ['h', 'K'], ['d', 'Q'], ['c', 'J'], ['s', '10']].forEach(([c, v], i) => {
    const k = cardMaterial(c, v).map.image; k.className = 'card'; k.style.setProperty('--i', i); k.style.setProperty('--y', Math.abs(i - 2) * 9 + 'px'); box.append(k);
  });
}
function gate(text) {
  $('app').hidden = true; $('gate').hidden = false; $('gate').classList.remove('done'); tableArt(); scramble($('gate'));
  history.replaceState(null, '', import.meta.env.BASE_URL + 'admin/login'); document.title = 'লগ ইন · RUNO ভলিবল অ্যাডমিন';
  if (text) err(text); setTimeout(() => $('g-user').focus(), 60);
}
$('gate-form').onsubmit = e => {
  e.preventDefault(); if (busy) return; err('');
  const user = $('g-user').value.trim(), pass = $('g-pass').value;
  if (!user || !pass) return err('আইডি আর পাসওয়ার্ড দুটোই দাও');
  if (!net.net.up && !net.send({ t: 'ping' })) return err('সার্ভারের সঙ্গে সংযোগ নেই, একটু পরে চেষ্টা করো');
  wait(true); send({ op: 'login', user, pass });
};
$('g-eye').onclick = () => { const i = $('g-pass'), show = i.type === 'password'; i.type = show ? 'text' : 'password'; $('g-eye').setAttribute('aria-pressed', show); };
$('logout').onclick = () => { send({ op: 'logout', token }); token = null; try { localStorage.removeItem(KEY); } catch {} clearInterval(poll); gate(); };
let first = true;
net.connect(() => ({ name: 'অ্যাডমিন' }));
net.on('me', () => { if (!first) { if (token) send({ op: 'resume', token }); return; } first = false; opened ??= opening(); if (token) send({ op: 'resume', token }); else opened.then(() => gate()); });
setTimeout(() => { if (first) { first = false; (opened ??= opening()).then(() => gate('সার্ভারের সঙ্গে সংযোগ হচ্ছে না')); } }, 6000);
function welcome() { // the card lifts away, the panel comes in
  wait(false); if ($('gate').hidden) return start(); $('gate').classList.add('done'); setTimeout(start, calm ? 0 : 700);
}
net.on('admin', m => {
  if (m.op === 'in') { token = m.token; adminName = m.name || 'admin'; try { localStorage.setItem(KEY, token); } catch {} (opened ??= opening()).then(() => (admin ? null : (admin = true, welcome()))); return; }
  if (m.op === 'out') { const was = admin; admin = false; token = null; try { localStorage.removeItem(KEY); } catch {} wait(false); (opened ??= opening()).then(() => gate(was ? 'সেশন শেষ, আবার লগ ইন করো' : m.text)); return; }
  if (m.op === 'denied') { if ($('gate').hidden) toast(m.text, true); else { wait(false); err(m.text); } return; }
  if (m.op === 'ok') { toast(m.text); send({ op: 'snap' }); if (section === 'players') loadPlayers(); return; }
  if (m.op === 'snap') { snap = m; if (!draft) draft = { ...m.cfg }; paint(); }
  if (m.op === 'players') { players = m.list; if (section === 'players') paint(); }
});
let poll;
function start() {
  $('boot').hidden = true; $('gate').hidden = true; $('app').hidden = false;
  $('who').innerHTML = `<i style="background-image:url(${faceUrl('shark')})"></i><span>${esc(adminName)}</span>`;
  send({ op: 'snap' }); clearInterval(poll); poll = setInterval(() => { if (!document.hidden && net.net.up) send({ op: 'snap' }); }, 3000);
  nav(); go(section);
}
net.on('down', () => { $('live').classList.add('off'); }); net.on('hello', () => $('live').classList.remove('off'));

function nav() {
  $('nav').innerHTML = SECTIONS.map(([id, name, , icon]) => `<button type="button" class="ad-btn nav${id === section ? ' on' : ''}" data-s="${id}">${ico(icon)}<span>${name}</span>${id === 'rooms' && snap?.rooms.length ? `<b>${bn(snap.rooms.length)}</b>` : id === 'online' && snap ? `<b>${bn(snap.online)}</b>` : ''}</button>`).join('');
  $('nav').querySelectorAll('button').forEach(b => { b.onclick = () => { go(b.dataset.s, true); document.body.classList.remove('side-open'); }; });
}
function go(s, push = false) {
  if (!SECTIONS.some(x => x[0] === s)) s = 'dash'; section = s; const url = import.meta.env.BASE_URL + 'admin/' + slug(s);
  if (location.pathname !== url) push ? history.pushState({ s }, '', url) : history.replaceState({ s }, '', url);
  document.title = `${SECTIONS.find(x => x[0] === s)[1]} · RUNO ভলিবল অ্যাডমিন`;
  const [, name, sub] = SECTIONS.find(x => x[0] === s); $('title').textContent = name; $('sub').textContent = sub;
  if (s === 'players') loadPlayers(); if (s === 'settings' && snap) draft = { ...snap.cfg };
  $('view').classList.remove('in'); void $('view').offsetWidth; $('view').classList.add('in'); paint(true);
}
const loadPlayers = () => send({ op: 'players', q: pq, sort: psort });
addEventListener('popstate', () => { if (admin) go(fromPath()); });
$('burger').onclick = () => document.body.classList.add('side-open'); $('side-x').onclick = () => document.body.classList.remove('side-open');

// ---- views
function paint(full) {
  if (!snap) return; nav();
  const v = $('view'), keepFocus = !full && v.contains(document.activeElement) && document.activeElement.matches('input,textarea,select');
  if (keepFocus && section !== 'dash' && section !== 'rooms' && section !== 'online' && section !== 'system') return; // do not wipe what is being typed
  v.innerHTML = ({ dash, rooms, players: playersView, online, settings, news, system })[section]();
  bind[section]?.(v);
}
const kpi = (label, value, hint, cls = '') => `<div class="kpi ${cls}"><small>${label}</small><b>${value}</b>${hint ? `<em>${hint}</em>` : ''}</div>`;
function chart(h) {
  if (!h || h.length < 2) return '<div class="chart empty">এক মিনিট চললে এখানে গ্রাফ আসবে</div>';
  const W = 720, H = 200, t0 = h[0].t, t1 = h.at(-1).t, max = Math.max(4, ...h.map(p => Math.max(p.online, p.rooms)));
  const x = t => (t - t0) / Math.max(1, t1 - t0) * W, y = v => H - 8 - v / max * (H - 24);
  const line = k => h.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p[k]).toFixed(1)}`).join('');
  const area = `${line('online')}L${W} ${H}L0 ${H}Z`;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><defs><linearGradient id="ga" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff3b4f" stop-opacity=".45"/><stop offset="1" stop-color="#ff3b4f" stop-opacity="0"/></linearGradient></defs>
    ${[.25, .5, .75].map(f => `<line x1="0" x2="${W}" y1="${H * f}" y2="${H * f}" class="grid"/>`).join('')}<path d="${area}" fill="url(#ga)"/><path d="${line('online')}" class="l1"/><path d="${line('rooms')}" class="l2"/><path d="${line('playing')}" class="l3"/></svg>
    <div class="legend"><span class="c1">অনলাইন</span><span class="c2">রুম</span><span class="c3">চলমান খেলা</span><span class="r">সর্বোচ্চ ${bn(max)} · শেষ ${ago(t1 - t0)}</span></div>`;
}
function dash() {
  const s = snap, T = s.totals || {}, playing = s.rooms.filter(r => r.playing).length;
  return `<div class="kpis">
    ${kpi('এখন অনলাইন', bn(s.online), `${bn(s.accounts)} অ্যাকাউন্ট · ${bn(s.guests)} গেস্ট`, 'hot')}
    ${kpi('খোলা রুম', bn(s.rooms.length), `${bn(playing)}টিতে খেলা চলছে`)}
    ${kpi('আজকের ম্যাচ', bn(s.day?.games || 0), `${bn(s.day?.rounds || 0)} রাউন্ড`)}
    ${kpi('চাল / মিনিট', bn(s.movesMin), `সর্বোচ্চ অনলাইন ${bn(s.peak)}`)}
    ${kpi('মোট খেলোয়াড়', num(T.players), `২৪ ঘণ্টায় নতুন ${bn(T.fresh || 0)}`)}
    ${kpi('২৪ ঘণ্টায় সক্রিয়', num(T.active), `ব্যান ${bn(T.banned || 0)}`)}
    ${kpi('সবার কয়েন', num(T.coins), 'সব অ্যাকাউন্ট মিলে', 'gold')}
    ${kpi('মোট ম্যাচ', num(T.games), `${num(T.rounds)} রাউন্ড`)}
  </div>
  <div class="panel"><h2>শেষ এক ঘণ্টা</h2>${chart(s.history)}</div>
  <div class="two">
    <div class="panel"><h2>চলমান রুম</h2>${s.rooms.length ? s.rooms.slice(0, 5).map(r => `<div class="li"><span class="code">${esc(r.code || '—')}</span><span><b>${esc(r.host)}-এর রুম</b><small>${bn(r.players.length)}/${bn(r.size)} জন · ${r.playing ? 'রাউন্ড ' + bn(r.round) : 'লবিতে'}</small></span><em class="${r.playing ? 'go' : ''}">${r.playing ? 'খেলছে' : 'অপেক্ষা'}</em></div>`).join('') : '<p class="none">এখন কোনো রুম নেই</p>'}</div>
    <div class="panel"><h2>সার্ভার</h2><div class="li"><span>${ico('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>')}</span><span><b>চলছে ${ago(s.up)}</b><small>শেষ আপডেট ${new Date(s.at).toLocaleTimeString('bn-BD')}</small></span></div>
      <div class="li"><span>${ico('<path d="M12 3a9 9 0 1 0 9 9"/><path d="M12 7v5h5"/>')}</span><span><b>ভয়েস চ্যাট ${s.cfg.voice ? 'চালু' : 'বন্ধ'}</b><small>মেইনটেন্যান্স ${s.cfg.maintenance ? 'চালু, নতুন খেলা বন্ধ' : 'বন্ধ'}</small></span></div>
      ${s.cfg.news ? `<div class="li"><span>${ico('<path d="M3 11v2a2 2 0 0 0 2 2h2l5 4V5L7 9H5a2 2 0 0 0-2 2z"/>')}</span><span><b>মেনুর খবর</b><small>${esc(s.cfg.news)}</small></span></div>` : ''}</div>
  </div>`;
}
function rooms() {
  if (!snap.rooms.length) return '<div class="panel"><p class="none">এখন কোনো রুম খোলা নেই। কেউ রুম তৈরি করলে এখানে সঙ্গে সঙ্গে দেখা যাবে।</p></div>';
  return `<div class="rooms">${snap.rooms.map(r => `<article class="panel room">
    <header><span class="code">${esc(r.code || '—')}</span><div><b>${esc(r.host)}-এর রুম</b><small>${r.net} · ${bn(r.size)} সিট${r.bots ? ' · বট আছে' : ''} · ${ago(r.age)} আগে খোলা</small></div><em class="${r.playing ? 'go' : ''}">${r.playing ? 'রাউন্ড ' + bn(r.round) : 'লবি'}</em></header>
    ${r.playing ? `<div class="seats">${r.seats.map((s, i) => `<span class="${s.name === r.turn ? 'turn' : ''}"><i style="background-image:url(${faceUrl(s.char)})"></i><b>${esc(s.name)}</b><small>${s.bot ? 'বট · ' : ''}${bn(r.cards[i] ?? 0)} কার্ড</small></span>`).join('')}</div>` : ''}
    <div class="people">${r.players.map(p => `<span class="${p.on ? '' : 'off'}"><i style="background-image:url(${faceUrl(p.char)})"></i>${esc(p.name)}${p.mic ? ' 🎙' : ''}<button class="ad-btn sm" data-kick="${esc(p.uid)}" type="button">বের করো</button></span>`).join('')}</div>
    <footer><button class="ad-btn danger" data-close="${esc(r.id)}" type="button">রুম বন্ধ করো</button></footer></article>`).join('')}</div>`;
}
function playersView() {
  return `<div class="panel"><div class="tools"><label class="search">${ico('<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>')}<input id="pq" placeholder="নাম বা ইউজারনেম খোঁজো" value="${esc(pq)}"></label>
    <select id="psort"><option value="coins">সবচেয়ে বেশি কয়েন</option><option value="wins">সবচেয়ে বেশি জয়</option><option value="seen">সম্প্রতি এসেছে</option><option value="new">নতুন অ্যাকাউন্ট</option></select></div>
    <div class="table"><div class="tr th"><span>খেলোয়াড়</span><span>কয়েন</span><span>জয় / ম্যাচ</span><span>শেষ দেখা</span><span>কাজ</span></div>
    ${players.length ? players.map(p => `<div class="tr${p.banned ? ' banned' : ''}" data-uid="${esc(p.uid)}">
      <span class="pl"><i style="background-image:url(${faceUrl(p.char || 'shark')})">${p.online ? '<u></u>' : ''}</i><span><b>${esc(p.name)}</b>${p.role === 'admin' ? '<em>অ্যাডমিন</em>' : ''}${p.banned ? '<em class="bad">ব্যান</em>' : ''}<small>@${esc(p.user || p.uid)}</small></span></span>
      <span><input class="coins" type="number" min="0" value="${p.coins}" aria-label="কয়েন"><button class="ad-btn sm" data-save type="button">সেভ</button></span>
      <span>${bn(p.wins || 0)} / ${bn(p.games || 0)}<small>রাউন্ড ${bn(p.round_wins || 0)}/${bn(p.rounds || 0)}</small></span>
      <span>${p.online ? '<b class="on">অনলাইন</b>' : when(p.last_seen)}</span>
      <span class="acts"><button class="ad-btn sm${p.banned ? '' : ' danger'}" data-ban type="button">${p.banned ? 'আনব্যান' : 'ব্যান'}</button><button class="ad-btn sm" data-role type="button">${p.role === 'admin' ? 'অ্যাডমিন সরাও' : 'অ্যাডমিন করো'}</button></span>
    </div>`).join('') : '<p class="none">কোনো খেলোয়াড় পাওয়া যায়নি</p>'}</div></div>`;
}
function online() {
  const ps = snap.people; if (!ps.length) return '<div class="panel"><p class="none">এখন কেউ অনলাইনে নেই</p></div>';
  return `<div class="cards">${ps.map(p => `<div class="pc"><i style="background-image:url(${faceUrl(p.char || 'shark')})"></i><b>${esc(p.name)}</b><small>${p.user ? '@' + esc(p.user) : 'গেস্ট'}</small><em>${p.room ? 'রুমে আছে' : 'মেনুতে'}${p.coins != null ? ' · ' + num(p.coins) + ' কয়েন' : ''}</em>${p.room ? `<button class="ad-btn sm" data-kick="${esc(p.uid)}" type="button">রুম থেকে বের করো</button>` : ''}</div>`).join('')}</div>`;
}
function settings() {
  const S = snap.settings, d = draft || snap.cfg;
  return `<div class="panel form">${Object.entries(S).map(([k, [def, lo, hi]]) => `<label class="range"><span><b>${LABEL[k]?.[0] || k}</b><small>${bn(lo)}–${bn(hi)} ${LABEL[k]?.[1] || ''} · আসল মান ${bn(def)}</small></span>
      <input type="range" data-k="${k}" min="${lo}" max="${hi}" step="${hi - lo > 1000 ? 10 : hi - lo > 100 ? 5 : 1}" value="${d[k]}"><input type="number" data-n="${k}" min="${lo}" max="${hi}" value="${d[k]}"></label>`).join('')}
    <label class="switch"><span><b>ভয়েস চ্যাট</b><small>রুমে সবাই মাইকে কথা বলতে পারবে</small></span><input type="checkbox" data-f="voice" ${d.voice ? 'checked' : ''}><i></i></label>
    <label class="switch"><span><b>মেইনটেন্যান্স মোড</b><small>চালু থাকলে নতুন রুম বা খেলা শুরু করা যাবে না (অ্যাডমিন ছাড়া)</small></span><input type="checkbox" data-f="maintenance" ${d.maintenance ? 'checked' : ''}><i></i></label>
    <label class="text"><span><b>মেনুর খবর</b><small>মেনুতে RUNO লেখার ওপরে ছোট করে দেখাবে</small></span><input data-t="news" maxlength="120" value="${esc(d.news || '')}" placeholder="যেমন: আজ রাত ১০টায় টুর্নামেন্ট"></label>
    <div class="row"><button class="ad-btn" id="reset" type="button">আসল মানে ফেরাও</button><button class="ad-btn main" id="savecfg" type="button">সেভ করে সবাইকে পাঠাও</button></div></div>`;
}
function news() {
  return `<div class="panel form"><label class="text"><span><b>বার্তা</b><small>অনলাইনে থাকা সবার স্ক্রিনে সঙ্গে সঙ্গে দেখাবে (২০০ অক্ষর)</small></span><textarea id="msg" maxlength="200" rows="4" placeholder="সবাইকে কিছু বলো…"></textarea></label>
    <div class="row"><span class="count" id="msgc">০/২০০</span><button class="ad-btn main" id="sendmsg" type="button">${ico('<path d="M4 12 20 4l-6 16-3-7z"/>')}পাঠাও</button></div></div>
    <div class="panel"><h2>এই সেশনে পাঠানো</h2>${sent.length ? sent.map(x => `<div class="li"><span>${ico('<path d="M3 11v2a2 2 0 0 0 2 2h2l5 4V5L7 9H5a2 2 0 0 0-2 2z"/>')}</span><span><b>${esc(x.text)}</b><small>${when(x.at)}</small></span></div>`).join('') : '<p class="none">এখনো কিছু পাঠানো হয়নি</p>'}</div>`;
}
function system() {
  const s = snap, mb = b => b ? bn((b / 1048576).toFixed(1)) + ' MB' : '—';
  return `<div class="kpis">${kpi('চলছে', ago(s.up))}${kpi('ওয়েবসকেট সংযোগ', bn(s.conns))}${kpi('মেমোরি (RSS)', mb(s.mem?.rss), s.mem ? 'heap ' + mb(s.mem.heap) : 'Cloudflare-এ দেখা যায় না')}${kpi('সর্বোচ্চ অনলাইন', bn(s.peak))}</div>
    <div class="panel"><h2>নোট</h2><div class="li"><span>${ico('<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>')}</span><span><b>অ্যাডমিন কী</b><small>নিজের কম্পিউটারে চালালে কী থাকে ~/.runo/admin-key.txt ফাইলে। Cloudflare-এ: wrangler secret put ADMIN_KEY</small></span></div>
    <div class="li"><span>${ico('<path d="M4 6h16v12H4z"/><path d="M4 10h16"/>')}</span><span><b>ডাটাবেস</b><small>অ্যাকাউন্ট Firebase-এ, কয়েন ও পরিসংখ্যান সার্ভারের SQLite-এ (Cloudflare-এ Durable Object SQL)</small></span></div>
    <div class="li"><span>${ico('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>')}</span><span><b>সার্ভারের সময়</b><small>${new Date(s.at).toLocaleString('bn-BD')}</small></span></div></div>`;
}
const bind = {
  rooms: v => { v.querySelectorAll('[data-close]').forEach(b => { b.onclick = () => { if (confirm('রুমটা বন্ধ করবে? সবাই মেনুতে ফিরে যাবে।')) send({ op: 'close', id: b.dataset.close }); }; }); v.querySelectorAll('[data-kick]').forEach(b => { b.onclick = () => send({ op: 'kick', uid: b.dataset.kick }); }); },
  online: v => bind.rooms(v),
  players: v => {
    const q = $('pq'); let t; q.oninput = () => { clearTimeout(t); t = setTimeout(() => { pq = q.value.trim(); loadPlayers(); }, 300); };
    $('psort').value = psort; $('psort').onchange = e => { psort = e.target.value; loadPlayers(); };
    v.querySelectorAll('.tr[data-uid]').forEach(r => {
      const uid = r.dataset.uid, p = players.find(x => x.uid === uid);
      r.querySelector('[data-save]').onclick = () => send({ op: 'player', uid, coins: +r.querySelector('.coins').value });
      r.querySelector('[data-ban]').onclick = () => { if (p.banned || confirm(`${p.name}-কে ব্যান করবে?`)) send({ op: 'player', uid, banned: !p.banned }); };
      r.querySelector('[data-role]').onclick = () => send({ op: 'player', uid, role: p.role === 'admin' ? 'player' : 'admin' });
    });
  },
  settings: v => {
    v.querySelectorAll('[data-k]').forEach(r => { const n = v.querySelector(`[data-n="${r.dataset.k}"]`); r.oninput = () => { n.value = r.value; draft[r.dataset.k] = +r.value; }; n.oninput = () => { r.value = n.value; draft[r.dataset.k] = +n.value; }; });
    v.querySelectorAll('[data-f]').forEach(c => { c.onchange = () => { draft[c.dataset.f] = c.checked; }; });
    v.querySelector('[data-t]').oninput = e => { draft.news = e.target.value; };
    $('reset').onclick = () => { for (const [k, [def]] of Object.entries(snap.settings)) draft[k] = def; paint(true); };
    $('savecfg').onclick = () => send({ op: 'config', cfg: draft });
  },
  news: () => { const m = $('msg'); m.oninput = () => { $('msgc').textContent = `${bn(m.value.length)}/২০০`; }; $('sendmsg').onclick = () => { const text = m.value.trim(); if (!text) return toast('কিছু লেখো', true); send({ op: 'announce', text }); sent.unshift({ text, at: Date.now() }); m.value = ''; paint(true); }; },
};
addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') return; const b = e.target.closest?.('.ad-btn'); if (!b) return; b.classList.add('tap'); setTimeout(() => b.classList.remove('tap'), 650); }, { passive: true });
