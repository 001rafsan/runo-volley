// Accounts, rooms, online games, coins, voice signalling and the admin panel. Knows nothing about sockets or storage,
// so the same code runs on a PC in the house (server/node.js) and on Cloudflare (server/worker.js).
import * as E from '../src/engine.js';
const { think, applyMove, viewFor, sanitize, waitFor, create, GAME, VARIANTS } = E, publicMove = E.publicMove || ((g, a) => a);
import { verifyFirebaseToken } from './firebase-verify.js';
import { memoryPlayers } from './players-sql.js';

export const CODE_MS = 60_000, TURN_MS = 60_000, MAX = GAME.max, MIN = GAME.min;
export const AWAY_MS = 300_000, BYE_MS = 15_000; // a minimised app keeps its seat 5 minutes; a closed one 15 s (enough for a refresh)
// Settings the admin panel can change: [default, min, max]
export const SETTINGS = { turn: [30, 10, 60], code: [60, 30, 300], startCoins: [500, 0, 100000], winMax: [200, 10, 10000], loseCoins: [20, 0, 1000], matchBonus: [100, 0, 10000], soloWin: [10, 0, 1000] };
const FLAGS = { voice: true, maintenance: false };
const BOTS = { monster: 'মন্সটু', gecko: 'গেকো', cat: 'ক্যাটি', shark: 'শার্কি', dragon: 'ড্রাগি', panda: 'পান্ডু', bunny: 'বানি' };
const CHARS = Object.keys(BOTS), variant = x => VARIANTS.includes(x) ? x : VARIANTS[0], modeOf = x => GAME.modes.includes(+x) ? +x : GAME.mode;
const hexes = b => Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
const hex = n => hexes(crypto.getRandomValues(new Uint8Array(n)));
const digits = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1e6).padStart(6, '0');
const cleanText = (s, n) => [...String(s ?? '').replace(/[\p{Cc}\p{Cs}\p{Co}\u202a-\u202e\u2066-\u2069<>]/gu, '').trim()].slice(0, n).join('');
const cleanName = s => cleanText(s, 14);
const cleanChar = c => CHARS.includes(c) ? c : 'cat';
const isAccount = uid => typeof uid === 'string' && /^(f_|u)/.test(uid);
const today = () => new Date().toISOString().slice(0, 10);
async function hash(pass, salt) {
  const e = new TextEncoder(), k = await crypto.subtle.importKey('raw', e.encode(pass), 'PBKDF2', false, ['deriveBits']);
  return hexes(new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: e.encode(salt), iterations: 100_000 }, k, 256)));
}

function wrapStore(store) {
  if (typeof store?.getUser === 'function') return typeof store.getStats === 'function' ? store : Object.assign(Object.create(store), memoryPlayers());
  return {
    ...memoryPlayers(),
    getUser: async user => (await store.get('u:' + user)) || null,
    createUser: async a => { const k = 'u:' + a.user; if (await store.get(k)) return false; await store.set(k, a); return true; },
    updateProfile: async (user, { name, char }) => { const a = await store.get('u:' + user); if (a) await store.set('u:' + user, { ...a, name, char }); },
    createSession: async (token, user) => { await store.set('s:' + token, { user }); },
    resumeSession: async token => { const s = await store.get('s:' + token); if (!s) return null; const a = await store.get('u:' + s.user); return a ? { uid: a.uid, user: s.user, name: a.name, char: a.char } : null; },
    deleteSession: async token => { await store.del('s:' + token); },
  };
}

// equal strings in constant time (hash both first, so length leaks nothing)
async function same(a, b) {
  const enc = s => crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)), [x, y] = await Promise.all([enc(a), enc(b)]);
  const p = new Uint8Array(x), q = new Uint8Array(y); let d = 0; for (let i = 0; i < p.length; i++) d |= p[i] ^ q[i]; return d === 0;
}
// Shuffles on the server use the operating system's random source: there is no seed a player could guess or brute-force
const secureRnd = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
const MAX_PER_IP = 300; // one school or office network can still bring a big crowd
export class Hub {
  // store: SQLite adapter (accounts, sessions, players, kv). codeMs / turnMs fix those times (tests); otherwise the admin settings decide.
  constructor({ store, hello = () => ({}), codeMs, turnMs, pace = 1, verifyToken = verifyFirebaseToken, adminKey = '', adminLogin = null }) {
    Object.assign(this, { db: wrapStore(store), hello, fix: { codeMs, turnMs }, pace, verifyToken, adminKey: String(adminKey || ''), adminLogin, solo: new Map(), seq: 0, conns: new Set(), rooms: new Map(), people: new Map(), guests: new Map(), tries: new Map() });
    this.cfg = { ...Object.fromEntries(Object.entries(SETTINGS).map(([k, v]) => [k, v[0]])), ...FLAGS, news: '' };
    this.born = Date.now(); this.moves = []; this.day = { date: today(), games: 0, rounds: 0 }; this.history = []; this.peak = 0;
    this.ready = this.db.getKv('cfg').then(c => { if (c) this.setCfg(c); }).catch(() => {});
  }
  get codeMs() { return this.fix.codeMs ?? this.cfg.code * 1000; }
  get turnMs() { return this.fix.turnMs ?? this.cfg.turn * 1000; }
  setCfg(c) {
    for (const [k, [, lo, hi]] of Object.entries(SETTINGS)) if (Number.isFinite(+c[k])) this.cfg[k] = Math.min(hi, Math.max(lo, Math.round(+c[k])));
    for (const k of Object.keys(FLAGS)) if (k in c) this.cfg[k] = !!c[k];
    if ('news' in c) this.cfg.news = cleanText(c.news, 240);
  }
  publicCfg() { const { voice, maintenance, news, turn } = this.cfg; return { t: 'cfg', voice, maintenance, news, turn: this.turnMs / 1000 }; }

  // net: a key shared by devices on the same Wi-Fi or hotspot
  // net: who counts as "nearby" (one Wi-Fi / hotspot); ip: the device's own address, for limits
  open(send, net, ip = net) {
    const perIp = [...this.conns].filter(x => x.ip === ip).length;
    if (perIp >= MAX_PER_IP) { try { send(JSON.stringify({ t: 'note', text: 'এই নেটওয়ার্ক থেকে অনেক বেশি সংযোগ, একটু পরে চেষ্টা করো' })); } catch {} return { message() {}, close() {}, refused: true }; }
    const c = { net, ip, id: ++this.seq, who: null, near: false, bucket: 60, at: Date.now(), send: o => { try { send(JSON.stringify(o)); } catch { /* already closed */ } } };
    this.conns.add(c); c.send({ t: 'hello', ...this.hello() }); this.sample();
    return { message: s => this.on(c, s), close: () => this.gone(c) };
  }
  async on(c, raw) {
    const now = Date.now(); c.bucket = Math.min(60, c.bucket + (now - c.at) / 40); c.at = now;
    if (raw.length > 12000 || c.bucket < 0) return;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m.t !== 'string' || (m.t !== 'rtc' && raw.length > 2000)) return;
    c.bucket -= m.t === 'rtc' ? .15 : 1; // a voice call starts with a burst of small messages
    await this.ready;
    if (m.t === 'ping') return c.send({ t: 'pong' });
    if (m.t === 'bye') { c.bye = true; return; }
    if (['signup', 'login', 'resume', 'guest', 'logout', 'firebase'].includes(m.t)) return this[m.t](c, m);
    if (!c.who) return;
    if (Object.hasOwn(Hub.prototype, 'on_' + m.t)) return this['on_' + m.t](c, m, this.rooms.get(c.who.room));
  }
  // More than `max` tries in a minute for one kind of guess from one network (or one person)
  // Without `who`: `max` for one connection and 8x that for one address, so 100 people on one Wi-Fi or mobile network are not blocked together
  limited(c, kind, max, who) {
    if (this.tries.size > 20000) this.tries.clear();
    const hit = (k, n) => { const now = Date.now(), l = (this.tries.get(k) || []).filter(t => now - t < 60_000); l.push(now); this.tries.set(k, l); return l.length > n; };
    if (who !== undefined) return hit(kind + who, max);
    return hit(kind + '#' + c.id, max) | hit(kind + '@' + c.ip, max * 40) ? true : false;
  }

  // ---- who is who
  async enter(c, who, token) {
    if (isAccount(who.uid)) {
      const s = await this.record(who);
      if (s.banned) { c.send({ t: 'banned', text: 'এই অ্যাকাউন্ট বন্ধ করা হয়েছে। অ্যাডমিনের সঙ্গে যোগাযোগ করো' }); if (token) await this.db.deleteSession(token); return this.guest(c, { name: who.name, char: who.char }); }
      who.stats = s;
    }
    if (c.who && c.who.uid !== who.uid) { this.on_cancel(c); this.leave(c.who); this.people.delete(c.who.uid); }
    const old = this.people.get(who.uid);
    if (old) { clearTimeout(old.drop); if (old.conn && old.conn !== c) { old.conn.send({ t: 'elsewhere' }); old.conn.who = null; } if (old !== who) who.room = old.room; }
    c.who = who; c.bye = false; who.conn = c; who.asked = null; this.people.set(who.uid, who);
    c.send({ t: 'me', uid: who.uid, user: who.user, name: who.name, char: who.char, token, admin: who.stats?.role === 'admin' });
    c.send(this.publicCfg()); if (who.stats) this.sendStats(who);
    const r = this.rooms.get(who.room), p = r?.players.find(x => x.uid === who.uid);
    if (!p) { who.room = null; return; }
    p.on = true; this.tell(r); if (r.game) { this.schedule(r, true); this.sendStart(r, p); }
  }
  // coins and wins of an account, made on first visit
  async record(who) {
    const now = Date.now(); let s = await this.db.getStats(who.uid);
    if (!s) s = { uid: who.uid, coins: this.cfg.startCoins, won: 0, lost: 0, games: 0, wins: 0, rounds: 0, round_wins: 0, solo: 0, solo_wins: 0, best: 0, role: 'player', banned: 0, created_at: now };
    Object.assign(s, { user: who.user, name: who.name, char: who.char, last_seen: now }); await this.db.putStats(s); return s;
  }
  async sendStats(who) { const s = who.stats; if (!s || !who.conn) return; const { uid, user, name, char, created_at, banned, ...rest } = s; who.conn.send({ t: 'stats', ...rest, since: created_at, rank: await this.db.rankOf(s.coins) }); }
  async save(s) { await this.db.putStats(s); const w = this.people.get(s.uid); if (w?.stats && w.stats !== s) Object.assign(w.stats, s); if (w) this.sendStats(w); }

  async session(who) { const token = hex(24); if (who.user) await this.db.createSession(token, who.user); else this.guests.set(token, who); return token; }
  async signup(c, m) {
    const user = String(m.user ?? '').trim().toLowerCase(), pass = String(m.pass ?? '');
    if (!/^[a-z0-9_]{3,20}$/.test(user)) return c.send({ t: 'bad', field: 'user', text: 'ইউজারনেমে ৩ থেকে ২০টি ইংরেজি অক্ষর, সংখ্যা বা _ দাও' });
    if (pass.length < 6 || pass.length > 100) return c.send({ t: 'bad', field: 'pass', text: 'পাসওয়ার্ড অন্তত ৬ অক্ষরের হতে হবে' });
    if (this.limited(c, 'signup', 12)) return c.send({ t: 'bad', text: 'একটু পরে আবার চেষ্টা করো' });
    const taken = () => c.send({ t: 'bad', field: 'user', text: 'এই ইউজারনেম আগেই নেওয়া হয়েছে' });
    if (await this.db.getUser(user)) return taken();
    const salt = hex(16), a = { uid: 'u' + hex(8), user, salt, hash: await hash(pass, salt), name: cleanName(m.name) || user.slice(0, 14), char: cleanChar(m.char) };
    if (!(await this.db.createUser(a))) return taken();
    const who = { uid: a.uid, user, name: a.name, char: a.char, room: null }; return this.enter(c, who, await this.session(who));
  }
  async login(c, m) {
    const user = String(m.user ?? '').trim().toLowerCase();
    if (this.limited(c, 'login', 12)) return c.send({ t: 'bad', text: 'অনেকবার চেষ্টা হয়েছে, এক মিনিট পরে আবার দাও' });
    const a = /^[a-z0-9_]{3,20}$/.test(user) ? await this.db.getUser(user) : null, h = await hash(String(m.pass ?? '').slice(0, 100), a ? a.salt : 'none');
    if (!a || h !== a.hash) return c.send({ t: 'bad', field: 'pass', text: 'ইউজারনেম বা পাসওয়ার্ড মেলেনি' });
    const who = { uid: a.uid, user, name: a.name, char: a.char, room: null }; return this.enter(c, who, await this.session(who));
  }
  async resume(c, m) {
    const token = String(m.token ?? '').slice(0, 64), g = this.guests.get(token); if (g) return this.enter(c, g, token);
    const a = token ? await this.db.resumeSession(token) : null;
    if (a) return this.enter(c, { uid: a.uid, user: a.user, name: a.name, char: a.char, room: null }, token);
    return this.guest(c, m);
  }
  async firebase(c, m) {
    const claims = await this.verifyToken(m.idToken);
    if (!claims) return this.guest(c, m);
    const old = this.people.get('f_' + claims.uid);
    const who = { uid: 'f_' + claims.uid, user: claims.user, name: cleanName(m.name) || old?.name || claims.user.slice(0, 14), char: cleanChar(m.char), room: null };
    return this.enter(c, who, null);
  }
  async guest(c, m) { const who = { uid: 'g' + hex(8), user: null, name: cleanName(m.name) || 'অতিথি', char: cleanChar(m.char), room: null }; return this.enter(c, who, await this.session(who)); }
  async logout(c, m) { await this.db.deleteSession(String(m.token ?? '')); return this.guest(c, m); }
  async on_profile(c, m, r) {
    const w = c.who; w.name = cleanName(m.name) || w.name; w.char = cleanChar(m.char);
    if (w.user && !w.uid.startsWith('f_')) await this.db.updateProfile(w.user, { name: w.name, char: w.char });
    if (w.stats) { Object.assign(w.stats, { name: w.name, char: w.char }); await this.db.putStats(w.stats); }
    const p = r && !r.game && r.players.find(x => x.uid === w.uid);
    if (p) { p.name = w.name; if (!r.players.some(x => x !== p && x.char === w.char)) p.char = w.char; this.tell(r); this.nearby(); }
    c.send({ t: 'saved', name: w.name, char: w.char });
  }
  on_stats(c) { this.sendStats(c.who); }
  // a round against bots on the phone: counted, with a small reward, at most a few a minute
  async on_solo(c, m) {
    const s = c.who.stats; if (!s || this.limited(c, 'solo', 6, c.who.uid)) return;
    // a win against bots is reported by the phone, so it pays at most once every 90 s and 30 times a day
    if (m.won) { const now = Date.now(), l = (this.solo.get(s.uid) || []).filter(t => now - t < 86_400_000); if (l.length >= 30 || now - (l.at(-1) || 0) < 90_000) m = { won: false }; else { l.push(now); this.solo.set(s.uid, l); } }
    s.solo++; if (m.won) { s.solo_wins++; s.coins += this.cfg.soloWin; s.won += this.cfg.soloWin; } await this.save(s);
  }
  gone(c) {
    this.conns.delete(c); const w = c.who; if (!w || w.conn !== c) return; this.on_cancel(c); w.conn = null;
    const r = this.rooms.get(w.room), p = r?.players.find(x => x.uid === w.uid);
    if (p) { p.on = false; p.mic = false; this.tell(r); this.cast(r, { t: 'voice', uid: p.uid, on: false }); if (r.game) this.schedule(r, true); }
    w.drop = setTimeout(() => { this.leave(w); this.people.delete(w.uid); for (const [k, g] of this.guests) if (g === w) this.guests.delete(k); }, c.bye ? BYE_MS : AWAY_MS); // time to come back
    w.drop.unref?.();
  }

  // ---- rooms
  newCode(r) { let c; do c = digits(); while ([...this.rooms.values()].some(x => x.code === c)); r.code = c; r.until = Date.now() + this.codeMs; }
  seat(w, others) { const taken = x => others.some(p => p.char === x); return { uid: w.uid, name: w.name, char: taken(w.char) ? CHARS.find(x => !taken(x)) : w.char, on: true, mic: false }; }
  closed(c) { if (!this.cfg.maintenance || c.who.stats?.role === 'admin') return false; c.send({ t: 'denied', text: 'সার্ভারে রক্ষণাবেক্ষণ চলছে। একটু পরে আবার চেষ্টা করো' }); return true; }
  on_create(c, m, r) {
    if (r) return this.tell(r); if (this.closed(c)) return; const w = c.who; this.on_cancel(c);
    r = { id: hex(6), net: c.net, host: w.uid, size: Math.min(MAX, Math.max(MIN, m.size | 0 || MAX)), bots: m.bots !== false, rules: variant(m.rules), mode: modeOf(m.mode), players: [this.seat(w, [])], asks: [], game: null, made: Date.now() };
    w.room = r.id; this.rooms.set(r.id, r); this.newCode(r); this.tell(r); this.nearby(); this.sample();
  }
  tell(r) {
    for (const p of r.players) {
      const host = p.uid === r.host;
      this.people.get(p.uid)?.conn?.send({ t: 'room', id: r.id, host: r.host, size: r.size, bots: r.bots, rules: r.rules, mode: r.mode, playing: !!r.game, players: r.players, code: host ? r.code : null, left: Math.max(0, r.until - Date.now()), life: this.codeMs, asks: host ? r.asks : [] });
    }
  }
  nearby(only) {
    for (const c of only ? [only] : this.conns) {
      if (!c.near || !c.who) continue;
      const list = [...this.rooms.values()].filter(r => r.net === c.net && !r.game && r.players.length < MAX && r.host !== c.who.uid);
      c.send({ t: 'near', rooms: list.map(r => { const h = r.players.find(p => p.uid === r.host) || r.players[0]; return { id: r.id, name: h.name, char: h.char, count: r.players.length, size: r.size }; }) });
    }
  }
  on_near(c, m) { c.near = !!m.on; if (c.near) this.nearby(c); }
  on_code(c, m, r) { if (r && r.host === c.who.uid) { this.newCode(r); this.tell(r); } }
  on_setup(c, m, r) { if (!r || r.host !== c.who.uid || r.game) return; if (m.size) r.size = Math.min(MAX, Math.max(MIN, r.players.length, m.size | 0)); if ('bots' in m) r.bots = !!m.bots; if (m.rules) r.rules = variant(m.rules); if (m.mode) r.mode = modeOf(m.mode); this.tell(r); this.nearby(); }
  on_join(c, m, mine) {
    const w = c.who, no = text => c.send({ t: 'denied', text });
    if (this.closed(c)) return;
    let r;
    if (m.id) { r = this.rooms.get(String(m.id)); if (!r || r.net !== c.net) return no('রুমটা আর নেই'); } else {
      if (this.limited(c, 'join', 20)) return no('অনেকবার চেষ্টা হয়েছে, একটু পরে দাও');
      r = [...this.rooms.values()].find(x => x.code === String(m.code)); if (!r) return no('এই কোডে কোনো রুম নেই');
      if (r.until < Date.now()) return no('কোডের মেয়াদ শেষ। বন্ধুর কাছ থেকে নতুন কোড নাও');
    }
    if (r === mine) return this.tell(mine);
    if (mine?.game) return no('আগে চলতি খেলা থেকে বের হও');
    if (r.game) return no('খেলা শুরু হয়ে গেছে'); if (r.players.length >= MAX || r.asks.length >= 12) return no('রুম ভরে গেছে');
    if (mine) { this.leave(w); c.send({ t: 'left' }); } // asking to join another room closes the one you made
    this.on_cancel(c); r.asks.push({ uid: w.uid, name: w.name, char: w.char }); w.asked = r.id;
    c.send({ t: 'asked', name: r.players.find(p => p.uid === r.host)?.name }); this.tell(r);
  }
  on_cancel(c) { const w = c.who, r = this.rooms.get(w.asked); w.asked = null; if (r) { r.asks = r.asks.filter(a => a.uid !== w.uid); this.tell(r); } }
  on_answer(c, m, r) {
    const a = r?.host === c.who.uid && r.asks.find(x => x.uid === m.uid); if (!a) return;
    const w = this.people.get(a.uid); r.asks = r.asks.filter(x => x !== a);
    if (w?.conn) {
      w.asked = null;
      if (!m.yes) w.conn.send({ t: 'denied', text: 'হোস্ট এবার ঢুকতে দেয়নি' });
      else if (r.game || r.players.length >= MAX) w.conn.send({ t: 'denied', text: 'রুমে আর জায়গা নেই' });
      else { if (w.room && w.room !== r.id) this.leave(w); r.players.push(this.seat(w, r.players)); r.size = Math.max(r.size, r.players.length); w.room = r.id; w.conn.send({ t: 'joined' }); }
    }
    this.tell(r); this.nearby();
  }
  on_kick(c, m, r) { const w = this.people.get(m.uid); if (!r || r.game || r.host !== c.who.uid || m.uid === r.host || w?.room !== r.id) return; this.leave(w); w.conn?.send({ t: 'closed', text: 'হোস্ট তোমাকে রুম থেকে বের করে দিয়েছে' }); }
  on_leave(c) { this.leave(c.who); c.send({ t: 'left' }); }
  refuse(r, text) { for (const a of r.asks) { const w = this.people.get(a.uid); if (w) { w.asked = null; w.conn?.send({ t: 'denied', text }); } } r.asks = []; }
  leave(w) {
    const r = this.rooms.get(w.room); w.room = null; if (!r) return;
    r.players = r.players.filter(p => p.uid !== w.uid); this.cast(r, { t: 'voice', uid: w.uid, on: false, gone: true });
    const s = r.seats?.find(x => x.uid === w.uid); if (s) { s.bot = true; s.uid = null; this.cast(r, { t: 'seat', p: r.seats.indexOf(s) }); } // a bot sits down
    if (!r.players.length) this.drop(r, 'রুমটা বন্ধ হয়ে গেছে');
    else { if (r.host === w.uid) r.host = (r.players.find(p => p.on) || r.players[0]).uid; this.tell(r); if (r.game) this.schedule(r, true); }
    this.nearby();
  }
  drop(r, text) { clearTimeout(r.timer); this.rooms.delete(r.id); this.refuse(r, text); this.sample(); }

  // ---- voice: the server only passes call set-up messages between people in one room; the sound goes phone to phone
  on_rtc(c, m, r) { if (!r || !this.cfg.voice) return; const to = String(m.to ?? ''); if (!r.players.some(p => p.uid === to) || !m.data) return; this.people.get(to)?.conn?.send({ t: 'rtc', from: c.who.uid, data: m.data }); }
  on_voice(c, m, r) { const p = r?.players.find(x => x.uid === c.who.uid); if (!p || !this.cfg.voice) return; p.mic = !!m.on; this.cast(r, { t: 'voice', uid: p.uid, on: p.mic }); }
  on_chat(c, m, r) {
    if (!r || this.limited(c, 'chat', 25)) return;
    const emoji = typeof m.emoji === 'string' ? [...m.emoji.trim()].slice(0, 4).join('') : '';
    const text = typeof m.text === 'string' ? [...m.text.replace(/[\p{Cc}\p{Cs}\p{Co}\u202a-\u202e\u2066-\u2069<>]/gu, '').trim()].slice(0, 48).join('') : '';
    if (!emoji && !text) return;
    const p = r.seats ? r.seats.findIndex(s => s.uid === c.who.uid) : -1;
    this.cast(r, { t: 'chat', uid: c.who.uid, name: c.who.name, p, emoji, text });
  }

  // ---- games: the server keeps the real game, checks every move and sends everyone the same log
  cast(r, o) { for (const p of r.players) this.people.get(p.uid)?.conn?.send(o); }
  on_start(c, m, r) {
    if (!r || r.host !== c.who.uid || (r.game && r.game.phase !== 'over') || this.closed(c)) return;
    const seats = r.players.map(p => ({ uid: p.uid, name: p.name, char: p.char, bot: false }));
    if (r.bots) while (seats.length < r.size) { const ch = CHARS.find(x => !seats.some(s => s.char === x)); seats.push({ uid: null, name: BOTS[ch], char: ch, bot: true }); }
    if (seats.length < MIN) return c.send({ t: 'note', text: `অন্তত ${'০১২৩৪৫৬৭৮৯'[MIN]} জন লাগবে। বন্ধুকে ডাকো, না হলে বট চালু করো` });
    r.seats = seats; r.game = create({ n: seats.length, rnd: secureRnd, rules: r.rules, mode: r.mode }); r.log = [];
    this.refuse(r, 'খেলা শুরু হয়ে গেছে'); r.wait = waitFor(r.game, { t: 'deal' }); this.count('games');
    this.tell(r); this.schedule(r); r.players.forEach(p => this.sendStart(r, p)); this.nearby(); this.sample();
  }
  sendStart(r, p) { const me = r.seats.findIndex(s => s.uid === p.uid); this.people.get(p.uid)?.conn?.send({ t: 'start', s: viewFor(r.game, me), fresh: r.log.length === 0, seats: r.seats, me, left: this.left(r), turnMs: this.turnMs, rules: r.rules, mode: r.mode }); }
  // one move to everybody at the table, each with the state they are allowed to see
  castAct(r, p, a, x) {
    const i = r.log.length - 1, left = this.left(r), seen = publicMove(r.game, a, p);
    for (const q of r.players) { const me = r.seats.findIndex(s => s.uid === q.uid); this.people.get(q.uid)?.conn?.send({ t: 'act', i, p, a: me === p ? a : seen, x: E.publicResult ? E.publicResult(r.game, x, me, p) : x, s: viewFor(r.game, me), left }); }
  }
  left(r) { return Math.max(0, (r.due || 0) - Date.now()); }
  on_act(c, m, r) {
    const p = r?.game ? r.seats.findIndex(s => s.uid === c.who.uid) : -1; if (p < 0 || !m.a) return;
    const a = sanitize(m.a); if (!a || !this.move(r, p, a)) c.send({ t: 'no' });
  }
  on_next(c, m, r) { if (r?.game?.phase !== 'over' || r.host !== c.who.uid) return; if (r.game.over) this.on_start(c, m, r); else this.move(r, -1, { t: 'deal' }); }
  move(r, p, a) {
    const g = r.game, was = g.phase, done = applyMove(g, p, a); if (!done) return false;
    r.wait = waitFor(g, a, done); r.log.push({ p, a }); this.schedule(r); this.castAct(r, p, a, typeof done === 'object' ? done : undefined);
    const now = Date.now(); this.moves.push(now); if (this.moves.length > 4000) this.moves = this.moves.filter(t => now - t < 60_000);
    if (g.phase === 'over' && was !== 'over') this.settle(r).catch(e => console.error('settle', e));
    return true;
  }
  // a round ended: the winner earns coins, everybody else pays a little; a finished match adds a bonus
  async settle(r) {
    const g = r.game, ws = g.winners?.length ? g.winners : [g.winner], C = this.cfg; this.count('rounds');
    for (const [p, s] of r.seats.entries()) {
      if (!isAccount(s.uid)) continue;
      const st = this.people.get(s.uid)?.stats || await this.db.getStats(s.uid); if (!st) continue;
      st.rounds++; if (g.over) st.games++;
      if (ws.includes(p)) { const k = Math.min(C.winMax, Math.max(10, g.prize | 0)) + (g.over ? C.matchBonus : 0); st.round_wins++; st.coins += k; st.won += k; st.best = Math.max(st.best, g.gained | 0); if (g.over) st.wins++; }
      else { const k = Math.min(st.coins, C.loseCoins); st.coins -= k; st.lost += k; }
      await this.save(st);
    }
  }
  // Whoever is a bot, away or too slow gets played for. `keep`: people came or went, the clock goes on.
  schedule(r, keep) {
    const g = r.game; clearTimeout(r.timer);
    if (!g || g.phase === 'over' || !r.players.some(p => p.on)) { r.due = 0; return; }
    const s = r.seats[g.turn], here = !s.bot && r.players.some(x => x.uid === s.uid && x.on), wait = (keep ? 0 : r.wait) * this.pace;
    const think_ = s.bot ? (700 + Math.random() * 700) * this.pace : here ? this.turnMs : 8000 * this.pace;
    const ms = keep && here && r.due > Date.now() ? r.due - Date.now() : wait + think_; r.due = Date.now() + ms; r.timer = setTimeout(() => this.auto(r), ms);
  }
  auto(r) { const g = r.game; if (g.phase === 'over') return; this.move(r, g.turn, think(g, Math.random)); }

  // ---- numbers for the admin panel
  count(k) { const d = today(); if (this.day.date !== d) this.day = { date: d, games: 0, rounds: 0 }; this.day[k]++; }
  sample() { // one point every 10 s at most, kept for an hour; no timer, so an idle server can sleep
    const now = Date.now(), on = [...this.people.values()].filter(p => p.conn).length; this.peak = Math.max(this.peak, on);
    const last = this.history.at(-1), point = { t: now, online: on, rooms: this.rooms.size, playing: [...this.rooms.values()].filter(r => r.game && r.game.phase !== 'over').length };
    if (last && now - last.t < 10_000) Object.assign(last, { online: Math.max(last.online, on), rooms: Math.max(last.rooms, point.rooms), playing: Math.max(last.playing, point.playing) });
    else { this.history.push(point); if (this.history.length > 360) this.history.shift(); }
  }
  async snapshot() {
    this.sample(); const now = Date.now(), on = [...this.people.values()].filter(p => p.conn), mem = globalThis.process?.memoryUsage?.();
    const rooms = [...this.rooms.values()].map(r => { const g = r.game; return { id: r.id, code: r.code, live: r.until > now, host: r.players.find(p => p.uid === r.host)?.name || '', size: r.size, bots: r.bots, net: r.net === 'lan' ? 'LAN' : 'ইন্টারনেট', age: now - (r.made || now), playing: !!g && g.phase !== 'over', round: g?.round || 0, turn: g && g.phase !== 'over' ? r.seats[g.turn]?.name : '', cards: g?.hands ? g.hands.map(h => h.length) : [], seats: (r.seats || r.players).map(s => ({ name: s.name, char: s.char, bot: !!s.bot })), players: r.players.map(p => ({ uid: p.uid, name: p.name, char: p.char, on: p.on, mic: !!p.mic })) }; });
    return { t: 'admin', op: 'snap', at: now, up: now - this.born, online: on.length, accounts: on.filter(p => p.user).length, guests: on.filter(p => !p.user).length, conns: this.conns.size, peak: this.peak,
      rooms, movesMin: this.moves.filter(t => now - t < 60_000).length, day: this.day, history: this.history, mem: mem ? { rss: mem.rss, heap: mem.heapUsed } : null, cfg: this.cfg, settings: SETTINGS,
      totals: await this.db.totals(now - 86_400_000), people: on.slice(0, 200).map(p => ({ uid: p.uid, name: p.name, char: p.char, user: p.user, room: p.room, coins: p.stats?.coins ?? null })) };
  }
  async on_admin(c, m) {
    const op = String(m.op || ''), w = c.who, deny = text => c.send({ t: 'admin', op: 'denied', text });
    // the admin page's own ID and password: no game account needed. A session lasts 7 days.
    if (op === 'login') {
      if (this.limited(c, 'alogin', 5, c.ip)) return deny('অনেকবার চেষ্টা হয়েছে, এক মিনিট পরে দাও');
      const L = this.adminLogin; if (!L?.pass) return deny('সার্ভারে অ্যাডমিন আইডি-পাসওয়ার্ড সেট করা নেই');
      if (!(await same(String(m.user ?? '').trim().toLowerCase(), String(L.user).toLowerCase())) | !(await same(String(m.pass ?? ''), String(L.pass)))) return deny('আইডি বা পাসওয়ার্ড মেলেনি');
      const token = hex(24); await this.db.setKv('admin:' + token, Date.now() + 7 * 86_400_000); c.admin = true;
      c.send({ t: 'admin', op: 'in', token, name: L.user }); return c.send(await this.snapshot());
    }
    if (op === 'resume') {
      const token = String(m.token ?? ''), until = /^[0-9a-f]{48}$/.test(token) ? await this.db.getKv('admin:' + token) : null;
      if (!(until > Date.now())) return c.send({ t: 'admin', op: 'out' });
      c.admin = true; c.send({ t: 'admin', op: 'in', token, name: this.adminLogin?.user || 'admin' }); return c.send(await this.snapshot());
    }
    if (op === 'logout') { if (/^[0-9a-f]{48}$/.test(String(m.token))) await this.db.setKv('admin:' + m.token, 0); c.admin = false; return c.send({ t: 'admin', op: 'out' }); }
    if (op === 'claim') {
      if (!w.stats) return deny('আগে নিজের অ্যাকাউন্টে লগ ইন করো');
      if (this.limited(c, 'claim', 5, c.ip)) return deny('অনেকবার চেষ্টা হয়েছে, এক মিনিট পরে দাও');
      if (!this.adminKey) return deny('সার্ভারে অ্যাডমিন কী সেট করা নেই');
      if (String(m.key ?? '').trim() !== this.adminKey) return deny('কী মেলেনি');
      w.stats.role = 'admin'; await this.db.putStats(w.stats); c.send({ t: 'me', uid: w.uid, user: w.user, name: w.name, char: w.char, admin: true });
    }
    if (!c.admin && w.stats?.role !== 'admin') return c.send({ t: 'admin', op: 'out', text: 'আগে অ্যাডমিন আইডি দিয়ে লগ ইন করো' });
    const ok = text => c.send({ t: 'admin', op: 'ok', text });
    if (op === 'claim' || op === 'snap') return c.send(await this.snapshot());
    if (op === 'players') return c.send({ t: 'admin', op: 'players', q: m.q || '', list: (await this.db.listPlayers({ q: cleanText(m.q, 40), sort: m.sort, limit: 50, offset: m.offset })).map(p => ({ ...p, online: !!this.people.get(p.uid)?.conn })) });
    if (op === 'player') {
      const uid = String(m.uid ?? ''), s = this.people.get(uid)?.stats || await this.db.getStats(uid); if (!s) return deny('খেলোয়াড় পাওয়া যায়নি');
      if (uid === w.uid && (m.role === 'player' || m.banned)) return deny('নিজেকে বাদ দেওয়া যাবে না');
      if (Number.isFinite(+m.coins)) s.coins = Math.max(0, Math.min(1e9, Math.round(+m.coins)));
      if ('banned' in m) s.banned = m.banned ? 1 : 0; if (m.role === 'admin' || m.role === 'player') s.role = m.role;
      await this.save(s); const p = this.people.get(uid);
      if (s.banned && p?.conn) { const pc = p.conn; this.leave(p); pc.send({ t: 'banned', text: 'এই অ্যাকাউন্ট বন্ধ করা হয়েছে' }); await this.guest(pc, { name: p.name, char: p.char }); }
      else if (p?.conn && 'role' in m) p.conn.send({ t: 'me', uid: p.uid, user: p.user, name: p.name, char: p.char, admin: s.role === 'admin' });
      return ok('সেভ হয়েছে');
    }
    if (op === 'close') { const r = this.rooms.get(String(m.id)); if (!r) return deny('রুমটা আর নেই'); for (const p of r.players) { const x = this.people.get(p.uid); if (x) { x.room = null; x.conn?.send({ t: 'closed', text: 'অ্যাডমিন রুমটা বন্ধ করে দিয়েছে' }); } } r.players = []; this.drop(r, 'অ্যাডমিন রুমটা বন্ধ করে দিয়েছে'); this.nearby(); return ok('রুম বন্ধ হয়েছে'); }
    if (op === 'kick') { const p = this.people.get(String(m.uid)); if (!p?.room) return deny('সে কোনো রুমে নেই'); this.leave(p); p.conn?.send({ t: 'closed', text: 'অ্যাডমিন তোমাকে রুম থেকে বের করেছে' }); return ok('বের করা হয়েছে'); }
    if (op === 'config') { this.setCfg(m.cfg || {}); await this.db.setKv('cfg', this.cfg); const pub = this.publicCfg(); for (const x of this.conns) if (x.who) x.send(pub); return ok('সেটিংস সেভ হয়েছে'); }
    if (op === 'announce') { const text = cleanText(m.text, 200); if (!text) return deny('কিছু লেখো'); for (const x of this.conns) if (x.who) x.send({ t: 'news', text }); return ok(`${this.conns.size} জনকে পাঠানো হয়েছে`); }
    deny('অজানা কাজ');
  }
}
