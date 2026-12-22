// Bots play whole games in every table size and rule set: no crash, every game ends, views stay consistent.
import A from 'node:assert';
import { create, think, applyMove, viewFor, adopt, sanitize, GAME, VARIANTS } from './engine.js';
let games = 0, moves = 0;
for (const rules of VARIANTS) for (const n of GAME.modes) for (let k = 0; k < 12; k++) {
  const g = create({ n, rules }); let i = 0;
  while (g.phase !== 'over' && i++ < 6000) {
    const p = g.turn, a = think(g); A(a, `bot has a move (${rules} ${n} phase ${g.phase})`);
    const s = sanitize(JSON.parse(JSON.stringify(a))); A(s, 'move survives sanitize ' + JSON.stringify(a));
    const r = applyMove(g, p, s); A(r, 'bot move is legal ' + JSON.stringify(a) + ' phase ' + g.phase); moves++;
    if (i % 50 === 0) for (let q = 0; q < g.n; q++) { const v = viewFor(g, q); A(v && adopt(v)); }
  }
  A(g.phase === 'over', `game ends (${rules} ${n}) after ${i}`); A(g.over); games++;
  A(applyMove(g, 0, { t: 'zz' }) === false);
}
console.log(`engine ok: ${games} games, ${moves} moves`);
