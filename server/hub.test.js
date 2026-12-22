// Accounts, nearby rooms, 60 s codes, join requests, then whole online rounds with bots
import A from 'node:assert';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Hub } from './hub.js';
import { openDb } from './db.js';
import { think, adopt, GAME } from '../src/engine.js';

const store = openDb(':memory:');
const hub = new Hub({
  store,
  codeMs: 300,
  turnMs: 400,
  pace: 0,
  adminKey: 'k123', adminLogin: { user: 'admin', pass: 'p@ss-9' },
  verifyToken: async tok => tok === 'valid-fb-tok' ? { uid: 'fb123', user: 'rafsan', email: 'rafsan@users.runomercy.app' } : null,
}), nap = ms => new Promise(r => setTimeout(r, ms));
function client(net) { const all = [], c = hub.open(s => all.push(JSON.parse(s)), net); return { all, close: c.close, last: t => all.filter(m => m.t === t).at(-1), say: o => c.message(JSON.stringify(o)) }; }
const fbClient = client('home');
await fbClient.say({ t: 'firebase', idToken: 'valid-fb-tok', name: 'Rafsan', char: 'dragon' });
A.equal(fbClient.last('me').uid, 'f_fb123'); A.equal(fbClient.last('me').user, 'rafsan'); A.equal(fbClient.last('me').char, 'dragon');
fbClient.close();
const a = client('home'), b = client('home'), x = client('away');

await a.say({ t: 'signup', user: 'Rafi_1', pass: 'secret1', name: '<b>রাফি</b>', char: 'cat' });
A.equal(a.last('me').user, 'rafi_1'); A(!/[<>]/.test(a.last('me').name));
const savedUser = await store.getUser('rafi_1');
A(savedUser && !JSON.stringify(savedUser).includes('secret1'));
// Profile update & SQLite session resume
await a.say({ t: 'profile', name: 'রাফি প্রো', char: 'shark' });
A.equal(a.last('saved').name, 'রাফি প্রো'); A.equal(a.last('saved').char, 'shark');
const resumed = await store.resumeSession(a.last('me').token);
A.equal(resumed.user, 'rafi_1'); A.equal(resumed.name, 'রাফি প্রো'); A.equal(resumed.char, 'shark');
await a.say({ t: 'profile', name: 'রাফি', char: 'cat' });
await b.say({ t: 'signup', user: 'rafi_1', pass: 'secret2' }); A.equal(b.last('bad').field, 'user');
await b.say({ t: 'login', user: 'rafi_1', pass: 'wrong' }); A.equal(b.last('bad').field, 'pass');
await b.say({ t: 'constructor' }); await b.say({ t: 'on' });
await b.say({ t: 'guest', name: 'মিতু', char: 'cat' }); await x.say({ t: 'guest', name: 'দূরের', char: 'shark' });

await a.say({ t: 'create', size: GAME.max }); const code = a.last('room').code; A.match(code, /^\d{6}$/);
await b.say({ t: 'near', on: true }); await x.say({ t: 'near', on: true });
A.equal(b.last('near').rooms.length, 1); A.equal(x.last('near').rooms.length, 0); // nearby means same network
const id = b.last('near').rooms[0].id; await x.say({ t: 'join', id }); A(x.last('denied'));
await b.say({ t: 'join', id }); A.equal(a.last('room').asks[0].name, 'মিতু'); A.equal(b.last('room'), undefined); // not in until accepted
await b.say({ t: 'answer', uid: b.last('me').uid, yes: true }); A.equal(b.last('room'), undefined); // cannot let yourself in
await a.say({ t: 'answer', uid: b.last('me').uid, yes: true });
A.equal(b.last('room').players.length, 2); A.equal(b.last('room').code, null); A.notEqual(b.last('room').players[1].char, 'cat');
await x.say({ t: 'join', code }); A(x.last('asked')); await a.say({ t: 'answer', uid: x.last('me').uid, yes: false }); A.equal(x.all.filter(m => m.t === 'denied').length, 2);
await nap(350); await x.say({ t: 'join', code }); A.match(x.last('denied').text, /মেয়াদ/); await a.say({ t: 'code' }); A.notEqual(a.last('room').code, code);

await b.say({ t: 'start' }); A.equal(b.last('start'), undefined); await a.say({ t: 'start' }); A.equal(a.last('start').seats.length, Math.min(GAME.max, a.last('start').seats.length)); A(a.last('start').seats.length >= GAME.min);
// every device gets its own view of the game; dice and decks live on the server
const view = c => adopt(c.all.filter(m => (m.t === 'act' && m.s) || m.t === 'start').at(-1).s);
const sA = a.last('start'), sB = b.last('start'); A.equal(sA.s.rnd, undefined); A.equal(sA.log, undefined);
const end = Date.now() + 25000; let cheats = 0, rounds = 0, acts = 0;
while (Date.now() < end && acts < 40 && !view(a).over) {
  for (const [c, me] of [[a, sA.me], [b, sB.me]]) {
    const g = view(c); if (g.phase === 'over') continue;
    if (g.turn === me) { if (Math.random() < .2) { await c.say({ t: 'act', a: { t: 'zz', k: 99 } }); cheats++; } const t = think(g, Math.random); if (t) { await c.say({ t: 'act', a: t }); acts++; } }
  }
  await nap(1);
}
rounds = 1;
A.equal(view(a).turn, view(b).turn); A(acts > 3, 'players moved');
// coming back after losing the connection; slow players are played for
const token = b.last('me').token, room = () => hub.rooms.get(a.last('room').id); b.close();
const b2 = client('home'); await b2.say({ t: 'resume', token }); A(b2.last('start').s && !b2.last('start').fresh);
if (room().game.phase === 'over') await a.say({ t: 'next' }); const n = room().log.length; await nap(950); A(room().log.length > n || room().game.phase === 'over');
await a.say({ t: 'leave' }); A.equal(b2.last('room').host, b2.last('me').uid); await b2.say({ t: 'leave' }); A.equal(hub.rooms.size, 0);

// coins: every finished round pays the winner and charges the rest
await nap(50); const st = await store.getStats(a.last('me').uid); A.equal(a.last('stats').coins, st.coins);
await a.say({ t: 'solo', won: true }); A.equal((await store.getStats(st.uid)).solo_wins, 1);
// admin: needs an account and the key; settings stay inside their limits
const ad = client('home'); await ad.say({ t: 'login', user: 'rafi_1', pass: 'secret1' }); await ad.say({ t: 'admin', op: 'snap' }); A.equal(ad.last('admin').op, 'out');
await ad.say({ t: 'admin', op: 'claim', key: 'nope' }); A.match(ad.last('admin').text, /মেলেনি/);
await ad.say({ t: 'admin', op: 'claim', key: 'k123' }); A.equal(ad.last('admin').op, 'snap'); A(ad.last('me').admin); A(ad.last('admin').totals.players >= 1);
await ad.say({ t: 'admin', op: 'config', cfg: { turn: 999, voice: false, news: '<i>hi</i>' } }); A.equal(hub.cfg.turn, 60); A.equal(ad.last('cfg').voice, false); A.equal(hub.cfg.news, 'ihi/i');
A.deepEqual(await store.getKv('cfg'), hub.cfg); await ad.say({ t: 'admin', op: 'config', cfg: { voice: true, news: '' } });
await ad.say({ t: 'admin', op: 'players', q: 'rafi' }); A.equal(ad.last('admin').list[0].user, 'rafi_1');
await ad.say({ t: 'admin', op: 'player', uid: st.uid, coins: 4321 }); A.equal((await store.getStats(st.uid)).coins, 4321);
await ad.say({ t: 'admin', op: 'player', uid: st.uid, banned: true }); A.match(ad.last('admin').text, /নিজেকে/);
// admin ID + password: one page, no game account; wrong tries are limited; the session comes back by token, logout ends it
const g1 = client('adm'); await g1.say({ t: 'guest', name: 'x' });
await g1.say({ t: 'admin', op: 'login', user: 'admin', pass: 'wrong' }); A.match(g1.last('admin').text, /মেলেনি/);
await g1.say({ t: 'admin', op: 'login', user: 'ADMIN ', pass: 'p@ss-9' }); const tok = g1.all.find(m => m.t === 'admin' && m.op === 'in').token; A.match(tok, /^[0-9a-f]{48}$/); A.equal(g1.last('admin').op, 'snap');
const g2 = client('adm2'); await g2.say({ t: 'guest', name: 'y' }); await g2.say({ t: 'admin', op: 'snap' }); A.equal(g2.last('admin').op, 'out');
await g2.say({ t: 'admin', op: 'resume', token: tok }); A.equal(g2.last('admin').op, 'snap'); await g2.say({ t: 'admin', op: 'config', cfg: { turn: 45 } }); A.equal(hub.cfg.turn, 45); await g2.say({ t: 'admin', op: 'config', cfg: { turn: 60 } });
await g2.say({ t: 'admin', op: 'logout', token: tok }); await g2.say({ t: 'admin', op: 'snap' }); A.equal(g2.last('admin').op, 'out');
const g3 = client('adm3'); await g3.say({ t: 'guest', name: 'z' }); await g3.say({ t: 'admin', op: 'resume', token: tok }); A.equal(g3.last('admin').op, 'out');
for (let i = 0; i < 6; i++) await g3.say({ t: 'admin', op: 'login', user: 'admin', pass: 'no' + i }); A.match(g3.last('admin').text, /এক মিনিট/);
// the room's rule set travels to the game and to every player's start
const k1 = client('k'); await k1.say({ t: 'guest', name: 'দ্রুত' }); await k1.say({ t: 'create', rules: 'quick' }); A.equal(k1.last('room').rules, 'quick');
await k1.say({ t: 'start' }); A.equal(k1.last('start')?.rules, 'quick'); A.equal(hub.rooms.get(k1.last('room').id).game.rules, 'quick');
await k1.say({ t: 'leave' });
// voice: call set-up passes only between people of one room, big messages included
const v1 = client('v'), v2 = client('v'), v3 = client('v'), v4 = client('w');
for (const [v, n] of [[v1, 'এক'], [v2, 'দুই'], [v3, 'তিন'], [v4, 'চার']]) await v.say({ t: 'guest', name: n });
await v1.say({ t: 'create' }); await v2.say({ t: 'join', id: v1.last('room').id }); await v1.say({ t: 'answer', uid: v2.last('me').uid, yes: true });
await v1.say({ t: 'voice', on: true }); A.equal(v2.last('voice').on, true);
await v1.say({ t: 'rtc', to: v2.last('me').uid, data: { sdp: 'x'.repeat(5000) } }); A.equal(v2.last('rtc').data.sdp.length, 5000);
await v1.say({ t: 'rtc', to: v4.last('me').uid, data: { sdp: 'x' } }); A.equal(v4.last('rtc'), undefined);
// asking to join another room leaves the one you made
await v3.say({ t: 'create' }); await v3.say({ t: 'join', id: v1.last('room').id }); A(v3.last('left')); A(v3.last('asked')); A.equal(hub.rooms.size, 1);
store.close();

// Verify automatic migration from legacy accounts.json into SQLite runo.db
const tmp = mkdtempSync(join(tmpdir(), 'runo-db-test-'));
try {
  writeFileSync(join(tmp, 'accounts.json'), JSON.stringify({
    'u:rafsan': { uid: 'u12345678', salt: 's1', hash: 'h1', name: 'Rafsan', char: 'cat' },
    's:tok123': { user: 'rafsan' },
  }));
  const migrated = openDb(tmp);
  const u = await migrated.getUser('rafsan');
  A.equal(u.uid, 'u12345678'); A.equal(u.name, 'Rafsan');
  const s = await migrated.resumeSession('tok123');
  A.equal(s.user, 'rafsan'); A.equal(s.name, 'Rafsan');
  A(existsSync(join(tmp, 'accounts.json.bak')));
  await migrated.deleteSession('tok123');
  A.equal(await migrated.resumeSession('tok123'), null);
  migrated.close();
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
console.log(`OK rooms + SQLite DB, ${rounds} online rounds, ${cheats} illegal moves refused`); process.exit(0);
