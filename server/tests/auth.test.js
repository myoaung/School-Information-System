const request = require('supertest');
const app = require('../index');
const { db } = require('../data');
const fs = require('fs');
const path = require('path');

it('uses PostgreSQL boolean literal when verifying email', () => {
  const source = fs.readFileSync(path.join(__dirname, '../routes/registration.js'), 'utf8');
  expect(source).toContain('UPDATE users SET email_verified = TRUE');
  expect(source).not.toContain('UPDATE users SET email_verified = 1');
});

describe('Auth API', () => {
  let token;
  const ts = Date.now();

  describe('POST /api/auth/register', () => {
    it('registers a new student', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          email: `student-${ts}@example.com`,
          password: 'TestPass123',
          name: 'Test Student',
        });
      expect(res.status).toBe(201);
      expect(res.body).toHaveProperty('token');
      expect(res.body.user.role).toBe('student');
      // Verify email for test purposes
      await db.run('UPDATE users SET email_verified = 1 WHERE email = ?', [
        `student-${ts}@example.com`,
      ]);
    });

    it('registers a parent', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          email: `parent-${ts}@example.com`,
          password: 'TestPass123',
          name: 'Test Parent',
          role: 'parent',
        });
      expect(res.status).toBe(201);
      expect(res.body.user.role).toBe('parent');
    });

    it('rejects duplicate email', async () => {
      // Register once
      await request(app)
        .post('/api/auth/register')
        .send({ email: `dup-${ts}@example.com`, password: 'TestPass123', name: 'First' });
      // Try again
      const res = await request(app)
        .post('/api/auth/register')
        .send({ email: `dup-${ts}@example.com`, password: 'TestPass123', name: 'Duplicate' });
      expect(res.status).toBe(409);
    });

    it('rejects weak password', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ email: 'weak@example.com', password: '123', name: 'Weak Pass' });
      expect(res.status).toBe(400);
    });

    it('rejects invalid email', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ email: 'not-an-email', password: 'TestPass123', name: 'Bad Email' });
      expect(res.status).toBe(400);
    });

    it('rejects empty name', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ email: 'noname@example.com', password: 'TestPass123', name: '' });
      expect(res.status).toBe(400);
    });
  });

  describe('POST /api/auth/login', () => {
    it('logs in with valid credentials', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: `student-${ts}@example.com`, password: 'TestPass123' });
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('token');
      token = res.body.token;
    });

    it('rejects wrong password', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: `student-${ts}@example.com`, password: 'WrongPass123' });
      expect(res.status).toBe(401);
    });

    it('rejects non-existent user', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'nobody@example.com', password: 'TestPass123' });
      expect(res.status).toBe(401);
    });
  });

  describe('GET /api/auth/me', () => {
    it('returns current user with valid token', async () => {
      const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(200);
      expect(res.body.user.email).toBe(`student-${ts}@example.com`);
    });

    it('rejects missing token', async () => {
      const res = await request(app).get('/api/auth/me');
      expect(res.status).toBe(401);
    });

    it('rejects invalid token', async () => {
      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', 'Bearer invalid-token');
      expect(res.status).toBe(401);
    });
  });

  describe('JWT Revocation (password_changed_at)', () => {
    let revUserToken;
    const revTs = Date.now();
    const jwtLib = require('jsonwebtoken');

    beforeAll(async () => {
      // Register + verify a dedicated user for revocation tests
      const reg = await request(app)
        .post('/api/auth/register')
        .send({
          email: `rev-${revTs}@example.com`,
          password: 'RevTest123',
          name: 'Revocation Test',
        });
      expect(reg.status).toBe(201);
      revUserToken = reg.body.token;
      await db.run('UPDATE users SET email_verified = 1 WHERE email = ?', [
        `rev-${revTs}@example.com`,
      ]);
    });

    it('rejects old token after password change', async () => {
      // Confirm old token works
      const before = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${revUserToken}`);
      expect(before.status).toBe(200);

      // Change password
      const change = await request(app)
        .put('/api/auth/password')
        .set('Authorization', `Bearer ${revUserToken}`)
        .send({ currentPassword: 'RevTest123', newPassword: 'NewPass456' });
      expect(change.status).toBe(200);

      // Ensure password_changed_at is at least 1 second after the token's iat
      // (tests run too fast for real timestamps to differ by a full second)
      const jwt = require('jsonwebtoken');
      const decoded = jwt.decode(revUserToken);
      const futureTs = new Date((decoded.iat + 2) * 1000).toISOString();
      await db.run('UPDATE users SET password_changed_at = ? WHERE email = ?', [
        futureTs,
        `rev-${revTs}@example.com`,
      ]);

      // Old token should be rejected
      const after = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${revUserToken}`);
      expect(after.status).toBe(401);
      expect(after.body.error).toMatch(/Session expired/i);
    });

    it('accepts new token after password change', async () => {
      // Log in with new password
      const login = await request(app)
        .post('/api/auth/login')
        .send({ email: `rev-${revTs}@example.com`, password: 'NewPass456' });
      expect(login.status).toBe(200);
      const newToken = login.body.token;

      // Reset password_changed_at to the login time so the new token isn't also
      // rejected (the previous test set it to iat+2s which may still be in the future)
      const loginDecoded = jwtLib.decode(newToken);
      await db.run('UPDATE users SET password_changed_at = ? WHERE email = ?', [
        new Date(loginDecoded.iat * 1000).toISOString(),
        `rev-${revTs}@example.com`,
      ]);

      // New token should work
      const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${newToken}`);
      expect(me.status).toBe(200);
      expect(me.body.user.email).toBe(`rev-${revTs}@example.com`);
    });

    it('does not reject tokens for users who never changed their password', async () => {
      // Register a fresh user — password_changed_at defaults to created_at
      const reg = await request(app)
        .post('/api/auth/register')
        .send({
          email: `unchanged-${revTs}@example.com`,
          password: 'Unchanged1',
          name: 'No Change',
        });
      expect(reg.status).toBe(201);
      const freshToken = reg.body.token;

      await db.run('UPDATE users SET email_verified = 1 WHERE email = ?', [
        `unchanged-${revTs}@example.com`,
      ]);

      // Token from registration should still work
      const me = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${freshToken}`);
      expect(me.status).toBe(200);
    });
  });
});
