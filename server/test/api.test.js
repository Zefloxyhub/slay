// Integration tests against a real Postgres (DATABASE_URL). Run: npm test
// Creates its own throw-away accounts (prefix "t_") and removes them afterwards.
process.env.SESSION_SECRET ||= 'test-secret-'.padEnd(48, 'x');
process.env.AUTH_RATE_LIMIT = '1000';
process.env.BCRYPT_COST = '4';
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const db = require('../db');
const pw = require('../passwords');
const app = require('../index');

let base, server;
const PASS = 'Correct-Horse-42';

// Minimal cookie-keeping client.
function client() {
  let cookie = '';
  return async (method, path, body, headers = {}) => {
    const res = await fetch(base + path, {
      method, redirect: 'manual',
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), 'X-Zest': '1', ...(cookie ? { Cookie: cookie } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const text = await res.text();
    let json; try { json = JSON.parse(text); } catch { json = null; }
    return { status: res.status, json, text, headers: res.headers };
  };
}

before(async () => {
  await db.query(`DELETE FROM users WHERE username LIKE 't\\_%'`);
  await db.query('INSERT INTO users (username, display_name, email, password_hash) VALUES ($1,$2,$3,$4)', ['t_alice', 'Alice', 't_alice@example.com', await pw.hash(PASS)]);
  await db.query('INSERT INTO users (username, display_name, password_hash) VALUES ($1,$2,$3)', ['t_bob', 'Bob', await pw.hash(PASS)]);
  await db.query('INSERT INTO users (username, display_name, password_hash, active) VALUES ($1,$2,$3,false)', ['t_off', 'Off', await pw.hash(PASS)]);
  const salt = crypto.randomBytes(16);
  const legacy = crypto.pbkdf2Sync(PASS, salt, 1000, 32, 'sha256');
  await db.query('INSERT INTO users (username, display_name, legacy_salt, legacy_hash, legacy_iter) VALUES ($1,$2,$3,$4,$5)', ['t_legacy', 'Legacy', salt.toString('hex'), legacy.toString('hex'), 1000]);
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await db.query(`DELETE FROM "session" WHERE (sess->>'userId')::bigint IN (SELECT id FROM users WHERE username LIKE 't\\_%')`);
  await db.query(`DELETE FROM users WHERE username LIKE 't\\_%'`);
  server.close();
  await db.pool.end();
});

test('logged-out visitors get only a teaser catalogue and no personal data', async () => {
  const c = client();
  const cat = await c('GET', '/api/catalog.js');
  assert.equal(cat.status, 200);
  assert.match(cat.text, /"loggedIn":false/);
  assert.doesNotMatch(cat.text, /al-lemon-light/);           // no albums
  assert.equal((await c('GET', '/api/me/state')).status, 401);
  assert.equal((await c('GET', '/api/catalog')).status, 401);
});

test('private files are never served', async () => {
  const c = client();
  for (const p of ['/js/users.js', '/js/data.js', '/server/index.js', '/private/zest-users.csv', '/.env', '/package.json']) {
    assert.equal((await c('GET', p)).status, 404, p);
  }
  const home = await c('GET', '/');
  assert.match(home.text, /\/api\/catalog\.js/);
  assert.doesNotMatch(home.text, /users\.js/);
});

test('state-changing requests without the X-Zest header are refused (CSRF guard)', async () => {
  const res = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifier: 't_alice', password: PASS }) });
  assert.equal(res.status, 403);
});

test('wrong password and unknown user get the same message', async () => {
  const c = client();
  const a = await c('POST', '/api/auth/login', { identifier: 't_bob', password: 'nope-nope-1' });
  const b = await c('POST', '/api/auth/login', { identifier: 't_nobody', password: 'nope-nope-1' });
  assert.equal(a.status, 401); assert.equal(b.status, 401);
  assert.match(a.json.error, /^Incorrect username or password\./);
  assert.equal(b.json.error, 'Incorrect username or password.');
});

test('disabled accounts cannot log in', async () => {
  const r = await client()('POST', '/api/auth/login', { identifier: 't_off', password: PASS });
  assert.equal(r.status, 401);
});

test('password login, session cookie, me, logout', async () => {
  const c = client();
  const r = await c('POST', '/api/auth/login', { identifier: 'T_ALICE', password: PASS });
  assert.equal(r.status, 200);
  assert.match(r.headers.get('set-cookie'), /HttpOnly/i);
  assert.equal((await c('GET', '/api/auth/me')).json.user.username, 't_alice');
  const cat = await c('GET', '/api/catalog.js');
  assert.match(cat.text, /al-lemon-light/);                   // full catalogue once logged in
  assert.equal((await c('POST', '/api/auth/logout')).status, 200);
  assert.equal((await c('GET', '/api/auth/me')).status, 401);
});

test('login by email works too', async () => {
  const r = await client()('POST', '/api/auth/login', { identifier: 't_alice@example.com', password: PASS });
  assert.equal(r.status, 200);
});

test('5 wrong passwords lock the account, even for the right password', async () => {
  const c = client();
  await db.query(`UPDATE users SET failed_attempts = 0, lock_strikes = 0, locked_until = NULL WHERE username = 't_bob'`);
  for (let i = 0; i < 4; i++) assert.equal((await c('POST', '/api/auth/login', { identifier: 't_bob', password: 'bad-pass-123' })).status, 401);
  const fifth = await c('POST', '/api/auth/login', { identifier: 't_bob', password: 'bad-pass-123' });
  assert.equal(fifth.status, 429);
  const right = await c('POST', '/api/auth/login', { identifier: 't_bob', password: PASS });
  assert.equal(right.status, 429);
  assert.match(right.json.error, /Try again in \d+ min/);
  await db.query(`UPDATE users SET locked_until = NULL, failed_attempts = 0 WHERE username = 't_bob'`);
});

test('legacy (static-site) passwords still work and are upgraded to bcrypt', async () => {
  const r = await client()('POST', '/api/auth/login', { identifier: 't_legacy', password: PASS });
  assert.equal(r.status, 200);
  const u = (await db.query(`SELECT password_hash, legacy_hash FROM users WHERE username = 't_legacy'`)).rows[0];
  assert.match(u.password_hash, /^\$2[aby]\$/);
  assert.equal(u.legacy_hash, null);
  assert.equal((await client()('POST', '/api/auth/login', { identifier: 't_legacy', password: PASS })).status, 200);
});

test('login code flow: request, wrong code, right code', async () => {
  const c = client();
  const req = await c('POST', '/api/auth/code/request', { identifier: 't_alice' });
  assert.equal(req.status, 200);
  // the code is only stored hashed; set a known one for the test
  const uid = (await db.query(`SELECT id FROM users WHERE username = 't_alice'`)).rows[0].id;
  const hash = crypto.createHmac('sha256', process.env.SESSION_SECRET).update(`${uid}:123456`).digest('hex');
  await db.query(`UPDATE login_codes SET code_hash = $2 WHERE user_id = $1 AND used_at IS NULL`, [uid, hash]);
  assert.equal((await c('POST', '/api/auth/code/verify', { identifier: 't_alice', code: '000000' })).status, 401);
  const ok = await c('POST', '/api/auth/code/verify', { identifier: 't_alice', code: '123456' });
  assert.equal(ok.status, 200);
  assert.equal((await c('GET', '/api/auth/me')).json.user.username, 't_alice');
  // a code works once
  assert.equal((await client()('POST', '/api/auth/code/verify', { identifier: 't_alice', code: '123456' })).status, 401);
});

test('code request gives the same answer for unknown users', async () => {
  const r = await client()('POST', '/api/auth/code/request', { identifier: 't_ghost' });
  assert.equal(r.status, 200);
  assert.equal(r.json.ok, true);
});

test('library is saved to the database, ordered, and kept separate per user', async () => {
  const a = client(), b = client();
  await a('POST', '/api/auth/login', { identifier: 't_alice', password: PASS });
  await b('POST', '/api/auth/login', { identifier: 't_legacy', password: PASS });
  const put = await a('PUT', '/api/me/state', {
    interests: ['tech', 'science'], follows: ['zest-of-science', 'citrus-circuit', 'not-a-show'], notify: ['citrus-circuit'],
    saved: ['citrus-circuit-e3'], savedAlbums: ['al-lemon-light'], downloads: [], played: ['citrus-circuit-e2'],
    progress: { 'citrus-circuit-e4': 321.5 }, history: ['citrus-circuit-e4', 'citrus-circuit-e2'], queue: ['al-lemon-light-t2', 'al-lemon-light-t3'],
    recentSearches: ['lemon'], current: 'citrus-circuit-e4', settings: { speed: 1.5, releaseTypes: { Single: false }, evil: '<script>' },
  });
  assert.equal(put.status, 200);
  const s = (await a('GET', '/api/me/state')).json;
  assert.deepEqual(s.follows, ['zest-of-science', 'citrus-circuit']);   // unknown id dropped, order kept
  assert.deepEqual(s.notify, ['citrus-circuit']);
  assert.deepEqual(s.savedAlbums, ['al-lemon-light']);
  assert.deepEqual(s.played, ['citrus-circuit-e2']);
  assert.equal(Math.round(s.progress['citrus-circuit-e4']), 322);
  assert.deepEqual(s.queue, ['al-lemon-light-t2', 'al-lemon-light-t3']);
  assert.equal(s.current, 'citrus-circuit-e4');
  assert.equal(s.settings.speed, 1.5);
  assert.equal(s.settings.releaseTypes.Single, false);
  assert.equal(s.settings.evil, undefined);
  const other = (await b('GET', '/api/me/state')).json;
  assert.deepEqual(other.follows, []);
});

test('disabling an account ends its live session', async () => {
  const c = client();
  await c('POST', '/api/auth/login', { identifier: 't_bob', password: PASS });
  assert.equal((await c('GET', '/api/auth/me')).status, 200);
  await db.query(`UPDATE users SET active = false WHERE username = 't_bob'`);
  assert.equal((await c('GET', '/api/auth/me')).status, 401);
});
