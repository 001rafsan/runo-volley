// Every playing card, the back and the logo are painted on canvas, so they stay sharp at any size.
import * as THREE from 'three';
import { rng, spike } from './ink.js';
export { rng, spike };

export const CW = 384, CH = 595;
export const LUDO = META.colors || { r: ['#e5233a', '#9e0f22'], g: ['#21a447', '#127230'], y: ['#f6c915', '#c99700'], b: ['#1f78e0', '#0f4c9c'] };
const INK = '#17161a', NUM = '"Arimo",Arial,Helvetica,sans-serif', LOGO = '"Lilita One",Impact,sans-serif';
import META from './meta.js';
export const WORD = 'RUNO', TAG = META.tag, TOP = META.top;
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const face = () => { const k = canvas(CW, CH), g = k.getContext('2d', { willReadFrequently: true }); return [k, g]; };
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
function grunge(g, w, h, seed, n = 60) {
  const R = rng(seed); g.save(); g.fillStyle = '#fff';
  for (let i = 0; i < n; i++) { g.globalAlpha = .1 + R() * .4; g.beginPath(); g.arc(R() * w, R() * h, .4 + R() * 1.5, 0, 7); g.fill(); }
  g.restore();
}
const PIP = { 1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [2, 0], [0, 2], [2, 2]], 5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]], 6: [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]] };
// one face of a die, s pixels square, on its own canvas (also used by the 3D dice)
export function dieFace(v, s = 256, color = '#fffdf6', pip = INK) {
  const k = canvas(s, s), g = k.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, s, s);
  g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = s * .05; g.strokeRect(0, 0, s, s);
  for (const [x, y] of PIP[v]) { g.beginPath(); g.arc(s * (.25 + x * .25), s * (.25 + y * .25), s * (v === 1 ? .12 : .085), 0, 7); g.fillStyle = v === 1 ? '#d4142f' : pip; g.fill(); }
  return k;
}
// a menu tile: a coloured card with a big die and a token
function drawFace(c, v) {
  if (META.face) { const [k, g] = face(); META.face(g, c, v, { CW, CH, INK, rr, dieFace, card: (...a) => runoCard(g, ...a), extrude, glyph, HEX, grunge: (n = 50) => grunge(g, CW, CH, c.charCodeAt(0) * 9 + String(v).length, n) }); return k; }
  const [k, g] = face(), [a, b2] = LUDO[c] || LUDO.r;
  g.fillStyle = INK; g.fillRect(0, 0, CW, CH); rr(g, 14, 14, CW - 28, CH - 28, 26);
  const q = g.createLinearGradient(0, 0, CW, CH); q.addColorStop(0, a); q.addColorStop(1, b2); g.fillStyle = q; g.fill();
  g.save(); g.translate(CW / 2, CH / 2 - 40); g.rotate(-.12); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 24; g.shadowOffsetY = 14;
  rr(g, -110, -110, 220, 220, 34); g.fillStyle = '#fffdf6'; g.fill(); g.shadowColor = 'transparent'; g.lineWidth = 8; g.strokeStyle = INK; g.stroke(); g.clip(); g.drawImage(dieFace(+v, 220), -110, -110); g.restore();
  g.save(); g.translate(CW / 2, CH - 120); g.beginPath(); g.arc(0, 0, 46, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 8; g.strokeStyle = INK; g.stroke();
  g.beginPath(); g.arc(0, 0, 28, 0, 7); g.fillStyle = a; g.fill(); g.restore();
  grunge(g, CW, CH, c.charCodeAt(0) * 9 + +v, 50); return k;
}


// ---- the RUNO No Mercy card look, for games that play with their own cards
export const HEX = { r: ['#c8143a', '#a60f2c'], g: ['#23a04a', '#157a38'], y: ['#f2d512', '#dcab2c'], b: ['#0f7dc0', '#0b5488'], k: ['#2d2b30', '#19181b'], o: ['#f07a1a', '#c4520c'], p: ['#9b3fd6', '#6a1fa0'], w: ['#2d2b30', '#19181b'] };
export function extrude(g, paint, depth, outline) {
  g.save(); g.lineJoin = 'round';
  for (let i = depth; i >= 0; i -= 1.5) { g.save(); g.translate(-i, i * .8); g.fillStyle = g.strokeStyle = INK; g.lineWidth = outline; paint(g, true); g.restore(); }
  g.fillStyle = '#fff'; g.strokeStyle = INK; paint(g, false); g.restore();
}
export const glyph = (s, size, sx = 1, font = NUM) => (g, ink) => {
  g.save(); g.scale(sx, 1); g.font = `700 ${size}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  if (ink) g.strokeText(s, 0, size * .36); g.fillText(s, 0, size * .36); g.restore();
};
// c: colour key of HEX, big: text or a paint(g, ink) function for the middle, small: corner text, sub: a line under the middle
export function runoCard(g, c, big, small = '', sub = '') {
  const [hi, lo] = HEX[c] || HEX.k;
  g.fillStyle = INK; g.fillRect(0, 0, CW, CH);
  const gr = g.createRadialGradient(CW / 2, CH / 2, 20, CW / 2, CH / 2, 340); gr.addColorStop(0, hi); gr.addColorStop(1, lo);
  g.save(); rr(g, 21, 21, CW - 42, CH - 42, 24); g.fillStyle = gr; g.fill(); g.clip();
  if (c === 'k' || c === 'w') { const R = rng(9); g.fillStyle = '#ffffff12'; for (let i = 0; i < 46; i++) spike(g, CW / 2, CH / 2, R() * 7, 420, 130 + R() * 90, 9); }
  g.restore();
  g.save(); g.translate(CW / 2, CH / 2); g.rotate(.52); g.beginPath(); g.ellipse(0, 0, 143, 262, 0, 0, 7);
  if (c === 'k' || c === 'w') { g.fillStyle = '#0c0b0d'; g.fill(); g.lineWidth = 9; ['r', 'b', 'g', 'y'].forEach((x, i) => { g.strokeStyle = HEX[x][0]; g.beginPath(); g.ellipse(0, 0, 143, 262, 0, i * Math.PI / 2 + .05, i * Math.PI / 2 + 1.52); g.stroke(); }); }
  else { g.strokeStyle = INK; g.lineWidth = 8; g.stroke(); }
  g.restore();
  const t = typeof big === 'string' ? big : null, size = t ? (t.length > 3 ? 104 : t.length > 2 ? 140 : t.length > 1 ? 200 : 306) : 0;
  g.save(); g.translate(CW / 2 + 5, CH / 2 - (sub ? 30 : 4)); extrude(g, t ? glyph(t, size, t.length > 2 ? .8 : 1) : big, t && t.length > 2 ? 10 : 17, 9); g.restore();
  if (sub) { g.save(); g.translate(CW / 2, CH / 2 + 118); extrude(g, glyph(sub, 46, 1, '"Anek Bangla","Hind Siliguri",sans-serif'), 5, 6); g.restore(); }
  if (small) for (const r of [0, Math.PI]) { g.save(); g.translate(CW / 2, CH / 2); g.rotate(r); g.translate(-CW / 2 + (small.length > 2 ? 92 : small.length > 1 ? 84 : 72), -CH / 2 + 86); extrude(g, glyph(small, small.length > 1 ? 80 : 112, small.length > 2 ? .62 : .84), 5, 4); g.restore(); }
  grunge(g, CW, CH, String(small || t || 'x').charCodeAt(0) * 31 + c.charCodeAt(0), 50);
}

// The RUNO wordmark with the game's own banner; drawn around (0, 0)
export function drawLogo(g, tag = TAG, top = TOP) {
  const L = [['R', -115, 3, -.03], ['U', -38, -2, .02], ['N', 40, -7, -.05], ['O', 118, -12, .03]];
  const each = f => L.forEach(([t, x, y, a]) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(1.03, 1.06); g.font = `400 118px ${LOGO}`; f(t); g.restore(); });
  const shifted = (o, f) => { g.save(); g.translate(-o, o * .55); each(f); g.restore(); };
  g.save(); g.lineJoin = 'round'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.save(); g.translate(0, 14); g.transform(1, -.05, 0, 1, 0, 0);
  g.strokeStyle = '#fff'; g.lineWidth = 21; for (const o of [0, 8, 15]) shifted(o, t => g.strokeText(t, 0, 0));
  g.strokeStyle = g.fillStyle = '#0d0c0e'; g.lineWidth = 13; for (let o = 0; o <= 15; o += 1.5) shifted(o, t => { g.strokeText(t, 0, 0); g.fillText(t, 0, 0); });
  const y = g.createLinearGradient(0, -100, 0, 10); y.addColorStop(0, '#fff06a'); y.addColorStop(1, '#ecd32c');
  g.fillStyle = y; each(t => g.fillText(t, 0, 0)); g.restore();
  g.save(); g.rotate(-.045); g.font = `400 25px ${LOGO}`; g.strokeStyle = '#0d0c0e'; g.lineWidth = 8; g.fillStyle = '#fff';
  g.strokeText(top, 8, 45); g.fillText(top, 8, 45);
  g.fillStyle = '#0d0c0e'; g.beginPath(); g.moveTo(-160, 53); g.lineTo(158, 47); g.lineTo(163, 103); g.lineTo(-155, 109); g.closePath(); g.fill();
  g.fillStyle = '#fff'; g.font = `400 56px ${LOGO}`; g.textAlign = 'left';
  const s = 290 / g.measureText(tag).width; let x = -142;
  [...tag].forEach((t, i) => { const w = g.measureText(t).width * s; g.save(); g.translate(x, 96 + (i % 2 ? -2 : 2)); g.rotate((i % 3 - 1) * .035); g.scale(s, 1); g.fillText(t, 0, 0); g.restore(); x += w; });
  g.restore(); g.restore();
}
function drawBack(style) {
  const [k, g] = face(), R = rng(5), blue = style === 'quick';
  g.fillStyle = INK; g.fillRect(0, 0, CW, CH);
  const gr = g.createRadialGradient(CW / 2, CH / 2, 30, CW / 2, CH / 2, 340); gr.addColorStop(0, blue ? '#1d5fd0' : '#b80a24'); gr.addColorStop(1, blue ? '#0c2e72' : '#830a1c');
  g.save(); rr(g, 21, 21, CW - 42, CH - 42, 24); g.fillStyle = gr; g.fill(); g.clip(); g.fillStyle = blue ? '#06173ad0' : '#4c0712d0';
  for (let i = 0; i < 64; i++) spike(g, CW / 2, CH / 2, i / 64 * 6.283 + R() * .08, 400, 120 + R() * 130, 3 + R() * 9);
  g.restore(); grunge(g, CW, CH, 77, 110);
  g.save(); g.translate(CW / 2, CH / 2 - 6); g.scale(.97, .97); drawLogo(g); g.restore();
  return k;
}

let aniso = 8;
export const setAniso = n => { aniso = n; };
export function toTexture(k, flipY = true) { const t = new THREE.CanvasTexture(k); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.flipY = flipY; return t; }
const cache = new Map();
// c: suit (s h c d), v: rank; 'x' is a card this player may not see; style picks the back
export function cardMaterial(c, v, style = 'normal') {
  if (c === 'x' || v === 'back') { const key = 'back:' + style; if (!cache.has(key)) cache.set(key, new THREE.MeshBasicMaterial({ map: toTexture(drawBack(style), false) })); return cache.get(key); }
  const key = c + v; if (!cache.has(key)) cache.set(key, new THREE.MeshBasicMaterial({ map: toTexture(drawFace(c, v), false) }));
  return cache.get(key);
}
// the cards that fly around the login world
// the tiles that fly around the login world and the menu
export const SHOWCASE = META.showcase || [['r', '6'], ['g', '5'], ['y', '6'], ['b', '1'], ['r', '3'], ['g', '6'], ['y', '2'], ['b', '6'], ['r', '4'], ['x', 'back']];
export const TOSS = META.toss || [['r', '6'], ['g', '6'], ['y', '6'], ['b', '6'], ['r', '1'], ['g', '3'], ['y', '5'], ['b', '2']];
