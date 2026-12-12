/* Every page of the app. Each view returns HTML; optional `mount` wires up page-specific behaviour. */
(function () {
  const { CATEGORIES, SHOWS, EPISODES } = window.ZEST_DATA;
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
  let draft = {};
  try { draft = JSON.parse(sessionStorage.getItem('zest-signup') || '{}'); } catch {}
  const saveDraft = () => { try { sessionStorage.setItem('zest-signup', JSON.stringify(draft)); } catch {} };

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
          <p>Thousands of podcast episodes, picked for what you love. Free on Zest.</p>
          <a class="btn btn-primary btn-lg" href="#/signup/1">Sign up free</a>
          <button class="btn btn-outline btn-lg" data-demo>Continue with demo account</button>
          <a class="btn btn-ghost btn-lg" href="#/login">Log in</a>
        </div>
      </div>`,
    mount: (root) => root.querySelector('[data-demo]').onclick = () => {
      Object.assign(S(), { user: { name: 'Demo Listener', email: 'demo@zest.fm' }, interests: ['tech', 'science', 'comedy'] });
      S().follows = ['citrus-circuit', 'zest-of-science', 'pith-punchlines', 'the-lemon-files'];
      Store.save(); go('#/home');
    },
  };

  V.signup = {
    auth: true,
    render: ({ params }) => {
      const step = +params[0] || 1;
      if (step === 1) return authShell(`
        <h1>Sign up to start listening</h1>
        <form class="form" data-step="1">
          <label>Email address<input type="email" name="email" required placeholder="name@domain.com" value="${esc(draft.email || '')}" autocomplete="email"></label>
          <p class="err" hidden>Enter a valid email address.</p>
          <button class="btn btn-primary btn-block">Next</button>
        </form>
        <div class="divider"><span>or</span></div>
        <button class="btn btn-outline btn-block" data-demo>Continue with demo account</button>
        <p class="muted center">Already have an account? <a href="#/login" class="link">Log in here</a>.</p>`, '#/welcome');
      if (step === 2) return authShell(`${steps(1)}
        <h2>Create a password</h2>
        <form class="form" data-step="2">
          <label>Password<span class="pw"><input type="password" name="password" required minlength="8" value="${esc(draft.password || '')}" autocomplete="new-password"><button type="button" class="link" data-reveal>Show</button></span></label>
          <ul class="rules"><li data-r="len">At least 8 characters</li><li data-r="letter">1 letter</li><li data-r="num">1 number or special character</li></ul>
          <button class="btn btn-primary btn-block">Next</button>
        </form>`, '#/signup/1');
      if (step === 3) return authShell(`${steps(2)}
        <h2>Tell us about yourself</h2>
        <form class="form" data-step="3">
          <label>Name<small>This appears on your profile.</small><input name="name" required value="${esc(draft.name || '')}"></label>
          <label>Date of birth<input type="date" name="birth" required max="2013-12-12" value="${esc(draft.birth || '')}"></label>
          <fieldset><legend>Gender</legend>
            ${['Woman', 'Man', 'Non-binary', 'Something else', 'Prefer not to say'].map(g => `<label class="radio"><input type="radio" name="gender" value="${g}" ${draft.gender === g ? 'checked' : ''} required> ${g}</label>`).join('')}
          </fieldset>
          <button class="btn btn-primary btn-block">Next</button>
        </form>`, '#/signup/2');
      return authShell(`${steps(3)}
        <h2>Terms &amp; conditions</h2>
        <form class="form" data-step="4">
          <label class="check"><input type="checkbox" name="marketing"> I would prefer not to receive marketing messages from Zest.</label>
          <label class="check"><input type="checkbox" name="share"> Share my registration data with Zest's content providers for marketing purposes.</label>
          <label class="check"><input type="checkbox" name="terms" required> I agree to the Zest Terms of Use and Privacy Policy. <em>(Demo app — placeholder terms.)</em></label>
          <button class="btn btn-primary btn-block">Sign up</button>
        </form>`, '#/signup/3');
    },
    mount: (root, { params }) => {
      const demo = root.querySelector('[data-demo]');
      if (demo) demo.onclick = () => { Object.assign(S(), { user: { name: 'Demo Listener', email: 'demo@zest.fm' } }); Store.save(); go('#/onboarding/1'); };
      const form = root.querySelector('form'); if (!form) return;
      const step = +params[0] || 1;
      const pw = form.querySelector('[name=password]');
      if (pw) {
        const check = () => {
          const v = pw.value;
          form.querySelector('[data-r=len]').classList.toggle('ok', v.length >= 8);
          form.querySelector('[data-r=letter]').classList.toggle('ok', /[a-z]/i.test(v));
          form.querySelector('[data-r=num]').classList.toggle('ok', /[\d\W]/.test(v));
        };
        pw.oninput = check; check();
        form.querySelector('[data-reveal]').onclick = (e) => { pw.type = pw.type === 'password' ? 'text' : 'password'; e.target.textContent = pw.type === 'password' ? 'Show' : 'Hide'; };
      }
      form.onsubmit = (e) => {
        e.preventDefault();
        const fd = Object.fromEntries(new FormData(form));
        if (step === 2 && !(/[a-z]/i.test(fd.password) && /[\d\W]/.test(fd.password))) return UI.toast('Password needs a letter and a number or symbol');
        Object.assign(draft, fd); saveDraft();
        if (step < 4) return go(`#/signup/${step + 1}`);
        S().user = { name: draft.name, email: draft.email, birth: draft.birth, gender: draft.gender };
        try { sessionStorage.removeItem('zest-signup'); } catch {}
        Store.save(); go('#/onboarding/1');
      };
    },
  };

  V.login = {
    auth: true,
    render: () => authShell(`
      <h1>Log in to Zest</h1>
      <form class="form">
        <label>Email or username<input name="email" required placeholder="Email or username" autocomplete="username"></label>
        <label>Password<input type="password" name="password" required placeholder="Password" autocomplete="current-password"></label>
        <label class="switch-row"><span>Remember me</span><input type="checkbox" class="switch" checked></label>
        <button class="btn btn-primary btn-block">Log in</button>
        <a href="#/reset" class="link center">Forgot your password?</a>
      </form>
      <div class="divider"><span>or</span></div>
      <p class="muted center">Don't have an account? <a href="#/signup/1" class="link">Sign up for Zest</a></p>`, '#/welcome'),
    mount: (root) => root.querySelector('form').onsubmit = (e) => {
      e.preventDefault();
      const email = new FormData(e.target).get('email');
      if (!S().user || S().user.email !== email) S().user = { name: email.split('@')[0], email };
      Store.save(); go(S().interests.length ? '#/home' : '#/onboarding/1');
    },
  };

  V.reset = {
    auth: true,
    render: () => authShell(`
      <h1>Reset your password</h1>
      <p class="muted">Enter your email address or username, and we'll send you a link to get back into your account.</p>
      <form class="form"><label>Email address or username<input name="email" required></label><button class="btn btn-primary btn-block">Send link</button></form>`, '#/login'),
    mount: (root) => root.querySelector('form').onsubmit = (e) => {
      e.preventDefault();
      root.querySelector('.auth-body').innerHTML = `<h1>Check your inbox</h1><p class="muted">If an account exists, a reset link is on its way. (Demo: no email is actually sent.)</p><a class="btn btn-primary btn-block" href="#/login">Back to log in</a>`;
    },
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
          ${filter !== 'episodes' ? section('Top podcasts', `<div class="grid-row">${topShows().slice(0, 10).map((x, i) => showCard(x, `#${i + 1} · ${catById(x.cat).name}`)).join('')}</div>`, '#/charts') : ''}
          ${filter !== 'shows' ? section('Short listens', `<div class="grid-row">${Object.values(EPISODES).filter(e => e.duration < 1800).slice(0, 10).map(e => episodeCard(e.id)).join('')}</div>`) : ''}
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
            <a class="genre" href="#/charts" style="--c:#FFD60A"><span>Podcast Charts</span>${cover(topShows()[0], 'tilt')}</a>
            <a class="genre" href="#/new" style="--c:#90BE6D"><span>New Releases</span>${cover(topShows()[3], 'tilt')}</a></div>`)}
        </div>`;
      const ql = q.toLowerCase();
      const shows = SHOWS.filter(x => (x.title + ' ' + x.host + ' ' + catById(x.cat).name).toLowerCase().includes(ql));
      const eps = Object.values(EPISODES).filter(e => (e.title + ' ' + e.description).toLowerCase().includes(ql)).slice(0, 20);
      const tab = query.get('t') || 'all';
      if (!shows.length && !eps.length) return `<div class="page">${empty(`No results found for "${esc(q)}"`, 'Check the spelling, or try fewer or different keywords.')}</div>`;
      const top = shows[0];
      const tabs = `<div class="chips">${[['all', 'All'], ['shows', 'Podcasts'], ['episodes', 'Episodes']].map(([k, l]) => `<a class="chip ${tab === k ? 'on' : ''}" href="#/search?q=${encodeURIComponent(q)}&t=${k}">${l}</a>`).join('')}</div>`;
      return `<div class="page">${tabs}
        ${tab === 'all' && top ? `<div class="top-result-wrap">
          <section class="shelf"><h2>Top result</h2><a class="top-result" href="#/show/${top.id}">${cover(top, 'md')}<h3>${esc(top.title)}</h3><p><span class="pill">Podcast</span> ${esc(top.host)}</p>${playBtn(latestOf(top), 'top-play')}</a></section>
          <section class="shelf"><h2>Episodes</h2><div class="mini-list">${eps.slice(0, 4).map(e => `<a class="mini" href="#/episode/${e.id}">${cover(showById(e.showId), 'xs')}<span><b>${esc(e.title)}</b><small>${esc(showById(e.showId).title)}</small></span><em>${dur(e.duration)}</em></a>`).join('')}</div></section>
        </div>` : ''}
        ${tab !== 'episodes' && shows.length ? section('Podcasts', `<div class="grid-row ${tab === 'shows' ? 'wrap' : ''}">${shows.map(x => showCard(x)).join('')}</div>`) : ''}
        ${tab !== 'shows' && eps.length ? section('Episodes', `<div class="ep-list">${eps.slice(0, tab === 'episodes' ? 20 : 6).map(e => episodeRow(e.id)).join('')}</div>`) : ''}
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
      const eps = Object.values(EPISODES).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 25);
      return `<div class="page flush"><header class="banner" style="--c:#90BE6D"><span class="eyebrow">Updated daily</span><h1 class="huge">New Releases</h1></header>
        <div class="page-inner"><div class="ep-list">${eps.map(e => episodeRow(e.id)).join('')}</div></div></div>`;
    },
  };

  V.library = {
    render: ({ query }) => {
      const s = S();
      const tab = query.get('t') || 'shows';
      const sort = query.get('sort') || 'recent';
      const tabs = [['shows', 'Podcasts'], ['episodes', 'Your Episodes'], ['downloads', 'Downloads'], ['played', 'Played']];
      let body = '';
      if (tab === 'shows') {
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
      if (sel) sel.onchange = () => go(`#/library?t=${query.get('t') || 'shows'}&sort=${sel.value}`);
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
          <div class="hero-txt"><span class="eyebrow">Podcast Episode</span><h1 class="big">${esc(ep.title)}</h1>
            <a class="hero-host link-plain" href="#/show/${show.id}">${esc(show.title)}</a></div>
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
            <div class="ep-desc"><p>${esc(ep.description)}</p><p>Episode ${ep.number} of <a class="link" href="#/show/${show.id}">${esc(show.title)}</a>, hosted by ${esc(show.host)}. ${pr.started ? `You have ${dur(pr.left)} left.` : ''}</p>
            <h4>Chapters</h4><ol class="chapters">${['Intro', 'The main story', 'Listener questions', 'Wrap-up'].map((t, i) => `<li><button class="link" data-seek="${ep.id}:${Math.floor(ep.duration * [0, .08, .65, .92][i])}">${UI.clock(ep.duration * [0, .08, .65, .92][i])}</button> ${t}</li>`).join('')}</ol></div>
          </section>
          <a class="btn btn-outline" href="#/show/${show.id}">See all episodes</a>
          ${section(`More from ${esc(show.title)}`, `<div class="ep-list">${others.map(id => episodeRow(id, { showName: false })).join('')}</div>`)}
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
        <header class="np-head"><button class="icon-btn" data-back title="Close">${icons.down}</button><div><small>PLAYING FROM PODCAST</small><b>${esc(show.title)}</b></div><button class="icon-btn" data-more="${ep.id}">${icons.more}</button></header>
        <div class="np-art">${cover(show, 'np-cover')}</div>
        <div class="np-info"><div><a href="#/episode/${ep.id}" class="np-title">${esc(ep.title)}</a><a href="#/show/${show.id}" class="np-show">${esc(show.title)}</a></div>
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
        <section class="np-card"><h3>About the episode</h3><p>${esc(ep.description)}</p><a class="link" href="#/show/${show.id}">${esc(show.title)} · ${esc(show.host)}</a></section>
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
          <div><span class="eyebrow">Profile</span><h1 class="huge">${esc(s.user?.name)}</h1><p>${shows.length} following · ${s.played.length} played · ${mins} min listened</p></div>
        </header>
        <div class="page-inner">
          <div class="actionbar"><button class="btn btn-outline" data-edit-profile>Edit profile</button><a class="icon-btn lg" href="#/settings">${icons.gear}</a></div>
          ${section('Following', shows.length ? `<div class="grid-row wrap">${shows.map(x => showCard(x)).join('')}</div>` : '<p class="muted">Not following any podcasts yet.</p>')}
          ${s.history.length ? section('Recently played episodes', `<div class="ep-list">${s.history.slice(0, 5).map(id => episodeRow(id)).join('')}</div>`) : ''}
        </div></div>`;
    },
    mount: (root) => root.querySelector('[data-edit-profile]').onclick = () => {
      const m = UI.modal(`<h2>Profile details</h2><form class="form"><div class="avatar xl center-self">${esc(S().user.name[0].toUpperCase())}</div>
        <label>Name<input name="name" value="${esc(S().user.name)}" required></label>
        <div class="modal-actions"><button type="button" class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary">Save</button></div></form>`);
      m.querySelector('form').onsubmit = (e) => { e.preventDefault(); S().user.name = new FormData(e.target).get('name'); Store.save(); m.remove(); App.refresh(); App.renderChrome(); };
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
          <div class="switch-row"><span><b>Email</b><small>${esc(u.email)}</small></span></div>
          <div class="switch-row"><span><b>Plan</b><small>Zest Free — demo</small></span></div></section>
        <section class="settings-group"><h2>Playback</h2>
          ${toggle('autoplay', 'Autoplay', 'Keep listening to the next episode in your queue.')}
          ${select('speed', 'Default playback speed', [0.5, 0.8, 1, 1.2, 1.5, 2])}
          ${select('skipBack', 'Skip back', [5, 10, 15, 30])}
          ${select('skipFwd', 'Skip forward', [15, 30, 45, 60])}</section>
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
      root.querySelector('[data-clear-dl]').onclick = () => { S().downloads = []; Store.save(); App.refresh(); UI.toast('Downloads removed'); };
      root.querySelector('[data-reset]').onclick = () => {
        const m = UI.modal('<h2>Reset demo data?</h2><p class="muted">This clears your account, follows, progress and settings on this device.</p><div class="modal-actions"><button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" data-yes>Reset</button></div>');
        m.querySelector('[data-yes]').onclick = () => { m.remove(); Player.pause(); Store.reset(); go('#/welcome'); };
      };
      root.querySelector('[data-logout]').onclick = () => { Player.pause(); S().user = null; Store.save(); go('#/welcome'); };
    },
  };

  V.notFound = {
    render: () => `<div class="page">${empty("Page not found", "We can't seem to find the page you are looking for.", '<a class="btn btn-primary" href="#/home">Home</a>')}</div>`,
  };

  window.Views = V;
})();
