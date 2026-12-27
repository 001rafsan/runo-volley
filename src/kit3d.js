// Shared 3D pieces for every RUNO board game: the painted board slab, comic-outlined pieces, a die, labels and tweens.
import * as THREE from 'three';
import { dieFace, toTexture } from './cards.js';

export { THREE };
export const PI = Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z), INK = '#17161a';
// the dark outline of the comic look stays off: real light and shadow draw the edges now
export const ink = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide, visible: false });
// every lit piece is lacquered: it mirrors a soft lamp above, a cool window and the dark room below
{ const F = THREE.ShaderLib.lambert; F.fragmentShader = F.fragmentShader.replace('#include <opaque_fragment>', `{ vec3 v_=normalize(vViewPosition), n_=normalize(normal), r_=inverseTransformDirection(reflect(-v_,n_),viewMatrix); float f_=.045+.955*pow(1.-max(dot(n_,v_),0.),5.);
  float lamp=smoothstep(.80,.985,dot(r_,normalize(vec3(-.42,.82,.40)))), win=smoothstep(.86,.96,dot(r_,normalize(vec3(.80,.42,-.42)))); vec3 e_=mix(vec3(.05,.045,.05),vec3(.34,.37,.43),smoothstep(-.2,.95,r_.y))+lamp*vec3(4.2,3.9,3.4)+win*vec3(1.1,1.3,1.7);
  #ifdef USE_MAP
    e_=mix(vec3(.05),vec3(.50,.53,.60),smoothstep(-.2,.95,r_.y))+smoothstep(.55,1.,dot(r_,normalize(vec3(-.42,.82,.40))))*vec3(1.6,1.5,1.35);
  #endif
  outgoingLight=outgoingLight*(1.-f_)+e_*f_; }
#include <opaque_fragment>`); }
export const canvas = (w, h = w) => { const k = Object.assign(document.createElement('canvas'), { width: w, height: h }); return [k, k.getContext('2d')]; };

export function lights(scene) {
  scene.add(new THREE.HemisphereLight('#f4f6ff', '#4a4048', 1.75));
  const sun = new THREE.DirectionalLight('#fff3e2', 2.75); sun.position.set(-4.6, 9, 4.4); scene.add(sun);
  sun.castShadow = true; const c = sun.shadow.camera; c.left = c.bottom = -6; c.right = c.top = 6; c.near = 2; c.far = 22; sun.shadow.mapSize.setScalar(matchMedia('(pointer: coarse)').matches ? 1024 : 2048); sun.shadow.radius = 5; sun.shadow.bias = -.0006; sun.shadow.normalBias = .012; sun.shadow.intensity = .72;
}

// the soft shade a board throws on the table: close and dark at its edge, wide and faint further out
const softShade = (w, d) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { h: { value: new THREE.Vector2(w / 2, d / 2) } }, vertexShader: 'varying vec2 p; void main(){ p=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 p; uniform vec2 h; void main(){ vec2 q=abs(p)-h; float d=length(max(q,0.))+min(max(q.x,q.y),0.); float a=.58*exp(-max(d,0.)*5.)+.30*smoothstep(1.35,0.,d); gl_FragColor=vec4(0.,0.,0.,a*smoothstep(1.45,1.1,d)); }' });
// A board lying on the felt: w x d world units, painted by paint(g, W, H) on a canvas of px pixels across.
export function slab(root, w, d, paint, { px = 1536, edge = '#2a1a12', y = .13, rim = .34 } = {}) {
  const H = Math.round(px * d / w), [k, g] = canvas(px, H); paint(g, px, H);
  const tex = toTexture(k); tex.anisotropy = 8;
  const top = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshLambertMaterial({ map: tex })); top.rotation.x = -PI / 2; top.position.y = y + .003; root.add(top);
  const base = new THREE.Mesh(new THREE.BoxGeometry(w + rim, y, d + rim), new THREE.MeshLambertMaterial({ color: edge })); base.position.y = y / 2; root.add(base);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(w + rim + 3, d + rim + 3), softShade(w + rim, d + rim)); shadow.rotation.x = -PI / 2; shadow.position.set(.14, .005, .10); root.add(shadow);
  // u, v in 0..1 across the painted board -> a point on its surface
  const at = (u, v, h = 0) => V((u - .5) * w, y + h, (v - .5) * d);
  const repaint = f => { f(g, px, H); tex.needsUpdate = true; };
  return { top, base, at, w, d, y, px, H, g, repaint, tex };
}

// a piece with a hard ink outline; shape: pawn, disc, ball, cube, cone, cyl, star
const GEO = {};
function geos(shape) {
  if (GEO[shape]) return GEO[shape];
  let list;
  if (shape === 'pawn') {
    const p = [[0, 0], [.2, 0], [.21, .03], [.17, .07], [.1, .12], [.075, .26], [.11, .3], [.07, .33], [0, .34]].map(([x, y]) => new THREE.Vector2(x, y));
    const head = new THREE.SphereGeometry(.1, 24, 16); head.translate(0, .4, 0); list = [new THREE.LatheGeometry(p, 28), head];
  } else if (shape === 'disc') { const c = new THREE.CylinderGeometry(.2, .2, .08, 32); c.translate(0, .04, 0); list = [c]; }
  else if (shape === 'ball') { const s = new THREE.SphereGeometry(.16, 28, 18); s.translate(0, .16, 0); list = [s]; }
  else if (shape === 'cube') { const b = new THREE.BoxGeometry(.3, .3, .3); b.translate(0, .15, 0); list = [b]; }
  else if (shape === 'cone') { const c = new THREE.ConeGeometry(.16, .42, 24); c.translate(0, .21, 0); list = [c]; }
  else if (shape === 'cyl') { const c = new THREE.CylinderGeometry(.13, .15, .36, 24); c.translate(0, .18, 0); list = [c]; }
  else if (shape === 'house') { const b = new THREE.BoxGeometry(.2, .14, .2); b.translate(0, .07, 0); const r = new THREE.ConeGeometry(.17, .13, 4); r.rotateY(PI / 4); r.translate(0, .2, 0); list = [b, r]; }
  else if (shape === 'star') { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? .08 : .2, a = i / 10 * PI * 2 + PI / 2; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } const e = new THREE.ExtrudeGeometry(s, { depth: .07, bevelEnabled: false }); e.rotateX(-PI / 2); list = [e]; }
  return (GEO[shape] = list);
}
const ringGeo = new THREE.RingGeometry(.2, .27, 32); ringGeo.rotateX(-PI / 2);
export function piece(color, shape = 'pawn', { scale = 1, map = null, emissive } = {}) {
  const g = new THREE.Group(), m = new THREE.MeshLambertMaterial({ color, map });
  if (emissive) m.emissive = new THREE.Color(emissive);
  for (const geo of geos(shape)) { const a = new THREE.Mesh(geo, m), o = new THREE.Mesh(geo, ink); o.scale.setScalar(1.09); o.position.y = -.006; g.add(o, a); }
  const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#fff36a', transparent: true, opacity: .95, depthWrite: false })); ring.position.y = .01; ring.visible = false; g.add(ring);
  g.scale.setScalar(scale); g.userData = { m, ring }; return g;
}
export const recolor = (g, c) => g.userData.m.color.set(c);

// a flat sign standing up or lying down with text or a drawing on it
export function sign(draw, { w = .6, h = .3, px = 256, flat = false } = {}) {
  const [k, g] = canvas(px, Math.round(px * h / w)); draw(g, k.width, k.height);
  const tex = toTexture(k), m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  if (flat) m.rotation.x = -PI / 2;
  m.userData.redraw = f => { g.clearRect(0, 0, k.width, k.height); f(g, k.width, k.height); tex.needsUpdate = true; };
  return m;
}
// text in the RUNO style: white with a thick ink line
export function inkText(g, t, x, y, size, fill = '#fff', font = '"Lilita One",Impact,sans-serif') {
  g.font = `400 ${size}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.lineWidth = size * .22; g.strokeStyle = INK; g.strokeText(t, x, y); g.fillStyle = fill; g.fillText(t, x, y);
}
export function star(g, x, y, r, fill, line = INK) {
  g.save(); g.translate(x, y); g.beginPath(); for (let j = 0; j < 10; j++) { const q = j % 2 ? r * .45 : r, a = j / 10 * PI * 2 - PI / 2; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.closePath();
  g.fillStyle = fill; g.fill(); g.lineWidth = r * .14; g.strokeStyle = line; g.stroke(); g.restore();
}
export const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };

// The tween clock every board runs from its update()
export function clock() {
  const jobs = new Set(); let now = 0;
  const ease = k => k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
  return {
    tween: (dur, f) => new Promise(done => { if (dur <= 0) { f(1); return done(); } jobs.add({ t0: now, dur, f, done }); }),
    wait: s => new Promise(done => jobs.add({ t0: now, dur: s, f() {}, done })),
    update(dt) { now += dt; for (const j of [...jobs]) { const k = Math.min(1, (now - j.t0) / j.dur); j.f(ease(k)); if (k === 1) { jobs.delete(j); j.done(); } } },
    get now() { return now; },
  };
}
// hop an object from where it is to point b
export function hop(C, o, b, { h = .32, dur = .2 } = {}) {
  const a = o.position.clone(); return C.tween(dur, e => { o.position.lerpVectors(a, b, e); o.position.y += Math.sin(PI * e) * h; });
}

// A die that tumbles on the board
const UP = { 1: [0, 0, 0], 6: [PI, 0, 0], 3: [0, 0, PI / 2], 4: [0, 0, -PI / 2], 2: [-PI / 2, 0, 0], 5: [PI / 2, 0, 0] };
export function die(root, C, { size = .42, color = '#fffdf6', pip } = {}) {
  const faces = [3, 4, 1, 6, 2, 5];
  const m = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), faces.map(v => new THREE.MeshLambertMaterial({ map: toTexture(dieFace(v, 192, color, pip)) })));
  m.add(new THREE.Mesh(new THREE.BoxGeometry(size * 1.07, size * 1.07, size * 1.07), ink)); m.rotation.order = 'YXZ'; root.add(m);
  const base = m.position;
  return {
    mesh: m,
    async roll(v, ms = 750) {
      const [x, , z] = UP[v] || UP[6], ry = Math.random() * PI * 2, s = [x + PI * 2 * (2 + Math.floor(Math.random() * 2)), ry + PI * 2, z + PI * 2 * (1 + Math.floor(Math.random() * 2))], y0 = base.y;
      await C.tween(ms / 1000, e => { m.rotation.set(s[0] + (x - s[0]) * e, s[1] + (ry - s[1]) * e, s[2] + (z - s[2]) * e); m.position.y = y0 + Math.abs(Math.sin(e * PI * 2.5)) * (1 - e) * 1.1; });
      m.position.y = y0;
    },
    show(v) { const [x, y, z] = UP[v || 6]; m.rotation.set(x, y, z); },
  };
}

// screen point -> a point on the plane y = h in root's space (or null)
export function ground(camera, root, cx, cy, h = .13) {
  const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1), camera);
  const inv = root.matrixWorld.clone().invert(), o = r.ray.origin.clone().applyMatrix4(inv), d = r.ray.direction.clone().transformDirection(inv);
  if (Math.abs(d.y) < 1e-6) return null; const t = (h - o.y) / d.y; return t < 0 ? null : o.add(d.multiplyScalar(t));
}
// the object of list under a screen point, with a finger-sized fallback for glowing ones
export function hit(camera, list, cx, cy, near = 44) {
  const r = new THREE.Raycaster(), p = new THREE.Vector2(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1); r.setFromCamera(p, camera);
  let best = -1, d = Infinity; list.forEach((o, i) => { if (!o?.visible) return; const x = r.intersectObject(o, true)[0]; if (x && x.distance < d) { d = x.distance; best = i; } });
  if (best < 0) list.forEach((o, i) => { if (!o?.visible || !o.userData.ring?.visible) return; const w = o.getWorldPosition(V(0, 0, 0)).project(camera), dd = Math.hypot((w.x - p.x) * innerWidth / 2, (w.y - p.y) * innerHeight / 2); if (dd < near && dd < d) { d = dd; best = i; } });
  return best;
}
export const toScreen = (camera, o) => { const w = (o.isVector3 ? o.clone() : o.getWorldPosition(V(0, 0, 0))).project(camera); return [(w.x + 1) / 2 * innerWidth, (1 - w.y) / 2 * innerHeight]; };
// glowing rings pulse
export function pulse(list, T) { const s = 1 + Math.sin(T * 6) * .12; for (const o of list) { const r = o?.userData?.ring; if (r?.visible) r.scale.set(s, 1, s); } }
// board root on the felt, slightly toward you
export function boardRoot(scene, z = .35) { const root = new THREE.Group(); root.position.set(0, .02, z); scene.add(root); return root; }
