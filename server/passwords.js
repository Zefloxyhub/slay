const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const BCRYPT_COST = Number(process.env.BCRYPT_COST || 12);
// A real bcrypt hash of a random string: compared against when a user doesn't exist,
// so a wrong username takes as long as a wrong password.
const DUMMY_HASH = bcrypt.hashSync(crypto.randomBytes(16).toString('hex'), BCRYPT_COST);

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
function generatePassword() {
  const pick = () => ALPHABET[crypto.randomInt(ALPHABET.length)];
  return [0, 1, 2].map(() => Array.from({ length: 4 }, pick).join('')).join('-');
}

function pbkdf2(password, saltHex, iterations) {
  return new Promise((resolve, reject) =>
    crypto.pbkdf2(password, Buffer.from(saltHex, 'hex'), iterations, 32, 'sha256', (err, key) => err ? reject(err) : resolve(key)));
}

// Returns { ok, upgradeTo? } — upgradeTo is a new bcrypt hash when a legacy hash matched.
async function verify(user, password) {
  if (!user) { await bcrypt.compare(password, DUMMY_HASH); return { ok: false }; }
  if (user.password_hash) return { ok: await bcrypt.compare(password, user.password_hash) };
  if (user.legacy_hash) {
    const key = await pbkdf2(password, user.legacy_salt, user.legacy_iter);
    const ok = crypto.timingSafeEqual(key, Buffer.from(user.legacy_hash, 'hex'));
    return ok ? { ok, upgradeTo: await bcrypt.hash(password, BCRYPT_COST) } : { ok };
  }
  return { ok: false };
}

const hash = (password) => bcrypt.hash(password, BCRYPT_COST);

function validatePassword(pw) {
  if (typeof pw !== 'string' || pw.length < 10) return 'Password must be at least 10 characters.';
  if (pw.length > 128) return 'Password is too long.';
  if (!/[a-z]/i.test(pw) || !/[\d\W]/.test(pw)) return 'Password needs a letter and a number or symbol.';
  return null;
}

module.exports = { verify, hash, generatePassword, validatePassword };
