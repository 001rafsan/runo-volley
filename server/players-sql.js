// Player records (coins, wins, role, ban) and server settings, on any SQLite: node:sqlite or a Cloudflare Durable Object.
// all(sql, ...args) returns rows; run(sql, ...args) changes rows.
export const PLAYERS_SQL = `
  CREATE TABLE IF NOT EXISTS players (
    uid TEXT PRIMARY KEY, user TEXT, name TEXT, char TEXT,
    coins INTEGER NOT NULL DEFAULT 0, won INTEGER NOT NULL DEFAULT 0, lost INTEGER NOT NULL DEFAULT 0,
    games INTEGER NOT NULL DEFAULT 0, wins INTEGER NOT NULL DEFAULT 0, rounds INTEGER NOT NULL DEFAULT 0, round_wins INTEGER NOT NULL DEFAULT 0,
    solo INTEGER NOT NULL DEFAULT 0, solo_wins INTEGER NOT NULL DEFAULT 0, best INTEGER NOT NULL DEFAULT 0,
    role TEXT NOT NULL DEFAULT 'player', banned INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, last_seen INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_players_coins ON players(coins);
  CREATE INDEX IF NOT EXISTS idx_players_seen ON players(last_seen);
  CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL);
`;
const COLS = ['uid', 'user', 'name', 'char', 'coins', 'won', 'lost', 'games', 'wins', 'rounds', 'round_wins', 'solo', 'solo_wins', 'best', 'role', 'banned', 'created_at', 'last_seen'];
const SORT = { coins: 'coins DESC', seen: 'last_seen DESC', new: 'created_at DESC', wins: 'wins DESC, round_wins DESC' };

export function playersApi(all, run) {
  return {
    async getStats(uid) { return all('SELECT * FROM players WHERE uid = ?', uid)[0] || null; },
    async putStats(p) {
      run(`INSERT OR REPLACE INTO players (${COLS.join(', ')}) VALUES (${COLS.map(() => '?').join(', ')})`, ...COLS.map(k => p[k] ?? (k === 'role' ? 'player' : ['user', 'name', 'char'].includes(k) ? null : 0)));
    },
    async listPlayers({ q = '', sort = 'seen', limit = 50, offset = 0 } = {}) {
      const like = `%${String(q).replace(/[%_]/g, '')}%`;
      return all(`SELECT * FROM players WHERE (user LIKE ? OR name LIKE ? OR uid = ?) ORDER BY ${SORT[sort] || SORT.seen} LIMIT ? OFFSET ?`, like, like, String(q), Math.min(200, limit | 0 || 50), Math.max(0, offset | 0));
    },
    async rankOf(coins) { return (all('SELECT COUNT(*) AS n FROM players WHERE coins > ? AND banned = 0', coins)[0]?.n ?? 0) + 1; },
    async totals(since) {
      const r = all('SELECT COUNT(*) AS players, COALESCE(SUM(coins), 0) AS coins, COALESCE(SUM(games), 0) AS games, COALESCE(SUM(rounds), 0) AS rounds, COALESCE(SUM(banned), 0) AS banned, SUM(CASE WHEN created_at > ? THEN 1 ELSE 0 END) AS fresh, SUM(CASE WHEN last_seen > ? THEN 1 ELSE 0 END) AS active FROM players', since, since)[0] || {};
      return { players: r.players || 0, coins: r.coins || 0, games: r.games || 0, rounds: r.rounds || 0, banned: r.banned || 0, fresh: r.fresh || 0, active: r.active || 0 };
    },
    async getKv(k) { const v = all('SELECT v FROM kv WHERE k = ?', k)[0]?.v; return v == null ? null : JSON.parse(v); },
    async setKv(k, v) { run('INSERT OR REPLACE INTO kv (k, v) VALUES (?, ?)', k, JSON.stringify(v)); },
  };
}

// Same calls kept in memory, for tests and a store without SQL
export function memoryPlayers() {
  const players = new Map(), kv = new Map(), sorters = { coins: (a, b) => b.coins - a.coins, seen: (a, b) => b.last_seen - a.last_seen, new: (a, b) => b.created_at - a.created_at, wins: (a, b) => b.wins - a.wins };
  return {
    async getStats(uid) { const p = players.get(uid); return p ? { ...p } : null; },
    async putStats(p) { players.set(p.uid, { ...p }); },
    async listPlayers({ q = '', sort = 'seen', limit = 50, offset = 0 } = {}) { return [...players.values()].filter(p => !q || p.uid === q || `${p.user} ${p.name}`.includes(q)).sort(sorters[sort] || sorters.seen).slice(offset, offset + limit).map(p => ({ ...p })); },
    async rankOf(coins) { return [...players.values()].filter(p => p.coins > coins && !p.banned).length + 1; },
    async totals(since) { const l = [...players.values()], sum = k => l.reduce((s, p) => s + (p[k] || 0), 0); return { players: l.length, coins: sum('coins'), games: sum('games'), rounds: sum('rounds'), banned: sum('banned'), fresh: l.filter(p => p.created_at > since).length, active: l.filter(p => p.last_seen > since).length }; },
    async getKv(k) { return kv.has(k) ? structuredClone(kv.get(k)) : null; },
    async setKv(k, v) { kv.set(k, structuredClone(v)); },
  };
}
