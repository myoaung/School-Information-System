/**
 * Database Abstraction Layer
 * Supports SQLite (local dev) and Supabase (production)
 *
 * Usage:
 *   const { db } = require('./data');
 *   const users = await db.all('SELECT * FROM users');
 *   const user = await db.get('SELECT * FROM users WHERE id = ?', [id]);
 *   const result = await db.run('INSERT INTO users ...', [params]);
 *
 * SECURITY: All Supabase queries use parameterized RPC calls ($1, $2 placeholders)
 * to prevent SQL injection. Never interpolate user input into SQL strings.
 */

const Database = require('better-sqlite3');
const path = require('path');
const { supabase, supabaseAdmin, isSupabaseConfigured } = require('./supabase');

// ─── SQLite Setup ───────────────────────────────────────────────
const DB_PATH =
  process.env.DB_PATH ||
  (process.env.VERCEL ? path.join('/tmp', 'school.db') : path.join(__dirname, 'school.db'));

let sqliteDb;

function getSqliteDb() {
  if (!sqliteDb) {
    sqliteDb = new Database(DB_PATH);
    sqliteDb.pragma('journal_mode = WAL');
    sqliteDb.pragma('foreign_keys = ON');
  }
  return sqliteDb;
}

/**
 * Client for the execute_select / execute_sql RPCs.
 * Migration 034_secure_rpc.sql revokes those functions from anon and
 * authenticated — only service_role may call them. There is deliberately
 * no fallback to the anon client: a missing SUPABASE_SERVICE_KEY fails
 * loudly here instead of returning "permission denied" per request.
 * @returns {object} supabaseAdmin client
 */
function rpcClient() {
  if (!supabaseAdmin) {
    throw new Error(
      'SUPABASE_SERVICE_KEY is not set — execute_select/execute_sql require the service-key client'
    );
  }
  return supabaseAdmin;
}

// ─── Unified Database Interface ─────────────────────────────────

const db = {
  /**
   * Get database instance (for backward compatibility)
   */
  getInstance() {
    if (isSupabaseConfigured) {
      return this; // Return our abstraction layer
    }
    return getSqliteDb();
  },

  /**
   * Convert SQLite-style `?` placeholders to PostgreSQL `$1, $2` style
   * @param {string} sql - SQL with `?` placeholders
   * @returns {string} SQL with `$1, $2` placeholders
   */
  _toParamQuery(sql) {
    let i = 0;
    return sql.replace(/\?/g, () => `$${++i}`);
  },

  /**
   * Run a query that returns multiple rows
   * @param {string} sql - SQL query
   * @param {Array} params - Query parameters
   * @returns {Promise<Array>} Array of rows
   */
  async all(sql, params = []) {
    if (!isSupabaseConfigured) {
      // SQLite — synchronous
      return getSqliteDb()
        .prepare(sql)
        .all(...params);
    }

    // Supabase — parameterized query via RPC
    // SECURITY: Uses $1, $2 placeholders + params array — no string interpolation
    const paramQuery = this._toParamQuery(sql);

    const { data, error } = await rpcClient().rpc('execute_select', {
      query: paramQuery,
      params: params.map((p) => (p === null || p === undefined ? null : String(p))),
    });

    if (error) {
      console.error(
        '[DB] execute_select error:',
        error.message,
        'SQL:',
        paramQuery.substring(0, 200)
      );
      throw error;
    }

    // RPC returns JSONB — parse if needed
    if (Array.isArray(data)) return data;
    if (data && typeof data === 'object') {
      if (data.error) {
        console.error('[DB] Query error:', data.error, 'SQL:', paramQuery.substring(0, 200));
        throw new Error(data.error);
      }
      return [data];
    }
    return [];
  },

  /**
   * Run a query that returns a single row
   * @param {string} sql - SQL query
   * @param {Array} params - Query parameters
   * @returns {Promise<Object|null>} Single row or null
   */
  async get(sql, params = []) {
    if (!isSupabaseConfigured) {
      // SQLite — synchronous
      return getSqliteDb()
        .prepare(sql)
        .get(...params);
    }

    // Supabase
    const rows = await this.all(sql, params);
    return rows?.[0] || null;
  },

  /**
   * Run a query that modifies data (INSERT, UPDATE, DELETE)
   * @param {string} sql - SQL query
   * @param {Array} params - Query parameters
   * @returns {Promise<Object>} Result with lastInsertRowid and changes
   */
  async run(sql, params = []) {
    if (!isSupabaseConfigured) {
      // SQLite — synchronous
      const result = getSqliteDb()
        .prepare(sql)
        .run(...params);
      return {
        lastInsertRowid: result.lastInsertRowid,
        changes: result.changes,
      };
    }

    // Supabase — use parameterized queries via RPC
    // SECURITY: Uses $1, $2 placeholders + params array — no string interpolation
    // Automatically append RETURNING id to INSERT statements so callers get lastInsertRowid
    const normalizedSql = sql.trim().replace(/\s+/g, ' ');
    const isInsert = /^INSERT\s+INTO/i.test(normalizedSql);
    const hasReturning = /\bRETURNING\b/i.test(normalizedSql);
    const finalSql = isInsert && !hasReturning ? `${sql} RETURNING id` : sql;
    const paramQuery = this._toParamQuery(finalSql);

    const { data, error } = await rpcClient().rpc('execute_sql', {
      query: paramQuery,
      params: params.map((p) => (p === null || p === undefined ? null : String(p))),
    });

    if (error) throw error;

    // Check for error in response
    if (data && typeof data === 'object' && data.error) {
      throw new Error(data.error);
    }

    // Handle RETURNING clause results (array of inserted/updated rows)
    if (Array.isArray(data) && data.length > 0) {
      return {
        lastInsertRowid: data[0].id,
        changes: 1,
      };
    }

    return { changes: 1 };
  },

  /**
   * Execute multiple statements in a transaction
   * @param {Function} fn - Function that receives db and runs queries
   * @returns {Promise<any>} Result of the function
   */
  async transaction(fn) {
    if (!isSupabaseConfigured) {
      // SQLite transaction
      return getSqliteDb().transaction(fn)(this);
    }

    // Supabase doesn't have native transactions — run sequentially
    return fn(this);
  },

  /**
   * Execute raw SQL (for migrations)
   * @param {string} sql - SQL statement(s)
   */
  async exec(sql) {
    if (!isSupabaseConfigured) {
      return getSqliteDb().exec(sql);
    }

    // Supabase — split by semicolons and execute each
    const statements = sql.split(';').filter((s) => s.trim());
    for (const stmt of statements) {
      if (stmt.trim()) {
        const { error } = await rpcClient().rpc('execute_sql', { query: stmt });
        if (error) {
          console.error('Migration error:', error);
          throw error;
        }
      }
    }
  },

  /**
   * Check if table exists
   * @param {string} tableName
   * @returns {Promise<boolean>}
   */
  async tableExists(tableName) {
    if (!isSupabaseConfigured) {
      const result = getSqliteDb()
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?")
        .get(tableName);
      return !!result;
    }

    const { data, error } = await supabase.from(tableName).select('*').limit(1);

    return !error;
  },

  /**
   * Get row count for a table
   * @param {string} tableName
   * @returns {Promise<number>}
   */
  async count(tableName) {
    if (!isSupabaseConfigured) {
      // SECURITY: Validate table name to prevent SQL injection
      if (!/^[a-z_][a-z0-9_]*$/i.test(tableName)) {
        throw new Error(`Invalid table name: ${tableName}`);
      }
      const result = getSqliteDb().prepare(`SELECT COUNT(*) as count FROM ${tableName}`).get();
      return result.count;
    }

    const { count, error } = await supabase
      .from(tableName)
      .select('*', { count: 'exact', head: true });

    if (error) throw error;
    return count || 0;
  },
};

module.exports = { db };
