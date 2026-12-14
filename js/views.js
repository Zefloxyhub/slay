/* Every page of the app. Each view returns HTML; optional `mount` wires up page-specific behaviour. */
(function () {
  const { CATEGORIES, SHOWS, EPISODES, ALBUMS, RELEASE_TYPES } = window.ZEST_DATA;
  const { esc, showById, catById, icons, logo, cover, playBtn, episodeRow, showCard, episodeCard, section, empty, dur, date } = UI;
  const S = () => Store.get();
  const latestOf = (show) => show.episodes[0];
  const topShows = () => [...SHOWS].sort((a, b) => b.ratings - a.ratings);
  const go = (h) => { location.hash = h; };

  // ======================= AUTH & ONBOARDING =======================
  const authShell = (inner, back) => `
    <div class="auth">
      <header class="auth-head">${back ? `<a class="icon-btn" href="${back}" aria-label="Back">${icons.left}</a>` : '<span></span>'}${logo(30)}<span></span></header>
      <div class="auth-body">${inner}</div>
    </div>`;

  const steps = (n, total = 3) => `<div class="steps"><div class="steps-bar"><i style="width:${(n / total) * 100}%"></i></div><span>Step ${n} of ${total}</span></div>`;

  // In-progress signup details live here until the account is created.

  const V = {};

  V.welcome = {
    auth: true,
    render: () => `
      <div class="welcome">
        <div class="welcome-art">
          ${SHOWS.slice(0, 9).map((s, i) => `<div class="wa wa${i}">${cover(s)}</div>`).join('')}
        </div>
        <div class="welcome-copy">
          ${logo(54)}
          <h1>Fresh conversations.<br>Every single day.</h1>
          <p>Podcasts, albums and singles, picked for what you love. Zest is invite-only right now.</p>
          <a class="btn btn-primary btn-lg" href="#/login">Log in</a>
          <a class="btn btn-ghost btn-lg" href="#/signup">I don't have an account</a>
        </div>
      </div>`,
  };

  // Public sign-up is closed: only accounts issued by the administrator can sign in.
  V.signup = {
    auth: true,
    render: () => authShell(`
      <h1>Zest is invite-only</h1>
      <div class="notice">${icons.bell}<p>New accounts are created by the Zest team. If you were invited, use the username and password you were given.</p></div>
      <p class="muted">No invite yet? Ask the person who shared Zest with you to add you to the access list.</p>
      <a class="btn btn-primary btn-block" href="#/login">I have an invite — log in</a>`, '#/welcome'),
  };

  // Two-step sign-in: 1) identify yourself, 2) log in with a password.
  let loginId = '';
  try { loginId = sessionStorage.getItem('zest-login-id') || ''; } catch {}
  const rememberId = (v) => { loginId = v; try { sessionStorage.setItem('zest-login-id', v); } catch {} };
  const ID_RE = /^([a-z0-9._-]{3,64}|[^\s@]+@[^\s@]+\.[^\s@]+)$/i;

  const socialIcons = {
    phone: '<svg viewBox="0 0 24 24"><rect x="6.5" y="2.5" width="11" height="19" rx="2.2" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="18" r="1.1"/></svg>',
    google: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 11h6a6 6 0 1 1-1.8-4.3" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
    facebook: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5"/><path d="M13.2 20v-6h2l.3-2.4h-2.3v-1.5c0-.7.2-1.2 1.2-1.2h1.2V6.8c-.6-.1-1.2-.1-1.8-.1-1.8 0-3 1.1-3 3.1v1.8h-2V14h2v6z" fill="var(--bg)"/></svg>',
    apple: '<svg viewBox="0 0 24 24"><path d="M16.4 12.6c0-2 1.6-2.9 1.7-3a3.7 3.7 0 0 0-2.9-1.6c-1.2-.1-2.4.7-3 .7s-1.6-.7-2.6-.7a3.9 3.9 0 0 0-3.3 2c-1.4 2.4-.4 6 1 8 .7 1 1.5 2 2.5 2s1.4-.6 2.6-.6 1.5.6 2.6.6 1.7-1 2.4-2a8 8 0 0 0 1-2.2 3.4 3.4 0 0 1-2-3.2zM14.5 6.6A3.4 3.4 0 0 0 15.3 4a3.5 3.5 0 0 0-2.3 1.2 3.3 3.3 0 0 0-.8 2.4 2.9 2.9 0 0 0 2.3-1z"/></svg>',
  };

  V.login = {
    auth: true,
    render: ({ params }) => {
      if (params[0] === 'code') {
        const id = loginId || '';
        const masked = id.includes('@')
          ? id.replace(/^(.)(.*)(.)@(.)(.*)(.)\.(\w+)$/, (m, a, b, c, d, e, f, g) => `${a}${'*'.repeat(b.length)}${c}@${d}${'*'.repeat(e.length)}${f}.${g}`)
          : id.length > 4 ? id.slice(0, 3) + '*'.repeat(id.length - 5) + id.slice(-2) : id;
        return authShell(`
        <div class="login">
          <h2 class="login-title">${Auth.server && Auth.codes ? `Enter the code we sent to ${id.includes('@') ? esc(masked) : 'the email on your account'}` : `Enter your login code${masked ? ` for ${esc(masked)}` : ''}`}</h2>
          <form class="form" novalidate>
            <div class="otp">${[0, 1, 2, 3, 4, 5].map(i => `<input inputmode="numeric" pattern="[0-9]*" maxlength="1" aria-label="Digit ${i + 1}" data-otp="${i}" ${i === 0 ? 'autocomplete="one-time-code"' : ''}>`).join('')}</div>
            <div class="form-error" role="alert" hidden></div>
            ${Auth.server && Auth.codes ? '<p class="otp-note">The code expires in 10 minutes. No email? Your account may not have an email address yet — use <b>Log in with a password</b>.</p>' : '<p class="otp-note">Login codes aren\'t switched on yet. Use <b>Log in with a password</b> below.</p>'}
            <button type="button" class="btn btn-outline btn-sm center-btn" data-resend>Resend code</button>
            <button class="btn btn-primary btn-block btn-lg">Next</button>
          </form>
          <a class="login-alt" href="#/login/password">Log in with a password</a>
        </div>`, '#/login');
      }
      if (params[0] === 'password') return authShell(`
        <div class="login">
          <h2 class="login-title">Log in with a password</h2>
          <form class="form" novalidate>
            <div class="form-error" role="alert" hidden></div>
            <label>Email or username<input name="username" value="${esc(loginId)}" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="64"></label>
            <label>Password<span class="pw"><input type="password" name="password" autocomplete="current-password" maxlength="128"><button type="button" class="eye" data-reveal aria-label="Show password">${icons.eyeOff}</button></span></label>
            <label class="check-inline"><input type="checkbox" name="remember"> Keep me logged in for 30 days</label>
            <button class="btn btn-primary btn-block btn-lg" data-submit>Log in</button>
          </form>
          <a class="login-alt" href="#/login/code">Log in without password</a>
          <a class="login-alt subtle" href="#/reset">Forgot your password?</a>
        </div>`, '#/login/code');
      return authShell(`
        <div class="login">
          <h1 class="login-hero">Welcome back</h1>
          <form class="form" novalidate>
            <label>Email or username<input name="id" value="${esc(loginId)}" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="64"></label>
            <p class="field-err" hidden></p>
            <button class="btn btn-primary btn-block btn-lg">Continue</button>
          </form>
          <div class="or">or</div>
          <div class="social">
            ${[['phone', 'Continue with phone number'], ['google', 'Continue with Google'], ['facebook', 'Continue with Facebook'], ['apple', 'Continue with Apple']]
              .map(([k, l]) => `<button class="btn btn-social btn-block" data-social="${k}"><i>${socialIcons[k]}</i><span>${l}</span></button>`).join('')}
          </div>
          <p class="login-foot">Zest is invite-only. Don't have an account? <a class="link" href="#/signup">Find out more</a></p>
        </div>`, '#/welcome');
    },
    mount: (root, { params }) => {
      const form = root.querySelector('form');
      if (params[0] === 'code') {
        const boxes = [...root.querySelectorAll('[data-otp]')];
        const off = () => UI.toast("Login codes aren't switched on yet. Log in with a password.");
        setTimeout(() => boxes[0].focus(), 0);
        boxes.forEach((b, i) => {
          b.oninput = () => { b.value = b.value.replace(/\D/g, '').slice(-1); if (b.value && boxes[i + 1]) boxes[i + 1].focus(); };
          b.onkeydown = (e) => { if (e.key === 'Backspace' && !b.value && boxes[i - 1]) boxes[i - 1].focus(); };
          b.onpaste = (e) => { e.preventDefault(); const d = (e.clipboardData.getData('text') || '').replace(/\D/g, '').slice(0, 6); d.split('').forEach((c, j) => { if (boxes[j]) boxes[j].value = c; }); boxes[Math.min(d.length, 5)].focus(); };
        });
        if (!(Auth.server && Auth.codes)) {
          root.querySelector('[data-resend]').onclick = off;
          form.onsubmit = (e) => { e.preventDefault(); off(); };
          return;
        }
        const err = form.querySelector('.form-error'), next = form.querySelector('.btn-primary');
        root.querySelector('[data-resend]').onclick = async (e) => {
          e.currentTarget.disabled = true;
          try { await Auth.requestCode(loginId); UI.toast('If the account has an email, a new code is on its way.'); }
          catch (ex) { UI.toast(ex.message); }
          setTimeout(() => { const b = root.querySelector('[data-resend]'); if (b) b.disabled = false; }, 45000);
        };
        form.onsubmit = async (e) => {
          e.preventDefault();
          const code = boxes.map(b => b.value).join('');
          if (!/^\d{6}$/.test(code)) { err.textContent = 'Enter the 6-digit code.'; err.hidden = false; return; }
          next.disabled = true; next.textContent = 'Checking…';
          const r = await Auth.verifyCode(loginId, code, false);
          next.disabled = false; next.textContent = 'Next';
          if (!r.ok) { err.textContent = r.error; err.hidden = false; boxes.forEach(b => (b.value = '')); boxes[0].focus(); return; }
          rememberId('');
          location.replace(location.pathname + '#/home'); location.reload();
        };
        return;
      }
      if (params[0] !== 'password') {
        const inp = form.querySelector('[name=id]'), err = root.querySelector('.field-err');
        setTimeout(() => inp.focus(), 0);
        form.onsubmit = (e) => {
          e.preventDefault();
          const v = inp.value.trim();
          if (!ID_RE.test(v)) { inp.classList.add('invalid'); err.textContent = v ? 'This email or username is invalid. Make sure it\'s written like example@email.com or zest.user01.' : 'Please enter your email or username.'; err.hidden = false; return; }
          rememberId(v);
          if (Auth.server) { Auth.requestCode(v).catch(() => {}); }
          go('#/login/code');
        };
        inp.oninput = () => { inp.classList.remove('invalid'); err.hidden = true; };
        root.querySelectorAll('[data-social]').forEach(b => b.onclick = () => {
          const m = UI.modal(`<h2>${esc(b.textContent.trim())}</h2><p class="muted">This option isn't available yet. Zest accounts are invite-only, so log in with the username and password from your invite.</p><div class="modal-actions"><button class="btn btn-primary" data-close>OK</button></div>`);
          m.querySelector('[data-close]').focus();
        });
        return;
      }
      const err = form.querySelector('.form-error');
      const btn = form.querySelector('[data-submit]');
      const pw = form.querySelector('[name=password]');
      const user = form.querySelector('[name=username]');
      setTimeout(() => (user.value ? pw : user).focus(), 0);
      form.querySelector('[data-reveal]').onclick = (e) => {
        const show = pw.type === 'password';
        pw.type = show ? 'text' : 'password';
        e.currentTarget.innerHTML = show ? icons.eye : icons.eyeOff;
        e.currentTarget.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      };
      const showErr = (m) => { err.textContent = m; err.hidden = false; form.classList.remove('shake'); void form.offsetWidth; form.classList.add('shake'); };
      form.onsubmit = async (e) => {
        e.preventDefault();
        const username = user.value.trim(), password = pw.value;
        form.querySelectorAll('input').forEach(i => i.classList.remove('invalid'));
        if (!username) { user.classList.add('invalid'); return showErr('Please enter your email or username.'); }
        if (!password) { pw.classList.add('invalid'); return showErr('Please enter your password.'); }
        btn.disabled = true; btn.textContent = 'Logging in…'; err.hidden = true;
        try {
          const r = await Auth.login(username, password, form.querySelector('[name=remember]').checked);
          if (!r.ok) { pw.value = ''; pw.focus(); return showErr(r.error); }
          rememberId('');
          if (Auth.server) { location.replace(location.pathname + '#/home'); location.reload(); return; }
          Store.useAccount(r.user.username, r.user.name);
          App.renderChrome();
          go(S().interests.length ? '#/home' : '#/onboarding/1');
          UI.toast(`Welcome back, ${S().user.name}!`);
        } catch (ex) { showErr(ex.message || 'Something went wrong. Please try again.'); }
        finally { btn.disabled = false; btn.textContent = 'Log in'; }
      };
    },
  };

  V.reset = {
    auth: true,
    render: () => authShell(`
      <h1>Forgot your password?</h1>
      <p class="muted">Passwords are issued by the Zest team. Contact the person who invited you and they can give you a new one.</p>
      <a class="btn btn-primary btn-block" href="#/login">Back to log in</a>`, '#/login'),
  };

  V.onboarding = {
    auth: true,
    render: ({ params }) => {
      const step = +params[0] || 1;
      if (step === 1) return authShell(`
        <h1>What do you like to listen to?</h1>
        <p class="muted">Pick 3 or more topics. We'll use them to tune your home.</p>
        <div class="topic-grid">
          ${CATEGORIES.map(c => `<button class="topic ${S().interests.includes(c.id) ? 'on' : ''}" data-topic="${c.id}" style="--c:${c.color}"><span>${esc(c.name)}</span>${icons.check}</button>`).join('')}
        </div>
        <div class="sticky-cta"><button class="btn btn-primary btn-block" data-next disabled>Next</button></div>`);
      const picks = SHOWS.filter(s => S().interests.includes(s.cat)).concat(topShows().filter(s => !S().interests.includes(s.cat))).slice(0, 12);
      return authShell(`
        <h1>Follow some shows</h1>
        <p class="muted">New episodes from shows you follow appear in your library.</p>
        <div class="pick-grid">
          ${picks.map(s => `<button class="pick ${S().follows.includes(s.id) ? 'on' : ''}" data-pick="${s.id}">${cover(s)}<span>${esc(s.title)}</span><i>${icons.check}</i></button>`).join('')}
        </div>
        <div class="sticky-cta"><button class="btn btn-primary btn-block" data-done>Done</button></div>`, '#/onboarding/1');
    },
    mount: (root, { params }) => {
      const step = +params[0] || 1;
      if (step === 1) {
        const btn = root.querySelector('[data-next]');
        const sync = () => { btn.disabled = S().interests.length < 3; btn.textContent = S().interests.length < 3 ? `Pick ${3 - S().interests.length} more` : 'Next'; };
        root.querySelectorAll('[data-topic]').forEach(b => b.onclick = () => {
          const id = b.dataset.topic, list = S().interests, i = list.indexOf(id);
          i >= 0 ? list.splice(i, 1) : list.push(id); b.classList.toggle('on'); Store.save(); sync();
        });
        btn.onclick = () => go('#/onboarding/2'); sync();
      } else {
        root.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => { Store.toggleFollow(b.dataset.pick); b.classList.toggle('on'); });
        root.querySelector('[data-done]').onclick = () => { go('#/home'); UI.toast(`Welcome to Zest, ${S().user.name}!`); };
      }
    },
  };

  // ======================= MAIN PAGES =======================
  V.home = {
    render: ({ query }) => {
      const s = S();
      const h = new Date().getHours();
      const greet = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
      const filter = query.get('f') || 'all';
      const followed = s.follows.map(showById).filter(Boolean);
      const quick = [...followed, ...topShows()].filter((v, i, a) => a.indexOf(v) === i).slice(0, 8);
      const continueIds = s.history.filter(id => s.progress[id] > 0 && !s.played.includes(id)).slice(0, 8);
      const newEps = followed.flatMap(sh => sh.episodes.slice(0, 2)).sort((a, b) => EPISODES[b].date.localeCompare(EPISODES[a].date)).slice(0, 6);
      const interestRows = s.interests.slice(0, 3).map(cid => {
        const c = catById(cid); const shows = SHOWS.filter(x => x.cat === cid);
        return section(`Because you like ${esc(c.name)}`, `<div class="grid-row">${shows.map(x => showCard(x)).join('')}</div>`, `#/genre/${cid}`);
      }).join('');
      const recent = s.history.map(id => EPISODES[id]?.showId).filter((v, i, a) => v && a.indexOf(v) === i).map(showById);
      return `
        <div class="page home">
          <div class="home-hero"><h1>${greet}</h1>
            <div class="chips">${[['all', 'All'], ['episodes', 'Episodes'], ['shows', 'Shows']].map(([k, l]) => `<a class="chip ${filter === k ? 'on' : ''}" href="#/home?f=${k}">${l}</a>`).join('')}</div>
          </div>
          ${filter !== 'episodes' ? `<div class="quick-grid">${quick.map(x => `<a class="quick" href="#/show/${x.id}">${cover(x, 'xs')}<span>${esc(x.title)}</span>${playBtn(latestOf(x), 'quick-play')}</a>`).join('')}</div>` : ''}
          ${filter !== 'shows' ? section('Continue listening', continueIds.length ? `<div class="grid-row">${continueIds.map(episodeCard).join('')}</div>` : '') : ''}
          ${filter !== 'shows' ? section('New episodes for you', newEps.length ? `<div class="ep-list">${newEps.map(id => episodeRow(id)).join('')}</div>` : '', '#/notifications') : ''}
          ${filter !== 'episodes' ? interestRows : ''}
          ${filter !== 'episodes' && s.settings.albumsOnHome && visibleAlbums().some(a => a.type !== 'Single') ? section('New albums for you', `<div class="grid-row">${visibleAlbums().filter(a => a.type !== 'Single').sort(byDate).slice(0, 10).map(a => UI.albumCard(a)).join('')}</div>`, '#/albums') : ''}
          ${filter !== 'episodes' && s.settings.singlesOnHome && visibleAlbums().some(a => a.type === 'Single') ? section('Singles out now', `<div class="grid-row">${visibleAlbums().filter(a => a.type === 'Single').sort(byDate).map(a => UI.albumCard(a, `Single · ${a.artist}`)).join('')}</div>`, '#/albums?type=Single') : ''}
          ${filter !== 'episodes' ? section('Top podcasts', `<div class="grid-row">${topShows().slice(0, 10).map((x, i) => showCard(x, `#${i + 1} · ${catById(x.cat).name}`)).join('')}</div>`, '#/charts') : ''}
          ${filter !== 'shows' ? section('Short listens', `<div class="grid-row">${Object.values(EPISODES).filter(e => !e.albumId && e.duration < 1800).slice(0, 10).map(e => episodeCard(e.id)).join('')}</div>`) : ''}
          ${filter !== 'episodes' && recent.length ? section('Recently played', `<div class="grid-row">${recent.slice(0, 10).map(x => showCard(x)).join('')}</div>`) : ''}
        </div>`;
    },
  };

  V.search = {
    render: ({ query }) => {
      const q = (query.get('q') || '').trim();
      const s = S();
      if (!q) return `
        <div class="page">
          ${s.recentSearches.length ? section('Recent searches', `<div class="chips wrap">${s.recentSearches.map(r => `<a class="chip" href="#/search?q=${encodeURIComponent(r)}">${esc(r)}</a>`).join('')}<button class="chip ghost" data-clear-recent>Clear</button></div>`) : ''}
          ${section('Browse all', `<div class="genre-grid">${CATEGORIES.map(c => `<a class="genre" href="#/genre/${c.id}" style="--c:${c.color}"><span>${esc(c.name)}</span>${cover(SHOWS.find(x => x.cat === c.id), 'tilt')}</a>`).join('')}
            <a class="genre" href="#/albums" style="--c:#FFB4A2"><span>Albums &amp; Singles</span>${cover(ALBUMS[0], 'tilt')}</a>
            <a class="genre" href="#/charts" style="--c:#FFD60A"><span>Podcast Charts</span>${cover(topShows()[0], 'tilt')}</a>
            <a class="genre" href="#/new" style="--c:#90BE6D"><span>New Releases</span>${cover(topShows()[3], 'tilt')}</a></div>`)}
        </div>`;
      const ql = q.toLowerCase();
      const shows = SHOWS.filter(x => (x.title + ' ' + x.host + ' ' + catById(x.cat).name).toLowerCase().includes(ql));
      const eps = Object.values(EPISODES).filter(e => !e.albumId && (e.title + ' ' + e.description).toLowerCase().includes(ql)).slice(0, 20);
      const albums = ALBUMS.filter(UI.typeAllowed).filter(a => (a.title + ' ' + a.artist + ' ' + a.type + ' ' + a.tracks.map(t => EPISODES[t].title).join(' ')).toLowerCase().includes(ql));
      const tab = query.get('t') || 'all';
      if (!shows.length && !eps.length && !albums.length) return `<div class="page">${empty(`No results found for "${esc(q)}"`, 'Check the spelling, or try fewer or different keywords.')}</div>`;
      const top = shows[0];
      const tabs = `<div class="chips">${[['all', 'All'], ['shows', 'Podcasts'], ['episodes', 'Episodes'], ['albums', 'Albums & Singles']].map(([k, l]) => `<a class="chip ${tab === k ? 'on' : ''}" href="#/search?q=${encodeURIComponent(q)}&t=${k}">${l}</a>`).join('')}</div>`;
      return `<div class="page">${tabs}
        ${tab === 'all' && top && eps.length ? `<div class="top-result-wrap">
          <section class="shelf"><h2>Top result</h2><a class="top-result" href="#/show/${top.id}">${cover(top, 'md')}<h3>${esc(top.title)}</h3><p><span class="pill">Podcast</span> ${esc(top.host)}</p>${playBtn(latestOf(top), 'top-play')}</a></section>
          <section class="shelf"><h2>Episodes</h2><div class="mini-list">${eps.slice(0, 4).map(e => `<a class="mini" href="#/episode/${e.id}">${cover(showById(e.showId), 'xs')}<span><b>${esc(e.title)}</b><small>${esc(showById(e.showId).title)}</small></span><em>${dur(e.duration)}</em></a>`).join('')}</div></section>
        </div>` : ''}
        ${(tab === 'all' || tab === 'albums') && albums.length ? section('Albums & Singles', `<div class="grid-row ${tab === 'albums' ? 'wrap' : ''}">${albums.map(a => UI.albumCard(a)).join('')}</div>`) : ''}
        ${(tab === 'all' || tab === 'shows') && shows.length ? section('Podcasts', `<div class="grid-row ${tab === 'shows' ? 'wrap' : ''}">${shows.map(x => showCard(x)).join('')}</div>`) : ''}
        ${(tab === 'all' || tab === 'episodes') && eps.length ? section('Episodes', `<div class="ep-list">${eps.slice(0, tab === 'episodes' ? 20 : 6).map(e => episodeRow(e.id)).join('')}</div>`) : ''}
      </div>`;
    },
    mount: (root) => {
      const b = root.querySelector('[data-clear-recent]');
      if (b) b.onclick = () => { S().recentSearches = []; Store.save(); App.refresh(); };
    },
  };

  V.genre = {
    render: ({ params }) => {
      const c = catById(params[0]);
      if (!c) return V.notFound.render();
      const shows = SHOWS.filter(x => x.cat === c.id);
      const eps = shows.flatMap(x => x.episodes.slice(0, 3)).sort((a, b) => EPISODES[b].date.localeCompare(EPISODES[a].date));
      return `<div class="page flush">
        <header class="banner" style="--c:${c.color}"><h1 class="huge">${esc(c.name)}</h1></header>
        <div class="page-inner">
          ${section('Popular podcasts', `<div class="grid-row wrap">${shows.map(x => showCard(x)).join('')}</div>`)}
          ${section('Popular episodes', `<div class="ep-list">${eps.slice(0, 8).map(id => episodeRow(id)).join('')}</div>`)}
        </div></div>`;
    },
  };

  V.charts = {
    render: () => `<div class="page flush">
      <header class="banner" style="--c:#FFD60A"><span class="eyebrow">Charts</span><h1 class="huge">Top Podcasts</h1><p>The most-followed shows on Zest this week.</p></header>
      <div class="page-inner"><ol class="chart">${topShows().map((x, i) => `
        <li><span class="rank">${i + 1}</span><a href="#/show/${x.id}">${cover(x, 'sm')}</a><a href="#/show/${x.id}" class="chart-txt"><b>${esc(x.title)}</b><small>${esc(x.host)} · ${esc(catById(x.cat).name)}</small></a>
          <span class="chart-trend ${i % 3 === 0 ? 'up' : i % 3 === 1 ? 'same' : 'down'}">${i % 3 === 0 ? '▲' : i % 3 === 1 ? '–' : '▼'}</span>
          <button class="btn btn-outline btn-sm" data-follow="${x.id}">${S().follows.includes(x.id) ? 'Following' : 'Follow'}</button></li>`).join('')}</ol></div></div>`,
  };

  V.new = {
    render: () => {
      const eps = Object.values(EPISODES).filter(e => !e.albumId).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 25);
      return `<div class="page flush"><header class="banner" style="--c:#90BE6D"><span class="eyebrow">Updated daily</span><h1 class="huge">New Releases</h1></header>
        <div class="page-inner"><div class="ep-list">${eps.map(e => episodeRow(e.id)).join('')}</div></div></div>`;
    },
  };

  V.library = {
    render: ({ query }) => {
      const s = S();
      const tab = query.get('t') || s.settings.libraryDefault || 'shows';
      const sort = query.get('sort') || 'recent';
      const tabs = [['shows', 'Podcasts'], ['albums', 'Albums & Singles'], ['episodes', 'Your Episodes'], ['downloads', 'Downloads'], ['played', 'Played']];
      let body = '';
      if (tab === 'albums') {
        const kind = query.get('kind') || 'all';
        let al = s.savedAlbums.map(UI.albumById).filter(Boolean).filter(a => kind === 'all' || a.type === kind);
        if (sort === 'az') al = [...al].sort((a, b) => a.title.localeCompare(b.title));
        if (sort === 'artist') al = [...al].sort((a, b) => a.artist.localeCompare(b.artist));
        body = s.savedAlbums.length ? `<div class="sortbar"><div class="chips small">${[['all', 'All'], ...RELEASE_TYPES.map(t => [t, typeLabel(t)])].map(([k, l]) => `<a class="chip ${kind === k ? 'on' : ''}" href="#/library?t=albums&kind=${k}&sort=${sort}">${l}</a>`).join('')}</div>
            <select data-sort>${[['recent', 'Recently added'], ['az', 'Alphabetical'], ['artist', 'Creator']].map(([k, l]) => `<option value="${k}" ${sort === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
          ${al.length ? `<div class="grid-row wrap">${al.map(a => UI.albumCard(a)).join('')}</div>` : '<p class="muted">Nothing saved of this type.</p>'}`
          : empty('Save your first album', 'Tap the bookmark on any album, EP or single to keep it here.', '<a class="btn btn-primary" href="#/albums">Discover albums</a>');
      } else if (tab === 'shows') {
        let shows = s.follows.map(showById).filter(Boolean);
        if (sort === 'az') shows = [...shows].sort((a, b) => a.title.localeCompare(b.title));
        if (sort === 'updated') shows = [...shows].sort((a, b) => EPISODES[latestOf(b)].date.localeCompare(EPISODES[latestOf(a)].date));
        body = shows.length ? `<div class="sortbar"><span>${shows.length} podcasts</span><select data-sort>${[['recent', 'Recently added'], ['updated', 'Recently updated'], ['az', 'Alphabetical']].map(([k, l]) => `<option value="${k}" ${sort === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
          <div class="grid-row wrap">${shows.map(x => showCard(x, `${x.host}`)).join('')}</div>`
          : empty('Follow your first podcast', 'Follow podcasts you like by tapping the Follow button.', '<a class="btn btn-primary" href="#/search">Find podcasts</a>');
      } else {
        const list = tab === 'episodes' ? s.saved : tab === 'downloads' ? s.downloads : s.played;
        const msgs = {
          episodes: ['Add to Your Episodes', 'Save episodes to listen to later by tapping the bookmark icon.'],
          downloads: ['No downloads yet', 'Download episodes so you can listen without a connection.'],
          played: ['Nothing played yet', 'Episodes you finish show up here.'],
        };
        body = list.length ? `<div class="ep-list">${list.map(id => episodeRow(id)).join('')}</div>` : empty(...msgs[tab], '<a class="btn btn-primary" href="#/home">Browse episodes</a>');
      }
      return `<div class="page"><h1>Your Library</h1>
        <div class="chips">${tabs.map(([k, l]) => `<a class="chip ${tab === k ? 'on' : ''}" href="#/library?t=${k}">${l}</a>`).join('')}</div>${body}</div>`;
    },
    mount: (root, { query }) => {
      const sel = root.querySelector('[data-sort]');
      if (sel) sel.onchange = () => go(`#/library?t=${query.get('t') || S().settings.libraryDefault || 'shows'}&kind=${query.get('kind') || 'all'}&sort=${sel.value}`);
    },
  };

  V.saved = {
    render: () => {
      const s = S();
      return `<div class="page flush">
        <header class="banner collection" style="--c:#C5E063">
          <div class="collection-art">${icons.bookmarked}</div>
          <div><span class="eyebrow">Playlist</span><h1 class="huge">Your Episodes</h1><p>${esc(s.user?.name)} · ${s.saved.length} episodes</p></div>
        </header>
        <div class="page-inner">${s.saved.length ? `<div class="ep-list">${s.saved.map(id => episodeRow(id)).join('')}</div>` : empty('Add to Your Episodes', 'Save episodes to listen to later by tapping the bookmark icon.', '<a class="btn btn-primary" href="#/home">Find episodes</a>')}</div></div>`;
    },
  };

  V.downloads = {
    render: () => {
      const s = S();
      return `<div class="page flush">
        <header class="banner collection" style="--c:#9AD1D4"><div class="collection-art">${icons.downloaded}</div>
          <div><span class="eyebrow">Offline</span><h1 class="huge">Downloads</h1><p>${s.downloads.length} episodes</p></div></header>
        <div class="page-inner">${s.downloads.length ? `<div class="ep-list">${s.downloads.map(id => episodeRow(id)).join('')}</div>` : empty('No downloads yet', 'Tap the download icon on any episode to listen offline.')}</div></div>`;
    },
  };

  V.show = {
    render: ({ params, query }) => {
      const show = showById(params[0]);
      if (!show) return V.notFound.render();
      const s = S();
      const tab = query.get('tab') || 'episodes';
      const order = query.get('order') || 'newest';
      const unplayed = query.get('unplayed') === '1';
      let eps = order === 'oldest' ? [...show.episodes].reverse() : show.episodes;
      if (unplayed) eps = eps.filter(id => !s.played.includes(id));
      const following = s.follows.includes(show.id);
      const c = catById(show.cat);
      const more = SHOWS.filter(x => x.cat === show.cat && x.id !== show.id).concat(topShows().filter(x => x.cat !== show.cat)).slice(0, 6);
      return `<div class="page flush">
        <header class="hero" style="--a:${show.colors[0]};--b:${show.colors[1]}">
          ${cover(show, 'hero-cover')}
          <div class="hero-txt"><span class="eyebrow">Podcast</span><h1 class="huge">${esc(show.title)}</h1><p class="hero-host">${esc(show.host)}</p></div>
        </header>
        <div class="page-inner">
          <div class="actionbar">
            ${playBtn(latestOf(show), 'big')}
            <button class="btn ${following ? 'btn-outline on' : 'btn-outline'}" data-follow="${show.id}">${following ? 'Following' : 'Follow'}</button>
            <button class="icon-btn lg ${s.notify.includes(show.id) ? 'on' : ''}" data-notify="${show.id}" title="Notifications">${s.notify.includes(show.id) ? icons.bell : icons.bellOff}</button>
            <button class="icon-btn lg" data-share="#/show/${show.id}" title="Share">${icons.share}</button>
            <button class="icon-btn lg" data-show-more="${show.id}" title="More">${icons.more}</button>
          </div>
          <div class="tabs">${[['episodes', 'Episodes'], ['about', 'About']].map(([k, l]) => `<a class="${tab === k ? 'on' : ''}" href="#/show/${show.id}?tab=${k}">${l}</a>`).join('')}</div>
          ${tab === 'about' ? `
            <div class="about">
              <div class="rating">${icons.star}<b>${show.rating}</b><span>(${show.ratings.toLocaleString()})</span><button class="btn btn-outline btn-sm" data-rate="${show.id}">Rate</button></div>
              <p>${esc(show.description)}</p>
              <div class="chips"><a class="chip" href="#/genre/${c.id}">${esc(c.name)}</a><span class="chip ghost">${esc(show.freq)}</span><span class="chip ghost">${show.episodes.length} episodes</span></div>
            </div>
            ${section('You might also like', `<div class="grid-row">${more.map(x => showCard(x)).join('')}</div>`)}`
          : `<div class="ep-toolbar"><h2>All Episodes</h2>
              <div><label class="mini-toggle"><input type="checkbox" data-unplayed ${unplayed ? 'checked' : ''}> Unplayed only</label>
              <select data-order><option value="newest" ${order === 'newest' ? 'selected' : ''}>Newest first</option><option value="oldest" ${order === 'oldest' ? 'selected' : ''}>Oldest first</option></select></div></div>
            <div class="ep-list">${eps.length ? eps.map(id => episodeRow(id, { showName: false })).join('') : '<p class="muted">You\'ve played every episode. Nice.</p>'}</div>`}
        </div></div>`;
    },
    mount: (root, { params, query }) => {
      const id = params[0];
      const upd = (k, v) => { const q = new URLSearchParams(query); q.set(k, v); go(`#/show/${id}?${q}`); };
      const o = root.querySelector('[data-order]'); if (o) o.onchange = () => upd('order', o.value);
      const u = root.querySelector('[data-unplayed]'); if (u) u.onchange = () => upd('unplayed', u.checked ? '1' : '0');
    },
  };

  V.episode = {
    render: ({ params }) => {
      const ep = EPISODES[params[0]];
      if (!ep) return V.notFound.render();
      const show = showById(ep.showId);
      const s = S();
      const pr = UI.progressOf(ep);
      const others = show.episodes.filter(x => x !== ep.id).slice(0, 4);
      return `<div class="page flush">
        <header class="hero" style="--a:${show.colors[0]};--b:${show.colors[1]}">
          ${cover(show, 'hero-cover')}
          <div class="hero-txt"><span class="eyebrow">${ep.kind === 'track' ? show.type + ' track' : 'Podcast Episode'}</span><h1 class="big">${esc(ep.title)}</h1>
            <a class="hero-host link-plain" href="${UI.srcHref(show)}">${esc(show.title)}</a></div>
        </header>
        <div class="page-inner">
          <div class="ep-detail-meta">${UI.metaLine(ep)}</div>
          <div class="actionbar">
            ${playBtn(ep.id, 'big')}
            <button class="icon-btn lg ${s.saved.includes(ep.id) ? 'on' : ''}" data-save="${ep.id}" title="Save">${s.saved.includes(ep.id) ? icons.bookmarked : icons.bookmark}</button>
            <button class="icon-btn lg ${s.downloads.includes(ep.id) ? 'on' : ''}" data-download="${ep.id}" title="Download">${s.downloads.includes(ep.id) ? icons.downloaded : icons.download}</button>
            <button class="icon-btn lg" data-share="#/episode/${ep.id}" title="Share">${icons.share}</button>
            <button class="icon-btn lg" data-more="${ep.id}" title="More">${icons.more}</button>
          </div>
          <section class="shelf"><h2>Episode Description</h2>
            <div class="ep-desc"><p>${esc(ep.description)}</p><p>Episode ${ep.number} of <a class="link" href="${UI.srcHref(show)}">${esc(show.title)}</a>, ${ep.kind === 'track' ? 'by' : 'hosted by'} ${esc(show.host)}. ${pr.started ? `You have ${dur(pr.left)} left.` : ''}</p>
            <h4>Chapters</h4><ol class="chapters">${['Intro', 'The main story', 'Listener questions', 'Wrap-up'].map((t, i) => `<li><button class="link" data-seek="${ep.id}:${Math.floor(ep.duration * [0, .08, .65, .92][i])}">${UI.clock(ep.duration * [0, .08, .65, .92][i])}</button> ${t}</li>`).join('')}</ol></div>
          </section>
          <a class="btn btn-outline" href="${UI.srcHref(show)}">${ep.kind === 'track' ? 'See full tracklist' : 'See all episodes'}</a>
          ${section(`More from ${esc(show.title)}`, `<div class="ep-list">${others.map(id => episodeRow(id, { showName: false })).join('')}</div>`)}
        </div></div>`;
    },
  };

  // ======================= ALBUMS & SINGLES =======================
  const visibleAlbums = () => ALBUMS.filter(UI.typeAllowed);
  const byDate = (a, b) => b.date.localeCompare(a.date);
  const albumLen = (al) => al.tracks.reduce((t, id) => t + EPISODES[id].duration, 0);
  const typeLabel = (t) => ({ Album: 'Albums', EP: 'EPs', Single: 'Singles', Compilation: 'Compilations' }[t]);

  V.albums = {
    render: ({ query }) => {
      const type = query.get('type') || 'all';
      const all = visibleAlbums();
      if (!all.length) return `<div class="page">${empty('All release types are hidden', 'Turn on albums, EPs, singles or compilations in Settings.', '<a class="btn btn-primary" href="#/settings">Open settings</a>')}</div>`;
      const list = type === 'all' ? all : all.filter(a => a.type === type);
      const featured = [...all].sort(byDate)[0];
      const chips = `<div class="chips">${[['all', 'All'], ...RELEASE_TYPES.filter(t => S().settings.releaseTypes[t]).map(t => [t, typeLabel(t)])].map(([k, l]) => `<a class="chip ${type === k ? 'on' : ''}" href="#/albums?type=${k}">${l}</a>`).join('')}</div>`;
      if (type !== 'all') return `<div class="page"><h1>${typeLabel(type)}</h1>${chips}
        ${list.length ? `<div class="grid-row wrap">${[...list].sort(byDate).map(a => UI.albumCard(a)).join('')}</div>` : `<p class="muted">No ${typeLabel(type).toLowerCase()} yet.</p>`}</div>`;
      const singles = all.filter(a => a.type === 'Single').sort(byDate);
      const popular = [...all].sort((a, b) => b.plays - a.plays);
      const genres = CATEGORIES.filter(c => all.some(a => a.cat === c.id));
      return `<div class="page flush">
        <header class="hero album-hero" style="--a:${featured.colors[0]};--b:${featured.colors[1]}">
          ${cover(featured, 'hero-cover album')}
          <div class="hero-txt"><span class="eyebrow">New ${featured.type.toLowerCase()} · Featured</span><h1 class="huge">${esc(featured.title)}</h1>
            <p class="hero-host">${esc(featured.artist)} · ${featured.tracks.length} ${featured.tracks.length === 1 ? 'track' : 'tracks'}</p>
            <div class="hero-actions"><button class="btn btn-primary" data-play-album="${featured.id}">Play</button><a class="btn btn-outline light" href="#/album/${featured.id}">View ${featured.type.toLowerCase()}</a></div></div>
        </header>
        <div class="page-inner">
          <h1 class="page-title">Albums &amp; Singles</h1>${chips}
          ${section('New releases', `<div class="grid-row">${[...all].sort(byDate).slice(0, 10).map(a => UI.albumCard(a)).join('')}</div>`, '#/albums?type=Album')}
          ${singles.length ? section('Fresh singles', `<div class="grid-row">${singles.map(a => UI.albumCard(a, `Single · ${a.artist}`)).join('')}</div>`, '#/albums?type=Single') : ''}
          ${section('Top 10 this week', `<ol class="chart">${popular.slice(0, 10).map((a, i) => `
            <li><span class="rank">${i + 1}</span><a href="#/album/${a.id}">${cover(a, 'sm album')}</a><a href="#/album/${a.id}" class="chart-txt"><b>${esc(a.title)}</b><small>${a.type} · ${esc(a.artist)} · ${(a.plays / 1000).toFixed(0)}K plays</small></a>
            <button class="icon-btn ${S().savedAlbums.includes(a.id) ? 'on' : ''}" data-save-album="${a.id}" title="Save to library">${S().savedAlbums.includes(a.id) ? icons.bookmarked : icons.bookmark}</button>
            ${playBtn(a.tracks[0])}</li>`).join('')}</ol>`)}
          ${genres.map(c => section(`${esc(c.name)}`, `<div class="grid-row">${all.filter(a => a.cat === c.id).map(a => UI.albumCard(a)).join('')}</div>`)).join('')}
        </div></div>`;
    },
  };

  V.album = {
    render: ({ params }) => {
      const al = UI.albumById(params[0]);
      if (!al) return V.notFound.render();
      const s = S();
      const saved = s.savedAlbums.includes(al.id);
      const more = ALBUMS.filter(a => a.id !== al.id && (a.artist === al.artist || a.cat === al.cat)).concat(ALBUMS.filter(a => a.id !== al.id)).filter((v, i, arr) => arr.indexOf(v) === i).filter(UI.typeAllowed).slice(0, 6);
      const total = albumLen(al);
      const released = new Date(al.date).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
      return `<div class="page flush">
        <header class="hero" style="--a:${al.colors[0]};--b:${al.colors[1]}">
          ${cover(al, 'hero-cover album')}
          <div class="hero-txt"><span class="eyebrow">${al.type}</span><h1 class="huge">${esc(al.title)}</h1>
            <p class="hero-host"><a class="link-plain" href="#/search?q=${encodeURIComponent(al.artist)}">${esc(al.artist)}</a> · ${al.year} · ${al.tracks.length} ${al.tracks.length === 1 ? 'track' : 'tracks'}, ${dur(total)}</p></div>
        </header>
        <div class="page-inner">
          <div class="actionbar">
            <button class="play-btn big ${al.tracks.includes(s.current) && Player.playing ? 'is-playing' : ''}" data-play-album="${al.id}" aria-label="Play">${icons.play}${icons.pause}</button>
            <button class="icon-btn lg" data-play-album="${al.id}" data-shuffle title="Shuffle play">${icons.shuffle}</button>
            <button class="icon-btn lg ${saved ? 'on' : ''}" data-save-album="${al.id}" title="${saved ? 'Remove from Your Library' : 'Save to Your Library'}">${saved ? icons.bookmarked : icons.bookmark}</button>
            <button class="icon-btn lg" data-download-album="${al.id}" title="Download all">${al.tracks.every(t => s.downloads.includes(t)) ? icons.downloaded : icons.download}</button>
            <button class="icon-btn lg" data-share="#/album/${al.id}" title="Share">${icons.share}</button>
          </div>
          <table class="tracklist">
            <thead><tr><th>#</th><th>Title</th><th class="hide-sm">Plays</th><th>${icons.clock}</th><th></th></tr></thead>
            <tbody>${al.tracks.map((id, i) => {
              const t = EPISODES[id];
              if (t.explicit && !s.settings.explicit) return '';
              return `<tr class="${s.current === id ? 'is-current' : ''}" data-row-play="${id}">
                <td class="tn"><span>${i + 1}</span>${playBtn(id, 'row-play')}</td>
                <td><b>${esc(t.title)}</b><small>${t.explicit ? icons.explicit + ' ' : ''}${esc(al.artist)}</small></td>
                <td class="hide-sm muted">${Math.floor(al.plays / (i + 2)).toLocaleString()}</td>
                <td class="muted">${UI.clock(t.duration)}</td>
                <td><button class="icon-btn" data-more="${id}" title="More">${icons.more}</button></td></tr>`;
            }).join('')}</tbody>
          </table>
          <p class="release-foot">${released}<br>© ${al.year} ${esc(al.label)} · ${al.tracks.length} ${al.tracks.length === 1 ? 'track' : 'tracks'}</p>
          ${section(`More like ${esc(al.title)}`, `<div class="grid-row">${more.map(a => UI.albumCard(a)).join('')}</div>`, '#/albums')}
        </div></div>`;
    },
  };

  V.queue = {
    render: () => {
      const s = S();
      const cur = Player.episode;
      return `<div class="page"><h1>Queue</h1>
        ${section('Now playing', cur ? `<div class="ep-list">${episodeRow(cur.id)}</div>` : '<p class="muted">Nothing is playing.</p>')}
        <section class="shelf"><div class="shelf-head"><h2>Next up</h2>${s.queue.length ? '<button class="btn btn-ghost btn-sm" data-clear-queue>Clear queue</button>' : ''}</div>
        ${s.queue.length ? `<ol class="queue-list">${s.queue.map((id, i) => {
          const e = EPISODES[id], sh = showById(e.showId);
          return `<li><span class="rank">${i + 1}</span>${cover(sh, 'xs')}<a href="#/episode/${id}" class="chart-txt"><b>${esc(e.title)}</b><small>${esc(sh.title)} · ${dur(e.duration)}</small></a>
            <button class="icon-btn" data-q-up="${i}" title="Move up" ${i === 0 ? 'disabled' : ''}>▲</button>
            <button class="icon-btn" data-q-down="${i}" title="Move down" ${i === s.queue.length - 1 ? 'disabled' : ''}>▼</button>
            <button class="icon-btn" data-q-remove="${id}" title="Remove">${icons.close}</button></li>`;
        }).join('')}</ol>` : '<p class="muted">Add episodes to your queue from the ••• menu on any episode.</p>'}
        </section>
        <label class="switch-row"><span><b>Autoplay</b><small>Play the next episode in your queue when one ends.</small></span><input type="checkbox" class="switch" data-setting="autoplay" ${s.settings.autoplay ? 'checked' : ''}></label>
      </div>`;
    },
    mount: (root) => {
      const s = S();
      root.querySelectorAll('[data-q-up],[data-q-down]').forEach(b => b.onclick = () => {
        const i = +(b.dataset.qUp ?? b.dataset.qDown), j = b.dataset.qUp !== undefined ? i - 1 : i + 1;
        [s.queue[i], s.queue[j]] = [s.queue[j], s.queue[i]]; Store.save(); App.refresh();
      });
      root.querySelectorAll('[data-q-remove]').forEach(b => b.onclick = () => { Store.removeFromQueue(b.dataset.qRemove); App.refresh(); });
      const c = root.querySelector('[data-clear-queue]'); if (c) c.onclick = () => { s.queue = []; Store.save(); App.refresh(); };
    },
  };

  V.nowplaying = {
    render: () => {
      const ep = Player.episode;
      if (!ep) return `<div class="page">${empty('Nothing playing', 'Pick an episode to start listening.', '<a class="btn btn-primary" href="#/home">Go home</a>')}</div>`;
      const show = showById(ep.showId);
      return `<div class="np" style="--a:${show.colors[0]};--b:${show.colors[1]}">
        <header class="np-head"><button class="icon-btn" data-back title="Close">${icons.down}</button><div><small>${ep.kind === 'track' ? 'PLAYING FROM ' + show.type.toUpperCase() : 'PLAYING FROM PODCAST'}</small><b>${esc(show.title)}</b></div><button class="icon-btn" data-more="${ep.id}">${icons.more}</button></header>
        <div class="np-art">${cover(show, 'np-cover')}</div>
        <div class="np-info"><div><a href="#/episode/${ep.id}" class="np-title">${esc(ep.title)}</a><a href="${UI.srcHref(show)}" class="np-show">${esc(show.title)}</a></div>
          <button class="icon-btn lg ${S().saved.includes(ep.id) ? 'on' : ''}" data-save="${ep.id}">${S().saved.includes(ep.id) ? icons.bookmarked : icons.bookmark}</button></div>
        <div class="np-seek"><input type="range" min="0" max="${ep.duration}" step="1" value="${Player.position}" data-seekbar><div class="np-times"><span data-pos></span><span data-remain></span></div></div>
        <div class="np-controls">
          <button class="icon-btn" data-speed>${S().settings.speed}x</button>
          <button class="icon-btn xl" data-skip="-15">${icons.back}</button>
          <button class="play-btn huge ${Player.playing ? 'is-playing' : ''}" data-toggle>${icons.play}${icons.pause}</button>
          <button class="icon-btn xl" data-skip="30">${icons.fwd}</button>
          <button class="icon-btn ${Player.sleep ? 'on' : ''}" data-sleep title="Sleep timer">${icons.moon}</button>
        </div>
        <div class="np-foot"><button class="icon-btn" data-share="#/episode/${ep.id}">${icons.share}</button><a class="icon-btn" href="#/queue" title="Queue">${icons.queue}</a></div>
        <section class="np-card"><h3>About the episode</h3><p>${esc(ep.description)}</p><a class="link" href="${UI.srcHref(show)}">${esc(show.title)} · ${esc(show.host)}</a></section>
      </div>`;
    },
  };

  V.notifications = {
    render: () => {
      const s = S();
      const eps = s.follows.map(showById).filter(Boolean).flatMap(sh => sh.episodes.slice(0, 3))
        .filter(id => UI.NOW - new Date(EPISODES[id].date) < 21 * 86400000)
        .sort((a, b) => EPISODES[b].date.localeCompare(EPISODES[a].date));
      return `<div class="page"><h1>What's New</h1><p class="muted">The latest releases from podcasts you follow.</p>
        ${eps.length ? `<div class="ep-list">${eps.map(id => episodeRow(id)).join('')}</div>` : empty("We don't have any updates for you yet", "Follow podcasts and we'll let you know about new episodes here.", '<a class="btn btn-primary" href="#/search">Find podcasts</a>')}</div>`;
    },
  };

  V.profile = {
    render: () => {
      const s = S();
      const shows = s.follows.map(showById).filter(Boolean);
      const mins = Math.round((Object.values(s.progress).reduce((a, b) => a + b, 0) + s.played.reduce((a, id) => a + (EPISODES[id]?.duration || 0), 0)) / 60);
      return `<div class="page flush">
        <header class="banner profile-banner" style="--c:#FFE45C">
          <div class="avatar xl">${esc((s.user?.name || '?')[0].toUpperCase())}</div>
          <div><span class="eyebrow">Profile</span><h1 class="huge">${esc(s.user?.name)}</h1><p>${shows.length} following · ${s.savedAlbums.length} albums · ${s.played.length} played · ${mins} min listened</p></div>
        </header>
        <div class="page-inner">
          <div class="actionbar"><button class="btn btn-outline" data-edit-profile>Edit profile</button><a class="icon-btn lg" href="#/settings">${icons.gear}</a></div>
          ${s.savedAlbums.length ? section('Saved albums', `<div class="grid-row">${s.savedAlbums.map(UI.albumById).filter(Boolean).map(a => UI.albumCard(a)).join('')}</div>`, '#/library?t=albums') : ''}
          ${section('Following', shows.length ? `<div class="grid-row wrap">${shows.map(x => showCard(x)).join('')}</div>` : '<p class="muted">Not following any podcasts yet.</p>')}
          ${s.history.length ? section('Recently played episodes', `<div class="ep-list">${s.history.slice(0, 5).map(id => episodeRow(id)).join('')}</div>`) : ''}
        </div></div>`;
    },
    mount: (root) => root.querySelector('[data-edit-profile]').onclick = () => {
      const m = UI.modal(`<h2>Profile details</h2><form class="form"><div class="avatar xl center-self">${esc(S().user.name[0].toUpperCase())}</div>
        <label>Name<input name="name" value="${esc(S().user.name)}" required></label>
        <div class="modal-actions"><button type="button" class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary">Save</button></div></form>`);
      m.querySelector('form').onsubmit = async (e) => {
        e.preventDefault();
        const name = String(new FormData(e.target).get('name')).trim();
        if (Auth.server) { try { await Api.patch('/api/me/profile', { name }); } catch (ex) { return UI.toast(ex.message); } }
        S().user.name = name; Store.save(); m.remove(); App.refresh(); App.renderChrome();
      };
    },
  };

  V.settings = {
    render: () => {
      const st = S().settings, u = S().user || {};
      const toggle = (k, title, sub) => `<label class="switch-row"><span><b>${title}</b><small>${sub}</small></span><input type="checkbox" class="switch" data-setting="${k}" ${st[k] ? 'checked' : ''}></label>`;
      const select = (k, title, opts) => `<label class="switch-row"><span><b>${title}</b></span><select data-setting-select="${k}">${opts.map(o => `<option value="${o}" ${+st[k] === o ? 'selected' : ''}>${o}${k === 'speed' ? 'x' : ' sec'}</option>`).join('')}</select></label>`;
      return `<div class="page narrow"><h1>Settings</h1>
        <section class="settings-group"><h2>Account</h2>
          <div class="switch-row"><span><b>Name</b><small>${esc(u.name)}</small></span><a class="btn btn-outline btn-sm" href="#/profile">Edit</a></div>
          <div class="switch-row"><span><b>Username</b><small>${esc(u.username)}</small></span></div>
          <div class="switch-row"><span><b>Access</b><small>Invited listener · password managed by the Zest team</small></span></div></section>
        <section class="settings-group"><h2>Playback</h2>
          ${toggle('autoplay', 'Autoplay', 'Keep listening to the next episode in your queue.')}
          ${select('speed', 'Default playback speed', [0.5, 0.8, 1, 1.2, 1.5, 2])}
          ${select('skipBack', 'Skip back', [5, 10, 15, 30])}
          ${select('skipFwd', 'Skip forward', [15, 30, 45, 60])}</section>
        <section class="settings-group"><h2>Albums &amp; singles</h2>
          ${toggle('albumsOnHome', 'Show new albums on Home', 'A row of the latest albums, EPs and compilations.')}
          ${toggle('singlesOnHome', 'Show singles on Home', 'A row of new single releases.')}
          ${toggle('shuffleAlbums', 'Shuffle albums by default', 'Tapping Play on an album plays its tracks in random order.')}
          <div class="switch-row"><span><b>Release types</b><small>Choose what appears in discovery, search and Home.</small></span>
            <div class="chips wrap type-toggles">${RELEASE_TYPES.map(t => `<button class="chip ${st.releaseTypes[t] ? 'on' : ''}" data-release-type="${t}">${typeLabel(t)}</button>`).join('')}</div></div>
          <label class="switch-row"><span><b>Library opens on</b></span><select data-setting-text="libraryDefault">${[['shows', 'Podcasts'], ['albums', 'Albums & Singles'], ['episodes', 'Your Episodes'], ['downloads', 'Downloads']].map(([k, l]) => `<option value="${k}" ${st.libraryDefault === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label></section>
        <section class="settings-group"><h2>Content</h2>
          ${toggle('explicit', 'Allow explicit content', 'Turn off to hide episodes marked E.')}</section>
        <section class="settings-group"><h2>Data &amp; storage</h2>
          ${toggle('dataSaver', 'Data saver', 'Lower audio quality to save mobile data.')}
          <div class="switch-row"><span><b>Downloads</b><small>${S().downloads.length} episodes</small></span><button class="btn btn-outline btn-sm" data-clear-dl>Remove all downloads</button></div></section>
        <section class="settings-group"><h2>About</h2>
          <div class="switch-row"><span><b>Version</b><small>Zest 1.0 (demo)</small></span></div>
          <div class="switch-row"><span><b>Reset demo data</b><small>Clears follows, progress and settings.</small></span><button class="btn btn-outline btn-sm" data-reset>Reset</button></div></section>
        <button class="btn btn-primary" data-logout>Log out</button>
      </div>`;
    },
    mount: (root) => {
      root.querySelectorAll('[data-setting-select]').forEach(sel => sel.onchange = () => { S().settings[sel.dataset.settingSelect] = +sel.value; Store.save(); Player.emit(); UI.toast('Saved'); });
      root.querySelectorAll('[data-release-type]').forEach(b => b.onclick = () => {
        const rt = S().settings.releaseTypes; rt[b.dataset.releaseType] = !rt[b.dataset.releaseType]; Store.save(); App.refresh(); UI.toast('Saved');
      });
      root.querySelectorAll('[data-setting-text]').forEach(sel => sel.onchange = () => { S().settings[sel.dataset.settingText] = sel.value; Store.save(); UI.toast('Saved'); });
      root.querySelector('[data-clear-dl]').onclick = () => { S().downloads = []; Store.save(); App.refresh(); UI.toast('Downloads removed'); };
      root.querySelector('[data-reset]').onclick = () => {
        const m = UI.modal('<h2>Reset demo data?</h2><p class="muted">This clears your follows, saved albums, progress and settings on this device. You stay signed in.</p><div class="modal-actions"><button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" data-yes>Reset</button></div>');
        m.querySelector('[data-yes]').onclick = () => { m.remove(); Player.pause(); Store.resetAccount(); go('#/onboarding/1'); };
      };
      root.querySelector('[data-logout]').onclick = () => App.logout();
    },
  };

  V.notFound = {
    render: () => `<div class="page">${empty("Page not found", "We can't seem to find the page you are looking for.", '<a class="btn btn-primary" href="#/home">Home</a>')}</div>`,
  };

  window.Views = V;
})();
