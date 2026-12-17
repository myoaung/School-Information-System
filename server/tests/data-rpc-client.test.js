import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * data.js must run execute_select / execute_sql through the service-key
 * client. Migration 034_secure_rpc.sql revokes those functions from anon
 * and authenticated, so an anon call is a guaranteed production 500
 * ("permission denied for function execute_select").
 *
 * Stubs the Supabase REST endpoint over HTTP and asserts the apikey /
 * Authorization headers on the wire: every RPC must carry the service
 * key, never the anon key.
 *
 * (A vi.mock of ../supabase cannot intercept data.js's CJS require —
 * vitest only rewires the test file's own imports.)
 */

const SERVICE_KEY = 'sb_secret_local_test_key_not_real';
const ANON_KEY = 'anon_local_test_key_not_real';

const requests = [];
const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => {
    body += c;
  });
  req.on('end', () => {
    requests.push({
      method: req.method,
      url: req.url,
      apikey: req.headers.apikey || null,
      authorization: req.headers.authorization || null,
      body,
    });
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end('[]');
  });
});

let db;

beforeAll(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  process.env.SUPABASE_URL = `http://127.0.0.1:${port}`;
  process.env.SUPABASE_ANON_KEY = ANON_KEY;
  process.env.SUPABASE_SERVICE_KEY = SERVICE_KEY;
  delete process.env.VERCEL;
  const dataModule = await import('../data');
  db = dataModule.db ?? dataModule.default?.db;
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});

describe('data.js RPC client selection', () => {
  beforeEach(() => {
    requests.length = 0;
  });

  it('db.all, db.run and db.exec send the service key — never the anon key', async () => {
    await db.all('SELECT * FROM users WHERE id = ?', ['1']);
    await db.run('UPDATE users SET name = ? WHERE id = ?', ['x', '1']);
    await db.exec('DELETE FROM sessions');

    expect(requests.map((r) => r.url)).toEqual([
      '/rest/v1/rpc/execute_select',
      '/rest/v1/rpc/execute_sql',
      '/rest/v1/rpc/execute_sql',
    ]);
    for (const r of requests) {
      expect(r.method).toBe('POST');
      expect(r.apikey).toBe(SERVICE_KEY);
      expect(r.apikey).not.toBe(ANON_KEY);
      expect(r.authorization).toBe(`Bearer ${SERVICE_KEY}`);
    }
    // Parameterized query travels intact (no string interpolation).
    expect(JSON.parse(requests[0].body).query).toContain('$1');
    expect(JSON.parse(requests[0].body).params).toEqual(['1']);
  });

  it('data.js source contains no anon supabase.rpc call', () => {
    const src = fs.readFileSync(
      path.join(fileURLToPath(new URL('.', import.meta.url)), '..', 'data.js'),
      'utf8'
    );
    expect(src).not.toMatch(/supabase\.rpc\(/);
    expect(src.match(/rpcClient\(\)\.rpc\(/g)).toHaveLength(3);
  });
});
