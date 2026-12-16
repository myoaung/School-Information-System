const { decodeJwtPayload, validateServiceKey, serviceKeyType } = require('../supabase');

// Build a structurally valid JWT. Signature is never checked by the guard, so
// the third segment is a placeholder — no real secret is involved anywhere.
const makeJwt = (payload) =>
  [
    Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url'),
    Buffer.from(JSON.stringify(payload)).toString('base64url'),
    'signature-placeholder',
  ].join('.');

const ANON_JWT = makeJwt({ role: 'anon', iss: 'supabase', iat: 1, exp: 9999999999 });
const SERVICE_JWT = makeJwt({ role: 'service_role', iss: 'supabase', iat: 1, exp: 9999999999 });
const OPAQUE_ANON = 'sb_publishable_abcdefghijklmnopqrstuvwxyz012345';
const OPAQUE_SERVICE = 'sb_secret_abcdefghijklmnopqrstuvwxyz01234567';

describe('decodeJwtPayload', () => {
  it('decodes a service_role JWT payload', () => {
    const payload = decodeJwtPayload(SERVICE_JWT);
    expect(payload).not.toBeNull();
    expect(payload.role).toBe('service_role');
  });

  it('decodes an anon JWT payload', () => {
    const payload = decodeJwtPayload(ANON_JWT);
    expect(payload).not.toBeNull();
    expect(payload.role).toBe('anon');
  });

  it('returns null for a malformed token (bad JSON payload)', () => {
    const broken = ['aaa', 'bm90LWpzb24', 'ccc'].join('.');
    expect(decodeJwtPayload(broken)).toBeNull();
  });

  it('returns null for a token with the wrong number of segments', () => {
    expect(decodeJwtPayload('onlyonepart')).toBeNull();
    expect(decodeJwtPayload('one.two')).toBeNull();
    expect(decodeJwtPayload('one.two.three.four')).toBeNull();
  });

  it('returns null for missing or non-string input', () => {
    expect(decodeJwtPayload(undefined)).toBeNull();
    expect(decodeJwtPayload(null)).toBeNull();
    expect(decodeJwtPayload('')).toBeNull();
    expect(decodeJwtPayload(12345)).toBeNull();
    expect(decodeJwtPayload({})).toBeNull();
  });

  it('returns null when the payload is not an object', () => {
    const arr = Buffer.from('[1,2,3]').toString('base64url');
    expect(decodeJwtPayload(['a', arr, 'c'].join('.'))).toBeNull();
  });
});

describe('validateServiceKey', () => {
  it('accepts an sb_secret_ key as a service-level key', () => {
    expect(validateServiceKey(OPAQUE_SERVICE, OPAQUE_ANON)).toEqual({
      ok: true,
      checked: 'secret',
      keyType: 'secret',
    });
  });

  it('rejects an sb_publishable_ key with a clear error', () => {
    const verdict = validateServiceKey(OPAQUE_ANON, OPAQUE_ANON);
    expect(verdict.ok).toBe(false);
    expect(verdict.checked).toBe('publishable');
    expect(verdict.reason).toContain('sb_publishable_');
    expect(verdict.reason).toContain('not a secret key');
  });

  it('accepts a legacy service_role JWT', () => {
    expect(validateServiceKey(SERVICE_JWT, ANON_JWT)).toEqual({
      ok: true,
      checked: 'legacy-jwt',
      keyType: 'legacy-jwt',
    });
  });

  it('rejects a legacy JWT with role anon or authenticated', () => {
    const anonVerdict = validateServiceKey(ANON_JWT, ANON_JWT);
    expect(anonVerdict.ok).toBe(false);
    expect(anonVerdict.checked).toBe('role');
    expect(anonVerdict.reason).toContain('"anon"');
    expect(anonVerdict.reason).toContain('service_role');

    const authenticated = makeJwt({ role: 'authenticated' });
    const authVerdict = validateServiceKey(authenticated, ANON_JWT);
    expect(authVerdict.ok).toBe(false);
    expect(authVerdict.checked).toBe('role');
    expect(authVerdict.reason).toContain('"authenticated"');
  });

  it('rejects a JWT carrying any other role', () => {
    const verdict = validateServiceKey(makeJwt({ role: 'other' }), ANON_JWT);
    expect(verdict.ok).toBe(false);
    expect(verdict.reason).toContain('"other"');
  });

  it('rejects an unrecognized opaque key format', () => {
    const verdict = validateServiceKey('random-opaque-string-not-a-jwt', ANON_JWT);
    expect(verdict.ok).toBe(false);
    expect(verdict.checked).toBe('unknown-format');
    expect(verdict.reason).toContain('not a recognized key format');
    // Only the first 10 chars may appear.
    expect(verdict.reason).toContain('random-op');
    expect(verdict.reason).not.toContain('random-opaque-string-not-a-jwt');
  });

  it('rejects a missing key', () => {
    for (const missing of [undefined, null, '', 0]) {
      const verdict = validateServiceKey(missing, ANON_JWT);
      expect(verdict.ok).toBe(false);
      expect(verdict.checked).toBe('missing');
      expect(verdict.reason).toBe('SUPABASE_SERVICE_KEY is not set');
    }
  });

  it('never echoes the key material in the failure reason', () => {
    const keys = [ANON_JWT, OPAQUE_ANON, OPAQUE_SERVICE, SERVICE_JWT, 'mystery-key'];
    for (const key of keys) {
      const verdict = validateServiceKey(key, ANON_JWT);
      expect(verdict.reason || '').not.toContain(key);
      // Also no partial leak of the JWT payload segment.
      const segment = key.split('.')[1];
      if (segment) expect(verdict.reason || '').not.toContain(segment);
    }
  });
});

describe('serviceKeyType', () => {
  it('reports secret for an sb_secret_ key', () => {
    expect(serviceKeyType(OPAQUE_SERVICE, OPAQUE_ANON)).toBe('secret');
  });

  it('reports legacy-jwt for a service_role JWT', () => {
    expect(serviceKeyType(SERVICE_JWT, ANON_JWT)).toBe('legacy-jwt');
  });

  it('reports null for missing, publishable, or invalid keys', () => {
    expect(serviceKeyType(undefined, ANON_JWT)).toBeNull();
    expect(serviceKeyType(OPAQUE_ANON, OPAQUE_ANON)).toBeNull();
    expect(serviceKeyType(ANON_JWT, ANON_JWT)).toBeNull();
    expect(serviceKeyType('mystery-key', ANON_JWT)).toBeNull();
  });
});
