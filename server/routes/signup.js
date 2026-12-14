// Self-service sign-up. SIGNUP_MODE: open (default) | invite | closed.
const crypto = require('crypto');
const express = require('express');
const { rateLimit } = require('express-rate-limit');
const db = require('../db');
const passwords = require('../passwords');
const { clean, audit, loginSucceeded, signupMode } = require('./auth').helpers;

const router = express.Router();
router.use(rateLimit({ windowMs: 60 * 60 * 1000, limit: Number(process.env.SIGNUP_RATE_LIMIT || 30), standardHeaders: 'draft-7', legacyHeaders: false,
  message: { error: 'Too many sign-up attempts. Please try again later.' } }));

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
const GENDERS = ['Woman', 'Man', 'Non-binary', 'Something else', 'Prefer not to say'];
const TAKEN = 'This address is already linked to an existing account. To continue, log in.';
const BAD_INVITE = 'That invite code is invalid or has been used up.';
const BAD_EMAIL = "This email is invalid. Make sure it's written like example@email.com";

const inviteHash = (code) => crypto.createHmac('sha256', process.env.SESSION_SECRET).update(`invite:${String(code).trim().toUpperCase()}`).digest('hex');

function ageOn(birth, now = new Date()) {
  let age = now.getUTCFullYear() - birth.getUTCFullYear();
  const m = now.getUTCMonth() - birth.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < birth.getUTCDate())) age--;
  return age;
}

// Username from the email: "jane.doe@x.com" -> "jane.doe", or "jane.doe48213" if taken.
async function freeUsername(c, email) {
  let base = email.split('@')[0].toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 40).replace(/^[._-]+|[._-]+$/g, '');
  if (base.length < 3) base = `${base || 'listener'}fan`;
  for (let i = 0; i < 20; i++) {
    const candidate = i === 0 ? base : `${base}${crypto.randomInt(1000, 99999)}`;
    if (!(await c.query('SELECT 1 FROM users WHERE lower(username) = $1', [candidate])).rowCount) return candidate;
  }
  return `listener${crypto.randomInt(1e6, 1e7)}`;
}

router.use((req, res, next) => (signupMode() === 'closed' ? res.status(403).json({ error: 'Sign-up is closed right now.' }) : next()));

// Step 1: lets the form say straight away if the email is taken or the invite code is wrong.
router.post('/check', async (req, res, next) => {
  try {
    const email = clean(req.body.email).toLowerCase();
    if (!EMAIL_RE.test(email)) return res.status(400).json({ error: BAD_EMAIL, field: 'email' });
    if (signupMode() === 'invite') {
      const code = clean(req.body.invite, 40);
      const ok = code && (await db.query('SELECT 1 FROM invite_codes WHERE code_hash = $1 AND uses_left > 0 AND (expires_at IS NULL OR expires_at > now())', [inviteHash(code)])).rowCount;
      if (!ok) return res.status(400).json({ error: BAD_INVITE, field: 'invite' });
    }
    const taken = (await db.query('SELECT 1 FROM users WHERE lower(email) = $1', [email])).rowCount > 0;
    if (taken) return res.status(409).json({ error: TAKEN, field: 'email' });
    res.json({ available: true });
  } catch (e) { next(e); }
});

// Final step: creates the account and logs the person in.
router.post('/', async (req, res, next) => {
  try {
    const b = req.body || {};
    const email = clean(b.email).toLowerCase();
    const name = clean(b.name, 60);
    const gender = GENDERS.includes(b.gender) ? b.gender : null;
    const password = typeof b.password === 'string' ? b.password : '';
    const birthStr = typeof b.birthDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.birthDate) ? b.birthDate : '';
    const birth = birthStr ? new Date(`${birthStr}T00:00:00Z`) : null;
    const fail = (error, field, status = 400) => res.status(status).json({ error, field });

    if (!EMAIL_RE.test(email)) return fail(BAD_EMAIL, 'email');
    const pwErr = passwords.validatePassword(password);
    if (pwErr) return fail(pwErr, 'password');
    if (!name) return fail('Enter a name for your profile.', 'name');
    if (!birth || Number.isNaN(birth.getTime()) || birth.toISOString().slice(0, 10) !== birthStr || birth > new Date() || birth.getUTCFullYear() < 1900) {
      return fail('Please enter a valid date of birth.', 'birthDate');
    }
    if (ageOn(birth) < 13) return fail("Sorry, you're not old enough to sign up for Zest.", 'birthDate');
    if (!gender) return fail('Select your gender.', 'gender');
    if (b.acceptTerms !== true) return fail('Please accept the terms to continue.', 'terms');

    const hash = await passwords.hash(password);
    const mode = signupMode();
    const result = await db.tx(async (c) => {
      if ((await c.query('SELECT 1 FROM users WHERE lower(email) = $1', [email])).rowCount) return { error: 'taken' };
      let inviteId = null;
      if (mode === 'invite') {
        const r = await c.query(`UPDATE invite_codes SET uses_left = uses_left - 1
          WHERE code_hash = $1 AND uses_left > 0 AND (expires_at IS NULL OR expires_at > now()) RETURNING id`, [inviteHash(clean(b.invite, 40))]);
        if (!r.rowCount) return { error: 'invite' };
        inviteId = r.rows[0].id;
      }
      const username = await freeUsername(c, email);
      const { rows } = await c.query(`INSERT INTO users (username, email, display_name, password_hash, birth_date, gender,
          marketing_opt_out, share_data, terms_accepted_at, signup_source)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,now(),$9) RETURNING *`,
        [username, email, name, hash, birthStr, gender, !!b.marketingOptOut, !!b.shareData, inviteId ? 'invite' : 'signup']);
      if (inviteId) await c.query('INSERT INTO invite_redemptions (invite_id, user_id) VALUES ($1,$2)', [inviteId, rows[0].id]);
      return { user: rows[0] };
    });
    if (result.error === 'taken') return fail(TAKEN, 'email', 409);
    if (result.error === 'invite') return fail(BAD_INVITE, 'invite');
    audit(req, result.user.id, 'signup');
    await loginSucceeded(req, res, result.user, false, 'login_ok');
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: TAKEN, field: 'email' });
    next(e);
  }
});

module.exports = router;
