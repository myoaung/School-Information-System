const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_ANON_KEY;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;

// Hosted runtime detection. Vercel sets VERCEL=1.
const isVercel = process.env.VERCEL === '1' || process.env.VERCEL === 'true';
const isProduction = process.env.NODE_ENV === 'production';

console.log('[supabase.js] SUPABASE_URL:', supabaseUrl ? 'SET' : 'NOT SET');
console.log('[supabase.js] SUPABASE_ANON_KEY:', supabaseKey ? 'SET' : 'NOT SET');

/**
 * Decode a Supabase JWT payload WITHOUT verifying the signature.
 *
 * Used only to read the `role` claim at startup so we can refuse to boot with
 * an anon key in the service-key slot. Never throws, never logs the input.
 *
 * @param {unknown} token
 * @returns {Record<string, unknown> | null} payload, or null if not a JWT
 */
function decodeJwtPayload(token) {
  if (typeof token !== 'string' || token.length === 0) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  if (!parts[1]) return null;
  try {
    const json = Buffer.from(parts[1], 'base64url').toString('utf8');
    const payload = JSON.parse(json);
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
    return payload;
  } catch {
    return null;
  }
}

/**
 * Validate SUPABASE_SERVICE_KEY without ever emitting the key material.
 *
 * Accepted forms:
 * - `sb_secret_...`  — new opaque secret key (not a JWT).
 * - legacy JWT (`eyJ...`) — payload `role` must be `service_role`.
 *
 * Rejected forms:
 * - `sb_publishable_...` — client-side publishable key, never a service key.
 * - any other opaque string — unrecognized format.
 * - a legacy JWT with role `anon` / `authenticated` (or any non-service role).
 *
 * The failure `reason` never contains the key: at most the format prefix.
 *
 * @param {unknown} serviceKey
 * @param {unknown} anonKey
 * @returns {{ok: boolean, checked: 'secret'|'legacy-jwt'|'publishable'|'unknown-format'|'role'|'missing', keyType?: 'secret'|'legacy-jwt', reason?: string}}
 */
function validateServiceKey(serviceKey, anonKey) {
  if (typeof serviceKey !== 'string' || serviceKey.length === 0) {
    return { ok: false, checked: 'missing', reason: 'SUPABASE_SERVICE_KEY is not set' };
  }

  const isSameAsAnon = typeof anonKey === 'string' && anonKey.length > 0 && serviceKey === anonKey;

  // New opaque secret key: role is carried by the key itself, not a JWT claim.
  if (serviceKey.startsWith('sb_secret_')) {
    if (isSameAsAnon) {
      return {
        ok: false,
        checked: 'secret',
        reason: 'SUPABASE_SERVICE_KEY is identical to SUPABASE_ANON_KEY',
      };
    }
    return { ok: true, checked: 'secret', keyType: 'secret' };
  }

  // Publishable key in the service slot: a client-side key, rejected loudly.
  if (serviceKey.startsWith('sb_publishable_')) {
    return {
      ok: false,
      checked: 'publishable',
      reason:
        'SUPABASE_SERVICE_KEY starts with "sb_publishable_" — that is a ' +
        'publishable (client-side) key, not a secret key',
    };
  }

  const payload = decodeJwtPayload(serviceKey);
  if (payload) {
    if (payload.role !== 'service_role') {
      return {
        ok: false,
        checked: 'role',
        reason:
          'SUPABASE_SERVICE_KEY is a JWT whose role claim is "' +
          String(payload.role) +
          '" — expected "service_role"',
      };
    }
    return { ok: true, checked: 'legacy-jwt', keyType: 'legacy-jwt' };
  }

  // Neither sb_secret_ nor a JWT: unknown format. Report the shape, not the
  // value — first 10 chars only (prefix), which is safe for diagnostics.
  const prefix = serviceKey.slice(0, 10);
  return {
    ok: false,
    checked: 'unknown-format',
    reason:
      'SUPABASE_SERVICE_KEY is not a recognized key format (expected ' +
      '"sb_secret_..." or a legacy JWT), starts with "' +
      prefix +
      '"',
  };
}

/**
 * Key type for /api/health: 'secret' | 'legacy-jwt' | null.
 * Never returns any part of the key itself.
 *
 * @param {unknown} serviceKey
 * @param {unknown} anonKey
 * @returns {'secret'|'legacy-jwt'|null}
 */
function serviceKeyType(serviceKey, anonKey) {
  const verdict = validateServiceKey(serviceKey, anonKey);
  return verdict.ok && verdict.keyType ? verdict.keyType : null;
}

/**
 * Refuse to boot when a hosted runtime is missing its Supabase configuration.
 * Without this the app silently falls back to /tmp/school.db, which is empty
 * on Vercel and turns every request into a 500 or a blank result set.
 *
 * Local development (no VERCEL, NODE_ENV !== 'production') is untouched.
 */
function assertHostedRuntimeConfig() {
  if (!isVercel) return;

  const problems = [];
  if (!supabaseUrl) problems.push('SUPABASE_URL is not set');
  if (!supabaseKey) problems.push('SUPABASE_ANON_KEY is not set');
  if (!supabaseServiceKey) {
    problems.push('SUPABASE_SERVICE_KEY is not set');
  } else {
    const verdict = validateServiceKey(supabaseServiceKey, supabaseKey);
    if (!verdict.ok) problems.push(verdict.reason);
  }

  if (problems.length > 0) {
    throw new Error('[supabase.js] Refusing to start on Vercel: ' + problems.join('; '));
  }
}

/**
 * Refuse to boot when the service key cannot run service_role RPCs.
 * The DB revokes execute_select / execute_sql / bind_params from anon and
 * authenticated, so a wrong key here is a guaranteed production outage.
 */
function assertServiceKeyRole() {
  if (!(isVercel || isProduction)) return;
  // Only validate when Supabase is actually configured. A production build
  // running against local SQLite (NODE_ENV=production, no SUPABASE_URL) has
  // no service key to check and must still boot. On Vercel,
  // assertHostedRuntimeConfig above has already required SUPABASE_URL.
  if (!supabaseUrl) return;
  const verdict = validateServiceKey(supabaseServiceKey, supabaseKey);
  if (!verdict.ok) {
    throw new Error('[supabase.js] Refusing to start: ' + verdict.reason);
  }
}

// Fail fast, before any client is constructed.
assertHostedRuntimeConfig();
assertServiceKeyRole();

// Check if Supabase is configured
const isSupabaseConfigured = !!(supabaseUrl && supabaseKey);

let supabase = null;
let supabaseAdmin = null;

if (isSupabaseConfigured) {
  // Client with anon key (respects RLS)
  supabase = createClient(supabaseUrl, supabaseKey, {
    auth: {
      autoRefreshToken: true,
      persistSession: false,
    },
  });

  // Admin client with service key (bypasses RLS) — for migrations, seeding
  if (supabaseServiceKey) {
    supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }

  console.log('✅ Supabase client initialized');
} else {
  console.log('ℹ️  Supabase not configured — using SQLite');
}

module.exports = {
  supabase,
  supabaseAdmin,
  isSupabaseConfigured,
  getSupabase: () => supabase,
  getSupabaseAdmin: () => supabaseAdmin,
  // Exported for unit tests and for migrate.js / tooling to re-check.
  decodeJwtPayload,
  validateServiceKey,
  serviceKeyType,
};
