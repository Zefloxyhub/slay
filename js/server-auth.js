/* Auth in server mode: the server checks passwords and codes, and keeps the
 * session in an httpOnly cookie that scripts can't read. Same interface as js/auth.js. */
(function () {
  const cfg = window.ZEST_SERVER || {};
  let valid = !!cfg.loggedIn;

  window.Auth = {
    server: true,
    codes: !!cfg.codes,
    count: () => null,

    async restore() {
      if (!cfg.loggedIn) return null;
      try {
        const state = await Api.get('/api/me/state', { authCheck: false });
        valid = true;
        return { username: state.user.username, name: state.user.name, state };
      } catch { valid = false; return null; }
    },

    async login(identifier, password, remember) {
      try {
        const r = await Api.post('/api/auth/login', { identifier, password, remember }, { authCheck: false });
        valid = true;
        return { ok: true, user: { username: r.user.username, name: r.user.name } };
      } catch (e) { return { ok: false, error: e.message }; }
    },

    async requestCode(identifier) {
      const r = await Api.post('/api/auth/code/request', { identifier }, { authCheck: false });
      window.Auth.codes = !!r.codes;
      return r;
    },

    async verifyCode(identifier, code, remember) {
      try {
        const r = await Api.post('/api/auth/code/verify', { identifier, code, remember }, { authCheck: false });
        valid = true;
        return { ok: true, user: { username: r.user.username, name: r.user.name } };
      } catch (e) { return { ok: false, error: e.message }; }
    },

    stillValid: () => valid,
    markInvalid: () => { valid = false; },

    clearSession() {
      valid = false;
      return Api.post('/api/auth/logout', {}, { authCheck: false }).catch(() => {});
    },
  };
})();
