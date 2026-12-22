// The seven characters: cut-out art on a fine mesh that a vertex shader bends like a puppet.
// Coordinates are pixels of the character's own picture (x right, y down).
import * as THREE from 'three';

// box: visible part of the picture; face: 1 looks right, -1 looks left; eyes: x, y, half width, half height
export const CAST = {
  monster: { name: 'মন্সটু', size: [740, 640], box: [23, 14, 527, 485], face: 1, neck: [330, 262], head: [310, 150, 185], hand: [415, 325, 115], toss: [46, -26], tail: [62, 330, 120, 11], eyes: [[307, 184, 32, 21], [397, 169, 20, 24]], lid: '#4a93c4', nod: 1, theme: ['#5fb4e6', '#1d5f9c', '#ffd9a0'] },
  gecko: { name: 'গেকো', size: [440, 420], box: [10, 0, 413, 403], face: -1, neck: [205, 235], head: [135, 125, 150], hand: [88, 262, 84], toss: [-24, -4], tail: [205, 355, 62, 0], eyes: [[84, 158, 18, 18], [168, 154, 29, 18]], lid: '#5c9a43', nod: 1.3, theme: ['#9ccf4e', '#3d7a2c', '#fff0b0'] },
  cat: { name: 'ক্যাটি', size: [740, 630], box: [129, 14, 702, 482], face: -1, neck: [470, 235], head: [450, 130, 170], hand: [200, 235, 120], toss: [-52, -26], tail: [675, 290, 170, 13], eyes: [[374, 147, 15, 26], [449, 167, 28, 21]], lid: '#e2673f', nod: 1, theme: ['#ff9a2e', '#ee5a10', '#ffe3bd'] },
  shark: { name: 'শার্কি', size: [774, 854], box: [12, 12, 762, 854], face: -1, neck: [380, 470], head: [370, 230, 340], hand: [150, 470, 170], toss: [-70, -40], tail: [640, 110, 130, 9], eyes: [[394, 198, 44, 54]], lid: '#3b8593', nod: .9, theme: ['#ffc93a', '#1f8ea3', '#fff3c4'] },
  dragon: { name: 'ড্রাগি', size: [764, 737], box: [11, 9, 755, 737], face: 1, neck: [360, 370], head: [370, 190, 280], hand: [680, 420, 150], toss: [70, -40], tail: [70, 590, 180, 13], eyes: [[372, 214, 46, 46], [498, 212, 29, 38]], lid: '#8a55c9', nod: 1, theme: ['#b66bf0', '#5a22a8', '#ffd3f0'] },
  panda: { name: 'পান্ডু', size: [634, 702], box: [16, 12, 622, 702], face: 1, neck: [310, 390], head: [310, 200, 290], hand: [390, 530, 130], toss: [40, -40], tail: [530, 290, 70, 8], eyes: [[291, 238, 38, 24], [446, 238, 33, 22]], lid: '#3d3b3f', nod: .8, theme: ['#ff7b6b', '#b3202f', '#ffe6d8'] },
  bunny: { name: 'বানি', size: [742, 897], box: [12, 12, 730, 897], face: 1, neck: [300, 610], head: [290, 330, 390], hand: [630, 490, 160], toss: [70, -40], tail: [120, 260, 170, 14], eyes: [[279, 387, 50, 62], [411, 377, 39, 56]], lid: '#ea86b6', nod: 1, theme: ['#ff8fc0', '#e04a8e', '#d9fff8'] },
};
export const CHARS = Object.keys(CAST), faceUrl = id => `${import.meta.env.BASE_URL}chars/${id}.webp`;

const vertexShader = `
uniform vec2 size, neck, toss; uniform vec3 head, hand; uniform vec4 tail; uniform float t, nod, amp, throwK, hitK, joyK, cryK, lean, slump, tap;
varying vec2 px;
float near(vec2 p, vec3 c){ return 1. - smoothstep(c.z*.45, c.z, distance(p, c.xy)); }
void main(){
  vec2 p = vec2(uv.x, 1.-uv.y)*size; px = p;
  float up = 1. - p.y/size.y, H = 1. - smoothstep(head.z*.62, head.z*1.05, distance(p, head.xy));
  vec2 o = vec2(0.);
  o.y -= amp*up*(sin(t*1.9)*3.2 + 3.);                                        // breathing
  float a = H*(sin(t*.83)*.028*nod + sin(t*.37+1.)*.02 + hitK*sin(t*46.)*.07 + slump*.16 + joyK*sin(t*11.)*.05 + cryK*(.1 + sin(t*17.)*.02));
  vec2 r = p - neck; o += vec2(r.x*cos(a)-r.y*sin(a), r.x*sin(a)+r.y*cos(a)) - r;
  o.y += amp*H*(lean*3.*sin(t*3.1) + joyK*abs(sin(t*13.))*-9. + slump*16. + cryK*(9. + abs(sin(t*8.5))*7.));
  o += near(p, hand)*(toss*throwK + amp*(vec2(sin(t*1.3)*2., cos(t*1.7)*2.) + vec2(0., -7.)*lean*max(0., sin(t*2.3))));
  float T = near(p, tail.xyz);
  o.x += T*tail.w*sin(t*1.5 + p.y*.012)*(1. + lean + joyK*2.); o.y -= amp*T*tap*max(0., sin(t*9. + p.x*.09))*5.;  // tail, or fingers drumming
  o.y -= amp*joyK*abs(sin(t*9.))*20.*(.35+up);
  o.x += amp*(hitK*sin(t*52.)*5. + cryK*sin(t*30.)*1.6);                      // recoil, sobbing
  p += o; p = (p - vec2(size.x*.5, size.y))*(1.+lean*.045) + vec2(size.x*.5, size.y);
  gl_Position = projectionMatrix*modelViewMatrix*vec4(p.x-.5*size.x, .5*size.y-p.y, 0., 1.);
}`;
const fragmentShader = `
uniform sampler2D map; uniform vec2 size; uniform vec4 eye[2]; uniform vec3 lid; uniform float t, blink, wink, dead, glow, hitK, cryK, fade;
varying vec2 px;
void main(){
  vec4 c = texture2D(map, vec2(px.x/size.x, 1.-px.y/size.y));
  for(int i=0;i<2;i++){                                                          // eyelids slide down
    float k = i==0 ? blink*(1.-wink) : blink;
    vec2 e = (px - eye[i].xy)/eye[i].zw; float in_ = 1.-smoothstep(.88, 1., length(e)), line = k*2.02 - 1.12;
    c.rgb = mix(c.rgb, lid, in_*(1.-smoothstep(line-.04, line+.04, e.y)));
    c.rgb = mix(c.rgb, vec3(.06), in_*step(.03, k)*(1.-smoothstep(.08, .15, abs(e.y-line))));
  }
  c.rgb *= 1. + glow*.13; c.rgb = mix(c.rgb, vec3(1.,.25,.15)*max(max(c.r,c.g),c.b), hitK*.35);
  if (cryK > .01) for(int i=0;i<2;i++) for(int j=0;j<4;j++){                      // tears run down and fly off
    float n = float(i*4+j), f = fract(t*.95 + n*.27), side = mod(n, 2.) < 1. ? -1. : 1., w = max(eye[i].z, 14.)*.36*(1.-f*.35);
    vec2 d = px - eye[i].xy - vec2(side*eye[i].z*(.55 + f*1.5), eye[i].w*(.7 + f*(1.2+f*4.5))); d.y = d.y < 0. ? d.y*.55 : d.y;
    float L = length(d)/w, m = (1.-smoothstep(.86, 1., L))*cryK*step(1., eye[i].z);
    c = mix(c, vec4(mix(vec3(.36,.78,1.), vec3(.05,.2,.42), smoothstep(.62,.76,L)) + .5*(1.-smoothstep(.0,.3,length(d-vec2(-w*.25,w*.1))/w)), 1.), m);
  }
  c.rgb = mix(c.rgb, vec3(dot(c.rgb, vec3(.3,.59,.11)))*.42, dead); c.a *= fade;
  if(c.a < .01) discard; gl_FragColor = c;
}`;

// pictures decode off the main thread (ImageBitmap), already upside down for WebGL
const textures = {}, loader = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none' }); let geo;
export const pictures = [];
function picture(url) {
  const t = new THREE.Texture(); t.flipY = false;
  pictures.push(new Promise(done => loader.load(url, b => { t.image = b; t.needsUpdate = true; done(t); }, undefined, () => done(null))));
  return t;
}
export function makePuppet(id, aniso = 4, art = id) {
  const C = CAST[id], map = textures[art] ??= picture(faceUrl(art)); // drawn as-is: no colour space conversion
  map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter; map.anisotropy = aniso;
  const eyes = [...C.eyes, [-999, -999, .5, .5]].slice(0, 2).map(e => new THREE.Vector4(...e));
  const u = Object.fromEntries(Object.entries({ map, size: new THREE.Vector2(...C.size), neck: new THREE.Vector2(...C.neck), toss: new THREE.Vector2(...C.toss), head: new THREE.Vector3(...C.head), hand: new THREE.Vector3(...C.hand), tail: new THREE.Vector4(...C.tail),
    eye: eyes, lid: new THREE.Color().setStyle(C.lid, THREE.LinearSRGBColorSpace), t: 0, nod: C.nod, amp: 1, throwK: 0, hitK: 0, joyK: 0, cryK: 0, lean: 0, slump: 0, tap: 0, blink: 0, wink: 0, dead: 0, glow: 0, fade: 1 }).map(([k, value]) => [k, { value }]));
  const m = new THREE.Mesh(geo ??= new THREE.PlaneGeometry(1, 1, 40, 40), new THREE.ShaderMaterial({ uniforms: u, vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  m.renderOrder = -4; m.frustumCulled = false;
  const ease = (o, to, k) => { o.value += (to - o.value) * k; }, off = Math.random() * 9;
  const c = { id, m, u, C, amp: 1, lids: 0, tossT: 9, hitT: 9, joyT: 9, joyLen: 1, cryT: 9, cryLen: 1, nextBlink: 1 + Math.random() * 2, turn: false, dead: false, shut: 0, peek: false,
    // s: size of one picture pixel; mirrored when it should look the other way
    scale(s, face) { m.scale.set(s * (face && face !== C.face ? -1 : 1), s, 1); u.amp.value = c.amp; },
    act(what, len = 1) { if (c.dead) return; if (what === 'toss') c.tossT = 0; if (what === 'hit') c.hitT = 0; if (what === 'joy') { c.joyT = 0; c.joyLen = len; c.cryT = 9; } if (what === 'cry') { c.cryT = 0; c.cryLen = len; c.joyT = 9; } },
    calm() { c.dead = false; c.turn = false; c.tossT = c.hitT = c.joyT = c.cryT = 9; },
    update(dt, T) {
      const f = 1 - Math.exp(-dt * 6); c.tossT += dt; c.hitT += dt; c.joyT += dt; c.cryT += dt; if (!c.dead) u.t.value = T + off;
      const k = Math.min(1, c.tossT / .5); u.throwK.value = k < .25 ? -k * 1.2 : k < .5 ? -.3 + (k - .25) * 5.2 : Math.max(0, 1 - (k - .5) * 2); // wind up, throw, return
      u.hitK.value = Math.max(0, 1 - c.hitT / .7);
      ease(u.joyK, c.joyT < c.joyLen ? 1 : 0, f); ease(u.cryK, c.cryT < c.cryLen && !c.dead ? 1 : 0, f); ease(u.lean, c.turn && !c.dead ? 1 : 0, f); ease(u.glow, c.turn && !c.dead ? 1 : 0, f);
      ease(u.dead, c.dead ? 1 : 0, f * .6); ease(u.slump, c.dead ? 1 : 0, f * .5); ease(u.tap, C.tail[3] === 0 && c.turn ? 1 : 0, f); ease(u.wink, c.peek ? 1 : 0, Math.min(1, f * 2));
      c.nextBlink -= dt; if (c.nextBlink < -.2) c.nextBlink = 1.8 + Math.random() * 3.4;
      c.lids += (c.shut - c.lids) * Math.min(1, f * 2);
      u.blink.value = c.dead ? 1 : Math.max(c.lids, u.cryK.value * .52, u.joyK.value * .4, c.nextBlink < 0 ? Math.sin(-c.nextBlink / .2 * Math.PI) : 0);
    } };
  return c;
}

// Everyone at the table, by screen seat (0 is you)
export function createCharacters({ scene, at, camQ, F, aniso }) {
  const all = Object.fromEntries(CHARS.map(id => { const c = makePuppet(id, aniso); c.m.quaternion.copy(camQ); c.m.visible = false; scene.add(c.m); return [id, c]; }));
  let seats = [];
  return {
    // cast: character per seat; slots: { x, y (feet), h, w, face, d } in stage pixels
    seat(cast, slots) {
      for (const id of CHARS) all[id].m.visible = false;
      seats = cast.map((id, i) => {
        const c = all[id], s = slots[i]; if (!c || !s) return null;
        const [x0, y0, x1, y1] = c.C.box, [w, h] = c.C.size, k = Math.min(s.h / (y1 - y0), s.w / (x1 - x0)), flip = s.face !== c.C.face ? -1 : 1;
        c.amp = .7 / k; c.scale(k / F * s.d, s.face); c.m.position.copy(at(s.x - flip * ((x0 + x1) / 2 - w / 2) * k, s.y - (y1 - h / 2) * k, s.d)); c.m.visible = true; return c;
      });
    },
    calm() { seats.forEach(c => c?.calm()); },
    turn(seat) { seats.forEach((c, i) => { if (c) c.turn = i === seat; }); },
    dead(seat, d) { if (seats[seat]) seats[seat].dead = d; },
    hide(seat, h) { if (seats[seat]) seats[seat].m.visible = !h; },
    act(seat, what, len) { seats[seat]?.act(what, len); },
    update(dt, T) { for (const c of seats) if (c?.m.visible) c.update(dt, T); },
  };
}
