// RUNO Volleyball: a rally game of hidden calls and dice. Pure rules: no screen, no network.
// Serve (safe float or risky jump serve), then the rally: the attacking side picks spike, tip or line in secret,
// the defending side guesses with block, cover or dig. Read right, and the attack only scores on a 6; read wrong, and it
// scores on a good roll. A stopped attack turns the ball over. 2 players, or 4 in two teams (0 and 2 against 1 and 3).
export function seeded(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const SERVES = { float: { name: 'ফ্লোট সার্ভ', fault: 1, ace: 6 }, jump: { name: 'জাম্প সার্ভ', fault: 2, ace: 5 } };
export const ATTACKS = { spike: { name: 'স্পাইক', win: 3, err: 1, beat: 'block' }, line: { name: 'লাইন শট', win: 3, err: 1, beat: 'dig' }, tip: { name: 'টিপ', win: 4, err: 0, beat: 'cover' } };
export const DEFENDS = { block: { name: 'ব্লক' }, dig: { name: 'ডিগ' }, cover: { name: 'কভার' } };
export const RULES = { classic: { to: 11, sets: 2, cap: 15 }, quick: { to: 9, sets: 1, cap: 13 } };

export class Game {
  constructor({ n = 2, rnd = Math.random, rules = 'classic' } = {}) {
    n = n === 4 ? 4 : 2; const R = RULES[rules] || RULES.classic;
    Object.assign(this, { n, rnd, rules, to: R.to, need: R.sets, cap: R.cap, round: 1, over: false, winner: -1, winners: [], gained: 0, prize: 0,
      score: [0, 0], sets: [0, 0], setNo: 1, serve: Math.floor(rnd() * 2), phase: 'serve', att: -1, pending: null, touch: [0, 0], rally: 0, die: 0, last: null, log: [], aces: [0, 0], kills: [0, 0] });
    this.turn = this.member(this.serve);
  }
  members(t) { return [...Array(this.n).keys()].filter(p => p % 2 === t); }
  member(t) { const m = this.members(t); return m[this.touch[t]++ % m.length]; }
  moves() {
    if (this.over) return [];
    if (this.phase === 'serve') return Object.keys(SERVES).map(k => ({ t: 'serve', k }));
    if (this.phase === 'attack') return Object.keys(ATTACKS).map(k => ({ t: 'attack', k }));
    return Object.keys(DEFENDS).map(k => ({ t: 'defend', k }));
  }
  act(p, a) {
    if (this.over || p !== this.turn || !a) return false;
    if (a.t === 'serve' && this.phase === 'serve' && SERVES[a.k]) {
      const s = SERVES[a.k], d = 1 + Math.floor(this.rnd() * 6), t = this.serve, res = { t: 'serve', k: a.k, die: d, team: t }; this.die = d;
      if (d <= s.fault) { res.fault = true; this.last = { p, ...res }; this.point(1 - t, res); return res; }
      if (d >= s.ace) { res.ace = true; this.aces[t]++; this.last = { p, ...res }; this.point(t, res); return res; }
      this.att = 1 - t; this.phase = 'attack'; this.rally = 0; this.turn = this.member(this.att); res.inPlay = true; this.last = { p, ...res }; return res;
    }
    if (a.t === 'attack' && this.phase === 'attack' && ATTACKS[a.k]) { this.pending = { k: a.k, p }; this.phase = 'defend'; this.turn = this.member(1 - this.att); const res = { t: 'attack', k: a.k, team: this.att }; this.last = { p, t: 'attack', team: this.att }; return res; }
    if (a.t === 'defend' && this.phase === 'defend' && DEFENDS[a.k]) {
      const A = ATTACKS[this.pending.k], read = A.beat === a.k, d = 1 + Math.floor(this.rnd() * 6), t = this.att; this.die = d;
      const res = { t: 'defend', k: a.k, att: this.pending.k, by: this.pending.p, read, die: d, team: t }; this.pending = null; this.rally++;
      if (!read && d <= A.err) { res.error = true; this.last = { p, ...res }; this.point(1 - t, res); return res; }
      if (read ? d === 6 : d >= A.win) { res.kill = true; this.kills[t]++; this.last = { p, ...res }; this.point(t, res); return res; }
      res.saved = true; this.att = 1 - t; this.phase = 'attack'; this.turn = this.member(this.att); this.last = { p, ...res }; return res;
    }
    return false;
  }
  point(t, res) {
    this.score[t]++; res.point = t; this.log.push(t);
    const [a, b] = this.score, top = Math.max(a, b);
    if ((top >= this.to && Math.abs(a - b) >= 2) || top >= this.cap) {
      const w = a > b ? 0 : 1; this.sets[w]++; res.set = w; res.setScore = [a, b];
      if (this.sets[w] >= this.need) { this.finish(w); res.end = true; return; }
      this.score = [0, 0]; this.setNo++; this.serve = 1 - w; // the side that lost the set serves first
    } else this.serve = t;
    this.phase = 'serve'; this.turn = this.member(this.serve); this.round = this.log.length + 1;
  }
  finish(w) { this.phase = 'over'; this.over = true; this.winners = this.members(w); this.winner = this.winners[0]; this.turn = this.winner; this.gained = 40 + this.sets[w] * 10; this.prize = this.gained; }
  snapshot() { const { rnd, ...s } = this; return JSON.parse(JSON.stringify(s)); }
  static fromSnapshot(s, rnd = Math.random) { const g = Object.create(Game.prototype); Object.assign(g, JSON.parse(JSON.stringify(s)), { rnd }); return g; }
}
// the secret attack call stays hidden from the defending side until it is played out
export function viewFor(g, me) { const s = g.snapshot(); if (s.pending && me % 2 !== s.pending.p % 2) s.pending = { k: null, p: s.pending.p }; return s; }
export const publicMove = (g, a, p) => a && a.t === 'attack' ? { t: 'attack' } : a;
export const publicResult = (g, x, me, p) => x && x.t === 'attack' && me % 2 !== p % 2 ? { ...x, k: null } : x;
export const adopt = s => Game.fromSnapshot(s);
export function legal(g, p) { return g.over || p !== g.turn ? [] : g.moves(); }
// bots: mix their calls, lean on what the other side did before (never on the hidden card), risk the jump serve when behind
export function think(g, rnd = Math.random) {
  if (g.over) return null; const t = g.turn % 2, behind = g.score[1 - t] - g.score[t];
  if (g.phase === 'serve') return { t: 'serve', k: rnd() < (behind >= 2 ? .55 : .3) ? 'jump' : 'float' };
  if (g.phase === 'attack') { const r = rnd(); return { t: 'attack', k: r < .4 ? 'spike' : r < .75 ? 'line' : 'tip' }; }
  const r = rnd(); return { t: 'defend', k: r < .4 ? 'block' : r < .75 ? 'dig' : 'cover' };
}
export function applyMove(g, p, a) { if (!a || !['serve', 'attack', 'defend'].includes(a.t)) return false; return g.act(p, a); }
export function sanitize(m) { const t = String(m?.t || ''), k = String(m?.k || ''); if (t === 'serve' && SERVES[k]) return { t, k }; if (t === 'attack' && ATTACKS[k]) return { t, k }; if (t === 'defend' && DEFENDS[k]) return { t, k }; return null; }
export function waitFor(g, a, res) { if (a.t === 'deal') return 1500; if (a.t === 'attack') return 500; return 1500 + (res?.set != null ? 1600 : 0); }
export const GAME = { id: 'volley', min: 2, max: 4, modes: [2, 4], mode: 2 };
export const VARIANTS = ['classic', 'quick'];
export const create = ({ n, rnd, rules }) => new Game({ n, rnd, rules });
