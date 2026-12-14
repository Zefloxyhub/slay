#!/usr/bin/env node
// Account administration.
//   npm run users -- list
//   npm run users -- add <username> "<Display Name>" [email]     (prints a new password)
//   npm run users -- generate <count> [prefix]                   (writes private/new-users-<time>.csv)
//   npm run users -- reset-password <username>                   (prints a new password)
//   npm run users -- set-email <username> <email|none>
//   npm run users -- disable <username>  |  enable <username>  |  unlock <username>
//   npm run users -- make-admin <username>
//   npm run users -- log [username]                              (recent sign-in activity)
//   npm run users -- invite <uses> [days] [label]                (invite code for SIGNUP_MODE=invite)
//   npm run users -- invites                                     (list invite codes)
const fs = require('fs');
const path = require('path');
const db = require('./db');
const crypto = require('crypto');
const pw = require('./passwords');

const [cmd, ...args] = process.argv.slice(2);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USER_RE = /^[a-z0-9._-]{3,64}$/i;
const csvCell = (v) => /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v);

async function one(username) {
  const { rows } = await db.query('SELECT * FROM users WHERE lower(username) = lower($1)', [username]);
  if (!rows[0]) throw new Error(`No user "${username}".`);
  return rows[0];
}

const commands = {
  async list() {
    const { rows } = await db.query(`SELECT username, display_name, email, role, active, locked_until > now() AS locked, last_login_at,
      password_hash IS NULL AS legacy FROM users ORDER BY username`);
    console.table(rows.map((r) => ({ ...r, last_login_at: r.last_login_at?.toISOString().slice(0, 16) || '' })));
  },
  async add(username, name, email) {
    if (!USER_RE.test(username || '')) throw new Error('Username: 3-64 letters, digits, dot, dash or underscore.');
    if (email && !EMAIL_RE.test(email)) throw new Error('Invalid email.');
    const password = pw.generatePassword();
    await db.query('INSERT INTO users (username, display_name, email, password_hash) VALUES ($1,$2,$3,$4)',
      [username, name || username, email || null, await pw.hash(password)]);
    console.log(`Created ${username}\npassword: ${password}`);
  },
  async generate(count = '10', prefix = 'zest.member') {
    const n = Math.min(500, Math.max(1, Number(count)));
    const start = (await db.query(`SELECT count(*)::int AS c FROM users WHERE username LIKE $1`, [`${prefix}%`])).rows[0].c;
    const lines = ['username,password,display_name'];
    for (let i = 1; i <= n; i++) {
      const username = `${prefix}${String(start + i).padStart(2, '0')}`, password = pw.generatePassword(), name = `Listener ${start + i}`;
      await db.query('INSERT INTO users (username, display_name, password_hash) VALUES ($1,$2,$3)', [username, name, await pw.hash(password)]);
      lines.push([username, password, name].map(csvCell).join(','));
    }
    const out = path.join(__dirname, '..', 'private', `new-users-${Date.now()}.csv`);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, lines.join('\n') + '\n', { mode: 0o600 });
    console.log(`Created ${n} accounts. Credentials: ${out} (keep it private)`);
  },
  async 'reset-password'(username) {
    const u = await one(username), password = pw.generatePassword();
    await db.query(`UPDATE users SET password_hash = $2, legacy_hash = NULL, legacy_salt = NULL, legacy_iter = NULL,
      failed_attempts = 0, locked_until = NULL WHERE id = $1`, [u.id, await pw.hash(password)]);
    await db.query(`DELETE FROM "session" WHERE (sess->>'userId')::bigint = $1`, [u.id]);
    console.log(`New password for ${u.username}: ${password}\n(existing sessions signed out)`);
  },
  async 'set-email'(username, email) {
    const u = await one(username);
    const value = email === 'none' ? null : email;
    if (value && !EMAIL_RE.test(value)) throw new Error('Invalid email.');
    await db.query('UPDATE users SET email = $2 WHERE id = $1', [u.id, value]);
    console.log(`${u.username}: email ${value || 'removed'}`);
  },
  async disable(username) {
    const u = await one(username);
    await db.query('UPDATE users SET active = false WHERE id = $1', [u.id]);
    await db.query(`DELETE FROM "session" WHERE (sess->>'userId')::bigint = $1`, [u.id]);
    console.log(`${u.username} disabled and signed out`);
  },
  async enable(username) { const u = await one(username); await db.query('UPDATE users SET active = true WHERE id = $1', [u.id]); console.log(`${u.username} enabled`); },
  async unlock(username) { const u = await one(username); await db.query('UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = $1', [u.id]); console.log(`${u.username} unlocked`); },
  async 'make-admin'(username) { const u = await one(username); await db.query(`UPDATE users SET role = 'admin' WHERE id = $1`, [u.id]); console.log(`${u.username} is now an admin`); },
  async invite(uses = '1', days, label) {
    if (!process.env.SESSION_SECRET) throw new Error('SESSION_SECRET must be set (the same value the server uses).');
    const n = Math.max(1, Math.min(10000, Number(uses) || 1));
    const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const part = () => Array.from({ length: 4 }, () => ALPHA[crypto.randomInt(ALPHA.length)]).join('');
    const code = `ZEST-${part()}-${part()}`;
    const hash = crypto.createHmac('sha256', process.env.SESSION_SECRET).update(`invite:${code}`).digest('hex');
    await db.query(`INSERT INTO invite_codes (code_hash, label, uses_left, expires_at)
      VALUES ($1, $2, $3, CASE WHEN $4::int IS NULL THEN NULL ELSE now() + ($4::int * interval '1 day') END)`,
      [hash, label || null, n, days ? Number(days) : null]);
    console.log(`Invite code: ${code}\nuses: ${n}${days ? `, expires in ${days} days` : ''}`);
  },
  async invites() {
    const { rows } = await db.query(`SELECT i.id, i.label, i.uses_left, count(r.user_id)::int AS used, i.expires_at, i.created_at
      FROM invite_codes i LEFT JOIN invite_redemptions r ON r.invite_id = i.id GROUP BY i.id ORDER BY i.created_at DESC`);
    console.table(rows);
  },
  async log(username) {
    const params = [], where = username ? (params.push(username), 'WHERE lower(u.username) = lower($1)') : '';
    const { rows } = await db.query(`SELECT a.created_at, u.username, a.event, a.detail, a.ip FROM audit_log a LEFT JOIN users u ON u.id = a.user_id ${where}
      ORDER BY a.created_at DESC LIMIT 50`, params);
    console.table(rows.map((r) => ({ ...r, created_at: r.created_at.toISOString().slice(0, 19) })));
  },
};

(async () => {
  if (!commands[cmd]) { console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(1, 13).join('\n').replace(/^\/\/ ?/gm, '')); process.exit(cmd ? 1 : 0); }
  try { await commands[cmd](...args); } catch (e) { console.error(e.message); process.exitCode = 1; }
  await db.pool.end();
})();
