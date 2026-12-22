// The profile page of a signed-in player: a RUNO player card, coins and wins, and grouped settings.
import { CAST, faceUrl } from './characters.js';

const bn = x => String(x).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[d]);
const num = x => bn(Math.round(x).toLocaleString('en-US'));
const ico = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const BACK = ico('<path d="M14.5 5 7.5 12l7 7"/>'), NEXT = ico('<path d="m9.5 5 7 7-7 7"/>');

export function createAccount({ note, sound, net, onEdit, onRules, onTheme, onLogout, onClose }) {
  const root = document.getElementById('account'); let open = false, st = null;
  net.on('stats', m => { st = m; if (open) paint(); });

  function level(s) { const xp = (s.round_wins || 0) * 20 + (s.rounds || 0) * 6 + (s.solo_wins || 0) * 4 + (s.solo || 0); const l = Math.floor(Math.sqrt(xp / 40)) + 1, a = 40 * (l - 1) ** 2, b = 40 * l ** 2; return { l, p: Math.min(1, (xp - a) / (b - a)) }; }
  function paint() {
    const me = net.net.me || {}, s = st || {}, char = me.char || 'shark', lv = level(s), games = (s.games || 0) + (s.solo || 0), wins = (s.wins || 0) + (s.solo_wins || 0), rate = games ? Math.round(wins / games * 100) : 0;
    const since = s.since ? new Date(s.since).toLocaleDateString('bn-BD', { year: 'numeric', month: 'long' }) : '';
    root.innerHTML = `
      <header class="ac-top"><button type="button" class="dback" id="ac-back" aria-label="মেনুতে ফিরে যাও">${BACK}</button><h1>প্রোফাইল</h1><button type="button" class="ac-edit" id="ac-edit">এডিট</button></header>
      <div class="ac-body">
        <section class="ac-left">
          <div class="ac-head"><i class="face" style="background-image:url(${faceUrl(char)})"></i><div><h2></h2><p>@<span class="u"></span>${me.admin ? ' <em>অ্যাডমিন</em>' : ''}</p></div></div>
          <article class="pcard" style="--c:${CAST[char]?.theme[0] || '#e8172e'};--d:${CAST[char]?.theme[1] || '#7d0713'}">
            <div class="pc-top"><b>RUNO</b><small>PLAYER CARD</small><span>লেভেল ${bn(lv.l)}</span></div>
            <img src="${faceUrl(char)}" alt="">
            <div class="pc-name"></div>
            <div class="pc-bar"><i style="width:${Math.round(lv.p * 100)}%"></i></div>
            <div class="pc-row"><span><small>কয়েন</small><b>${num(s.coins ?? 0)}</b></span><span><small>র‍্যাঙ্ক</small><b>#${bn(s.rank || '—')}</b></span><span><small>জয়</small><b>${bn(wins)}</b></span></div>
            <div class="pc-foot">${since ? 'যোগ দিয়েছে ' + since : ''}</div>
          </article>
        </section>
        <section class="ac-right">
          <div class="stats">
            ${[['এখনকার কয়েন', num(s.coins ?? 0), 'gold'], ['মোট জেতা কয়েন', num(s.won || 0), 'up'], ['হারানো কয়েন', num(s.lost || 0), 'down'], ['ম্যাচ জয়', bn(s.wins || 0)], ['খেলা ম্যাচ', bn(s.games || 0)], ['রাউন্ড জয়', `${bn(s.round_wins || 0)}/${bn(s.rounds || 0)}`], ['জয়ের হার', bn(rate) + '%'], ['সেরা জেতা', num(s.best || 0)], ['বটের সঙ্গে', `${bn(s.solo_wins || 0)}/${bn(s.solo || 0)}`]]
              .map(([k, v, c]) => `<div class="stat ${c || ''}"><small>${k}</small><b>${v}</b></div>`).join('')}
          </div>
          <h3>অ্যাকাউন্ট</h3>
          <div class="group">
            <button type="button" class="gi" data-a="edit">${ico('<circle cx="12" cy="8.5" r="3.5"/><path d="M5.5 19.5a6.5 6.5 0 0 1 13 0"/>')}<span>নাম ও চরিত্র বদলাও</span>${NEXT}</button>
            <button type="button" class="gi" data-a="pass">${ico('<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>')}<span>পাসওয়ার্ড বদলাও</span>${NEXT}</button>
            <form class="pass" hidden><input type="password" name="o" placeholder="পুরোনো পাসওয়ার্ড" autocomplete="current-password"><input type="password" name="n" placeholder="নতুন পাসওয়ার্ড (৬+)" autocomplete="new-password"><button class="main" type="submit">সেভ</button></form>
          </div>
          <h3>পছন্দ</h3>
          <div class="group">
            <button type="button" class="gi" data-a="theme">${ico('<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17M3.5 12h17"/>')}<span>থিম, শব্দ ও সেটিংস</span>${NEXT}</button>
            <button type="button" class="gi" data-a="rules">${ico('<path d="M5 4h14v16H5zM9 9h6M9 13h6M9 17h3"/>')}<span>খেলার নিয়ম</span>${NEXT}</button>
            ${me.admin ? `<button type="button" class="gi" data-a="admin">${ico('<path d="M12 3 4 6v6c0 4.5 3.4 8.2 8 9 4.6-.8 8-4.5 8-9V6z"/>')}<span>অ্যাডমিন প্যানেল</span>${NEXT}</button>` : ''}
          </div>
          <div class="group"><button type="button" class="gi out" data-a="out">${ico('<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M14 8l4 4-4 4M18 12H9"/>')}<span>লগ আউট</span></button></div>
        </section>
      </div>`;
    root.querySelector('.ac-head h2').textContent = me.name || ''; root.querySelector('.u').textContent = me.user || ''; root.querySelector('.pc-name').textContent = me.name || '';
    root.querySelector('#ac-back').onclick = () => { close(); if (history.state?.in) history.back(); };
    root.querySelector('#ac-edit').onclick = () => act('edit');
    root.querySelectorAll('.gi').forEach(b => { b.onclick = () => act(b.dataset.a); });
    const f = root.querySelector('form.pass');
    f.onsubmit = async e => {
      e.preventDefault(); const btn = f.querySelector('button'); btn.disabled = true;
      try { await (await import('./firebase.js')).fbChangePassword(f.o.value, f.n.value); note('পাসওয়ার্ড বদলানো হয়েছে'); f.hidden = true; f.reset(); }
      catch (err) { note(err.message || 'পাসওয়ার্ড বদলানো গেল না'); } btn.disabled = false;
    };
  }
  async function act(a) {
    sound.tick();
    if (a === 'edit') { close(true); onEdit(); }
    if (a === 'pass') { const f = root.querySelector('form.pass'); f.hidden = !f.hidden; if (!f.hidden) f.o.focus(); }
    if (a === 'theme') onTheme();
    if (a === 'rules') onRules();
    if (a === 'admin') location.href = import.meta.env.BASE_URL + 'admin/';
    if (a === 'out') { st = null; onLogout(); try { await (await import('./firebase.js')).fbLogout(); } catch {} net.setFirebaseAuth(null); net.logout(); note('লগ আউট হয়েছে'); close(); }
  }
  function close(silent = false) {
    if (!open) return; open = false; root.classList.remove('on');
    if (silent) { root.classList.remove('behind'); setTimeout(() => { if (!open) root.hidden = true; }, 400); return; }
    root.classList.add('behind');
    onClose(() => { if (!open) { root.classList.remove('behind'); root.hidden = true; } });
  }
  return {
    peek() { root.hidden = false; paint(); net.send({ t: 'stats' }); root.classList.remove('on'); root.classList.add('behind'); },
    open() { open = true; if (root.hidden) { root.hidden = false; paint(); net.send({ t: 'stats' }); requestAnimationFrame(() => root.classList.add('on')); } else { root.classList.add('on'); root.classList.remove('behind'); } },
    close, get open_() { return open; },
  };
}
