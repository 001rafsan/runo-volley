// The volleyball court on the table: two halves, a net across the middle, three players a side and the ball.
// Your side is always the near half. Serves arc over the net, spikes come down, blocks and digs send it back.
import { THREE, PI, V, INK, ink, lights, slab, piece, clock, hop, pulse, boardRoot, inkText, die as makeDie } from './kit3d.js';
import { L } from './scene.js';

export const TEAM = ['#e5233a', '#1f78e0'];
const W = 6.9, D = 4.6, CW = 6, CD = 3.8;
function paint(g, w, h) {
  const k = w / W; g.fillStyle = '#1d7fa6'; g.fillRect(0, 0, w, h);
  const x0 = (W - CW) / 2 * k, y0 = (D - CD) / 2 * k; g.fillStyle = '#f0a55a'; g.fillRect(x0, y0, CW * k, CD * k);
  g.fillStyle = 'rgba(255,255,255,.08)'; for (let i = 0; i < 12; i++) g.fillRect(x0 + i * CW * k / 12, y0, CW * k / 24, CD * k);
  g.strokeStyle = '#fff'; g.lineWidth = 9; g.strokeRect(x0, y0, CW * k, CD * k); g.beginPath(); g.moveTo(x0, h / 2); g.lineTo(x0 + CW * k, h / 2); g.stroke();
  g.lineWidth = 6; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(x0, h / 2 + s * CD * k / 6); g.lineTo(x0 + CW * k, h / 2 + s * CD * k / 6); g.stroke(); }
  g.save(); g.globalAlpha = .2; inkText(g, 'RUNO', w * .3, h * .76, 70, '#fff'); inkText(g, 'VOLLEY', w * .7, h * .24, 60, '#fff'); g.restore();
  g.lineWidth = 10; g.strokeStyle = INK; g.strokeRect(5, 5, w - 10, h - 10);
}
const SPOTS = [V(-1.7, .13, 1.15), V(0, .13, .7), V(1.7, .13, 1.15)]; // near side; the far side mirrors through the net
const side = (t, v) => t === 0 ? v.clone() : V(-v.x, v.y, -v.z);
export function createBoard({ scene, camera }) {
  lights(scene);
  const root = boardRoot(scene, .3), C = clock(); slab(root, W, D, paint, { edge: '#0e3e52' });
  // the net: two posts, a band and a mesh
  const white = new THREE.MeshLambertMaterial({ color: '#fff' });
  for (const x of [-CW / 2 - .15, CW / 2 + .15]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, .9, 12), white), o = new THREE.Mesh(m.geometry, ink); o.scale.set(1.5, 1.02, 1.5); m.position.set(x, .58, 0); o.position.copy(m.position); root.add(o, m); }
  const net = new THREE.Mesh(new THREE.PlaneGeometry(CW + .3, .42, 30, 4), new THREE.MeshBasicMaterial({ color: '#ffffff', wireframe: true, transparent: true, opacity: .7 })); net.position.set(0, .78, 0); root.add(net);
  const band = new THREE.Mesh(new THREE.BoxGeometry(CW + .3, .05, .03), white); band.position.set(0, 1.0, 0); root.add(band);
  const men = [0, 1].map(t => SPOTS.map(s => { const o = piece(TEAM[t], 'pawn', { scale: .75 }); o.position.copy(side(t, s)); root.add(o); return o; }));
  const ball = piece('#fbf4dc', 'ball', { scale: .48 }); root.add(ball);
  const dice = makeDie(root, C, { size: .3 }); dice.mesh.position.set(-3.1, .3, 1.95);
  let state = null, me = 0, on = false;
  const who = (G, p) => men[p % 2][G.n === 4 ? (p < 2 ? 0 : 2) : 1];
  const rest = G => { if (G.phase === 'serve') return side(G.serve, V(-2.4, .5, 2.05)); if (G.phase === 'attack') return side(G.att, V(0, .55, .9)); return side(G.att, V(0, 1.35, .55)); };
  const arc = (to, h, dur) => { const a = ball.position.clone(); return C.tween(dur, e => { ball.position.lerpVectors(a, to, e); ball.position.y += Math.sin(PI * e) * h; }); };
  function place(G) { if (!G.over) ball.position.copy(rest(G)); men.forEach(t => t.forEach(o => { o.userData.ring.visible = false; })); if (!G.over) { const o = who(G, G.turn); o.userData.ring.visible = true; } }
  return {
    root,
    async sync(G, viewer, { instant = false, res } = {}) {
      me = viewer; root.rotation.y = me % 2 ? PI : 0;
      if (!instant && res && state) {
        const t = res.team;
        if (res.t === 'serve') { ball.position.copy(side(t, V(-2.4, .5, 2.05))); await arc(side(t, V(-2.4, 1.3, 2.05)), .2, .25);
          if (res.fault) { await arc(V(-.6, .8, 0), .6, .45); await arc(side(t, V(-.6, .2, .3)), .1, .2); }
          else if (res.ace) { await arc(side(1 - t, V(.6 + Math.random(), .22, 1.3)), 1.4, .6); await C.wait(.2); }
          else await arc(side(1 - t, V(0, .55, .9)), 1.6, .65); }
        else if (res.t === 'attack') await arc(side(t, V(0, 1.35, .55)), .6, .4);
        else if (res.t === 'defend') {
          const down = side(1 - t, V((Math.random() - .5) * 3, .22, 1.2));
          if (res.error) await arc(side(t, V(0, .75, .05)), .1, .3);
          else if (res.kill) await arc(down, .1, .3);
          else if (res.read && res.k === 'block') { await arc(side(1 - t, V(0, 1.1, .15)), 0, .2); await arc(side(1 - t, V(0, .55, .9)), .5, .4); }
          else { await arc(side(1 - t, V(0, .3, 1.1)), .1, .3); await arc(side(1 - t, V(0, .55, .9)), .9, .4); }
          if (res.kill || res.error) await C.wait(.3);
        }
      }
      state = G; place(G);
    },
    hilite(G, viewer, v) { me = viewer; on = v; },
    async roll(v, ms) { await dice.roll(v, ms); },
    show(v) { dice.show(v); },
    update(dt, T) { root.scale.setScalar(L.tall ? .86 : 1); root.position.z = L.tall ? -.45 : .3; C.update(dt); pulse(men.flat(), T); },
    clear() { on = false; },
  };
}
