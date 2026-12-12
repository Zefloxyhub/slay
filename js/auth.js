/* Invite-only sign-in.
 * Accounts live in js/users.js as PBKDF2-SHA256 hashes (no passwords in the code).
 * - Generic error messages (never reveals whether a username exists)
 * - 5 failed attempts per username -> locked for 5 minutes, then doubles
 * - Sessions expire (12 h, or 30 days with "Keep me signed in")
 * - Sessions are re-checked against the account list on every load, so setting
 *   "active": false in users.js (or regenerating users) signs that person out.
 */
(function () {
  const DB = window.ZEST_USERS || { iterations: 120000, users: {} };
  const SESSION_KEY = 'zest-session';
  const LOCK_KEY = 'zest-locks';
  const MAX_TRIES = 5;
  const LOCK_MS = 5 * 60 * 1000;
  const SHORT = 12 * 3600 * 1000, LONG = 30 * 86400 * 1000;

  const hex = (buf) => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  const unhex = (h) => new Uint8Array(h.match(/../g).map(x => parseInt(x, 16)));
  const safeEq = (a, b) => { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; };
  const store = (persist) => persist ? localStorage : sessionStorage;
  const readJSON = (s, k) => { try { return JSON.parse(s.getItem(k) || 'null'); } catch { return null; } };
  const writeJSON = (s, k, v) => { try { s.setItem(k, JSON.stringify(v)); } catch {} };

  async function derive(password, saltHex) {
    if (!crypto?.subtle) throw new Error('Secure sign-in needs HTTPS (or localhost).');
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unhex(saltHex), iterations: DB.iterations }, key, 256);
    return hex(bits);
  }

  // A per-session tag tying the session to the account's current hash, so regenerated
  // or revoked accounts no longer match.
  async function tag(username, exp) {
    const u = DB.users[username];
    const data = new TextEncoder().encode(`${username}|${exp}|${u.hash}`);
    return hex(await crypto.subtle.digest('SHA-256', data)).slice(0, 32);
  }

  const locks = () => readJSON(localStorage, LOCK_KEY) || {};
  const lockInfo = (username) => {
    const l = locks()[username];
    if (!l || !l.until || Date.now() > l.until) return null;
    return Math.ceil((l.until - Date.now()) / 1000);
  };
  const fail = (username) => {
    const all = locks();
    const l = all[username] || { count: 0, strikes: 0 };
    l.count++;
    if (l.count >= MAX_TRIES) { l.strikes++; l.until = Date.now() + LOCK_MS * 2 ** (l.strikes - 1); l.count = 0; }
    all[username] = l; writeJSON(localStorage, LOCK_KEY, all);
    return MAX_TRIES - l.count;
  };
  const clearFails = (username) => { const all = locks(); delete all[username]; writeJSON(localStorage, LOCK_KEY, all); };

  const Auth = {
    count: () => Object.keys(DB.users).length,

    // Returns { ok, user } or { ok:false, error }
    async login(rawUser, password, remember) {
      const username = String(rawUser || '').trim().toLowerCase();
      if (!username || !password) return { ok: false, error: 'Enter your username and password.' };
      const wait = lockInfo(username);
      if (wait) return { ok: false, error: `Too many attempts. Try again in ${Math.ceil(wait / 60)} min.` };
      const u = DB.users[username];
      // Always do the expensive hash so timing doesn't reveal whether the user exists.
      const digest = await derive(password, u ? u.salt : '00000000000000000000000000000000');
      if (!u || !u.active || !safeEq(digest, u.hash)) {
        const left = fail(username);
        const lockedNow = lockInfo(username);
        return { ok: false, error: lockedNow ? 'Too many attempts. This account is locked for a few minutes.' : `Incorrect username or password.${left <= 2 ? ` ${left} attempt${left === 1 ? '' : 's'} left.` : ''}` };
      }
      clearFails(username);
      const exp = Date.now() + (remember ? LONG : SHORT);
      const session = { u: username, exp, t: await tag(username, exp) };
      Auth.clearSession();
      writeJSON(store(remember), SESSION_KEY, session);
      return { ok: true, user: { username, name: u.name } };
    },

    // Check a saved session on load. Returns user or null.
    async restore() {
      const s = readJSON(localStorage, SESSION_KEY) || readJSON(sessionStorage, SESSION_KEY);
      if (!s) return null;
      const u = DB.users[s.u];
      if (!u || !u.active || Date.now() > s.exp || !crypto?.subtle || !safeEq(await tag(s.u, s.exp), s.t || '')) { Auth.clearSession(); return null; }
      return { username: s.u, name: u.name };
    },

    // Quick synchronous check used by the router on every navigation.
    stillValid() {
      const s = readJSON(localStorage, SESSION_KEY) || readJSON(sessionStorage, SESSION_KEY);
      const u = s && DB.users[s.u];
      return !!(s && u && u.active && Date.now() < s.exp);
    },

    clearSession() {
      try { localStorage.removeItem(SESSION_KEY); sessionStorage.removeItem(SESSION_KEY); } catch {}
    },
  };

  window.Auth = Auth;
})();
