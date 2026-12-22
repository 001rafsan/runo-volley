// Login and profile page: a live 3D world on the left, a glass card on the right.
// Your character watches you type, looks away from the password and reacts to the result.
import * as THREE from 'three';
import { CAST, CHARS, faceUrl, makePuppet } from './characters.js';
import { rng, SHOWCASE, TOSS } from './cards.js';
import { logout, net, on, send, setFirebaseAuth } from './net.js';
const fb = () => import('./firebase.js');
const fbLogin = async a => (await fb()).fbLogin(a), fbSignup = async a => (await fb()).fbSignup(a), fbSaveProfile = async a => (await fb()).fbSaveProfile(a), fbLogout = async () => (await fb()).fbLogout();

const $ = id => document.getElementById(id), PI = Math.PI, wait = ms => new Promise(r => setTimeout(r, ms));
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const letters = s => [...new Intl.Segmenter('bn', { granularity: 'grapheme' }).segment(s)].map(x => x.segment);

// ---- the world behind the form
function brush() { // sun disc painted with a dry brush
  const k = document.createElement('canvas'); k.width = k.height = 512; const g = k.getContext('2d'), R = rng(12); g.lineCap = 'round'; g.strokeStyle = '#fff'; g.fillStyle = '#fff';
  g.beginPath(); g.arc(256, 256, 196, 0, 7); g.fill();
  for (let i = 0; i < 150; i++) { const r = 186 + R() * 48, a = R() * 7, l = .25 + R() * 1.1; g.globalAlpha = r > 206 ? .35 + R() * .5 : 1; g.lineWidth = .8 + R() * 5; g.beginPath(); g.arc(256 + R() * 6, 256 + R() * 6, r, a, a + l); g.stroke(); }
  return k;
}
function stroke(seed) { // long dry brush stroke
  const k = document.createElement('canvas'); k.width = 1024; k.height = 200; const g = k.getContext('2d'), R = rng(seed); g.strokeStyle = '#fff'; g.lineCap = 'round';
  for (let i = 0; i < 170; i++) { const y = 26 + R() * 148, x = R() * 170, e = 1024 - R() * 260; g.globalAlpha = .35 + R() * .65; g.lineWidth = 1 + R() * 9; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(340, y - 14, 680, y + 14, e, y + R() * 8); g.stroke(); }
  return k;
}
function cloud(seed) {
  const k = document.createElement('canvas'); k.width = 768; k.height = 300; const g = k.getContext('2d'), R = rng(seed);
  for (let i = 0; i < 34; i++) { const u = R(), x = 90 + u * 588, r = 34 + R() * 52, y = 236 - Math.sin(u * PI) * 120 * R() - 20; const q = g.createRadialGradient(x - r * .3, y - r * .4, r * .1, x, y, r); q.addColorStop(0, '#ffffff'); q.addColorStop(.72, '#ffffff'); q.addColorStop(1, '#fff3e6'); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  g.globalCompositeOperation = 'destination-in'; const v = g.createLinearGradient(0, 120, 0, 285); v.addColorStop(0, '#000'); v.addColorStop(.35, '#000'); v.addColorStop(1, '#0000'); g.fillStyle = v; g.fillRect(0, 0, 768, 300); return k;
}
function createWorld(S) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, .1, 60); camera.position.z = 12;
  const col = c => new THREE.Color().setStyle(c, THREE.LinearSRGBColorSpace), tint = { a: { value: col('#ff9a2e') }, b: { value: col('#ee5a10') }, c: { value: col('#ffe3bd') } }, goal = { a: col('#ff9a2e'), b: col('#ee5a10'), c: col('#ffe3bd') }, time = { value: 0 };
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...tint, t: time, o: { value: new THREE.Vector2() }, asp: { value: 1 } }, vertexShader: 'varying vec2 v; void main(){ v=position.xy; gl_Position=vec4(position.xy,1.,1.); }',
    fragmentShader: `varying vec2 v; uniform vec3 a,b,c; uniform float t,asp; uniform vec2 o;
      void main(){ vec2 p=(v-o)*vec2(asp,1.); float r=length(p), g=atan(p.y,p.x);
        float ray=smoothstep(-.12,.12,sin(g*14.+t*.22)); vec3 k=mix(c,vec3(1.),.35*(1.-smoothstep(0.,2.2,r)));
        k=mix(k,mix(c,a,.42),ray*smoothstep(.35,1.3,r)*.55); k=mix(k,a,smoothstep(1.1,3.2,r+v.y*-.35)*.55);
        vec2 h=fract(gl_FragCoord.xy/14.)-.5; k=mix(k,b,(1.-smoothstep(.1,.16,length(h)*(1.6-min(1.,r*.45))))*.16*smoothstep(.9,2.4,r)); gl_FragColor=vec4(k,1.); }` }));
  sky.frustumCulled = false; sky.renderOrder = -50; scene.add(sky);
  const flat = (canvas, u, w, h, z, order, alpha = 1) => { const map = new THREE.CanvasTexture(canvas); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { map: { value: map }, k: u, al: { value: alpha } }, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 v; uniform sampler2D map; uniform vec3 k; uniform float al; void main(){ vec4 c=texture2D(map,v); gl_FragColor=vec4(c.rgb*k,c.a*al); }' })); m.position.z = z; m.renderOrder = order; scene.add(m); return m; };
  const white = { value: new THREE.Vector3(1, 1, 1) }, sun = flat(brush(), tint.a, 6.1, 6.1, -2.4, -30), s1 = flat(stroke(5), tint.b, 11, 1.7, -3, -31, .85), s2 = flat(stroke(9), tint.a, 13, 2.2, -3.4, -32, .8);
  const clouds = [[3, -1.6, 5.6, 2.2, -26], [7, -.4, 4.4, 1.7, -24], [11, 1.5, 5.4, 2.1, 30]].map(([seed, z, w, h, o], i) => { const m = flat(cloud(seed), white, w, h, z, o, i === 2 ? .92 : .8); m.drift = [.1, -.07, .05][i]; return m; });
  const pup = {}; let cat = null, joy = 0;
  const show = id => { if (cat?.id === id) return; const old = cat; cat = pup[id] ??= (() => { const c = makePuppet(id, 8, CAST[id].face < 0 ? id + '-m' : id); /* mirrored to face the form */ scene.add(c.m); return c; })(); for (const c of Object.values(pup)) c.m.visible = c === cat; cat.calm(); cat.born = 0; if (old) cat.act('joy', .8); const t = CAST[id].theme; goal.a.setStyle(t[0], THREE.LinearSRGBColorSpace); goal.b.setStyle(t[1], THREE.LinearSRGBColorSpace); goal.c.setStyle(t[2], THREE.LinearSRGBColorSpace); };
  // a wheel of real cards turns round the character, behind it and in front of it
  const deck = SHOWCASE.map(([c, v]) => { const g = S.card(c, v); scene.add(g); return g; });
  const throws = [], P = { x: 0, y: 0, mx: 0, my: 0 }; let spin = 0, rush = 0, tall = false, cx = 0, cy = 0, size = 1;
  addEventListener('pointermove', e => { P.mx = e.clientX / innerWidth * 2 - 1; P.my = e.clientY / innerHeight * 2 - 1; });
  function update(dt, T) {
    const w = innerWidth, h = innerHeight; camera.aspect = w / h; const H = Math.tan(PI * 16 / 180) * 12, W = H * camera.aspect; tall = w / h < .95; camera.updateProjectionMatrix();
    cx = tall ? 0 : -W * .46; cy = tall ? H * .63 : -H * .04; size = tall ? Math.min(W * 1.02, H * .6) / 3.05 : Math.min(H * 1.75, W * .98) / 6.1;
    P.x += (P.mx - P.x) * dt * 3; P.y += (P.my - P.y) * dt * 3; if (calm) P.x = P.y = 0; camera.position.x = P.x * .55; camera.position.y = -P.y * .3; camera.lookAt(0, 0, 0);
    time.value = calm ? 0 : T; sky.material.uniforms.asp.value = camera.aspect; sky.material.uniforms.o.value.set(cx / W, cy / H);
    const f = 1 - Math.exp(-dt * 4); for (const k in goal) tint[k].value.lerp(goal[k], f);
    sun.position.x = cx; sun.position.y = cy + .25 * size; sun.scale.setScalar(size * (1 + Math.sin(T * .8) * .012 + joy * .1)); sun.rotation.z = T * .05;
    s1.position.set(cx + 2.4 * size, cy - 2.2 * size, -3); s1.rotation.z = .34; s2.position.set(W * .72, H * .72, -3.4); s2.rotation.z = .62 + Math.sin(T * .3) * .02;
    clouds.forEach((c, i) => { const span = W + 4; c.position.x = ((T * c.drift + [.2, .9, .55][i] * span * 2) % (span * 2)) - span; c.position.y = [-H * .62, -H * .8, -H * .98][i] - (tall ? -H * 1.02 : 0) + Math.sin(T * .5 + i) * .05; c.visible = !(tall && i === 2); });
    if (cat) {
      cat.born = Math.min(1, cat.born + dt * 1.7); const [x0, y0, x1, y1] = cat.C.box, [bw, bh] = cat.C.size, k = Math.min(5.1 / (y1 - y0), 5.6 / (x1 - x0)) * size, b = 1 - (1 - cat.born) ** 3, face = 1, flip = face !== cat.C.face ? -1 : 1;
      cat.amp = .012 * size / k * .8; cat.scale(k * (.86 + .14 * b), face); cat.u.fade.value = b; cat.m.position.set(cx - flip * ((x0 + x1) / 2 - bw / 2) * k, cy - 2.75 * size + (y1 - bh / 2) * k - (1 - b) * 1.4 * size - (tall ? 0 : .1), 0); cat.update(dt, T);
    }
    joy = Math.max(0, joy - dt); rush = Math.max(0, rush - dt * 1.4); spin += dt * (calm ? 0 : .34 + rush * 3.4);
    deck.forEach((g, i) => {
      const a = spin + i / deck.length * PI * 2, r = 3.05 * size, z = Math.sin(a) * 2.3 * size; g.position.set(cx + Math.cos(a) * r, cy + .1 * size + Math.sin(a) * -.85 * size + Math.sin(T * 1.2 + i * 2) * .08, z); g.scale.setScalar(.62 * size);
      g.rotation.set(.12 + Math.sin(T * .9 + i) * .16, -a + PI / 2 + Math.sin(T * .7 + i * 1.7) * .4, .16 * Math.sin(i * 2.4)); g.traverse(o => { o.renderOrder = z > 0 ? 10 + z : -10 + z; });
    });
    for (const q of [...throws]) { q.t += dt / .9; const e = q.t; if (e >= 1) { scene.remove(q.g); throws.splice(throws.indexOf(q), 1); continue; } q.g.position.set(q.x0 + (cx - q.x0) * e, q.y0 + (cy + .4 - q.y0) * e + Math.sin(e * PI) * 1.5, 1.6 - e * 1.2); q.g.rotation.set(e * 5, e * 8, q.r + e * 3); q.g.scale.setScalar(.4 * size * (1 - e * .55)); }
  }
  const FACES = TOSS;
  return { scene, camera, update, show, get cat() { return cat; }, rush(x) { rush = Math.max(rush, x); }, cheer() { joy = 1.2; rush = 1.6; cat.act('joy', 2.4); },
    // each key press tosses a card from the form to the character
    toss() { if (calm || throws.length > 7) return; const H = Math.tan(PI * 16 / 180) * 12, W = H * innerWidth / innerHeight, g = S.card(...FACES[Math.floor(Math.random() * FACES.length)]); g.traverse(o => { o.renderOrder = 40; }); scene.add(g); throws.push({ g, t: 0, r: Math.random() * 6, x0: tall ? (Math.random() - .5) * W : W * (.08 + Math.random() * .25), y0: tall ? -H * .1 : (Math.random() - .6) * H * .9 }); } };
}

// ---- pixel cards that turn into the headline, one letter at a time
const PIX = ['kkkkkkk krrrrrk krwwwrk krwrwrk krwwwrk krrrrrk kkkkkkk', '...kk.. ..kyk.. .kyyk.. kyyyykk .kkyyyk ..kyyk. ..kkk..', '.kkkkk. kbbbbbk kbwbbbk kbbwbbk kbbbwbk kbbbbbk .kkkkk.', '...k... ..kyk.. kkkykkk kyyyyyk .kyyyk. kyykyyk kkk.kkk', 'kkkkkkk kggkggk kgggggk kkgwgkk kgggggk kggkggk kkkkkkk'];
const INK = { k: '#1d1512', r: '#d3202f', y: '#f2c512', b: '#1683c8', g: '#23a04a', w: '#ffffff' };
const pixel = s => `<svg viewBox="0 0 7 7" shape-rendering="crispEdges">${s.split(' ').map((r, y) => [...r].map((c, x) => INK[c] ? `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${INK[c]}"/>` : '').join('')).join('')}</svg>`;
let writing = 0;
async function write(h, text) {
  const me = ++writing, all = letters(text); h.setAttribute('aria-label', text); if (calm) { h.textContent = text; return; }
  const icons = PIX.map((p, i) => { const s = document.createElement('i'); s.innerHTML = pixel(p); s.style.animationDelay = i * 60 + 'ms'; return s; }); h.replaceChildren(...icons); await wait(560);
  for (let i = 0; i < all.length; i++) {
    if (me !== writing) return; const s = Object.assign(document.createElement('span'), { textContent: all[i] }); if (all[i] === ' ') s.innerHTML = '&nbsp;';
    const left = icons.filter(x => x.isConnected && !x.classList.contains('eaten')); h.insertBefore(s, left[0] || null);
    if (left.length > Math.ceil(PIX.length * (all.length - 1 - i) / all.length)) { left[0].classList.add('eaten'); setTimeout(() => left[0].remove(), 260); }
    await wait(Math.max(45, 95 - all.length * 2));
  }
}
const typing = new WeakMap();
function typeHint(input, words) { // example text types itself while the field is empty
  clearTimeout(typing.get(input)); if (calm) { input.placeholder = words[0]; return; }
  let w = 0, n = 0, back = false; const step = () => { const t = letters(words[w]); n += back ? -1 : 1; input.placeholder = t.slice(0, n).join('') + (n < t.length ? '|' : ''); let ms = back ? 34 : 85; if (n === t.length) { back = true; ms = 1700; } if (n <= 0) { back = false; w = (w + 1) % words.length; ms = 350; } typing.set(input, setTimeout(step, ms)); }; step();
}

export function createLogin({ S, sound, note, local, onChange, onClose }) {
  const root = $('login'), form = $('lg-form'), title = $('lg-title'), user = $('lg-user'), pass = $('lg-pass'), name = $('lg-name'), go = $('lg-go'), err = $('lg-err');
  let world, mode = 'login', pick = local().char, busy = false, isOpen = false, answer = null;
  const TEXT = { login: ['আবার স্বাগতম', 'লগ ইন করে খেলতে নামো', 'লগ ইন'], signup: ['নতুন খেলোয়াড়', 'একটা চরিত্র বেছে নাও, নাম দাও', 'অ্যাকাউন্ট খুলি'], profile: ['তোমার প্রোফাইল', 'এই নামেই সবাই তোমাকে দেখবে', 'সেভ করি'] };

  function set(m) {
    mode = m; root.dataset.mode = m; err.textContent = ''; write(title, TEXT[m][0]); $('lg-sub').textContent = m === 'profile' && net.me?.user ? `@${net.me.user}` : TEXT[m][1]; go.querySelector('span').textContent = TEXT[m][2]; pass.autocomplete = m === 'signup' ? 'new-password' : 'current-password'; pass.value = '';
    form.classList.remove('swap'); void form.offsetWidth; form.classList.add('swap'); if (m !== 'login') { name.value = m === 'profile' ? net.me?.name || local().name : ''; choose(m === 'profile' && net.me ? net.me.char : pick, true); }
    typeHint(user, ['runo_king', 'rafi_007', 'plus_ten']); typeHint(name, ['রাফি', 'মিতু', 'কার্ড মাস্টার']);
    $('lg-out').hidden = !net.me?.user;
  }
  function choose(c, quiet) { pick = c; world?.show(c); if (!quiet) { sound.special(); world.rush(.6); } root.style.setProperty('--a', CAST[c].theme[0]); root.style.setProperty('--b', CAST[c].theme[1]); [...$('lg-chars').children].forEach(b => b.setAttribute('aria-checked', b.dataset.c === c)); }
  $('lg-chars').append(...CHARS.map(c => { const b = document.createElement('button'); b.type = 'button'; b.dataset.c = c; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', CAST[c].name); b.style.backgroundImage = `url(${faceUrl(c)})`; b.onclick = () => choose(c); return b; }));

  // ---- the character reacts while you type
  const eyes = () => { const c = world?.cat; if (!c) return; const secret = document.activeElement === pass; c.shut = secret ? 1 : 0; c.peek = secret && pass.type === 'text'; };
  for (const i of [user, pass, name]) { i.onfocus = i.onblur = () => setTimeout(eyes); i.oninput = () => { err.textContent = ''; form.classList.remove('bad'); sound.tick(); world.toss(); world.cat.act('toss'); const l = i.closest('label'); l.classList.remove('key'); void l.offsetWidth; l.classList.add('key'); if (i === pass) dots(); }; }
  const dots = () => { const n = Math.min(12, [...pass.value].length), d = $('lg-dots'); while (d.children.length < n) { const e = document.createElement('i'); e.style.setProperty('--c', ['#d3202f', '#1683c8', '#f2c512', '#23a04a'][d.children.length % 4]); d.append(e); } while (d.children.length > n) d.lastChild.remove(); };
  $('lg-eye').onclick = () => { pass.type = pass.type === 'text' ? 'password' : 'text'; $('lg-eye').setAttribute('aria-pressed', pass.type === 'text'); pass.focus(); eyes(); };

  // ---- check: four cards are dealt, scanned and turned over (powered by Firebase Auth + Firestore)
  const box = $('lg-check');
  async function check(runTask) {
    if (busy) return; busy = true; root.classList.add('checking'); box.className = 'deal-in'; $('lg-state').textContent = 'যাচাই হচ্ছে'; world.rush(1.6); world.cat.shut = 0; if (document.activeElement !== document.body) document.activeElement.blur();
    for (let i = 0; i < 4; i++) setTimeout(sound.card, i * 110);
    const timeout = new Promise(r => setTimeout(() => r({ ok: false, text: 'সার্ভার সাড়া দিচ্ছে না। একটু পরে আবার চেষ্টা করো' }), 12000));
    const [r] = await Promise.all([Promise.race([runTask(), timeout]), wait(calm ? 120 : 650)]);
    if (r.ok) {
      box.className = 'flip'; [0, 1, 2, 3].forEach(i => setTimeout(sound.tick, i * 85)); await wait(calm ? 80 : 380); box.className = 'flip done'; $('lg-state').textContent = `স্বাগতম, ${r.name}!`; sound.win(); sound.laugh(1.1); world.cheer(); onChange(r); await wait(calm ? 250 : 850); busy = false; root.classList.remove('checking'); close();
    } else {
      box.className = 'fail'; $('lg-state').textContent = 'মেলেনি'; sound.no(); sound.cry(); world.cat.act('hit'); world.cat.act('cry', 2.2); await wait(calm ? 150 : 550); root.classList.remove('checking'); box.className = ''; busy = false; err.textContent = r.text; form.classList.add('bad'); (r.field === 'user' ? user : r.field === 'pass' ? pass : go).focus(); if (r.field === 'pass') { pass.value = ''; dots(); }
    }
  }
  on('me', m => { if (isOpen && !busy) set(m.user ? 'profile' : mode === 'profile' ? 'login' : mode); });
  form.onsubmit = e => {
    e.preventDefault(); err.textContent = ''; const u = user.value.trim(), p = pass.value;
    if (mode === 'profile') {
      const n = name.value.trim(); if (!n) { err.textContent = 'একটা নাম দাও'; return name.focus(); }
      onChange({ name: n, char: pick });
      return check(async () => {
        const r = await fbSaveProfile({ name: n, char: pick });
        if (r.ok && net.up) send({ t: 'profile', name: r.name, char: r.char });
        return r;
      });
    }
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(u)) { err.textContent = 'ইউজারনেমে ৩ থেকে ২০টি ইংরেজি অক্ষর, সংখ্যা বা _ দাও'; form.classList.add('bad'); return user.focus(); }
    if (p.length < 6) { err.textContent = 'পাসওয়ার্ড অন্তত ৬ অক্ষরের হতে হবে'; form.classList.add('bad'); return pass.focus(); }
    check(async () => {
      const r = mode === 'login'
        ? await fbLogin({ user: u, pass: p })
        : await fbSignup({ user: u, pass: p, name: name.value.trim() || u, char: pick });
      if (r.ok) setFirebaseAuth(r);
      return r;
    });
  };
  $('lg-guest').onclick = () => set('profile'); $('lg-swap').onclick = () => set(mode === 'login' ? 'signup' : 'login'); $('lg-out').onclick = async () => { await fbLogout().catch(() => {}); setFirebaseAuth(null); logout(); note('লগ আউট হয়েছে'); set('login'); }; $('lg-back').onclick = () => close();

  function close() { if (!isOpen || busy) return; isOpen = false; root.classList.remove('on'); [user, name].forEach(i => clearTimeout(typing.get(i))); onClose(); }
  return {
    // built while the page is idle, so opening it does not stutter
    async warm() { if (world) return; world = createWorld(S); world.show(pick); await S.compile(world); },
    get world() { return world; }, get open() { return isOpen; }, close,
    enter() { pick = net.me?.char || local().char; choose(pick, true); isOpen = true; root.classList.add('on'); set(net.me?.user ? 'profile' : 'login'); if (net.lan.length || location.protocol === 'http:') $('lg-tip').hidden = false; },
  };
}
