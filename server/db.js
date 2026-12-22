// SQLite database for user accounts and sessions (Node built-in node:sqlite, zero dependencies).
// Uses WAL mode, indexed lookups, and prepared statements for sub-millisecond profile/login operations.
import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync, readFileSync, renameSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { PLAYERS_SQL, playersApi } from './players-sql.js';

const SESSION_TTL_MS = 90 * 24 * 60 * 60 * 1000; // 90 days

export function openDb(dir = process.env.RUNO_DATA || join(homedir(), '.runo'), filename = 'runo-volley.db') {
  const isMemory = dir === ':memory:' || filename === ':memory:';
  const dbPath = isMemory ? ':memory:' : join(dir, filename);
  if (!isMemory) mkdirSync(dir, { recursive: true });

  const db = new DatabaseSync(dbPath);
  if (!isMemory) {
    db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;');
  }
  db.exec(`
    PRAGMA temp_store = MEMORY;
    PRAGMA foreign_keys = ON;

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
      user TEXT NOT NULL REFERENCES users(user) ON DELETE CASCADE,
      created_at INTEGER NOT NULL,
      last_seen INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user);
    CREATE INDEX IF NOT EXISTS idx_sessions_last_seen ON sessions(last_seen);
  `);

  db.exec(PLAYERS_SQL);
  const cache = new Map(), prep = sql => cache.get(sql) || cache.set(sql, db.prepare(sql)).get(sql);
  const players = playersApi((sql, ...a) => prep(sql).all(...a), (sql, ...a) => prep(sql).run(...a));

  // Prepared statements compiled once for fast indexed lookups
  const stmts = {
    getUser: db.prepare('SELECT uid, user, salt, hash, name, char, created_at, updated_at FROM users WHERE user = ?'),
    insertUser: db.prepare(`
      INSERT OR IGNORE INTO users (user, uid, salt, hash, name, char, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `),
    updateProfile: db.prepare('UPDATE users SET name = ?, char = ?, updated_at = ? WHERE user = ?'),
    insertSession: db.prepare(`
      INSERT OR REPLACE INTO sessions (token, user, created_at, last_seen)
      VALUES (?, ?, ?, ?)
    `),
    resumeSession: db.prepare(`
      SELECT u.uid, u.user, u.name, u.char
      FROM sessions s
      JOIN users u ON s.user = u.user
      WHERE s.token = ?
    `),
    touchSession: db.prepare('UPDATE sessions SET last_seen = ? WHERE token = ?'),
    deleteSession: db.prepare('DELETE FROM sessions WHERE token = ?'),
    pruneSessions: db.prepare('DELETE FROM sessions WHERE last_seen < ?'),
  };

  // One-time automatic migration from legacy accounts.json if present
  if (!isMemory) {
    const legacyFile = join(dir, 'accounts.json');
    if (existsSync(legacyFile)) {
      try {
        const raw = JSON.parse(readFileSync(legacyFile, 'utf8'));
        const now = Date.now();
        db.exec('BEGIN');
        try {
          for (const [k, v] of Object.entries(raw)) {
            if (k.startsWith('u:') && v && v.uid && v.salt && v.hash) {
              const user = k.slice(2);
              stmts.insertUser.run(user, v.uid, v.salt, v.hash, v.name || user, v.char || 'cat', now, now);
            }
          }
          for (const [k, v] of Object.entries(raw)) {
            if (k.startsWith('s:') && v && v.user) {
              const token = k.slice(2);
              if (stmts.getUser.get(v.user)) {
                stmts.insertSession.run(token, v.user, now, now);
              }
            }
          }
          db.exec('COMMIT');
          renameSync(legacyFile, legacyFile + '.bak');
        } catch (err) {
          db.exec('ROLLBACK');
          throw err;
        }
      } catch (err) {
        console.error('Failed to migrate legacy accounts.json:', err.message);
      }
    }
  }

  // Prune expired sessions on startup to keep indexes compact
  stmts.pruneSessions.run(Date.now() - SESSION_TTL_MS);

  return {
    ...players,
    path: dbPath,
    async getUser(user) {
      return stmts.getUser.get(user) || null;
    },
    async createUser({ uid, user, salt, hash, name, char }) {
      const now = Date.now();
      const res = stmts.insertUser.run(user, uid, salt, hash, name, char, now, now);
      return res.changes > 0;
    },
    async updateProfile(user, { name, char }) {
      stmts.updateProfile.run(name, char, Date.now(), user);
    },
    async createSession(token, user) {
      const now = Date.now();
      stmts.insertSession.run(token, user, now, now);
    },
    async resumeSession(token) {
      const row = stmts.resumeSession.get(token);
      if (!row) return null;
      stmts.touchSession.run(Date.now(), token);
      return row;
    },
    async deleteSession(token) {
      stmts.deleteSession.run(token);
    },
    close() {
      db.close();
    },
  };
}
