/* Sign-up flow (server mode only): email -> password -> about you -> terms.
 * The password is kept in memory only, never in browser storage. */
(function () {
  if (!window.Auth || !Auth.server) return;
  const cfg = window.ZEST_SERVER || {};
  const mode = cfg.signup || 'open';
  if (mode === 'closed') return; // keep the "invite-only" notice page

  const { esc, icons, logo } = UI;
  const go = (h) => { location.hash = h; };
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const GENDERS = ['Woman', 'Man', 'Non-binary', 'Something else', 'Prefer not to say'];
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  let draft = {};
  try { draft = JSON.parse(sessionStorage.getItem('zest-signup-v2') || '{}'); } catch {}
  let password = '';
  const keep = () => { try { sessionStorage.setItem('zest-signup-v2', JSON.stringify(draft)); } catch {} };
  const forget = () => { draft = {}; password = ''; try { sessionStorage.removeItem('zest-signup-v2'); } catch {} };

  const shell = (inner, back) => `
    <div class="auth">
      <header class="auth-head">${back ? `<a class="icon-btn" href="${back}" aria-label="Back">${icons.left}</a>` : '<span></span>'}${logo(30)}<span></span></header>
      <div class="auth-body"><div class="login">${inner}</div></div>
    </div>`;
  const steps = (n) => `<div class="steps"><div class="steps-bar"><i style="width:${(n / 3) * 100}%"></i></div><span>Step ${n} of 3</span></div>`;
  const errBox = '<div class="form-error" role="alert" hidden></div>';
  const showErr = (root, msg, html) => {
    const e = root.querySelector('.form-error');
    if (html) e.innerHTML = html; else e.textContent = msg;
    e.hidden = false;
    const f = root.querySelector('form'); f.classList.remove('shake'); void f.offsetWidth; f.classList.add('shake');
  };
  const stepOfField = { email: 1, invite: 1, password: 2, name: 3, birthDate: 3, gender: 3, terms: 4 };
  const rules = (v) => ({ len: v.length >= 10, letter: /[a-z]/i.test(v), num: /[\d\W_]/.test(v) });

  const socialIcons = {
    google: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 11h6a6 6 0 1 1-1.8-4.3" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
    facebook: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5"/><path d="M13.2 20v-6h2l.3-2.4h-2.3v-1.5c0-.7.2-1.2 1.2-1.2h1.2V6.8c-.6-.1-1.2-.1-1.8-.1-1.8 0-3 1.1-3 3.1v1.8h-2V14h2v6z" fill="var(--bg)"/></svg>',
    apple: '<svg viewBox="0 0 24 24"><path d="M16.4 12.6c0-2 1.6-2.9 1.7-3a3.7 3.7 0 0 0-2.9-1.6c-1.2-.1-2.4.7-3 .7s-1.6-.7-2.6-.7a3.9 3.9 0 0 0-3.3 2c-1.4 2.4-.4 6 1 8 .7 1 1.5 2 2.5 2s1.4-.6 2.6-.6 1.5.6 2.6.6 1.7-1 2.4-2a8 8 0 0 0 1-2.2 3.4 3.4 0 0 1-2-3.2zM14.5 6.6A3.4 3.4 0 0 0 15.3 4a3.5 3.5 0 0 0-2.3 1.2 3.3 3.3 0 0 0-.8 2.4 2.9 2.9 0 0 0 2.3-1z"/></svg>',
  };

  const render = ({ params }) => {
    const step = Math.min(4, Math.max(1, +params[0] || 1));
    if (step > 1 && !draft.email) return shell('<p class="muted">Let\'s start with your email.</p><a class="btn btn-primary btn-block btn-lg" href="#/signup">Start</a>');
    if (step > 2 && !password) return shell(`${steps(1)}<p class="muted">For your security we don't keep your password if the page reloads. Please enter it again.</p><a class="btn btn-primary btn-block btn-lg" href="#/signup/2">Continue</a>`, '#/signup');

    if (step === 1) return shell(`
      <h1 class="login-hero">Sign up to start listening</h1>
      <form class="form" novalidate>
        ${errBox}
        <label>Email address<input type="email" name="email" value="${esc(draft.email || '')}" placeholder="name@domain.com" autocomplete="email" autocapitalize="none" spellcheck="false" maxlength="254"></label>
        ${mode === 'invite' ? `<label>Invite code<input name="invite" value="${esc(draft.invite || '')}" placeholder="ZEST-XXXX-XXXX" autocapitalize="characters" spellcheck="false" maxlength="40"></label>` : ''}
        <button class="btn btn-primary btn-block btn-lg" data-next>Next</button>
      </form>
      <div class="or">or</div>
      <div class="social">
        ${[['google', 'Sign up with Google'], ['facebook', 'Sign up with Facebook'], ['apple', 'Sign up with Apple']]
          .map(([k, l]) => `<button class="btn btn-social btn-block" data-social="${k}"><i>${socialIcons[k]}</i><span>${l}</span></button>`).join('')}
      </div>
      <p class="login-foot">Already have an account? <a class="link" href="#/login">Log in here</a>.</p>`, '#/welcome');

    if (step === 2) return shell(`${steps(1)}
      <h2 class="login-title">Create a password</h2>
      <form class="form" novalidate>
        ${errBox}
        <label>Password<span class="pw"><input type="password" name="password" autocomplete="new-password" maxlength="128"><button type="button" class="eye" data-reveal aria-label="Show password">${icons.eyeOff}</button></span></label>
        <div class="rules-box"><b>Your password must contain at least</b>
          <ul class="rules"><li data-r="letter">1 letter</li><li data-r="num">1 number or special character (example: # ? ! &amp;)</li><li data-r="len">10 characters</li></ul></div>
        <button class="btn btn-primary btn-block btn-lg" data-next disabled>Next</button>
      </form>`, '#/signup');

    if (step === 3) {
      const [y, m, d] = (draft.birthDate || '--').split('-');
      return shell(`${steps(2)}
      <h2 class="login-title">Tell us about yourself</h2>
      <form class="form" novalidate>
        ${errBox}
        <label>Name<small>This name will appear on your profile</small><input name="name" value="${esc(draft.name || '')}" maxlength="60" autocomplete="name"></label>
        <fieldset class="dob"><legend>Date of birth<small>Why do we need your date of birth? To make sure you're old enough and to tailor what you see.</small></legend>
          <input name="day" inputmode="numeric" placeholder="dd" maxlength="2" value="${esc(d ? String(+d) : '')}" aria-label="Day">
          <select name="month" aria-label="Month"><option value="">Month</option>${MONTHS.map((mo, i) => `<option value="${i + 1}" ${+m === i + 1 ? 'selected' : ''}>${mo}</option>`).join('')}</select>
          <input name="year" inputmode="numeric" placeholder="yyyy" maxlength="4" value="${esc(y || '')}" aria-label="Year">
        </fieldset>
        <fieldset class="genders"><legend>Gender<small>We use your gender to help personalize recommendations.</small></legend>
          ${GENDERS.map((g) => `<label class="radio-pill"><input type="radio" name="gender" value="${g}" ${draft.gender === g ? 'checked' : ''}><span>${g}</span></label>`).join('')}
        </fieldset>
        <button class="btn btn-primary btn-block btn-lg" data-next>Next</button>
      </form>`, '#/signup/2');
    }

    return shell(`${steps(3)}
      <h2 class="login-title">Terms &amp; Conditions</h2>
      <form class="form" novalidate>
        ${errBox}
        <label class="check"><input type="checkbox" name="marketingOptOut" ${draft.marketingOptOut ? 'checked' : ''}> I would prefer not to receive marketing messages from Zest.</label>
        <label class="check"><input type="checkbox" name="shareData" ${draft.shareData ? 'checked' : ''}> Share my registration data with Zest's content providers for marketing purposes.</label>
        <label class="check"><input type="checkbox" name="acceptTerms" ${draft.acceptTerms ? 'checked' : ''}> I agree to the Zest Terms of Use and Privacy Policy.</label>
        <p class="fine">By clicking Sign up you confirm the details you entered are correct. Your account is stored on the Zest server; you can ask the Zest team to delete it at any time.</p>
        <button class="btn btn-primary btn-block btn-lg" data-next>Sign up</button>
      </form>`, '#/signup/3');
  };

  const mount = (root, { params }) => {
    const step = Math.min(4, Math.max(1, +params[0] || 1));
    const form = root.querySelector('form'); if (!form) return;
    const btn = form.querySelector('[data-next]');
    const busy = (on, label) => { btn.disabled = on; btn.textContent = on ? 'Please wait…' : label; };

    if (step === 1) {
      const email = form.querySelector('[name=email]'), invite = form.querySelector('[name=invite]');
      setTimeout(() => email.focus(), 0);
      root.querySelectorAll('[data-social]').forEach((b) => b.onclick = () => {
        UI.modal(`<h2>${esc(b.textContent.trim())}</h2><p class="muted">This option isn't available yet. Sign up with your email address instead.</p><div class="modal-actions"><button class="btn btn-primary" data-close>OK</button></div>`);
      });
      form.onsubmit = async (e) => {
        e.preventDefault();
        const v = email.value.trim();
        email.classList.remove('invalid');
        if (!EMAIL_RE.test(v)) { email.classList.add('invalid'); return showErr(root, v ? "This email is invalid. Make sure it's written like example@email.com" : 'Please enter your email address.'); }
        if (invite && !invite.value.trim()) { invite.classList.add('invalid'); return showErr(root, 'Enter your invite code.'); }
        busy(true, 'Next');
        try {
          await Api.post('/api/auth/signup/check', { email: v, invite: invite?.value.trim() }, { authCheck: false });
          Object.assign(draft, { email: v, invite: invite?.value.trim() }); keep();
          go('#/signup/2');
        } catch (ex) {
          if (ex.status === 409) showErr(root, '', `${esc(ex.message.replace(' To continue, log in.', ''))} <a class="link" href="#/login" data-login-with="${esc(v)}">Log in instead</a>.`);
          else showErr(root, ex.message);
          const a = root.querySelector('[data-login-with]');
          if (a) a.onclick = () => { try { sessionStorage.setItem('zest-login-id', a.dataset.loginWith); } catch {} };
        } finally { busy(false, 'Next'); }
      };
      return;
    }

    if (step === 2) {
      const pw = form.querySelector('[name=password]');
      pw.value = password;
      const check = () => {
        const r = rules(pw.value);
        Object.entries(r).forEach(([k, ok]) => form.querySelector(`[data-r=${k}]`).classList.toggle('ok', ok));
        btn.disabled = !Object.values(r).every(Boolean);
      };
      pw.oninput = check; check();
      setTimeout(() => pw.focus(), 0);
      form.querySelector('[data-reveal]').onclick = (e) => {
        const show = pw.type === 'password';
        pw.type = show ? 'text' : 'password';
        e.currentTarget.innerHTML = show ? icons.eye : icons.eyeOff;
      };
      form.onsubmit = (e) => { e.preventDefault(); if (btn.disabled) return; password = pw.value; go('#/signup/3'); };
      return;
    }

    if (step === 3) {
      form.onsubmit = (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        form.querySelectorAll('.invalid').forEach((x) => x.classList.remove('invalid'));
        const name = String(fd.get('name') || '').trim();
        const day = +fd.get('day'), month = +fd.get('month'), year = +fd.get('year');
        const gender = fd.get('gender');
        if (!name) { form.querySelector('[name=name]').classList.add('invalid'); return showErr(root, 'Enter a name for your profile.'); }
        const dt = new Date(Date.UTC(year, month - 1, day));
        const valid = year >= 1900 && month >= 1 && day >= 1 && dt.getUTCDate() === day && dt.getUTCMonth() === month - 1 && dt < new Date();
        if (!valid) { form.querySelectorAll('.dob input, .dob select').forEach((x) => x.classList.add('invalid')); return showErr(root, 'Please enter a valid date of birth.'); }
        const now = new Date();
        let age = now.getUTCFullYear() - year; if (now.getUTCMonth() + 1 < month || (now.getUTCMonth() + 1 === month && now.getUTCDate() < day)) age--;
        if (age < 13) return showErr(root, "Sorry, you're not old enough to sign up for Zest.");
        if (!gender) return showErr(root, 'Select your gender.');
        Object.assign(draft, { name, gender, birthDate: dt.toISOString().slice(0, 10) }); keep();
        go('#/signup/4');
      };
      return;
    }

    form.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      Object.assign(draft, { marketingOptOut: !!fd.get('marketingOptOut'), shareData: !!fd.get('shareData'), acceptTerms: !!fd.get('acceptTerms') }); keep();
      if (!draft.acceptTerms) return showErr(root, 'Please accept the Terms of Use and Privacy Policy to continue.');
      busy(true, 'Sign up');
      try {
        await Api.post('/api/auth/signup', { ...draft, password }, { authCheck: false });
        forget();
        location.replace(location.pathname + '#/onboarding/1');
        location.reload();
      } catch (ex) {
        busy(false, 'Sign up');
        const back = stepOfField[ex.field];
        if (back && back < 4) {
          try { sessionStorage.setItem('zest-flash', ex.message); } catch {}
          if (back === 2) password = '';
          go(back === 1 ? '#/signup' : `#/signup/${back}`);
          setTimeout(() => { const box = document.querySelector('#auth-view .form-error'); if (box) { box.textContent = ex.message; box.hidden = false; } }, 50);
        } else showErr(root, ex.message);
      }
    };
  };

  Views.signup = { auth: true, render, mount };

  // Welcome page: sign up first, like most streaming apps.
  const welcomeRender = Views.welcome.render;
  Views.welcome.render = (r) => welcomeRender(r)
    .replace('Zest is invite-only right now.', mode === 'invite' ? 'Sign up with your invite code.' : 'Free to join.')
    .replace('<a class="btn btn-primary btn-lg" href="#/login">Log in</a>', '<a class="btn btn-primary btn-lg" href="#/signup">Sign up free</a>')
    .replace(/<a class="btn btn-ghost btn-lg" href="#\/signup">[^<]*<\/a>/, '<a class="btn btn-outline btn-lg" href="#/login">Log in</a>');

  // Login page footer: link to sign-up instead of the invite-only notice.
  const loginRender = Views.login.render;
  Views.login.render = (r) => loginRender(r)
    .replace(/<p class="login-foot">[\s\S]*?<\/p>/, '<p class="login-foot">Don\'t have an account? <a class="link" href="#/signup">Sign up for Zest</a></p>');
})();
