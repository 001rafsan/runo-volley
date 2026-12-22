// Small pure helpers shared by the page and the paint worker (no DOM, no three.js)
export function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// Tapered ink stroke, thick at r0 and pointed at r1
export function spike(g, cx, cy, a, r0, r1, w) {
  const nx = -Math.sin(a), ny = Math.cos(a), m = (r0 + r1) / 2;
  const p = (r, o) => [cx + Math.cos(a) * r + nx * o, cy + Math.sin(a) * r + ny * o];
  g.beginPath(); g.moveTo(...p(r0, -w)); g.quadraticCurveTo(...p(m, -w * .2), ...p(r1, 0)); g.quadraticCurveTo(...p(m, w * .55), ...p(r0, w)); g.closePath(); g.fill();
}
