// Sign-up integration tests. Run: npm test (needs DATABASE_URL).
process.env.SESSION_SECRET ||= 'test-secret-'.padEnd(48, 'x');
process.env.AUTH_RATE_LIMIT = '1000';
process.env.SIGNUP_RATE_LIMIT = '1000';
process.env.BCRYPT_COST = '4';
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const db = require('../db');
const app = require('../index');

let base, server;
const good = (email) => ({ email, password: 'Lemon-Squeezy-9', name: 'New Listener', birthDate: '1999-04-02', gender: 'Woman', acceptTerms: true });

function client() {
  let cookie = '';
  return async (method, path, body) => {
    const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', 'X-Zest': '1', ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    let json = null; try { json = await res.json(); } catch {}
    return { status: res.status, json };
  };
}
const cleanup = async () => {
  await db.query(`DELETE FROM "session" WHERE (sess->>'userId')::bigint IN (SELECT id FROM users WHERE email LIKE '%@example.test')`);
  await db.query(`DELETE FROM users WHERE email LIKE '%@example.test'`);
  await db.query(`DELETE FROM invite_codes WHERE label = 'test'`);
};

before(async () => { await cleanup(); server = app.listen(0); base = `http://127.0.0.1:${server.address().port}`; });
after(async () => { await cleanup(); server.close(); await db.pool.end(); });
beforeEach(() => { delete process.env.SIGNUP_MODE; });

test('open sign-up creates an account, logs in, and stores the profile', async () => {
  const c = client();
  assert.equal((await c('POST', '/api/auth/signup/check', { email: 'Jane.Doe@example.test' })).status, 200);
  const r = await c('POST', '/api/auth/signup', { ...good('Jane.Doe@example.test'), marketingOptOut: true });
  assert.equal(r.status, 200);
  assert.equal(r.json.user.username, 'jane.doe');
  assert.equal(r.json.user.name, 'New Listener');
  assert.equal((await c('GET', '/api/auth/me')).json.user.email, 'jane.doe@example.test');
  const u = (await db.query(`SELECT * FROM users WHERE email = 'jane.doe@example.test'`)).rows[0];
  assert.match(u.password_hash, /^\$2[aby]\$/);
  assert.equal(u.gender, 'Woman');
  assert.equal(u.marketing_opt_out, true);
  assert.ok(u.terms_accepted_at);
  assert.equal(u.signup_source, 'signup');
  // the new account can log in again with its password
  assert.equal((await client()('POST', '/api/auth/login', { identifier: 'jane.doe@example.test', password: 'Lemon-Squeezy-9' })).status, 200);
});

test('duplicate email is refused at the check and at sign-up', async () => {
  const c = client();
  const chk = await c('POST', '/api/auth/signup/check', { email: 'JANE.DOE@example.test' });
  assert.equal(chk.status, 409);
  const r = await c('POST', '/api/auth/signup', good('jane.doe@example.test'));
  assert.equal(r.status, 409);
  assert.equal(r.json.field, 'email');
});

test('username gets a number when the email name is taken', async () => {
  const r = await client()('POST', '/api/auth/signup', good('jane.doe@other.example.test'));
  assert.equal(r.status, 200);
  assert.match(r.json.user.username, /^jane\.doe\d{4,5}$/);
});

test('validation: email, password, name, age, gender, terms', async () => {
  const c = client();
  const cases = [
    [{ email: 'not-an-email' }, 'email'],
    [{ password: 'short1' }, 'password'],
    [{ password: 'onlyletterslong' }, 'password'],
    [{ name: '   ' }, 'name'],
    [{ birthDate: '2020-02-30' }, 'birthDate'],
    [{ birthDate: new Date(Date.now() - 10 * 365 * 864e5).toISOString().slice(0, 10) }, 'birthDate'],
    [{ gender: 'Robot' }, 'gender'],
    [{ acceptTerms: false }, 'terms'],
  ];
  for (const [patch, field] of cases) {
    const r = await c('POST', '/api/auth/signup', { ...good('val@example.test'), ...patch });
    assert.equal(r.status, 400, JSON.stringify(patch));
    assert.equal(r.json.field, field, JSON.stringify(patch));
  }
  assert.equal((await db.query(`SELECT 1 FROM users WHERE email = 'val@example.test'`)).rowCount, 0);
});

test('closed mode refuses sign-up', async () => {
  process.env.SIGNUP_MODE = 'closed';
  const r = await client()('POST', '/api/auth/signup', good('closed@example.test'));
  assert.equal(r.status, 403);
});

test('invite mode needs a valid code, and the code runs out', async () => {
  process.env.SIGNUP_MODE = 'invite';
  const code = 'ZEST-TEST-CODE';
  const hash = crypto.createHmac('sha256', process.env.SESSION_SECRET).update(`invite:${code}`).digest('hex');
  await db.query(`INSERT INTO invite_codes (code_hash, label, uses_left) VALUES ($1, 'test', 1)`, [hash]);
  assert.equal((await client()('POST', '/api/auth/signup', good('noinvite@example.test'))).json.field, 'invite');
  assert.equal((await client()('POST', '/api/auth/signup/check', { email: 'inv1@example.test', invite: 'zest-test-code' })).status, 200);
  const ok = await client()('POST', '/api/auth/signup', { ...good('inv1@example.test'), invite: 'zest-test-code' });
  assert.equal(ok.status, 200);
  const again = await client()('POST', '/api/auth/signup', { ...good('inv2@example.test'), invite: code });
  assert.equal(again.status, 400);
  assert.equal(again.json.field, 'invite');
});

test('sign-up mode is shown to the app', async () => {
  process.env.SIGNUP_MODE = 'invite';
  const res = await fetch(base + '/api/catalog.js');
  assert.match(await res.text(), /"signup":"invite"/);
});
