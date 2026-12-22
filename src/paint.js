// The big backdrop paintings: the room behind the table and the table top, per theme.
// Pure canvas code so it runs in a worker (paint.worker.js) as well as on the page.
import { rng, spike } from './ink.js';
const PI = Math.PI, rad = d => d * PI / 180;

function paintRoom(g, RW, RH) {
  const R = rng(3);
  const poly = (f, ...p) => { g.fillStyle = f; g.beginPath(); p.forEach(([x, y]) => g.lineTo(x, y)); g.fill(); };
  g.scale(RW / 2880, RH / 1620); g.translate(480, 270); // reference pixels with a margin around them
  g.fillStyle = '#170a0c'; g.fillRect(-480, -270, 2880, 1620);
  const gr = g.createLinearGradient(590, 0, 1700, 0); gr.addColorStop(0, '#43050b'); gr.addColorStop(.35, '#380409'); gr.addColorStop(1, '#25060a');
  poly(gr, [440, -270], [2400, -270], [2400, 400], [830, 400]);
  poly('#1d0709', [590, 0], [660, 0], [790, 190], [702, 190]);
  poly('#4b0810', [1240, -270], [1290, -270], [1480, 260], [1400, 260]);
  poly('#190709', [1450, -270], [1660, -270], [1610, 300], [1500, 300]);
  poly('#3b070c', [1660, -270], [2400, -270], [2400, 330], [1610, 330]);
  poly('#22070a', [1900, -270], [2400, -270], [2400, 300], [1800, 300]);
  poly('#22090c', [-480, -270], [240, -270], [60, 300], [-480, 300]);
  g.fillStyle = '#00000048'; // perforated side walls
  for (let y = -60; y < 330; y += 17) for (let i = 0; i < 40; i++) { const x = 1500 + i * 17 + (y / 17 & 1) * 8, l = -200 + i * 17; g.beginPath(); g.ellipse(x, y + i * 2, 4.6, 5.6, 0, 0, 7); if (i < 18) g.ellipse(l, y, 4.6, 5.6, 0, 0, 7); g.fill(); }
  g.fillStyle = '#fff';
  for (let i = 0; i < 150; i++) { g.globalAlpha = .1 + R() * .3; g.fillRect(R() * 2400 - 240, R() * 330 - 60, 1 + R() * 2, 1 + R() * 4); }
}

// Ink comic art painted in table space, so its perspective is real
function paintTable(g, S, E) {
  const R = rng(21);
  g.scale(S / E, S / E); g.translate(E / 2, 9); // world x,z -> canvas
  const gr = g.createRadialGradient(-1, .4, 0, -.6, .3, 11);
  gr.addColorStop(0, '#d10003'); gr.addColorStop(.3, '#c80002'); gr.addColorStop(.52, '#a90006'); gr.addColorStop(.75, '#7d000c'); gr.addColorStop(1, '#4a0009');
  g.fillStyle = gr; g.fillRect(-12, -9, 24, 24);
  g.lineCap = 'round'; // swirl brushed around the discard pile
  for (let i = 0; i < 34; i++) {
    const r = .7 + R() * 1.05, a = R() * 7, l = .8 + R() * 2.2;
    g.strokeStyle = `rgba(140,0,3,${.07 + R() * .2})`; g.lineWidth = .03 + R() * R() * .22; g.beginPath();
    for (let t = 0; t <= 1; t += .05) g.lineTo(Math.cos(a + t * l) * (r + t * .16), Math.sin(a + t * l) * (r + t * .16));
    g.stroke();
  }
  g.fillStyle = '#1b0205'; // halftone in the near corners
  for (let j = 0; j < 37; j++) for (let i = -63; i < 63; i++) {
    const x = i * .19 + j % 2 * .095, z = 2 + j * .19;
    const d = Math.abs(x) > 1.2 ? (z - 3.35) * .45 + (Math.abs(x + .3) - 3) * .16 : 0;
    if (d > .1) { g.beginPath(); g.arc(x, z, Math.min(.052, .012 + d * .05), 0, 7); g.fill(); }
  }
  const back = g.createLinearGradient(0, -5.2, 0, -1.9); // the far side falls into shade
  back.addColorStop(0, 'rgba(70,0,6,.8)'); back.addColorStop(.45, 'rgba(110,0,4,.34)'); back.addColorStop(1, 'rgba(120,0,4,0)'); g.fillStyle = back; g.fillRect(-12, -9, 24, 9);
  const near = g.createLinearGradient(0, 2.6, 0, 5.4); near.addColorStop(0, 'rgba(90,0,10,0)'); near.addColorStop(1, 'rgba(84,0,12,.62)'); g.fillStyle = near; g.fillRect(-12, 2, 24, 13);
  g.fillStyle = '#120507'; // speed lines towards the centre
  // bold slashes that reach well into the table, by angle, reach and width
  for (const [a, r, w] of [[-14, 3, .5], [-20, 3.6, .34], [-27, 2.95, .42], [-33, 3.5, .2], [-39, 3.1, .3], [-48, 3.6, .3], [-60, 3.1, .22], [-72, 3.6, .26], [-84, 3.3, .3], [-97, 3.05, .24], [-108, 3.7, .3], [-121, 3.5, .5], [-133, 4.1, .55], [-150, 4.6, .4], [-163, 4.4, .3], [176, 4.4, .35], [168, 4, .12], [6, 4.4, .22], [14, 3.9, .12], [21, 4, .3], [27, 3.1, .13], [36, 3.4, .2], [153, 4.3, .2]]) spike(g, 0, 0, rad(a), 13, r, w);
  for (let i = 0; i < 92; i++) {
    const a = i / 92 * PI * 2 + (R() - .5) * .12, far = Math.sin(a) < -.25, big = R() < .3;
    spike(g, 0, 0, a, 13, (far ? 3.6 : 4.2) + R() * 2.4, big ? .16 + R() * .3 : .025 + R() * .07);
  }
  g.fillStyle = '#2a0106'; for (let i = 0; i < 60; i++) spike(g, 0, 0, R() * 7, 12, 6 + R() * 3, .015 + R() * .03);
  for (let i = 0; i < 900; i++) {
    const a = R() * 7, r = 1.2 + R() * 8; g.fillStyle = R() < .7 ? `rgba(255,190,190,${.2 + R() * .6})` : '#30000599';
    g.beginPath(); g.ellipse(Math.cos(a) * r, Math.sin(a) * r, .006 + R() * .014, .005 + R() * .01, R() * 3, 0, 7); g.fill();
  }
  g.lineWidth = .009;
  for (let i = 0; i < 90; i++) {
    const a = R() * 7, r = 1.5 + R() * 6, x = Math.cos(a) * r, z = Math.sin(a) * r;
    g.strokeStyle = `rgba(255,200,200,${.15 + R() * .5})`; g.beginPath(); g.moveTo(x, z); g.lineTo(x + .04 + R() * .16, z + .02 + R() * .07); g.stroke();
  }
  g.strokeStyle = '#120507'; g.lineWidth = .5; g.beginPath(); g.arc(0, 9.86, 15, 0, 7); g.stroke(); // rim
}


// ---- table themes: classic red comic, space station, four-colour arena
export const THEMES = {
  classic: { bg: '#1a0608', ember: '#ff5a3c', glow: [1, .42, .08], core: [1, .8, .45] },
  space: { bg: '#05080f', ember: '#5ad8ff', glow: [.05, .6, 1], core: [.6, .95, 1] },
  arena: { bg: '#07060c', ember: '#ffd24a', glow: [1, .7, .1], core: [1, .95, .7] },
};
function neon(g, path, color, w) { // a lit tube: wide faint strokes under a thin hot one
  for (const [m, a] of [[9, .05], [5, .09], [2.6, .2], [1.3, .55], [.55, 1]]) { g.globalAlpha = a; g.strokeStyle = m < 1 ? '#fff' : color; g.lineWidth = w * m; path(); g.stroke(); }
  g.globalAlpha = 1;
}
function paintRoomTheme(g, t, RW, RH) {
  const R = rng(t === 'space' ? 31 : 47);
  g.scale(RW / 2880, RH / 1620); g.translate(480, 270);
  if (t === 'space') {
    const sky = g.createLinearGradient(0, -270, 0, 420); sky.addColorStop(0, '#0b1424'); sky.addColorStop(1, '#03060c'); g.fillStyle = sky; g.fillRect(-480, -270, 2880, 1620);
    g.fillStyle = '#02040a'; g.beginPath(); g.roundRect(640, -150, 640, 300, 40); g.fill(); // window to space
    g.save(); g.clip(); const neb = g.createRadialGradient(1050, 0, 10, 1000, 0, 420); neb.addColorStop(0, '#3a5bb0aa'); neb.addColorStop(.5, '#4b1f7a55'); neb.addColorStop(1, '#0000'); g.fillStyle = neb; g.fillRect(640, -150, 640, 300);
    g.fillStyle = '#fff'; for (let i = 0; i < 260; i++) { g.globalAlpha = .2 + R() * .8; g.fillRect(640 + R() * 640, -150 + R() * 300, R() < .1 ? 3 : 1.5, R() < .1 ? 3 : 1.5); } g.restore(); g.globalAlpha = 1;
    neon(g, () => { g.beginPath(); g.roundRect(640, -150, 640, 300, 40); }, '#3ad6ff', 3);
    for (const s of [-1, 1]) { // corridor walls
      const x0 = s < 0 ? 600 : 1320, x1 = s < 0 ? -480 : 2400;
      g.fillStyle = '#0e1726'; g.beginPath(); g.moveTo(x0, -270); g.lineTo(x1, -270); g.lineTo(x1, 420); g.lineTo(x0, 330); g.fill();
      for (let i = 0; i < 7; i++) { const u = i / 7, x = x0 + (x1 - x0) * u; g.strokeStyle = '#1d2c44'; g.lineWidth = 6; g.beginPath(); g.moveTo(x, -270); g.lineTo(x, 330 + 90 * u); g.stroke(); }
      neon(g, () => { g.beginPath(); g.moveTo(x0, 40); g.lineTo(x1, 120); }, '#3ad6ff', 4);
      neon(g, () => { g.beginPath(); g.moveTo(x0, 250); g.lineTo(x1, 360); }, '#ff8a2a', 3);
      for (let i = 0; i < 10; i++) { const u = (i + .5) / 10, x = x0 + (x1 - x0) * u; neon(g, () => { g.beginPath(); g.arc(x, -150 + 40 * u, 6, 0, 7); }, i % 3 ? '#3ad6ff' : '#ff8a2a', 3); }
    }
    neon(g, () => { g.beginPath(); g.moveTo(-480, -200); g.lineTo(2400, -200); }, '#3ad6ff', 3);
  } else {
    const sky = g.createLinearGradient(0, -270, 0, 420); sky.addColorStop(0, '#0d0a18'); sky.addColorStop(1, '#040308'); g.fillStyle = sky; g.fillRect(-480, -270, 2880, 1620);
    for (const [x, c] of [[200, '#ff3b4f'], [700, '#2f8bff'], [1250, '#31d36b'], [1750, '#ffd21f']]) { // spotlights
      const cone = g.createLinearGradient(x, -270, x, 420); cone.addColorStop(0, c + '88'); cone.addColorStop(1, c + '00'); g.fillStyle = cone;
      g.beginPath(); g.moveTo(x - 30, -270); g.lineTo(x + 30, -270); g.lineTo(x + 360, 420); g.lineTo(x - 360, 420); g.fill();
      neon(g, () => { g.beginPath(); g.arc(x, -250, 14, 0, 7); }, c, 4);
    }
    for (let row = 0; row < 4; row++) for (let i = 0; i < 70; i++) { // crowd
      const x = -480 + i * 42 + (row % 2) * 21 + R() * 10, y = 210 + row * 52 + R() * 8, s = 1 + row * .15;
      g.fillStyle = `hsl(250 25% ${4 + row * 2 + R() * 4}%)`; g.beginPath(); g.arc(x, y, 13 * s, 0, 7); g.fill(); g.beginPath(); g.ellipse(x, y + 34 * s, 22 * s, 22 * s, 0, PI, 0); g.fill();
      if (R() < .06) { g.fillStyle = ['#ff3b4f', '#2f8bff', '#31d36b', '#ffd21f'][i % 4]; g.globalAlpha = .8; g.fillRect(x - 3, y - 40, 6, 22); g.globalAlpha = 1; }
    }
    neon(g, () => { g.beginPath(); g.moveTo(-480, 180); g.lineTo(2400, 180); }, '#b06bff', 3);
  }
}
function paintTableTheme(g, S, E, t) {
  const R = rng(t === 'space' ? 23 : 29);
  g.scale(S / E, S / E); g.translate(E / 2, 9);
  const circle = r => () => { g.beginPath(); g.arc(0, 0, r, 0, 7); };
  if (t === 'space') {
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 13); gr.addColorStop(0, '#2b3a4c'); gr.addColorStop(.35, '#1a2433'); gr.addColorStop(1, '#070a10'); g.fillStyle = gr; g.fillRect(-12, -9, 24, 24);
    g.strokeStyle = 'rgba(140,190,230,.09)'; g.lineWidth = .02; // hex plating
    for (let j = -12; j < 20; j++) for (let i = -10; i < 10; i++) { const x = i * 1.56 + (j & 1) * .78, z = j * .9; g.beginPath(); for (let s = 0; s < 6; s++) g.lineTo(x + Math.cos(s * PI / 3) * .52, z + Math.sin(s * PI / 3) * .52); g.closePath(); g.stroke(); }
    for (let i = 0; i < 400; i++) { const x = R() * 24 - 12, z = R() * 24 - 9; g.strokeStyle = `rgba(200,220,255,${R() * .08})`; g.beginPath(); g.moveTo(x, z); g.lineTo(x + R() * .5, z + R() * .1); g.stroke(); }
    for (let i = 0; i < 24; i++) { const a = i / 24 * PI * 2; neon(g, () => { g.beginPath(); g.moveTo(Math.cos(a) * 2.3, Math.sin(a) * 2.3); g.lineTo(Math.cos(a) * 14, Math.sin(a) * 14); }, '#1e7bb0', .012); }
    neon(g, circle(2.1), '#3ad6ff', .035); neon(g, circle(6.1), '#3ad6ff', .03); neon(g, circle(9.2), '#2aa4e0', .02);
    g.setLineDash([.9, .35]); neon(g, circle(3.4), '#ff8a2a', .03); g.setLineDash([]);
    for (let i = 0; i < 36; i++) { const a = i / 36 * PI * 2; neon(g, () => { g.beginPath(); g.arc(Math.cos(a) * 7.6, Math.sin(a) * 7.6, .05, 0, 7); }, i % 2 ? '#3ad6ff' : '#ff8a2a', .02); }
    const dark = g.createRadialGradient(0, 0, 4, 0, 0, 14); dark.addColorStop(0, '#0000'); dark.addColorStop(1, '#000a'); g.fillStyle = dark; g.fillRect(-12, -9, 24, 24);
    neon(g, () => { g.beginPath(); g.arc(0, 9.86, 14.85, 0, 7); }, '#3ad6ff', .06);
  } else {
    g.fillStyle = '#0a0910'; g.fillRect(-12, -9, 24, 24);
    const cols = ['#e8172e', '#1f6dff', '#18b84f', '#ffc400'];
    cols.forEach((c, q) => { // four colours swirling out of the middle
      const a0 = q * PI / 2, arm = r => a0 + r * .22; g.beginPath();
      for (let r = 0; r <= 16; r += .25) g.lineTo(Math.cos(arm(r)) * r, Math.sin(arm(r)) * r);
      for (let r = 16; r >= 0; r -= .25) g.lineTo(Math.cos(arm(r) + PI / 2) * r, Math.sin(arm(r) + PI / 2) * r);
      const f = g.createRadialGradient(0, 0, 0, 0, 0, 13); f.addColorStop(0, c); f.addColorStop(.45, c + 'cc'); f.addColorStop(1, c + '22'); g.fillStyle = f; g.fill();
    });
    g.lineWidth = .06; g.strokeStyle = '#0a0910'; for (let q = 0; q < 4; q++) { g.beginPath(); for (let r = 0; r <= 16; r += .25) { const a = q * PI / 2 + r * .22; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.stroke(); }
    g.lineWidth = .03; for (let i = 0; i < 40; i++) { // faded card outlines
      const a = R() * 7, r = 3 + R() * 8, x = Math.cos(a) * r, z = Math.sin(a) * r; g.save(); g.translate(x, z); g.rotate(R() * 7);
      g.strokeStyle = `rgba(255,255,255,${.05 + R() * .08})`; g.beginPath(); g.roundRect(-.35, -.55, .7, 1.1, .08); g.stroke(); g.beginPath(); g.ellipse(0, 0, .22, .38, .5, 0, 7); g.stroke(); g.restore();
    }
    const glow = g.createRadialGradient(0, 0, 0, 0, 0, 3); glow.addColorStop(0, '#ffffff55'); glow.addColorStop(1, '#fff0'); g.fillStyle = glow; g.fillRect(-4, -4, 8, 8);
    const dark = g.createRadialGradient(0, 0, 5, 0, 0, 14); dark.addColorStop(0, '#0000'); dark.addColorStop(1, '#000c'); g.fillStyle = dark; g.fillRect(-12, -9, 24, 24);
    neon(g, circle(2.4), '#ffffff', .02);
    cols.forEach((c, q) => neon(g, () => { g.beginPath(); g.arc(0, 9.86, 14.85, -PI / 2 + (q - .5) * PI / 8 - PI / 16, -PI / 2 + (q - .5) * PI / 8 + PI / 16); }, c, .07));
    neon(g, () => { g.beginPath(); g.arc(0, 9.86, 14.85, 0, 7); }, '#b06bff', .025);
  }
}

// Paint one backdrop into a 2D context of w x h. flip: upside down, the row order WebGL wants.
export function paintInto(g, kind, theme, w, h, flip) {
  if (flip) { g.translate(0, h); g.scale(1, -1); }
  if (kind === 'room') theme === 'classic' ? paintRoom(g, w, h) : paintRoomTheme(g, theme, w, h);
  else theme === 'classic' ? paintTable(g, w, 24) : paintTableTheme(g, w, 24, theme);
}
// RGBA rows of a backdrop, painted on a software canvas (no GPU raster, cheap to read back)
export function paintPixels(kind, theme, w, h, mk) {
  const k = mk(w, h), g = k.getContext('2d', { willReadFrequently: true });
  paintInto(g, kind, theme, w, h, true); return g.getImageData(0, 0, w, h).data;
}
