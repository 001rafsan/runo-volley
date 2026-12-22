// All sounds are synthesised, so there are no audio files to license
let ac, out, noise, muted = false, vol = .5;
export function unlock() {
  if (!ac) {
    ac = new AudioContext(); out = ac.createGain(); out.gain.value = muted ? 0 : vol; out.connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state === 'suspended') ac.resume();
}
export function mute(m) { muted = m; if (out) out.gain.value = m ? 0 : vol; }
export function volume(v) { vol = Math.max(0, Math.min(1, v)) * .8; if (out) out.gain.value = muted ? 0 : vol; }
function env(v, at, dur) { const g = ac.createGain(), t = ac.currentTime + at; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); g.connect(out); return [g, t]; }
function hiss(v, dur, f, at = 0, q = .8) { if (!ac) return; const [g, t] = env(v, at, dur), s = ac.createBufferSource(), b = ac.createBiquadFilter(); s.buffer = noise; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; s.connect(b).connect(g); s.start(t, Math.random() * .5, dur); }
function tone(f0, f1, v, dur, at = 0, type = 'triangle') { if (!ac) return; const [g, t] = env(v, at, dur), o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); o.connect(g); o.start(t); o.stop(t + dur); }
export const tick = () => hiss(.12, .03, 3800);
export const card = () => hiss(.28, .08, 2200 + Math.random() * 900);
export const play = () => { hiss(.5, .1, 1500); tone(190, 80, .4, .1, .02, 'sine'); };
export const shuffle = () => { for (let i = 0; i < 9; i++) hiss(.2, .05, 2600, i * .035); };
export const no = () => { tone(170, 140, .2, .12, 0, 'square'); };
export const special = () => { tone(330, 660, .25, .16); tone(500, 990, .2, .2, .08); };
export const hit = n => { tone(260, 45, .7, .4, 0, 'sine'); hiss(.4, .25, 500); tone(200 + n * 12, 90, .14, .3, 0, 'sawtooth'); };
export const whoosh = () => { for (let i = 0; i < 12; i++) hiss(.05 + i * .035, .16, 400 + i * 260, i * .075, .6); tone(60, 240, .3, 1, 0, 'sine'); };
export const boom = () => { tone(130, 28, 1, .9, 0, 'sine'); hiss(.7, .6, 260); };
export const uno = () => { [523, 659, 988].forEach((f, i) => tone(f, f, .3, .2, i * .08)); };
export const win = () => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f, .3, .35, i * .11)); };
export const lose = () => { [392, 330, 262].forEach((f, i) => tone(f, f * .97, .25, .35, i * .16)); };
export const loadTick = p => {
  if (!ac || ac.state !== 'running') return;
  const f = 290 + p * 600;
  tone(f, f * 1.09, .14 + p * .12, .065, 0, 'triangle');
  tone(f * 2, f * 2.08, .05 + p * .05, .04, .005, 'sine');
  hiss(.09 + p * .06, .025, 2400 + p * 2200, 0, 1.3);
};
export const loadDone = () => {
  if (!ac || ac.state !== 'running') return;
  [523, 659, 784, 988, 1175].forEach((f, i) => tone(f, f * 1.015, .24, .42, i * .05, 'triangle'));
  tone(131, 262, .22, .45, 0, 'sine');
  hiss(.28, .45, 1400, .02, .65);
};
export const portalOpen = () => {
  if (!ac || ac.state !== 'running') return;
  tone(150, 420, .24, .55, 0, 'sine');
  tone(330, 660, .14, .45, .08, 'triangle');
  for (let i = 0; i < 6; i++) hiss(.06 + i * .035, .14, 650 + i * 320, i * .06, .75);
};
export const uiReveal = () => {
  if (!ac || ac.state !== 'running') return;
  [587, 784, 988, 1175].forEach((f, i) => tone(f, f * 1.02, .11, .2, i * .065, 'sine'));
  hiss(.09, .12, 3400, .04, 1.1);
};
export const gameOpen = () => {
  if (!ac || ac.state !== 'running') return;
  boom();
  [262, 392, 523, 659, 784].forEach((f, i) => tone(f, f * 1.01, .2, .42, .06 + i * .045, 'triangle'));
};

// ha-ha-ha and boo-hoo, sung by a small synth voice
export const laugh = (pitch = 1) => { for (let i = 0; i < 6; i++) { const f = (430 - i * 22 + (i % 2) * 30) * pitch; hiss(.13, .05, 1900, i * .13); tone(f * 1.25, f * .8, .16, .1, i * .13 + .02, 'sawtooth'); } };
export const cry = (pitch = 1) => { for (let i = 0; i < 3; i++) { const t = i * .42; tone(520 * pitch, 330 * pitch, .16, .34, t); tone(790 * pitch, 500 * pitch, .06, .3, t + .02, 'sine'); hiss(.06, .12, 3200, t + .3); } };
