import http from 'node:http';

/**
 * With SUPABASE_SERVICE_KEY missing, supabaseAdmin is null. data.js must
 * fail loudly with a clear error before any network I/O — never fall
 * back to the anon client, which the DB revokes from execute_select /
 * execute_sql.
 */

const ANON_KEY = 'anon_local_test_key_not_real';

const requests = [];
const server = http.createServer((req, res) => {
  requests.push(req.url);
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end('[]');
});

let db;

beforeAll(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  process.env.SUPABASE_URL = `http://127.0.0.1:${port}`;
  process.env.SUPABASE_ANON_KEY = ANON_KEY;
  delete process.env.SUPABASE_SERVICE_KEY;
  delete process.env.VERCEL;
  const dataModule = await import('../data');
  db = dataModule.db ?? dataModule.default?.db;
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});

describe('data.js without SUPABASE_SERVICE_KEY', () => {
  beforeEach(() => {
    requests.length = 0;
  });

  it('db.all / db.run / db.exec throw a clear error — no anon fallback', async () => {
    await expect(db.all('SELECT 1')).rejects.toThrow(/SUPABASE_SERVICE_KEY/);
    await expect(db.run('DELETE FROM users WHERE id = 1')).rejects.toThrow(/SUPABASE_SERVICE_KEY/);
    await expect(db.exec('DELETE FROM sessions')).rejects.toThrow(/SUPABASE_SERVICE_KEY/);
    // Nothing hit the network: no silent anon attempt.
    expect(requests).toHaveLength(0);
  });
});
