const request = require('supertest');

// Top-level import runs under NODE_ENV=test (limiters skipped — that path is
// asserted below). The exported policy function is the single switch
// server/index.js uses to decide between noopLimiter and real rateLimit.
const app = require('../index');
const shouldSkipRateLimit = app.shouldSkipRateLimit;

const ENV_KEYS = [
  'E2E',
  'VERCEL',
  'NODE_ENV',
  'JWT_SECRET',
  'SUPABASE_URL',
  'SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_KEY',
];

describe('shouldSkipRateLimit policy', () => {
  it('is exported by server/index.js', () => {
    expect(typeof shouldSkipRateLimit).toBe('function');
  });

  it('skips for a local Playwright run (E2E=1, no NODE_ENV=production, no VERCEL)', () => {
    expect(shouldSkipRateLimit({ E2E: '1', NODE_ENV: 'development' })).toBe(true);
    expect(shouldSkipRateLimit({ E2E: '1' })).toBe(true);
    expect(shouldSkipRateLimit({ E2E: '1', NODE_ENV: '' })).toBe(true);
  });

  it('does NOT skip when E2E=1 together with NODE_ENV=production', () => {
    expect(shouldSkipRateLimit({ E2E: '1', NODE_ENV: 'production' })).toBe(false);
  });

  it('does NOT skip when E2E=1 together with VERCEL set', () => {
    expect(shouldSkipRateLimit({ E2E: '1', VERCEL: '1', NODE_ENV: 'development' })).toBe(false);
    expect(shouldSkipRateLimit({ E2E: '1', VERCEL: 'true' })).toBe(false);
  });

  it('does NOT skip when E2E is absent or not exactly "1"', () => {
    expect(shouldSkipRateLimit({ NODE_ENV: 'production' })).toBe(false);
    expect(shouldSkipRateLimit({ NODE_ENV: 'development' })).toBe(false);
    expect(shouldSkipRateLimit({ E2E: '0', NODE_ENV: 'development' })).toBe(false);
    expect(shouldSkipRateLimit({ E2E: 'true', NODE_ENV: 'development' })).toBe(false);
  });

  it('always skips under NODE_ENV=test, with or without E2E', () => {
    expect(shouldSkipRateLimit({ NODE_ENV: 'test' })).toBe(true);
    expect(shouldSkipRateLimit({ NODE_ENV: 'test', E2E: '1' })).toBe(true);
    expect(shouldSkipRateLimit({ NODE_ENV: 'test', VERCEL: '1' })).toBe(true);
  });
});

describe('auth limiter actually active despite E2E=1 (integration)', () => {
  let savedEnv;

  beforeAll(() => {
    savedEnv = {};
    for (const key of ENV_KEYS) savedEnv[key] = process.env[key];
  });

  afterEach(() => {
    for (const key of ENV_KEYS) {
      if (savedEnv[key] === undefined) delete process.env[key];
      else process.env[key] = savedEnv[key];
    }
    vi.resetModules();
  });

  // Load a fresh server/index.js built from `extra` env. config.js exits the
  // process if NODE_ENV=production has no JWT_SECRET, so one is always set.
  async function loadAppWithEnv(extra) {
    vi.resetModules();
    for (const key of ENV_KEYS) delete process.env[key];
    Object.assign(process.env, extra);
    const mod = await import('../index.js');
    return mod.default || mod;
  }

  // The auth limiter allows 20 requests per window; the 21st must be blocked
  // with the limiter's own message. The account-lockout middleware also
  // answers 429 but with a different body, so the message disambiguates.
  async function expectAuthLimiterActive(loadedApp) {
    let blockedAt = null;
    for (let i = 1; i <= 25 && blockedAt === null; i++) {
      const res = await request(loadedApp)
        .post('/api/auth/login')
        .send({ email: 'limiter-probe@example.com', password: 'wrong-password' });
      if (res.status === 429 && /15 minutes/.test(String(res.body?.error || ''))) {
        blockedAt = i;
      }
    }
    expect(blockedAt).toBe(21);
  }

  it('E2E=1 + NODE_ENV=production still enforces the auth rate limiter', async () => {
    const loaded = await loadAppWithEnv({
      NODE_ENV: 'production',
      E2E: '1',
      JWT_SECRET: 'rate-limit-policy-test-secret',
      // No SUPABASE_* — production boot guard allows that (SQLite mode).
    });
    await expectAuthLimiterActive(loaded);
  }, 60000);

  it('contrast: local E2E=1 (no production, no VERCEL) leaves the limiter skipped', async () => {
    const loaded = await loadAppWithEnv({
      NODE_ENV: 'development',
      E2E: '1',
      JWT_SECRET: 'rate-limit-policy-test-secret',
    });
    // Same probe: 25 requests must NEVER hit the auth limiter's message,
    // proving the probes above discriminate an active limiter.
    let limiterHit = false;
    for (let i = 1; i <= 25 && !limiterHit; i++) {
      const res = await request(loaded)
        .post('/api/auth/login')
        .send({ email: 'limiter-probe@example.com', password: 'wrong-password' });
      if (res.status === 429 && /15 minutes/.test(String(res.body?.error || ''))) {
        limiterHit = true;
      }
    }
    expect(limiterHit).toBe(false);
  }, 60000);

  it('E2E=1 + VERCEL=1 still enforces the auth rate limiter', async () => {
    const loaded = await loadAppWithEnv({
      NODE_ENV: 'development',
      E2E: '1',
      VERCEL: '1',
      JWT_SECRET: 'rate-limit-policy-test-secret',
      // Hosted boot guard requires Supabase config on Vercel; fake local
      // values satisfy it without contacting anything.
      SUPABASE_URL: 'http://127.0.0.1:54321',
      SUPABASE_ANON_KEY: 'sb_publishable_ratelimittest',
      SUPABASE_SERVICE_KEY: 'sb_secret_ratelimittest',
    });
    await expectAuthLimiterActive(loaded);
  }, 60000);
});
