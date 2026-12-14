/**
 * Tests for ensurePasswordChangedAt (server/db.js) and its interaction
 * with authMiddleware (server/middleware/auth.js).
 *
 * All DB work uses throwaway `new Database(':memory:')` instances —
 * server/tests/test.db is never touched here.
 */
const Database = require('better-sqlite3');
const { ensurePasswordChangedAt } = require('../db');

const LEGACY_SCHEMA = `
  CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL,
    phone TEXT,
    email_verified INTEGER DEFAULT 0,
    created_at DATETIME
  )
`;

const MIGRATED_SCHEMA = `
  CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL,
    phone TEXT,
    email_verified INTEGER DEFAULT 0,
    password_changed_at DATETIME,
    created_at DATETIME
  )
`;

function makeLegacyDb() {
  const db = new Database(':memory:');
  db.exec(LEGACY_SCHEMA);
  return db;
}

function makeMigratedDb() {
  const db = new Database(':memory:');
  db.exec(MIGRATED_SCHEMA);
  return db;
}

function insertLegacy(db, { email, createdAt }) {
  return db
    .prepare('INSERT INTO users (email, password, name, role, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(email, 'x', 'Test User', 'student', createdAt);
}

function insertMigrated(db, { email, createdAt, passwordChangedAt }) {
  return db
    .prepare(
      `INSERT INTO users (email, password, name, role, password_changed_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(email, 'x', 'Test User', 'student', passwordChangedAt, createdAt);
}

function getUser(db, id) {
  return db.prepare('SELECT created_at, password_changed_at FROM users WHERE id = ?').get(id);
}

describe('ensurePasswordChangedAt', () => {
  it('adds password_changed_at to a legacy users table that lacks the column', () => {
    const db = makeLegacyDb();
    const { lastInsertRowid } = insertLegacy(db, {
      email: 'legacy@school.test',
      createdAt: '2020-01-01 00:00:00',
    });

    expect(() => ensurePasswordChangedAt(db)).not.toThrow();

    // Column exists and query works after the call
    const row = db
      .prepare('SELECT password_changed_at FROM users WHERE id = ?')
      .get(lastInsertRowid);
    expect(row).toBeDefined();
    // Backfilled from created_at
    expect(row.password_changed_at).toBe('2020-01-01 00:00:00');
    db.close();
  });

  it('backfills password_changed_at from created_at exactly, never from the current time', () => {
    const db = makeLegacyDb();
    const pastCreated = '2019-03-10 08:00:00';
    const { lastInsertRowid } = insertLegacy(db, {
      email: 'past@school.test',
      createdAt: pastCreated,
    });

    ensurePasswordChangedAt(db);

    const row = getUser(db, lastInsertRowid);
    // Exact string equality with created_at — far in the past
    expect(row.password_changed_at).toBe(pastCreated);
    expect(row.password_changed_at).toBe(row.created_at);
    // NOT stamped with "now"
    expect(row.password_changed_at).not.toBe(new Date().toISOString());
    expect(new Date(row.password_changed_at).getTime()).toBeLessThan(
      Date.now() - 365 * 24 * 60 * 60 * 1000
    );
    db.close();
  });

  it('leaves password_changed_at NULL when created_at is NULL', () => {
    const db = makeLegacyDb();
    const { lastInsertRowid } = insertLegacy(db, {
      email: 'no-created-at@school.test',
      createdAt: null,
    });

    ensurePasswordChangedAt(db);

    const row = getUser(db, lastInsertRowid);
    expect(row.created_at).toBeNull();
    expect(row.password_changed_at).toBeNull();
    db.close();
  });

  it('is idempotent — a second run changes nothing and does not throw', () => {
    const db = makeMigratedDb();
    insertMigrated(db, {
      email: 'backfill@school.test',
      createdAt: '2021-06-01 12:00:00',
      passwordChangedAt: null,
    });
    insertMigrated(db, {
      email: 'null-created@school.test',
      createdAt: null,
      passwordChangedAt: null,
    });
    insertMigrated(db, {
      email: 'already-set@school.test',
      createdAt: '2021-06-01 12:00:00',
      passwordChangedAt: '2026-01-01 00:00:00',
    });

    ensurePasswordChangedAt(db);
    const snapshot = JSON.stringify(
      db.prepare('SELECT id, created_at, password_changed_at FROM users ORDER BY id').all()
    );

    expect(() => ensurePasswordChangedAt(db)).not.toThrow();
    const after = JSON.stringify(
      db.prepare('SELECT id, created_at, password_changed_at FROM users ORDER BY id').all()
    );
    expect(after).toBe(snapshot);
    db.close();
  });

  it('never overwrites a non-NULL password_changed_at', () => {
    const db = makeMigratedDb();
    const { lastInsertRowid } = insertMigrated(db, {
      email: 'changed@school.test',
      createdAt: '2020-01-01 00:00:00',
      passwordChangedAt: '2026-01-01 00:00:00',
    });

    ensurePasswordChangedAt(db);

    const row = getUser(db, lastInsertRowid);
    expect(row.password_changed_at).toBe('2026-01-01 00:00:00');
    expect(row.password_changed_at).not.toBe(row.created_at);
    db.close();
  });
});

describe('authMiddleware with NULL password_changed_at', () => {
  it('accepts a valid JWT for a user whose password_changed_at is NULL', async () => {
    const jwt = require('jsonwebtoken');
    const { JWT_SECRET } = require('../config');
    const { db: appDb } = require('../data');
    const { authMiddleware } = require('../middleware/auth');

    const mem = new Database(':memory:');
    mem.exec(MIGRATED_SCHEMA);
    const { lastInsertRowid } = mem
      .prepare(
        `INSERT INTO users (email, password, name, role, password_changed_at, created_at)
         VALUES (?, ?, ?, ?, NULL, ?)`
      )
      .run('null-change@school.test', 'x', 'Null Change', 'student', '2024-01-01 00:00:00');
    const userId = Number(lastInsertRowid);

    const token = jwt.sign(
      { id: userId, role: 'student', email: 'null-change@school.test' },
      JWT_SECRET
    );

    // Route the middleware's user lookup to the in-memory DB
    const spy = vi.spyOn(appDb, 'get').mockImplementation(async (sql, params = []) => {
      if (String(sql).includes('SELECT password_changed_at FROM users WHERE id')) {
        return (
          mem.prepare('SELECT password_changed_at FROM users WHERE id = ?').get(params[0]) ?? null
        );
      }
      return null;
    });

    const req = { headers: { authorization: `Bearer ${token}` } };
    let statusCode = null;
    let jsonBody = null;
    const res = {
      status(code) {
        statusCode = code;
        return this;
      },
      json(payload) {
        jsonBody = payload;
        return this;
      },
    };
    const next = vi.fn();

    try {
      await authMiddleware(req, res, next);
    } finally {
      spy.mockRestore();
      mem.close();
    }

    // No 401 — next() called, req.user populated
    expect(next).toHaveBeenCalledTimes(1);
    expect(statusCode).toBeNull();
    expect(jsonBody).toBeNull();
    expect(req.user).toMatchObject({ id: userId, role: 'student' });
  });
});

describe('backfill timezone stability', () => {
  const originalTz = process.env.TZ;

  afterEach(() => {
    if (originalTz === undefined) delete process.env.TZ;
    else process.env.TZ = originalTz;
  });

  for (const tz of ['Asia/Yangon', 'UTC']) {
    it(`backfill is exact string equality under TZ=${tz}`, () => {
      process.env.TZ = tz;

      const db = makeLegacyDb();

      // Build created_at from LOCAL time components so the value itself
      // depends on TZ — but the assertion is exact string equality, so
      // TZ cannot drift password_changed_at away from created_at.
      const d = new Date(2020, 5, 15, 8, 30, 0);
      const pad = (n) => String(n).padStart(2, '0');
      const localText = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

      const { lastInsertRowid } = insertLegacy(db, {
        email: `tz-${tz.replace(/[^a-z]/gi, '')}@school.test`,
        createdAt: localText,
      });

      ensurePasswordChangedAt(db);

      const row = getUser(db, lastInsertRowid);
      // Exact text equality — no parse/format round-trip that TZ could alter
      expect(row.created_at).toBe(localText);
      expect(row.password_changed_at).toBe(localText);
      expect(row.password_changed_at).toBe(row.created_at);
      db.close();
    });
  }
});
