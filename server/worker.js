// The same hub on Cloudflare: static files come from its CDN, rooms & SQLite accounts live in one Durable Object
import { DurableObject } from 'cloudflare:workers';
import { Hub } from './hub.js';
import { PLAYERS_SQL, playersApi } from './players-sql.js';

function createDurableSqlStore(storage) {
  const sql = storage.sql;
  sql.exec(`
    CREATE TABLE IF NOT EXISTS users (
      user TEXT PRIMARY KEY,
      uid TEXT NOT NULL UNIQUE,
      salt TEXT NOT NULL,
      hash TEXT NOT NULL,
      name TEXT NOT NULL,
      char TEXT NOT NULL DEFAULT 'cat',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      last_seen INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user);
    CREATE INDEX IF NOT EXISTS idx_sessions_last_seen ON sessions(last_seen);
  `);

  sql.exec(PLAYERS_SQL);
  const players = playersApi((q, ...a) => sql.exec(q, ...a).toArray(), (q, ...a) => sql.exec(q, ...a));
  return {
    ...players,
    async getUser(user) {
      const row = sql.exec('SELECT uid, user, salt, hash, name, char, created_at, updated_at FROM users WHERE user = ?', user).toArray()[0];
      if (row) return row;
      // Lazy migration from legacy KV storage if any account existed before SQLite
      const legacy = await storage.get('u:' + user);
      if (!legacy) return null;
      const now = Date.now();
      sql.exec('INSERT OR IGNORE INTO users (user, uid, salt, hash, name, char, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        user, legacy.uid, legacy.salt, legacy.hash, legacy.name || user, legacy.char || 'cat', now, now);
      await storage.delete('u:' + user);
      return { ...legacy, user };
    },
    async createUser({ uid, user, salt, hash, name, char }) {
      const now = Date.now();
      const cursor = sql.exec(
        'INSERT OR IGNORE INTO users (user, uid, salt, hash, name, char, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        user, uid, salt, hash, name, char, now, now
      );
      return cursor.rowsWritten > 0;
    },
    async updateProfile(user, { name, char }) {
      sql.exec('UPDATE users SET name = ?, char = ?, updated_at = ? WHERE user = ?', name, char, Date.now(), user);
    },
    async createSession(token, user) {
      const now = Date.now();
      sql.exec('INSERT OR REPLACE INTO sessions (token, user, created_at, last_seen) VALUES (?, ?, ?, ?)', token, user, now, now);
    },
    async resumeSession(token) {
      const row = sql.exec(
        'SELECT u.uid, u.user, u.name, u.char FROM sessions s JOIN users u ON s.user = u.user WHERE s.token = ?',
        token
      ).toArray()[0];
      if (row) {
        sql.exec('UPDATE sessions SET last_seen = ? WHERE token = ?', Date.now(), token);
        return row;
      }
      // Lazy migration from legacy KV session
      const legacy = await storage.get('s:' + token);
      if (!legacy?.user) return null;
      const user = await this.getUser(legacy.user);
      if (!user) return null;
      await this.createSession(token, user.user);
      await storage.delete('s:' + token);
      return { uid: user.uid, user: user.user, name: user.name, char: user.char };
    },
    async deleteSession(token) {
      sql.exec('DELETE FROM sessions WHERE token = ?', token);
      await storage.delete('s:' + token);
    },
  };
}

export class RunoHub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.hub = new Hub({ store: createDurableSqlStore(ctx.storage), adminKey: env.ADMIN_KEY || '', adminLogin: env.ADMIN_PASS ? { user: env.ADMIN_USER || 'admin', pass: env.ADMIN_PASS } : null });
  }
  async fetch(req) {
    const ip = req.headers.get('cf-connecting-ip') || 'local', net = ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip; // devices on one hotspot share one address
    const { 0: client, 1: ws } = new WebSocketPair(); ws.accept();
    const c = this.hub.open(m => ws.send(m), net, ip); if (c.refused) { ws.close(1013, 'busy'); return new Response(null, { status: 101, webSocket: client }); }
    ws.addEventListener('message', e => { if (typeof e.data === 'string') c.message(e.data); });
    ws.addEventListener('close', () => c.close()); ws.addEventListener('error', () => c.close());
    return new Response(null, { status: 101, webSocket: client });
  }
}
export default {
  async fetch(req, env) {
    const path = new URL(req.url).pathname;
    if (path.startsWith('/admin') && !path.includes('.')) return env.ASSETS.fetch(new Request(new URL('/admin/', req.url), req)); // every admin link is the admin page
    if (path !== '/ws') return env.ASSETS.fetch(req);
    if (req.headers.get('upgrade') !== 'websocket') return new Response('WebSocket only', { status: 426 });
    return env.HUB.get(env.HUB.idFromName('main')).fetch(req);
  },
};
