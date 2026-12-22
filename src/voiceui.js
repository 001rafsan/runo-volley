// The talk bar beside the logo: mic, speaker, volume and everyone in the room, plus a dialog with a slider per person.
import { faceUrl } from './characters.js';

const I = {
  mic: '<path d="M12 3.5a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0v-5a3 3 0 0 0-3-3z"/><path d="M6 11a6 6 0 0 0 12 0M12 17v3.5"/>',
  micOff: '<path d="M15 9.5v-3a3 3 0 0 0-5.6-1.5M9 9v2.5a3 3 0 0 0 4.6 2.5M6 11a6 6 0 0 0 9.5 4.9M18 11a6 6 0 0 1-.6 2.6M12 17v3.5M4 4l16 16"/>',
  spk: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>',
  spkOff: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="m16 10 4.5 4.5M20.5 10 16 14.5"/>',
  minus: '<path d="M6 12h12"/>', plus: '<path d="M6 12h12M12 6v12"/>', more: '<circle cx="6" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18" cy="12" r="1.3"/>',
};
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;

export function createVoiceUI({ voice, sound, note, online }) {
  const $ = id => document.getElementById(id), bar = $('voice'), dlg = $('d-voice');
  bar.innerHTML = `<button id="v-mic" class="vb" type="button"></button><button id="v-spk" class="vb" type="button"></button>
    <span class="vol"><button id="v-down" class="vb sm" type="button" aria-label="আওয়াজ কমাও">${svg(I.minus)}</button><b id="v-pct"></b><button id="v-up" class="vb sm" type="button" aria-label="আওয়াজ বাড়াও">${svg(I.plus)}</button></span>
    <span id="v-people"></span><button id="v-more" class="vb sm" type="button" aria-label="ভয়েস সেটিংস">${svg(I.more)}</button>`;
  let gameVol = +(localStorage.getItem('runo-vol') ?? 1);
  const vol = () => voice.inRoom ? voice.volume : gameVol;
  function setVol(v) {
    v = Math.round(Math.max(0, Math.min(1, v)) * 10) / 10; gameVol = v; try { localStorage.setItem('runo-vol', v); } catch {}
    sound.volume(v); voice.setVolume(v); paint();
  }
  sound.volume(gameVol);
  function paint() {
    const live = voice.inRoom && online();
    bar.classList.toggle('live', live); bar.classList.toggle('talking', voice.mic);
    $('v-mic').innerHTML = svg(voice.mic ? I.mic : I.micOff); $('v-mic').classList.toggle('on', voice.mic); $('v-mic').setAttribute('aria-label', voice.mic ? 'মাইক বন্ধ করো' : 'মাইক চালু করো');
    $('v-spk').innerHTML = svg(voice.speaker ? I.spk : I.spkOff); $('v-spk').classList.toggle('off', !voice.speaker); $('v-spk').setAttribute('aria-label', voice.speaker ? 'সবার আওয়াজ বন্ধ' : 'সবার আওয়াজ চালু');
    $('v-pct').textContent = Math.round(vol() * 100) + '%';
    const ms = live ? voice.members() : [];
    $('v-people').replaceChildren(...ms.slice(0, 4).map(m => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'vp' + (m.muted ? ' muted' : '') + (m.mic ? ' mic' : '') + (m.on ? '' : ' away'); b.dataset.uid = m.uid;
      b.style.backgroundImage = `url(${faceUrl(m.char)})`; b.title = m.name; b.setAttribute('aria-label', `${m.name}: ${m.muted ? 'আওয়াজ চালু করো' : 'আওয়াজ বন্ধ করো'}`);
      b.onclick = () => { voice.setMember(m.uid, { muted: !m.muted }); note(`${m.name}: ${m.muted ? 'আওয়াজ চালু' : 'আওয়াজ বন্ধ'}`); }; return b;
    }), ...(ms.length > 4 ? [Object.assign(document.createElement('i'), { textContent: '+' + (ms.length - 4) })] : []));
    if (dlg.open) people();
  }
  function people() {
    const ms = voice.inRoom ? voice.members() : [];
    $('vd-mic').checked = voice.mic; $('vd-spk').checked = voice.speaker; $('vd-vol').value = Math.round(vol() * 100); $('vd-vol-v').textContent = $('vd-vol').value + '%';
    $('vd-list').replaceChildren(...(ms.length ? ms.map(m => {
      const r = document.createElement('div'); r.className = 'vd-row' + (m.on ? '' : ' away');
      r.innerHTML = `<i class="face" style="background-image:url(${faceUrl(m.char)})"></i><span><b></b><small>${!m.on ? 'অফলাইন' : m.mic ? (m.linked ? 'কথা বলছে · মাইক চালু' : 'যুক্ত হচ্ছে…') : 'মাইক বন্ধ'}</small></span>
        <input type="range" min="0" max="100" step="5" aria-label="আওয়াজ"><button type="button" class="vb sm"></button>`;
      r.querySelector('b').textContent = m.name; const s = r.querySelector('input'), b = r.querySelector('button');
      s.value = Math.round(m.volume * 100); s.oninput = () => voice.setMember(m.uid, { volume: s.value / 100 });
      b.innerHTML = svg(m.muted ? I.spkOff : I.spk); b.classList.toggle('off', m.muted); b.setAttribute('aria-label', m.muted ? 'আওয়াজ চালু করো' : 'আওয়াজ বন্ধ করো'); b.onclick = () => voice.setMember(m.uid, { muted: !m.muted });
      return r;
    }) : [Object.assign(document.createElement('p'), { className: 'none', textContent: 'রুমে বন্ধুদের সঙ্গে খেলার সময় এখানে সবাইকে দেখা যাবে।' })]));
  }
  $('v-mic').onclick = async () => { await voice.toggleMic(); paint(); };
  $('v-spk').onclick = () => { voice.setSpeaker(!voice.speaker); if (!voice.inRoom) sound.mute(!voice.speaker); note(voice.speaker ? 'স্পিকার চালু' : 'স্পিকার বন্ধ'); paint(); };
  $('v-down').onclick = () => setVol(vol() - .1); $('v-up').onclick = () => setVol(vol() + .1);
  $('v-more').onclick = () => { people(); dlg.showModal(); };
  $('vd-x').onclick = $('vd-ok').onclick = () => dlg.close();
  $('vd-mic').onchange = async e => { e.target.checked = await voice.setMic(e.target.checked); paint(); };
  $('vd-spk').onchange = e => { voice.setSpeaker(e.target.checked); if (!voice.inRoom) sound.mute(!e.target.checked); paint(); };
  $('vd-vol').oninput = e => setVol(e.target.value / 100);
  // talking rings, ten times a second while anyone can talk
  setInterval(() => {
    if (!voice.inRoom || document.hidden) return;
    bar.style.setProperty('--me', voice.mic ? Math.min(1, voice.level('me') * 3).toFixed(2) : 0);
    for (const b of bar.querySelectorAll('.vp')) b.style.setProperty('--lv', Math.min(1, voice.level(b.dataset.uid) * 3).toFixed(2));
  }, 100);
  paint();
  return { paint };
}
