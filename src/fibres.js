// Glowing gold light fibres (WebGL2): a fan that grows from the right edge, flows all the time, ends in a ragged
// wall of beads, with drifting bokeh and a two-level bloom. collapse() pulls it into one bright beam (login done).
const HI = [0xf7, 0xe6, 0xc4], GOLD = [0xe7, 0xbd, 0x64], DEEP = [0xa5, 0x6e, 0x36], STAGE = [0x0e, 0x09, 0x04];
const lin = c => c.map(v => (v / 255) ** 2), vec = c => `vec3(${lin(c).map(v => v.toFixed(4)).join(',')})`;
const SEG = 64, N = 300, BEADS = 300, BOKEH = 30;

// centre-line of strand (seeds a, b) at u in 0..1: arc-length integration of a bending, waving, drooping heading
const PATH = `
uniform float uT, uGrow, uSpread, uLen, uWave, uCurl, uDroop, uAspect; uniform vec2 uOrigin;
const float PI = 3.14159265;
vec2 path(float u, vec4 a, vec4 b, out float depth) {
  float layer = floor(a.x * 7.) / 6.; float ang = mix(a.x, layer, step(.45, b.w)) - .5;
  ang = sign(ang) * pow(abs(ang) * 2., .8) * .5;                       // more strands at the outer bands
  float th0 = ang * uSpread, L = uLen * (.55 + .45 * a.z), s0 = .18 + .3 * a.y;
  float freq = 1.6 + 2. * b.x, amp = (.06 + .14 * b.y) * uWave, ph = a.w * 6.283, spd = .5 + b.z;
  float len = u * L * uGrow, ds = len / 20.; vec2 p = uOrigin;
  for (int i = 0; i < 20; i++) {
    float s = (float(i) + .5) * ds, q = s / L;
    float bend = mix(1. - exp(-s / s0), 1. - exp(-(s / s0) * (s / s0)), a.y);
    float th = th0 * bend + amp * sin(s * freq * 3. + ph - uT * spd * 1.4) * smoothstep(0., .35, q)
             + a.w * (1. - b.z) * th0 * uCurl * q - uDroop * q * q * (.3 + b.x);
    th = max(th, -1.62);
    p += ds * vec2(-cos(th), sin(th));
  }
  depth = b.z; return p;
}`;
const VS_FIBRE = `#version 300 es
precision highp float;
layout(location=0) in vec4 aA; layout(location=1) in vec4 aB;
uniform float uWidth, uPx, uFill, uWall; ${PATH}
out float vX, vU, vB, vWall;
void main() {
  int seg = gl_VertexID / 2; float side = float(gl_VertexID % 2) * 2. - 1.;
  float u = float(seg) / ${SEG}.; float d;
  float e = u < .99 ? .015 : -.015; vec2 p = path(u, aA, aB, d), p1 = path(u + e, aA, aB, d);
  vec2 t = sign(e) * normalize((p1 - p) * vec2(1. / uAspect, 1.) + 1e-6), n = vec2(-t.y, t.x);
  float near = step(.965, aB.w);                                        // a few strands pass the lens, wide and soft
  float w = uWidth * (.55 + .9 * aB.y) * (1. + near * 9.);
  vec2 clip = vec2(p.x / uAspect, p.y) + n * side * w * uPx;
  gl_Position = vec4(clip, 0., 1.);
  float shown = step(aA.y * .7 + aB.x * .3, uFill);
  vX = side; vU = u; vB = (.7 + .9 * aA.z) * shown / (1. + near * 7.);
  float edge = uWall + (aB.x - .5) * .035;                              // the ragged wall: every strand ends a little differently
  vWall = mix(.3, 1., smoothstep(edge - .02, edge + .02, p.x));
}`;
const FS_FIBRE = `#version 300 es
precision highp float;
in float vX, vU, vB, vWall; out vec4 o;
void main() {
  float x = vX, body = exp(-x * x * 2.4) * .55 + exp(-x * x * 14.) * .9;
  vec3 c = mix(${vec(HI)}, ${vec(GOLD)}, smoothstep(0., .35, vU)); c = mix(c, ${vec(DEEP)}, smoothstep(.45, 1., vU));
  float tip = smoothstep(1., .94, vU);
  o = vec4(c * body * vB * vWall * tip * .55, 1.);
}`;
const VS_BEAD = `#version 300 es
precision highp float;
layout(location=0) in vec4 aA; layout(location=1) in vec4 aB;
uniform float uPx, uWall, uBead, uH; ${PATH}
out float vA;
void main() {
  float d, hit = -1.; vec2 p = vec2(9.), q = path(0., aA, aB, d);
  float edge = uWall + (aB.x - .5) * .035 - .008;
  for (int i = 1; i <= 28; i++) { vec2 r = path(float(i) / 28., aA, aB, d); if (hit < 0. && r.x <= edge && q.x > edge) { hit = 1.; p = mix(q, r, (q.x - edge) / max(1e-4, q.x - r.x)); } q = r; }
  bool wall = aA.w < .62;
  if (!wall) { p = path(.15 + .5 * aB.y, aA, aB, d); hit = 1.; }
  float r = aB.z, big = step(.93, aA.y);
  float size = min(13., 3. + r * r * 10.) * (1. + big * 6.) * uH / 900.;
  gl_PointSize = min(size, 110. * uH / 900.);
  gl_Position = hit > 0. ? vec4(p.x / uAspect + (aB.w - .5) * .006, p.y, 0., 1.) : vec4(9., 9., 9., 1.);
  float tw = wall ? 1. : .5 + .5 * sin(uT * (1. + aB.y * 3.) + aA.z * 40.);
  vA = uBead * (.7 + 1.2 * aA.x) * tw * (big > 0. ? .16 : 1.);
}`;
const FS_BEAD = `#version 300 es
precision highp float;
in float vA; out vec4 o;
void main() { vec2 d = gl_PointCoord - .5; float r = dot(d, d) * 4.; o = vec4(mix(${vec(HI)}, ${vec(GOLD)}, r) * exp(-r * 4.) * vA, 1.); }`;
const VS_BOKEH = `#version 300 es
precision highp float;
layout(location=0) in vec4 aA; uniform float uT, uAspect, uH, uBokeh; out float vA;
void main() {
  float x = mod(aA.x * 2.4 - uT * (.01 + .02 * aA.w) + 1.2, 2.4) - 1.2, y = aA.y * 2. - 1. + sin(uT * .4 + aA.z * 9.) * .04;
  gl_Position = vec4(x, y, 0., 1.); gl_PointSize = (10. + aA.z * aA.z * 150.) * uH / 900.; vA = .42 * uBokeh * (.3 + .7 * aA.w);
}`;
const FS_BOKEH = `#version 300 es
precision highp float;
in float vA; out vec4 o;
void main() { vec2 d = gl_PointCoord - .5; float r = length(d) * 2.; o = vec4(${vec(GOLD)} * smoothstep(1., .75, r) * (.6 + .4 * r) * vA * .35, 1.); }`;
const VS_QUAD = `#version 300 es
out vec2 v; void main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; v = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;
const FS_BLUR = `#version 300 es
precision highp float;
in vec2 v; uniform sampler2D uTex; uniform vec2 uDir; out vec4 o;
void main() { const float w[5] = float[](.227, .1945, .1216, .054, .0162); vec3 c = texture(uTex, v).rgb * w[0];
  for (int i = 1; i < 5; i++) { c += texture(uTex, v + uDir * float(i)).rgb * w[i]; c += texture(uTex, v - uDir * float(i)).rgb * w[i]; } o = vec4(c, 1.); }`;
const FS_COMP = `#version 300 es
precision highp float;
in vec2 v; uniform sampler2D uA, uB, uC; uniform float uFade; out vec4 o;
void main() { vec3 c = texture(uA, v).rgb + texture(uB, v).rgb * .26 + texture(uC, v).rgb * .34;
  vec3 m = 1. - exp(-c * .95); vec3 s = ${vec(STAGE)}; vec3 lin = s + (1. - s) * m * uFade; o = vec4(sqrt(lin), 1.); }`;

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const track = (keys, t) => { if (t <= keys[0][0]) return keys[0][1]; for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) { const [a, va] = keys[i - 1], [b, vb] = keys[i], u = (t - a) / (b - a), e = u * u * (3 - 2 * u); return va + (vb - va) * e; } return keys.at(-1)[1]; };

export function createFibres(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, premultipliedAlpha: false });
  if (!gl) return null;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, half = gl.getExtension('EXT_color_buffer_float');
  const prog = (vs, fs) => { const p = gl.createProgram(); for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}; return { p, u: n => u[n] ??= gl.getUniformLocation(p, n) }; };
  const P = { fibre: prog(VS_FIBRE, FS_FIBRE), bead: prog(VS_BEAD, FS_BEAD), bokeh: prog(VS_BOKEH, FS_BOKEH), blur: prog(VS_QUAD, FS_BLUR), comp: prog(VS_QUAD, FS_COMP) };
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const seeds = n => { const d = new Float32Array(n * 8); for (let i = 0; i < d.length; i++) d[i] = rnd(); return d; };
  const vao = (data, n2 = true) => { const v = gl.createVertexArray(); gl.bindVertexArray(v); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const stride = n2 ? 32 : 16; gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, stride, 0); gl.vertexAttribDivisor(0, 1);
    if (n2) { gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, stride, 16); gl.vertexAttribDivisor(1, 1); } return v; };
  const strands = seeds(N), V = { fibre: vao(strands), bead: vao(seeds(BEADS)), bokeh: vao(new Float32Array(Array.from({ length: BOKEH * 4 }, rnd)), false), quad: gl.createVertexArray() };
  // beads ride on the same strands: copy strand seeds so each bead sits on a real fibre
  { const b = new Float32Array(BEADS * 8); for (let i = 0; i < BEADS; i++) { b.set(strands.subarray((i % N) * 8, (i % N) * 8 + 8), i * 8); b[i * 8 + 3] = rnd(); b[i * 8] = rnd(); b[i * 8 + 1] = rnd(); b[i * 8 + 6] = rnd(); b[i * 8 + 7] = rnd(); }
    gl.bindVertexArray(V.bead); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, b, gl.STATIC_DRAW); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16); }
  // render targets: full size, then 1/4 and 1/8 for the bloom
  const target = (w, h) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, half ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, half ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h }; };
  let W = 0, H = 0, T = {}, dpr = Math.min(1.6, devicePixelRatio || 1), last = 0, slow = 0, frames = 0;
  function size() {
    const r = canvas.getBoundingClientRect(), d = dpr, w = Math.max(2, Math.round(r.width * d)), h = Math.max(2, Math.round(r.height * d));
    if (w === W && h === H) return; W = canvas.width = w; H = canvas.height = h;
    for (const k of Object.values(T)) { gl.deleteTexture(k.t); gl.deleteFramebuffer(k.f); }
    const q = (n) => [Math.max(1, W >> n), Math.max(1, H >> n)];
    T = { a: target(W, H), b1: target(...q(2)), b2: target(...q(2)), c1: target(...q(3)), c2: target(...q(3)) };
  }
  const st = { t0: performance.now(), out: 0, outAt: 0, mx: 0, my: 0, run: true };
  const set = (p, o) => { gl.useProgram(p.p); for (const [k, v] of Object.entries(o)) Array.isArray(v) ? gl.uniform2f(p.u(k), ...v) : gl.uniform1f(p.u(k), v); };
  function blur(src, a, b) { gl.useProgram(P.blur.p); gl.bindVertexArray(V.quad); gl.uniform1i(P.blur.u('uTex'), 0);
    for (let i = 0; i < 2; i++) { gl.bindFramebuffer(gl.FRAMEBUFFER, a.f); gl.viewport(0, 0, a.w, a.h); gl.bindTexture(gl.TEXTURE_2D, i ? b.t : src.t); gl.uniform2f(P.blur.u('uDir'), 1.5 / a.w, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.bindTexture(gl.TEXTURE_2D, a.t); gl.uniform2f(P.blur.u('uDir'), 0, 1.5 / a.h); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } }
  function frame(now) {
    if (!st.run) return; requestAnimationFrame(frame); if (document.hidden) return;
    if (last) { slow += now - last > 24 ? 1 : 0; if (++frames === 60) { if (slow > 20 && dpr > .75) dpr = Math.max(.75, dpr * .75); slow = frames = 0; } } last = now; size();
    const t = calm ? 3 : (now - st.t0) / 1000, tall = W / H < 1, out = st.out ? smooth(0, 1.4, (now - st.outAt) / 1000) : 0;
    const grow = track([[.2, 0], [.4, .26], [.6, .43], [1, .72], [1.5, .9], [2.1, 1]], t), fill = .3 + .7 * smooth(.3, 2, t);
    const settle = smooth(1.9, 3, t), aspect = W / H;
    const U = { uT: t, uGrow: grow, uFill: fill, uSpread: (tall ? 1.75 : 2.05) * (1 - out * .92), uLen: aspect * 2.1 * (tall ? 1.5 : 1) * (1 + out * .3), uWave: .55 + .45 * Math.sin(t * .3) * .3, uCurl: .25, uDroop: .35 * (1 - out),
      uAspect: aspect, uOrigin: [aspect * (1 + st.mx * .02), (tall ? .28 : .1) - st.my * .03 + out * .1], uWall: tall ? -aspect * .2 : -aspect * (.06 + out * .9) - (1 - settle) * aspect * 2, uPx: 2 / H * dpr, uH: H };
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.a.f); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    set(P.bokeh, { uT: t, uAspect: aspect, uH: H, uBokeh: smooth(.9, 1.8, t) * (1 - out) }); gl.bindVertexArray(V.bokeh); gl.drawArraysInstanced(gl.POINTS, 0, 1, BOKEH);
    set(P.fibre, { ...U, uWidth: 1.6 * (1 + out * .6) }); gl.bindVertexArray(V.fibre); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (SEG + 1) * 2, N);
    set(P.bead, { ...U, uBead: settle * (1 - out) }); gl.bindVertexArray(V.bead); gl.drawArraysInstanced(gl.POINTS, 0, 1, BEADS);
    gl.disable(gl.BLEND); blur(T.a, T.b1, T.b2); blur(T.b2, T.c1, T.c2);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.useProgram(P.comp.p); gl.bindVertexArray(V.quad);
    [T.a, T.b2, T.c2].forEach((x, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x.t); gl.uniform1i(P.comp.u(['uA', 'uB', 'uC'][i]), i); });
    gl.uniform1f(P.comp.u('uFade'), 1 - smooth(.7, 1.4, (now - st.outAt) / 1000) * (st.out ? 1 : 0)); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.activeTexture(gl.TEXTURE0);
  }
  addEventListener('pointermove', e => { st.mx = e.clientX / innerWidth - .5; st.my = e.clientY / innerHeight - .5; }, { passive: true });
  requestAnimationFrame(frame);
  return { collapse() { st.out = 1; st.outAt = performance.now(); }, stop() { st.run = false; }, get time() { return (performance.now() - st.t0) / 1000; } };
}
