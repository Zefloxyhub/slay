const crypto = require('crypto');
const express = require('express');
const { rateLimit } = require('express-rate-limit');
const db = require('../db');
const passwords = require('../passwords');
const mail = require('../mail');

const router = express.Router();

const MAX_TRIES = 5;
const LOCK_MINUTES = 5;
const CODE_TTL_MIN = 10;
const CODE_MAX_ATTEMPTS = 5;
const SHORT_SESSION = 12 * 3600 * 1000;
const LONG_SESSION = 30 * 86400 * 1000;
const GENERIC_FAIL = 'Incorrect username or password.';

// Per-IP limit on everything under /api/auth.
router.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: Number(process.env.AUTH_RATE_LIMIT || 60), standardHeaders: 'draft-7', legacyHeaders: false,
  message: { error: 'Too many requests. Please wait a few minutes and try again.' } }));

const clean = (v, max = 254) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const codeHash = (userId, code) => crypto.createHmac('sha256', process.env.SESSION_SECRET).update(`${userId}:${code}`).digest('hex');

async function findUser(identifier) {
  const id = clean(identifier).toLowerCase();
  if (!id) return null;
  const { rows } = await db.query('SELECT * FROM users WHERE lower(username) = $1 OR lower(email) = $1 LIMIT 1', [id]);
  return rows[0] || null;
}

function audit(req, userId, event, detail) {
  db.query('INSERT INTO audit_log (user_id, event, detail, ip, user_agent) VALUES ($1,$2,$3,$4,$5)',
    [userId, event, detail || null, req.ip, clean(req.get('user-agent'), 300)]).catch((e) => console.error('audit', e.message));
}

const isLocked = (u) => u && u.locked_until && new Date(u.locked_until) > new Date();
const minutesLeft = (u) => Math.max(1, Math.ceil((new Date(u.locked_until) - Date.now()) / 60000));

async function registerFailure(req, user) {
  if (!user) return null;
  const tries = user.failed_attempts + 1;
  if (tries >= MAX_TRIES) {
    const strikes = user.lock_strikes + 1;
    const minutes = LOCK_MINUTES * 2 ** (strikes - 1);
    await db.query(`UPDATE users SET failed_attempts = 0, lock_strikes = $2, locked_until = now() + ($3 || ' minutes')::interval WHERE id = $1`, [user.id, strikes, String(minutes)]);
    audit(req, user.id, 'locked', `${minutes} min`);
    return { locked: true };
  }
  await db.query('UPDATE users SET failed_attempts = $2 WHERE id = $1', [user.id, tries]);
  return { left: MAX_TRIES - tries };
}

// Starts a fresh session (new id, prevents session fixation).
function startSession(req, user, remember) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);
      req.session.userId = user.id;
      req.session.cookie.maxAge = remember ? LONG_SESSION : SHORT_SESSION;
      req.session.save((e) => (e ? reject(e) : resolve()));
    });
  });
}

const publicUser = (u) => ({ id: u.id, username: u.username, name: u.display_name, email: u.email, role: u.role });

async function loginSucceeded(req, res, user, remember, how) {
  await db.query('UPDATE users SET failed_attempts = 0, lock_strikes = 0, locked_until = NULL, last_login_at = now() WHERE id = $1', [user.id]);
  await startSession(req, user, remember);
  audit(req, user.id, how);
  res.json({ ok: true, user: publicUser(user) });
}

const signupMode = () => (['open', 'invite', 'closed'].includes(process.env.SIGNUP_MODE) ? process.env.SIGNUP_MODE : 'open');

router.get('/config', (req, res) => res.json({ codes: mail.codesEnabled, signup: signupMode() }));

router.get('/me', async (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'Not logged in.' });
  res.json({ user: publicUser(req.user) });
});

// Password login.
router.post('/login', async (req, res, next) => {
  try {
    const identifier = clean(req.body.identifier || req.body.username), password = typeof req.body.password === 'string' ? req.body.password.slice(0, 128) : '';
    if (!identifier || !password) return res.status(400).json({ error: 'Enter your email or username and password.' });
    const user = await findUser(identifier);
    if (isLocked(user)) { await passwords.verify(null, password); return res.status(429).json({ error: `Too many attempts. Try again in ${minutesLeft(user)} min.` }); }
    const result = await passwords.verify(user, password);
    if (!result.ok || !user.active) {
      const f = await registerFailure(req, user);
      audit(req, user?.id || null, 'login_fail', user ? null : `unknown: ${identifier.slice(0, 64)}`);
      if (f?.locked) return res.status(429).json({ error: 'Too many attempts. This account is locked for a few minutes.' });
      return res.status(401).json({ error: GENERIC_FAIL + (f && f.left <= 2 ? ` ${f.left} attempt${f.left === 1 ? '' : 's'} left.` : '') });
    }
    if (result.upgradeTo) {
      await db.query('UPDATE users SET password_hash = $2, legacy_salt = NULL, legacy_hash = NULL, legacy_iter = NULL WHERE id = $1', [user.id, result.upgradeTo]);
    }
    await loginSucceeded(req, res, user, !!req.body.remember, 'login_ok');
  } catch (e) { next(e); }
});

// Step 1 of the code flow: sends a code if the account exists, is active and has an email.
// The answer is the same either way, so it can't be used to find out who has an account.
router.post('/code/request', async (req, res, next) => {
  try {
    const identifier = clean(req.body.identifier);
    if (!identifier) return res.status(400).json({ error: 'Please enter your email or username.' });
    if (!mail.codesEnabled) return res.json({ ok: true, codes: false });
    const user = await findUser(identifier);
    if (user && user.active && user.email && !isLocked(user)) {
      const recent = await db.query(`SELECT 1 FROM login_codes WHERE user_id = $1 AND created_at > now() - interval '45 seconds'`, [user.id]);
      if (!recent.rowCount) {
        const code = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
        await db.query('UPDATE login_codes SET used_at = now() WHERE user_id = $1 AND used_at IS NULL', [user.id]);
        await db.query(`INSERT INTO login_codes (user_id, code_hash, expires_at) VALUES ($1, $2, now() + interval '${CODE_TTL_MIN} minutes')`, [user.id, codeHash(user.id, code)]);
        await mail.sendLoginCode(user.email, code, user.display_name);
        audit(req, user.id, 'code_sent');
      }
    }
    res.json({ ok: true, codes: true });
  } catch (e) { next(e); }
});

// Step 2 of the code flow.
router.post('/code/verify', async (req, res, next) => {
  try {
    const identifier = clean(req.body.identifier), code = clean(req.body.code, 6);
    if (!/^\d{6}$/.test(code)) return res.status(400).json({ error: 'Enter the 6-digit code.' });
    const user = await findUser(identifier);
    if (!user || !user.active) return res.status(401).json({ error: 'That code is incorrect or has expired.' });
    if (isLocked(user)) return res.status(429).json({ error: `Too many attempts. Try again in ${minutesLeft(user)} min.` });
    const { rows } = await db.query(`SELECT * FROM login_codes WHERE user_id = $1 AND used_at IS NULL AND expires_at > now() ORDER BY created_at DESC LIMIT 1`, [user.id]);
    const row = rows[0];
    if (!row || row.attempts >= CODE_MAX_ATTEMPTS) return res.status(401).json({ error: 'That code is incorrect or has expired. Request a new one.' });
    const ok = crypto.timingSafeEqual(Buffer.from(row.code_hash, 'hex'), Buffer.from(codeHash(user.id, code), 'hex'));
    if (!ok) {
      await db.query('UPDATE login_codes SET attempts = attempts + 1 WHERE id = $1', [row.id]);
      audit(req, user.id, 'code_fail');
      return res.status(401).json({ error: 'That code is incorrect or has expired.' });
    }
    await db.query('UPDATE login_codes SET used_at = now() WHERE id = $1', [row.id]);
    await db.query('UPDATE users SET email_verified_at = COALESCE(email_verified_at, now()) WHERE id = $1', [user.id]);
    await loginSucceeded(req, res, user, !!req.body.remember, 'code_ok');
  } catch (e) { next(e); }
});

router.post('/logout', (req, res) => {
  const uid = req.session?.userId;
  req.session.destroy(() => {
    res.clearCookie(process.env.SESSION_COOKIE || 'zest.sid');
    if (uid) audit(req, uid, 'logout');
    res.json({ ok: true });
  });
});

module.exports = router;
module.exports.helpers = { clean, audit, loginSucceeded, signupMode };
