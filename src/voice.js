// Voice chat inside a room. Each device talks straight to every other (WebRTC); the room server only passes set-up messages.
// Uses polite-peer negotiation so toggling mic ON/OFF at any time cleanly renegotiates sendrecv audio.
const ICE = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
const KEY = 'runo-voice';

export function createVoice({ net, on, send, note, onChange = () => {} }) {
  const peers = new Map(); // uid -> { pc, audio, level, queue, making, polite, sender }
  let room = null, mic = null, micOn = false, enabled = true, ac = null, local = null;
  const pref = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })();
  pref.volume ??= 1; pref.speaker ??= true; pref.members ??= {}; // uid -> { muted, volume }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(pref)); } catch { /* not kept */ } };
  const members = new Map(); // uid -> { uid, name, char, on, mic }
  const me = () => net.me?.uid;
  const supported = () => !!(window.RTCPeerConnection && navigator.mediaDevices?.getUserMedia);

  function apply(uid) {
    const p = peers.get(uid), m = pref.members[uid] || {}; if (!p?.audio) return;
    p.audio.volume = Math.max(0, Math.min(1, pref.volume * (m.volume ?? 1)));
    p.audio.muted = !pref.speaker || !!m.muted;
  }
  function unlockAudio() {
    if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
    for (const p of peers.values()) if (p.audio && p.audio.paused) p.audio.play().catch(() => {});
  }
  addEventListener('pointerdown', unlockAudio, { passive: true });
  function meter(stream) { // loudness 0..1 of a stream, for the talking ring
    try { ac ??= new AudioContext(); if (ac.state === 'suspended') ac.resume(); const a = ac.createAnalyser(); a.fftSize = 256; ac.createMediaStreamSource(stream).connect(a); const buf = new Uint8Array(a.fftSize); return () => { a.getByteTimeDomainData(buf); let s = 0; for (const v of buf) s = Math.max(s, Math.abs(v - 128)); return s / 128; }; } catch { return () => 0; }
  }
  function close(uid) { const p = peers.get(uid); if (!p) return; peers.delete(uid); try { p.pc.close(); } catch { /* closed */ } p.audio?.remove(); }
  function ensureTransceiver(p) {
    let tr = p.pc.getTransceivers().find(t => t.receiver.track?.kind === 'audio' || t.sender.track?.kind === 'audio');
    if (!tr) tr = p.pc.addTransceiver('audio', { direction: 'sendrecv' });
    else tr.direction = 'sendrecv';
    return tr;
  }
  async function negotiate(uid, iceRestart = false) {
    const p = peers.get(uid); if (!p || p.making) return;
    p.making = true;
    try {
      const tr = ensureTransceiver(p);
      const track = mic?.getAudioTracks()[0] || null;
      if (tr.sender.track !== track) await tr.sender.replaceTrack(track).catch(() => {});
      const offer = await p.pc.createOffer(iceRestart ? { iceRestart: true } : undefined);
      if (p.pc.signalingState !== 'stable') return;
      await p.pc.setLocalDescription(offer);
      send({ t: 'rtc', to: uid, data: { sdp: p.pc.localDescription.toJSON() } });
    } catch (e) { console.warn('voice offer', e); }
    finally { p.making = false; }
  }
  function make(uid) {
    close(uid);
    const pc = new RTCPeerConnection({ iceServers: ICE });
    const p = { pc, queue: [], level: () => 0, making: false, polite: String(me()) > String(uid) };
    peers.set(uid, p);
    pc.onicecandidate = e => { if (e.candidate) send({ t: 'rtc', to: uid, data: { ice: e.candidate.toJSON() } }); };
    pc.ontrack = e => {
      const stream = e.streams[0] || new MediaStream([e.track]);
      p.audio ??= Object.assign(document.createElement('audio'), { autoplay: true, playsInline: true });
      p.audio.srcObject = stream;
      if (!p.audio.isConnected) document.body.append(p.audio);
      apply(uid);
      p.audio.play().catch(() => {});
      p.level = meter(stream);
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' && peers.get(uid)?.pc === pc && !p.polite) negotiate(uid, true);
      onChange();
    };
    return p;
  }
  on('rtc', async m => {
    if (!enabled || !room || !members.has(m.from)) return;
    const d = m.data || {};
    try {
      let p = peers.get(m.from);
      if (d.sdp) {
        if (!p) p = make(m.from);
        const offerCollision = d.sdp.type === 'offer' && (p.making || p.pc.signalingState !== 'stable');
        if (offerCollision && !p.polite) return; // impolite peer ignores colliding offer
        if (offerCollision) await p.pc.setLocalDescription({ type: 'rollback' }).catch(() => {});
        await p.pc.setRemoteDescription(d.sdp);
        for (const c of p.queue.splice(0)) await p.pc.addIceCandidate(c).catch(() => {});
        if (d.sdp.type === 'offer') {
          const tr = ensureTransceiver(p);
          const track = mic?.getAudioTracks()[0] || null;
          if (tr.sender.track !== track) await tr.sender.replaceTrack(track).catch(() => {});
          await p.pc.setLocalDescription(await p.pc.createAnswer());
          send({ t: 'rtc', to: m.from, data: { sdp: p.pc.localDescription.toJSON() } });
        }
      } else if (d.ice) {
        if (!p) p = make(m.from);
        if (p.pc.remoteDescription) await p.pc.addIceCandidate(d.ice).catch(() => {});
        else p.queue.push(d.ice);
      }
    } catch (e) { console.warn('voice rtc', e); }
  });
  // who is in the room: open a line to everybody online, close the rest
  function sync() {
    const id = me(); if (!enabled || !room || !id || !supported()) { for (const uid of [...peers.keys()]) close(uid); return onChange(); }
    for (const uid of [...peers.keys()]) if (!members.get(uid)?.on) close(uid);
    for (const [uid, x] of members) if (x.on && !peers.has(uid) && String(id) < String(uid)) { make(uid); negotiate(uid); }
    onChange();
  }
  on('room', m => {
    const was = new Map(members); room = m.id; members.clear();
    for (const p of m.players) if (p.uid !== me()) { members.set(p.uid, { uid: p.uid, name: p.name, char: p.char, on: p.on, mic: !!p.mic }); if (was.get(p.uid)?.on === false && p.on) close(p.uid); }
    if (micOn) send({ t: 'voice', on: true }); sync();
  });
  on('voice', m => { const x = members.get(m.uid); if (x) { x.mic = m.on; if (m.gone) { members.delete(m.uid); close(m.uid); } unlockAudio(); onChange(); } });
  const out = () => { room = null; members.clear(); setMic(false, true); sync(); };
  for (const t of ['left', 'closed', 'down']) on(t, out);
  on('cfg', m => { enabled = m.voice !== false; if (!enabled && micOn) setMic(false); sync(); });

  async function setMic(want, quiet) {
    if (want === micOn) return micOn;
    if (want) {
      if (!enabled) { note('অ্যাডমিন এখন ভয়েস চ্যাট বন্ধ রেখেছে'); return false; }
      if (!room) { note('রুমে বন্ধুদের সঙ্গে খেলার সময় কথা বলা যাবে'); return false; }
      if (!supported()) { note(isSecureContext ? 'এই ব্রাউজারে মাইক চালানো যাচ্ছে না' : 'মাইক শুধু https ঠিকানায় (বা localhost-এ) চলে'); return false; }
      try { mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
      catch { note('মাইকের অনুমতি পাওয়া যায়নি — ব্রাউজার সেটিংসে Allow দাও'); return false; }
      local = meter(mic);
      unlockAudio();
    } else { mic?.getTracks().forEach(t => t.stop()); mic = null; local = null; }
    micOn = want; const track = mic?.getAudioTracks()[0] || null;
    for (const [uid, p] of peers) {
      const tr = ensureTransceiver(p);
      await tr.sender.replaceTrack(track).catch(() => {});
      // If negotiated direction wasn't already sending, renegotiate so remote peer hears us immediately
      if (micOn && tr.currentDirection !== 'sendrecv' && tr.currentDirection !== 'sendonly') negotiate(uid);
    }
    if (!quiet) note(micOn ? 'মাইক চালু হয়েছে' : 'মাইক বন্ধ');
    if (!quiet || room) send({ t: 'voice', on: micOn }); onChange(); return micOn;
  }

  return {
    get mic() { return micOn; }, get speaker() { return pref.speaker; }, get volume() { return pref.volume; }, get inRoom() { return !!room; }, get enabled() { return enabled; },
    members: () => [...members.values()].map(x => ({ ...x, muted: !!pref.members[x.uid]?.muted, volume: pref.members[x.uid]?.volume ?? 1, linked: peers.get(x.uid)?.pc.connectionState === 'connected' })),
    level: uid => uid === 'me' ? (local?.() || 0) : (peers.get(uid)?.level() || 0),
    setMic, toggleMic: () => setMic(!micOn),
    setVolume(v) { pref.volume = Math.max(0, Math.min(1, v)); keep(); for (const uid of peers.keys()) apply(uid); onChange(); },
    setSpeaker(v) { pref.speaker = !!v; keep(); for (const uid of peers.keys()) apply(uid); unlockAudio(); onChange(); },
    setMember(uid, o) { pref.members[uid] = { ...pref.members[uid], ...o }; keep(); apply(uid); onChange(); },
  };
}
