// The 3D table. Positions are stage pixels: at least 1920x1080 lying down, 1080x1620 upright, grown to fill the window.
import * as THREE from 'three';
import { createCharacters, pictures } from './characters.js';
import { cardMaterial, toTexture, rng, setAniso } from './cards.js';
import { THEMES, paintPixels } from './paint.js';
import META from './meta.js';
import { createBoard } from './board.js';
export { THEMES };

const PI = Math.PI, rad = THREE.MathUtils.degToRad;
const COARSE = matchMedia('(pointer: coarse)').matches, RW = 2048, RH = RW * 9 / 16; // sharp 2K backdrop: 4x faster & lighter on laptop iGPUs
const FOV = 35, F = 540 / Math.tan(rad(FOV / 2)), DIST = 13.4, TILT = rad(43);
const V = (x, y, z) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const HOME = V(0, DIST * Math.sin(TILT), DIST * Math.cos(TILT));
const base = new THREE.PerspectiveCamera(FOV, 16 / 9, .1, 120);
base.position.copy(HOME); base.lookAt(0, 0, 0); base.updateMatrixWorld();
// Stage size, the pixel that shows the middle of the table, and the scale to window pixels
export const L = { W: 1920, H: 1080, cx: 960, cy: 540, k: 1, tall: false, small: false };
export function measure() {
  const w = innerWidth, h = innerHeight; L.tall = w / h < .9; L.k = L.tall ? Math.min(w / 1080, h / 1620) : Math.min(w / 1920, h / 1080);
  L.W = w / L.k; L.H = h / L.k; L.small = L.k < .5; L.cx = L.W / 2; L.cy = L.tall ? L.H / 2 + Math.min(70, (L.H - 1620) * .12) : L.H / 2;
}
measure();
const at = (px, py, d) => V((px - L.cx) / F * d, -(py - L.cy) / F * d, -d).applyMatrix4(base.matrixWorld);
const ground = (px, py) => { const o = at(0, 0, 0), v = at(px, py, 1).sub(o); return o.addScaledVector(v, -o.y / v.y); }; // table point under a pixel
const pixel = p => { const v = p.clone().applyMatrix4(base.matrixWorldInverse); return [L.cx - v.x / v.z * F, L.cy + v.y / v.z * F]; };
const camQ = base.quaternion.clone();
const FLIP = Q().setFromAxisAngle(V(0, 1, 0), PI), FLAT = Q().setFromAxisAngle(V(1, 0, 0), -PI / 2);
const roll = a => Q().setFromAxisAngle(V(0, 0, 1), a);

// Orientation from a card's on-screen edges (x right, y up, z towards the viewer); the back faces the camera
function facing(u, v) {
  const x = V(...u).normalize(), y = V(...v);
  y.addScaledVector(x, -x.dot(y)).normalize();
  const m = new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y));
  return camQ.clone().multiply(Q().setFromRotationMatrix(m)).multiply(FLIP);
}
const TOWARDS = { left: facing([.846, .31, -.433], [.039, .774, .632]), top: facing([1, .001, .017], [-.012, .771, .637]), right: facing([.883, -.291, .369], [-.008, .775, .632]) };
// Where everyone sits, clockwise from you. x, y: feet of the character; fan: middle card, step to the card behind it, card width, distance.
export let slots = []; let raise = 0; // upright screens lift your seat above a hand of several rows
export function seatAll(n) {
  const m = n - 1, dx = L.cx - 960, dy = L.cy - 540, out = (L.W - 1920) / 2 * .5, S = [];
  const row = (x, y, h, face, w) => ({ x, y, h, w: w || h * 1.25, d: 13.6, face, plate: [x, y + 30], count: [x + Math.min(h * .5, 118), y - 26], fan: { x, y: y - 4, dx: -h * .098, dy: -.6, w: h * .245, d: 13, dd: .02, fan: .03, q: TOWARDS.top } });
  if (!L.tall) {
    const left = { x: 208 + dx - out, y: 554 + dy, h: 332, w: 372, d: 13.6, face: 1, plate: [208 + dx - out, 200 + dy], count: [417 + dx - out, 318 + dy], fan: { x: 352 + dx - out, y: 519 + dy, dx: 33.5, dy: -18.2, w: 110, d: 11.6, dd: .1, fan: 0, q: TOWARDS.left } };
    const right = { x: 1690 + dx + out, y: 573 + dy, h: 330, w: 405, d: 13.6, face: -1, plate: [1700 + dx + out, 222 + dy], count: [1506 + dx + out, 271 + dy], fan: { x: 1567 + dx + out, y: 531 + dy, dx: -35.5, dy: -20, w: 106, d: 11.6, dd: .1, fan: 0, q: TOWARDS.right } };
    const top = { x: 1271 + dx, y: 284 + dy, h: 284, w: 300, d: 15.5, face: -1, plate: [1446 + dx, 116 + dy], count: [1427 + dx, 174 + dy], fan: { x: 949 + dx, y: 175 + dy, dx: -47, dy: -1.8, w: 82, d: 14, dd: .02, fan: .016, q: TOWARDS.top } };
    const y = 268 + dy, line = xs => xs.map(x => row(x + dx, y, 246, x < 960 ? 1 : -1, 300));
    S.push(...[[top], [left, right], [left, top, right], [left, ...line([690, 1230]), right], [left, ...line([590, 960, 1330]), right], [left, ...line([520, 813, 1107, 1400]), right]][m - 1] || []);
  } else {
    // upright: everyone sits on the table's rim, the far ones along the back, two at the sides
    const c = L.cx, rim = a => pixel(V(15 * Math.sin(a), 0, 9.86 - 15 * Math.cos(a)));
    const rimY = x => { let lo = -1.5, hi = 1.5; for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2; rim(m)[0] < x ? lo = m : hi = m; } return rim(lo)[1]; };
    const sx = Math.min(L.W / 2 - 150, 470), seat = (u, h, side) => { const x = c + u * sx, y = Math.min(rimY(x) + h * (side ? .55 : .16), L.cy - 40); return row(x, y, h, u < 0 ? 1 : -1, Math.max(250, h * 1.05)); };
    const sides = h => [seat(-1, h, 1), seat(1, h, 1)], back = (us, h) => us.map(u => seat(u, h));
    S.push(...[() => back([.02], 380), () => back([-.5, .5], 330), () => [sides(300)[0], ...back([.02], 300), sides(300)[1]],
      () => [sides(270)[0], ...back([-.42, .42], 270), sides(270)[1]], () => [sides(250)[0], ...back([-.55, .02, .55], 240), sides(250)[1]], () => [sides(230)[0], ...back([-.66, -.22, .22, .66], 210), sides(230)[1]]][m - 1]?.() || []);
  }
  const me = L.tall ? { x: L.cx - L.W / 2 + 135, y: L.H - 500 - raise, h: 235, w: 240, d: 13, face: 1, plate: [L.cx - L.W / 2 + 135, L.H - 528 - raise], count: [L.cx - L.W / 2 + 262, L.H - 620 - raise] }
    : { x: Math.max(180, 190 + dx - out), y: L.H + 14, h: 300, w: 330, d: 12, face: 1, plate: [Math.max(180, 190 + dx - out), L.H - 32], count: [Math.max(395, 405 + dx - out), L.H - 113] };
  slots = [me, ...S]; slots.forEach((s, i) => { s.angle = i ? Math.atan2((s.y - L.cy) * 1.5, s.x - L.cx) : 1.2; });
  return slots;
}
const hand = () => L.tall ? { y: L.H - 205, w: 196, step: 134, max: L.W - 262 } : L.small ? { y: L.H - 172, w: 178, step: 116, max: Math.min(1010, L.W - 900) } : { y: L.H - 160, w: 137, step: 86, max: 770 };

// One crescent arrow; pad grows it for the ink outline
function arrowShape(pad) {
  const s = new THREE.Shape(), a0 = -106, a1 = 24, n = 60;
  const P = (r, a) => [Math.cos(rad(a)) * r, -Math.sin(rad(a)) * r];
  const mid = t => 2.34 - .16 * t, w = t => .012 + .115 * Math.pow(t, .75) + pad, ang = (t, end) => a0 + (a1 - a0) * t - (end ? pad * 26 : 0);
  s.moveTo(...P(mid(0), a0 - pad * 30));
  for (let i = 0; i <= n; i++) s.lineTo(...P(mid(i / n) + w(i / n), ang(i / n, i === n)));
  s.lineTo(...P(2.55 + pad * 2.2, 25 - pad * 28)); s.lineTo(...P(2.14 - pad * .5, 46 + pad * 62)); s.lineTo(...P(1.84 - pad * 2.2, 28 - pad * 28));
  for (let i = n; i >= 0; i--) s.lineTo(...P(mid(i / n) - w(i / n), ang(i / n, i === n)));
  return new THREE.ShapeGeometry(s);
}
function roundedRect(w, h, r) {
  const s = new THREE.Shape(), x = w / 2 - r, y = h / 2 - r;
  s.moveTo(-x, -h / 2); s.lineTo(x, -h / 2); s.absarc(x, -y, r, -PI / 2, 0); s.lineTo(w / 2, y); s.absarc(x, y, r, 0, PI / 2);
  s.lineTo(-x, h / 2); s.absarc(-x, y, r, PI / 2, PI); s.lineTo(-w / 2, -y); s.absarc(-x, -y, r, PI, PI * 1.5);
  return s;
}
function blurred(w, h, b, fill, line) {
  const k = document.createElement('canvas'); k.width = 256; k.height = 360;
  const g = k.getContext('2d', { willReadFrequently: true }); g.filter = `blur(${b}px)`; g.beginPath(); g.roundRect((256 - w) / 2, (360 - h) / 2, w, h, 16);
  if (fill) { g.fillStyle = fill; g.fill(); } else {
    g.strokeStyle = line[0]; g.lineWidth = 17; g.stroke(); g.filter = 'blur(2px)'; g.strokeStyle = line[1]; g.lineWidth = 9; g.stroke();
  }
  return toTexture(k);
}

// Backdrop pixels come from a worker; the page only copies them to the GPU, a strip per frame
let painter = null, jobs = 0; const waiting = new Map();
function pixels(kind, theme, w, h) {
  const here = () => paintPixels(kind, theme, w, h, (a, b) => Object.assign(document.createElement('canvas'), { width: a, height: b }));
  if (painter === null) try {
    painter = typeof OffscreenCanvas === 'function' ? new Worker(new URL('./paint.worker.js', import.meta.url), { type: 'module' }) : false;
    if (painter) { painter.onmessage = e => { waiting.get(e.data.id)?.(e.data); waiting.delete(e.data.id); }; painter.onerror = () => { painter = false; for (const f of waiting.values()) f({}); waiting.clear(); }; }
  } catch { painter = false; }
  if (!painter) return new Promise(r => setTimeout(r, 0)).then(here);
  return new Promise(r => { const id = ++jobs; waiting.set(id, r); painter.postMessage({ id, kind, theme, w, h }); }).then(d => d.px ? new Uint8Array(d.px.buffer || d.px) : here());
}
const nextFrame = () => new Promise(r => requestAnimationFrame(r));

export function createScene(el) {
  const renderer = new THREE.WebGLRenderer({ canvas: el, antialias: !(matchMedia('(pointer: coarse)').matches && devicePixelRatio > 2), powerPreference: 'high-performance' });
  setAniso(Math.min(8, renderer.capabilities.getMaxAnisotropy())); renderer.shadowMap.enabled = !(COARSE && navigator.deviceMemory < 4); renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#07060c');
  const camera = base.clone();
  const basic = o => new THREE.MeshBasicMaterial(o);
  const add = (geo, mat, order = 0) => { const m = new THREE.Mesh(geo, mat); m.renderOrder = order; scene.add(m); return m; };

  let theme = META.home ? 'home' : 'arena'; const tableSize = Math.min(2048, renderer.capabilities.maxTextureSize);
  // an empty texture of the right size now, filled strip by strip when the worker's pixels arrive
  const aniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  function streamed(w, h) {
    const t = new THREE.DataTexture(null, w, h); t.source.dataReady = false; t.colorSpace = THREE.SRGBColorSpace; t.flipY = false;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; return t;
  }
  async function fill(t, px, w, h) {
    const gl = renderer.getContext(); renderer.initTexture(t); const glt = renderer.properties.get(t).__webglTexture, rows = Math.max(16, Math.floor(3e5 / w)); // ~1.2MB a frame
    strips.total += Math.ceil(h / rows);
    for (let y = 0; y < h; y += rows) {
      if (gl.isContextLost()) return false;
      renderer.state.bindTexture(gl.TEXTURE_2D, glt);
      const ps = renderer.state.pixelStorei; // through three's own state cache, so its later uploads still flip as they should
      ps(gl.UNPACK_FLIP_Y_WEBGL, false); ps(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); ps(gl.UNPACK_ALIGNMENT, 4);
      ps(gl.UNPACK_ROW_LENGTH, 0); ps(gl.UNPACK_SKIP_PIXELS, 0); ps(gl.UNPACK_SKIP_ROWS, 0);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, w, Math.min(rows, h - y), gl.RGBA, gl.UNSIGNED_BYTE, px, y * w * 4);
      strips.done++; await nextFrame();
    }
    renderer.state.bindTexture(gl.TEXTURE_2D, glt); gl.generateMipmap(gl.TEXTURE_2D); await nextFrame(); return true;
  }
  // the game's own place: two ready pictures (public/home), the room behind and the table top
  if (META.home) THEMES.home = META.home;
  async function homePic(n) { const r = await fetch(`${import.meta.env.BASE_URL}home/${n}.webp`); if (!r.ok) throw Error(n); const q = COARSE ? 1280 : 0, b = await r.blob(), t = new THREE.Texture(await createImageBitmap(b, { imageOrientation: 'flipY', ...(q ? { resizeWidth: q, resizeQuality: 'high' } : {}) })); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = aniso; t.needsUpdate = true; renderer.initTexture(t); await nextFrame(); return t; }
  const roomSize = () => L.tall ? (theme === 'home' ? 1.85 : 1.55) : Math.max(theme === 'home' ? 1.25 : 1, L.W / 2500);
  let painting = Promise.resolve(), paintId = 0; const strips = { done: 0, total: 0 };
  function paintBackdrops(t) { // room and table for theme t; swaps in only once fully on the GPU
    const id = ++paintId, S = tableSize;
    return painting = painting.then(async () => {
      if (id !== paintId) return;
      if (t === 'home') { const two = await Promise.all([homePic('room'), homePic('table')]).catch(() => null); if (id !== paintId) { two?.forEach(x => x.dispose()); return; }
        if (two) { for (const [m, tx] of [[room, two[0]], [table, two[1]]]) { const old = m.material.map; m.material.map = tx; m.material.color.set('#fff'); m.material.needsUpdate = true; old?.dispose(); } room.scale.setScalar(roomSize()); return; } t = 'arena'; }
      const [a, b] = await Promise.all([pixels('room', t, RW, RH), pixels('table', t, S, S)]);
      const ta = streamed(RW, RH), tb = streamed(S, S);
      if (!(await fill(ta, a, RW, RH)) || !(await fill(tb, b, S, S)) || id !== paintId) { ta.dispose(); tb.dispose(); return; } room.scale.setScalar(1);
      for (const [m, tx] of [[room, ta], [table, tb]]) { const old = m.material.map; m.material.map = tx; m.material.color.set('#fff'); m.material.needsUpdate = true; old?.dispose(); }
    }).catch(e => console.warn('backdrop', e));
  }
  const room = add(new THREE.PlaneGeometry(2880 / F * 60, 1620 / F * 60), basic({ color: '#0c0b14', depthWrite: false }), -20);
  room.position.copy(at(L.cx, L.cy, 60)); room.quaternion.copy(camQ);

  { const E = 24, geo = new THREE.CircleGeometry(15, 160), p = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + 12) / E, 1 - (9.86 - p.getY(i) + 9) / E);
    var table = add(geo, basic({ color: '#141322', depthWrite: false }), -10);
    table.rotation.x = -PI / 2; table.position.set(0, -.012, 9.86); }
  let backdrop = Promise.resolve(); setTimeout(() => { backdrop = paintBackdrops(theme); if (theme === 'home') tint(); }); const tint = () => { const T = THEMES[theme]; scene.background.set(T.bg); embers.material.color.set(T.ember); ring.gc.value.set(...T.glow); ring.cc.value.set(...T.core); };
  el.addEventListener('webglcontextlost', e => e.preventDefault()); // never reload the page for this
  el.addEventListener('webglcontextrestored', () => { for (const m of [room, table]) { m.material.map = null; m.material.color.set(m === room ? '#0c0b14' : '#141322'); m.material.needsUpdate = true; } backdrop = paintBackdrops(theme); });

  // Light sweeping round the table to whoever has the turn
  const ring = { head: { value: 1.2 }, dir: { value: 1 }, t: { value: 0 }, gc: { value: new THREE.Vector3(1, .7, .1) }, cc: { value: new THREE.Vector3(1, .95, .7) } };
  let ringMesh; { const m = ringMesh = add(new THREE.RingGeometry(4.2, 5.2, 200, 1), new THREE.ShaderMaterial({
      uniforms: ring, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 p; void main(){ p=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 p; uniform float head,dir,t; uniform vec3 gc,cc;
        void main(){
          float a=atan(-p.y,p.x), d=mod((head-a)*dir+.25,6.28318)-.25;
          float tail=d<0.?smoothstep(-.25,0.,d):pow(max(0.,1.-d/1.25),1.7);
          float r=abs(length(p)-4.7), w=mix(.012,.04,tail), core=smoothstep(w,0.,r), glow=exp(-r*r*70.)*.6;
          tail*=.88+.12*sin(t*5.+a*9.);
          gl_FragColor=vec4((gc*glow+cc*core)*tail,1.);
        }` }), -6);
    m.rotation.x = -PI / 2; m.position.set(.9, .02, -.95); }

  // Direction arrows float above the table, over their hard comic shadow
  const arrows = new THREE.Group(), arrowShadow = new THREE.Group(); scene.add(arrows, arrowShadow); arrows.visible = arrowShadow.visible = false; // play always goes clockwise
  { const outer = arrowShape(.026), inner = arrowShape(0), pos = inner.attributes.position, col = [];
    const A = new THREE.Color('#f58657'), B = new THREE.Color('#f9c157');
    for (let i = 0; i < pos.count; i++) {
      const a = Math.atan2(-pos.getY(i), pos.getX(i)) * 180 / PI, c = A.clone().lerp(B, THREE.MathUtils.smoothstep(a, -45, 5)); col.push(c.r, c.g, c.b);
    }
    inner.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const ink = basic({ color: '#15120f', side: THREE.DoubleSide }), fill = basic({ vertexColors: true, side: THREE.DoubleSide });
    for (const k of [0, PI]) for (const [G, geo, mat, y] of [[arrows, outer, ink, .4], [arrows, inner, fill, .41], [arrowShadow, outer, ink, .004]]) {
      const g = new THREE.Group(), m = new THREE.Mesh(geo, mat); m.rotation.x = -PI / 2; m.position.y = y; g.rotation.y = k; g.add(m); G.add(g);
    } }

  const sh = roundedRect(1, 1.55, .075), front = new THREE.ShapeGeometry(sh, 8);
  { const p = front.attributes.position, uv = front.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) + .5, .5 - p.getY(i) / 1.55); }
  const back = front.clone().rotateY(PI); front.translate(0, 0, .002); back.translate(0, 0, -.002);
  const plane = new THREE.PlaneGeometry(256 / 190, 360 / 190); // 190 texture px per card width
  const shadowMat = basic({ map: blurred(186, 290, 9, 'rgba(30,0,4,.75)'), transparent: true, depthWrite: false });
  const glowMat = basic({ map: blurred(194, 298, 9, null, ['#ffe51a', '#fffb9a']), transparent: true, depthWrite: false });
  let deckStyle = 'normal', backMat = cardMaterial('x', 'back', deckStyle);

  const deckPos = V(-3.23, 0, -3.36), DECK = deckPos.clone(), deckQ = FLAT.clone().multiply(roll(.93)), deck = new THREE.Group();
  deck.position.copy(deckPos); deck.quaternion.copy(deckQ); deck.scale.set(.97, .97, 1); scene.add(deck); deck.visible = false; // cards are dealt from here; the pack itself stays hidden
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 1, bevelEnabled: false, curveSegments: 8 }), new THREE.ShaderMaterial({
    uniforms: { layers: { value: 34 } },
    vertexShader: 'varying vec3 n; varying float z; void main(){ n=mat3(modelMatrix)*normal; z=position.z; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec3 n; varying float z; uniform float layers; void main(){ vec3 k=normalize(n); float s=.80+.1*k.x+.05*k.z-.05*step(.6,fract(z*layers)); gl_FragColor=vec4(s,s*.985,s*.97,1.); }' }));
  const lid = new THREE.Mesh(front, backMat), deckShadow = new THREE.Mesh(plane, shadowMat);
  deckShadow.scale.set(1.12, 1.1, 1); deckShadow.position.set(-.05, -.06, .004); deck.add(body, lid, deckShadow);
  let deckH = .35;

  // ---- cards
  const cards = new Map(), anims = new Set(); let trickY = .012, trickR = 1;
  let now = 0, speed = 1;
  function makeCard(c) {
    const g = new THREE.Group(), f = new THREE.Mesh(front, cardMaterial(c.c, c.v, deckStyle)), b = new THREE.Mesh(back, backMat), s = new THREE.Mesh(plane, shadowMat), h = new THREE.Mesh(plane, glowMat);
    s.position.z = -.004; h.position.z = -.012; h.scale.set(1.1, 1.06, 1); s.visible = h.visible = false;
    g.add(f, b, s, h); scene.add(g);
    const o = { g, f, b, s, h, c: c.c, v: c.v, where: 'deck', a: null }; cards.set(c.id, o); return o;
  }
  const deckPose = () => ({ p: deckPos.clone().add(V(0, deckH + .01, 0)), q: deckQ.clone().multiply(FLIP), s: .97 });
  const stop = o => { if (o.a) { const a = o.a; o.a = null; anims.delete(a); a.done(); } };
  function move(o, t, { dur = .42, delay = 0, arc = 0 } = {}) {
    stop(o);
    return new Promise(done => { o.a = { o, p0: o.g.position.clone(), q0: o.g.quaternion.clone(), s0: o.g.scale.x, t, start: now + delay, dur, arc, done }; anims.add(o.a); });
  }
  const remove = id => { const o = cards.get(id); stop(o); scene.remove(o.g); cards.delete(id); };
  // Upright screens split a big hand into rows; row 0 is at the back
  const rows = n => L.tall && n > 9 ? n > 18 ? 3 : 2 : 1, per = n => Math.ceil(n / rows(n)), spread = n => { const A = hand(); return Math.min(A.step, A.max / Math.max(1, per(n) - 1)); };
  function handPose(i, n, sel) {
    const A = hand(), P = per(n), r = Math.floor(i / P), c = Math.min(P, n - r * P), k = i % P - (c - 1) / 2, on = i === sel, push = sel >= 0 && !on && Math.floor(sel / P) === r ? Math.sign(i - sel) * A.w * .21 : 0, d = 9 - i * .012 - r * .35;
    const ang = -rad(k * Math.min(1.75, 12 / P)), y = A.y - (rows(n) - 1 - r) * A.w * .52 - (on ? A.w * .29 : 0) + Math.abs(k) ** 1.6 * .35 * Math.min(1, 7 / P);
    return { p: at(L.W / 2 + k * spread(n) + push, y, d), q: camQ.clone().multiply(roll(on ? ang + .02 : ang)), s: A.w / F * d };
  }
  function seatPose(p, i, n) { // the last card sits in front
    const S = slots[p].fan, j = (n - 1 - i - (n - 1) / 2) * Math.min(1, 8 / Math.max(1, n - 1)), d = S.d + (j + 3) * S.dd + (n - 1 - i) * .004;
    return { p: at(S.x + S.dx * j, S.y + S.dy * j, d), q: S.q.clone().multiply(roll(-j * S.fan)), s: S.w / F * S.d };
  }
  // a card of the trick lies on the table between the middle and the seat that played it
  function trickPose(seat, i, id) {
    const R = rng(id * 97 + 5), s = slots[seat], g = s ? ground(s.x, s.y - s.h * .35) : V(0, 0, 3), d = Math.hypot(g.x, g.z - .3) || 1, k = 1.15 / d;
    return { p: V(g.x * k * trickR + (R() - .5) * .12, trickY + i * .01, .3 + (g.z - .3) * k * trickR + (R() - .5) * .12), q: FLAT.clone().multiply(roll((R() - .5) * .5)), s: 1.05 };
  }
  // a finished trick goes to its winner, small, and vanishes
  function wonPose(seat) { const s = slots[seat], g = s ? ground(s.x, Math.min(s.y, L.H - 40) - s.h * .2) : V(0, 0, 5); return { p: V(g.x * .8, .3, g.z * .8), q: FLAT.clone(), s: .35 }; }

  // Move every card to where the game says it is; cards that changed place fly there.
  // game: { hands (by screen seat), trick: [{ s: screen seat, card }], sweep: screen seat that took the last trick }
  function sync(game, { sel = -1, stagger = .07 } = {}) {
    const jobs = [], seen = new Set(); let k = 0;
    const go = (c, where, t, late) => {
      seen.add(c.id); let o = cards.get(c.id);
      if (!o) { o = makeCard(c); const d = deckPose(); o.g.position.copy(d.p); o.g.quaternion.copy(d.q); o.g.scale.setScalar(d.s); }
      const from = o.where, moved = from !== where; o.where = where; o.s.visible = where !== 'h0'; if (where !== 'h0') o.h.visible = false;
      if (o.key !== c.c + c.v) { o.f.material = cardMaterial(c.c, c.v, deckStyle); o.key = c.c + c.v; } // a hidden card shows its face once played
      o.b.material = backMat;
      jobs.push(move(o, t, moved ? { dur: .46, delay: late ? k++ * stagger : 0, arc: from === 'deck' ? 1.3 : .8 } : { dur: .2 }));
    };
    (game.trick || []).forEach((t, i) => go(t.card, 'trick', trickPose(t.s, i, t.card.id)));
    for (let i = 0; i < 13; i++) game.hands.forEach((h, p) => { if (h[i] && slots[p]) go(h[i], 'h' + p, p ? seatPose(p, i, h.length) : handPose(i, h.length, sel), true); });
    for (const [id, o] of [...cards]) {
      if (seen.has(id) || o.where === 'gone') continue;
      o.where = 'gone'; o.h.visible = false;
      const j = move(o, game.sweep != null ? wonPose(game.sweep) : deckPose(), { dur: .55, arc: .5, delay: k++ * .03 });
      jobs.push(j); j.then(() => { if (cards.get(id) === o && o.where === 'gone') remove(id); });
    }
    return Promise.all(jobs);
  }
  function select(hand, sel, glow) {
    hand.forEach((c, i) => {
      const o = cards.get(c.id); if (!o || o.where !== 'h0') return;
      o.h.visible = i === sel && glow; const t = handPose(i, hand.length, sel);
      if (o.a && o.a.arc) o.a.t = t; else move(o, t, { dur: .13 });
    });
  }
  function pick(px, py, n, sel) { // index of the hand card under a stage pixel
    if (!n) return -1; const A = hand(), P = per(n), st = spread(n), R = rows(n);
    for (let r = R - 1; r >= 0; r--) {
      const c = Math.min(P, n - r * P), x0 = L.W / 2 - (c - 1) / 2 * st - A.w / 2, top = A.y - (R - 1 - r) * A.w * .52 - A.w * .775;
      if (py < top - A.w * .33 || px < x0 - 25 || px > x0 + (c - 1) * st + A.w + 25) continue;
      const i = r * P + Math.max(0, Math.min(c - 1, Math.floor((px - x0) / st)));
      if (py < top - 6 && i !== sel) continue; return i;
    }
    return -1;
  }

  // a pool of light on the table; the far edges fall into shade
  { const m = add(new THREE.CircleGeometry(15, 96), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 p; void main(){ p=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 p; void main(){ float d=length((p-vec2(0.,9.6))*vec2(.78,1.)); gl_FragColor=vec4(.01,.008,.012,.62*smoothstep(2.6,8.6,d)); }' }), -9); m.rotation.x = -PI / 2; m.position.set(0, -.010, 9.86); }
  const board = createBoard({ scene, camera });
  // pieces come and go: every new one throws and takes shadows
  let checked = 0; const shades = () => { if (checked-- > 0 || !board.root) return; checked = 12; board.root.traverse(o => { if (!o.isMesh || o.userData.lit) return; o.userData.lit = 1; const m = Array.isArray(o.material) ? o.material[0] : o.material; if (!m.isMeshLambertMaterial) return; o.receiveShadow = true; o.castShadow = !m.transparent && !(o.geometry.type === 'PlaneGeometry'); }); };
  const chars = createCharacters({ scene, at, camQ, F, aniso: Math.min(4, renderer.capabilities.getMaxAnisotropy()) });

  const N = 42, R = rng(8), eg = new THREE.BufferGeometry(), ep = new Float32Array(N * 3);
  const seeds = Array.from({ length: N }, () => [R() * 16 - 8, R() * 4, R() * 9 - 5, .1 + R() * .3]);
  eg.setAttribute('position', new THREE.BufferAttribute(ep, 3));
  const embers = new THREE.Points(eg, new THREE.PointsMaterial({ color: '#ffd24a', size: .038, transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending }));
  embers.frustumCulled = false; scene.add(embers);

  // Never supersample above native devicePixelRatio; cap at 1.5x so integrated laptop GPUs stay 60fps smooth and crisp
  const ratio = Math.min(COARSE ? 1.5 : 1.5, devicePixelRatio || 1);
  let seats = 4;
  function resize() {
    measure(); renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight; camera.fov = 2 * THREE.MathUtils.radToDeg(Math.atan(L.H / 2 / F)); camera.updateProjectionMatrix();
    room.scale.setScalar(roomSize()); arrange(seats);
  }
  function arrange(n) { // seats and draw pile for n players
    seats = n; seatAll(n); deckPos.copy(L.tall ? ground(L.cx - Math.min(L.W / 2 - 120, 430), Math.min(L.cy + 185, L.H - 860 - raise)) : n > 4 ? ground(L.cx - 372, L.cy + 170) : DECK); deck.position.copy(deckPos);
  }
  addEventListener('resize', resize); resize();

  const cam = { now: { x: 960, y: 540, z: 1, ox: 0, oy: 0 }, goal: { home: true, z: 1, ox: 0, oy: 0 }, rate: 0 };
  let alt = null, slow = 0, frames = 0;
  let turnAngle = 1.2, dir = 1, spin = 0, spinTo = 0, flip = 1, shake = 0;
  const look = new THREE.Vector2(), lookTo = new THREE.Vector2(), timer = new THREE.Timer(); timer.connect(document);
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  renderer.debug.checkShaderErrors = false; // the check blocks the page while the driver compiles
  const loop = () => {
    if (document.hidden) return;
    timer.update(); const raw = timer.getDelta(), dt = Math.min(.05, raw), T = timer.getElapsed(); now += dt * speed;
    if (alt) { alt.update(dt, T); return renderer.render(alt.scene, alt.camera); }
    if (anims.size) for (const a of [...anims]) {
      if (now < a.start) continue;
      const k = Math.min(1, (now - a.start) / a.dur), e = k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2, { g } = a.o;
      g.position.lerpVectors(a.p0, a.t.p, e); g.position.y += Math.sin(PI * e) * a.arc;
      g.quaternion.slerpQuaternions(a.q0, a.t.q, e); g.scale.setScalar(a.s0 + (a.t.s - a.s0) * e);
      if (k === 1) stop(a.o);
    }
    const f = 1 - Math.exp(-dt * 7); spin += (spinTo - spin) * f; flip += (dir - flip) * f;
    for (const g of [arrows, arrowShadow]) { g.rotation.y = spin; g.scale.set((Math.abs(flip) < .02 ? .02 : flip) * .98, 1, .96); g.position.z = -.05; }
    const d = THREE.MathUtils.euclideanModulo(turnAngle - ring.head.value + PI, PI * 2) - PI;
    shades(); ringMesh.visible = !document.body.classList.contains('menu-on'); ring.head.value += d * f * .7; ring.dir.value = dir; ring.t.value = T;
    body.scale.z = lid.position.z = deckH; body.material.uniforms.layers.value = Math.max(3, deckH / .35 * 34);
    for (let i = 0; i < N; i++) { const s = seeds[i]; ep[i * 3] = s[0] + Math.sin(T * s[3] * 2 + i) * .4; ep[i * 3 + 1] = (s[1] + T * s[3]) % 4; ep[i * 3 + 2] = s[2]; }
    eg.attributes.position.needsUpdate = true;
    if (!calm) look.lerp(lookTo, 1 - Math.exp(-dt * 4));
    shake = calm ? 0 : shake * Math.exp(-dt * 7);
    camera.position.set(look.x * .28 + (Math.random() - .5) * shake, HOME.y - look.y * .16 + (Math.random() - .5) * shake, HOME.z); camera.lookAt(0, 0, 0);
    chars.update(dt, T); board.update(dt * speed, T);
    { const c = cam.rate ? 1 - Math.exp(-dt * cam.rate) : 1, n = cam.now, g = cam.goal; if (g.home) { g.x = L.W / 2; g.y = L.H / 2; } for (const k of ['x', 'y', 'z', 'ox', 'oy']) n[k] += (g[k] - n[k]) * c;
      const w = innerWidth, h = innerHeight; // pan and zoom without changing the perspective
      camera.setViewOffset(w, h, w / 2 + (n.x - L.cx) * L.k - (w / 2 + n.ox) / n.z, h / 2 + (n.y - L.cy) * L.k - (h / 2 + n.oy) / n.z, w / n.z, h / n.z); }
    renderer.render(scene, camera);
  };

  return {
    sync, select, pick, chars, board, setTrick(y, r = 1) { trickY = y; trickR = r; }, get slots() { return slots; },
    // stage pixel (x, y) to show at the screen centre + (ox, oy), zoom z, follow speed (0 = jump)
    view(x, y, z, ox, oy, rate) { cam.goal = { x, y, z, ox, oy }; cam.rate = rate; if (!rate) Object.assign(cam.now, cam.goal); },
    home(rate) { cam.goal = { home: true, x: L.W / 2, y: L.H / 2, z: 1, ox: 0, oy: 0 }; cam.rate = rate; if (!rate) Object.assign(cam.now, cam.goal); },
    // repaint the table, the room and the lights for a theme: classic, space or arena
    setTheme(t) {
      if (!THEMES[t] || t === theme) return; theme = t; const T = THEMES[t]; backdrop = paintBackdrops(t);
      scene.background.set(T.bg); embers.material.color.set(T.ember); ring.gc.value.set(...T.glow); ring.cc.value.set(...T.core);
    }, get theme() { return theme; },
    arrange, onResize: resize, rows, get raised() { return raise; },
    raise(n) { const v = L.tall ? Math.min((rows(n) - 1) * hand().w * .52, Math.max(0, L.H - 1900)) : 0; if (v === raise) return false; raise = v; arrange(seats); return true; }, deckAt: () => pixel(deckPos),
    // show another scene in place of the table (the login world); null brings the table back
    async world(w) { alt = w; }, compile: w => renderer.compileAsync(w.scene, w.camera),
    setDeckStyle(style) {
      const s = style === 'quick' ? 'quick' : 'normal'; if (s === deckStyle) return;
      deckStyle = s; backMat = cardMaterial('x', 'back', deckStyle); lid.material = backMat;
      for (const o of cards.values()) o.b.material = backMat;
    },
    card(c, v, style = deckStyle) { const g = new THREE.Group(); g.add(new THREE.Mesh(front, cardMaterial(c, v, style)), new THREE.Mesh(back, cardMaterial('x', 'back', style))); return g; },
    // Compile shaders and upload card textures in tiny <=4ms frame slices so the 1-100% preloader stays 60fps smooth
    async prewarm(progress = () => {}) {
      const gl = renderer.getContext(), par = gl.getExtension('KHR_parallel_shader_compile');
      await nextFrame();
      renderer.compile(scene, camera);
      const progs = renderer.info.programs.map(p => p.program), done = p => !par || gl.getProgramParameter(p, par.COMPLETION_STATUS_KHR);
      const t0 = performance.now();
      for (let n = 0; n < progs.length && performance.now() - t0 < 20000; ) {
        await nextFrame();
        n = progs.filter(done).length;
        progress(progs.length ? n / progs.length * .4 : .4);
      }
      for (const p of [...pictures]) { const t = await p; if (t) { renderer.initTexture(t); await nextFrame(); } } // character art, one upload a frame
      const maps = new Set(); scene.traverse(o => { for (const m of [o.material].flat()) { if (m?.map) maps.add(m.map); if (m?.uniforms?.map?.value?.image) maps.add(m.uniforms.map.value); } });
      for (const t of maps) { renderer.initTexture(t); await nextFrame(); } // whatever is already on the table, one upload a frame
      renderer.setAnimationLoop(loop);
      const list = [['x', 'back']]; for (const c of 'rgyb') for (const v of '123456') list.push([c, v]);
      const all = list.length;
      while (list.length) { // one card face per slice; the rest of the frame stays free for the counter
        const budget = performance.now() + 5;
        do { const [c, v] = list.shift(); renderer.initTexture(cardMaterial(c, v, deckStyle).map); } while (list.length && performance.now() < budget);
        progress(.4 + (1 - list.length / all) * .35);
        await nextFrame();
      }
      let painted = false; backdrop.finally(() => { painted = true; });
      while (!painted) { progress(.75 + .24 * (strips.total ? strips.done / strips.total : 0)); await nextFrame(); }
      progress(1);
    },
    clear() { for (const id of [...cards.keys()]) remove(id); },
    turn(p, d) { turnAngle = slots[p]?.angle ?? turnAngle; dir = d; chars.turn(p); },
    spin() { spinTo -= PI * dir; },
    shake(x) { shake = x; }, look(x, y) { lookTo.set(x, y); }, setSpeed(x) { speed = x; },
    info: () => ({ calls: renderer.info.render.calls, textures: renderer.info.memory.textures, cards: cards.size, anims: anims.size, ratio }),
  };
}
