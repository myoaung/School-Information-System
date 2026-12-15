const { decodeJwtPayload, validateServiceKey } = require('../supabase');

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
  it('accepts a service_role JWT', () => {
    expect(validateServiceKey(SERVICE_JWT, ANON_JWT)).toEqual({
      ok: true,
      checked: 'role',
    });
  });

  it('rejects an anon JWT', () => {
    const verdict = validateServiceKey(ANON_JWT, ANON_JWT);
    expect(verdict.ok).toBe(false);
    expect(verdict.checked).toBe('role');
    expect(verdict.reason).toContain('"anon"');
    expect(verdict.reason).toContain('service_role');
  });

  it('rejects a JWT carrying any other role', () => {
    const authenticated = makeJwt({ role: 'authenticated' });
    const verdict = validateServiceKey(authenticated, ANON_JWT);
    expect(verdict.ok).toBe(false);
    expect(verdict.reason).toContain('"authenticated"');
  });

  it('accepts a non-JWT key that differs from the anon key', () => {
    expect(validateServiceKey(OPAQUE_SERVICE, OPAQUE_ANON)).toEqual({
      ok: true,
      checked: 'not-a-jwt',
    });
  });

  it('rejects a non-JWT key identical to the anon key', () => {
    const verdict = validateServiceKey(OPAQUE_ANON, OPAQUE_ANON);
    expect(verdict.ok).toBe(false);
    expect(verdict.checked).toBe('not-a-jwt');
    expect(verdict.reason).toContain('identical to SUPABASE_ANON_KEY');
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
    const keys = [ANON_JWT, OPAQUE_ANON, OPAQUE_SERVICE, SERVICE_JWT];
    for (const key of keys) {
      const verdict = validateServiceKey(key, ANON_JWT);
      expect(verdict.reason || '').not.toContain(key);
      // Also no partial leak of the JWT payload segment.
      const segment = key.split('.')[1];
      if (segment) expect(verdict.reason || '').not.toContain(segment);
    }
  });
});
