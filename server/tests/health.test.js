const request = require('supertest');
const app = require('../index');

describe('Health Check', () => {
  it('GET /api/health returns 200 with minimal body', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body).toHaveProperty('timestamp');
    // Minimal body only — no deployment internals.
    expect(Object.keys(res.body).sort()).toEqual(['serviceKeyType', 'status', 'timestamp']);
    expect(res.body).not.toHaveProperty('environment');
    expect(res.body).not.toHaveProperty('version');
    expect(res.body).not.toHaveProperty('uptime');
    expect(res.body).not.toHaveProperty('database');
  });

  it('GET /api/health returns 503 with no internal details when DB fails', async () => {
    const { db } = require('../data');
    const spy = vi
      .spyOn(db, 'get')
      .mockRejectedValue(new Error('connect ECONNREFUSED 10.0.0.1:5432'));
    try {
      const res = await request(app).get('/api/health');
      expect(res.status).toBe(503);
      expect(res.body.status).toBe('degraded');
      expect(Object.keys(res.body).sort()).toEqual(['serviceKeyType', 'status', 'timestamp']);
      // Error detail must stay server-side.
      expect(JSON.stringify(res.body)).not.toContain('ECONNREFUSED');
      expect(JSON.stringify(res.body)).not.toContain('10.0.0.1');
    } finally {
      spy.mockRestore();
    }
  });

  it('GET /api/health returns 503 when the DB check times out', async () => {
    const { db } = require('../data');
    // Never settles — the 2s timeout must win and degrade to 503.
    const spy = vi.spyOn(db, 'get').mockReturnValue(new Promise(() => {}));
    try {
      const res = await request(app).get('/api/health');
      expect(res.status).toBe(503);
      expect(res.body.status).toBe('degraded');
      expect(Object.keys(res.body).sort()).toEqual(['serviceKeyType', 'status', 'timestamp']);
    } finally {
      spy.mockRestore();
    }
  }, 10000);

  it('GET /api/unknown returns 404', async () => {
    const res = await request(app).get('/api/nonexistent');
    expect(res.status).toBe(404);
    expect(res.body).toHaveProperty('error');
  });
});
