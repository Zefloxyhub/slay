/* App shell: layout, hash router, global event delegation, player bar. */
(function () {
  const { SHOWS, EPISODES } = window.ZEST_DATA;
  const { esc, icons, logo, cover, showById, clock, dur } = UI;
  const S = () => Store.get();
  const $ = (sel, root = document) => root.querySelector(sel);

  const ROUTES = [
    [/^welcome$/, 'welcome'], [/^signup(?:\/(\d))?$/, 'signup'], [/^albums$/, 'albums'], [/^album\/([\w-]+)$/, 'album'], [/^login(?:\/(password|code))?$/, 'login'], [/^reset$/, 'reset'],
    [/^onboarding\/?(\d)?$/, 'onboarding'], [/^home$/, 'home'], [/^search$/, 'search'], [/^genre\/([\w-]+)$/, 'genre'],
    [/^charts$/, 'charts'], [/^new$/, 'new'], [/^library$/, 'library'], [/^collection\/episodes$/, 'saved'],
    [/^collection\/downloads$/, 'downloads'], [/^show\/([\w-]+)$/, 'show'], [/^episode\/([\w-]+)$/, 'episode'],
    [/^queue$/, 'queue'], [/^now-playing$/, 'nowplaying'], [/^notifications$/, 'notifications'],
    [/^profile$/, 'profile'], [/^settings$/, 'settings'],
  ];

  const parse = () => {
    const raw = location.hash.replace(/^#\/?/, '');
    const [path, qs] = raw.split('?');
    for (const [re, name] of ROUTES) {
      const m = path.match(re);
      if (m) return { name, params: m.slice(1), query: new URLSearchParams(qs || ''), path };
    }
    return { name: path ? 'notFound' : null, params: [], query: new URLSearchParams(qs || ''), path };
  };

  // ---------------- shell ----------------
  const shell = () => `
    <div class="layout">
      <aside class="sidebar">
        <nav class="side-nav card-box">
          <a href="#/home" class="side-logo">${logo(30)}</a>
          <a href="#/home" data-nav="home">${icons.home}<span>Home</span></a>
          <a href="#/search" data-nav="search">${icons.search}<span>Search</span></a>
          <a href="#/albums" data-nav="albums">${icons.album}<span>Albums &amp; Singles</span></a>
        </nav>
        <div class="side-lib card-box">
          <div class="side-lib-head"><a href="#/library" data-nav="library">${icons.library}<span>Your Library</span></a><a href="#/search" class="icon-btn" title="Find podcasts">${icons.plus}</a></div>
          <div class="chips small"><a class="chip" href="#/library?t=shows">Podcasts</a><a class="chip" href="#/library?t=albums">Albums</a><a class="chip" href="#/library?t=downloads">Downloads</a></div>
          <div class="side-list" id="side-list"></div>
        </div>
      </aside>
      <main class="main" id="main">
        <header class="topbar" id="topbar"></header>
        <div id="view"></div>
      </main>
      <footer class="playerbar" id="playerbar"></footer>
      <nav class="tabbar">
        <a href="#/home" data-nav="home">${icons.home}<span>Home</span></a>
        <a href="#/search" data-nav="search">${icons.search}<span>Search</span></a>
        <a href="#/albums" data-nav="albums">${icons.album}<span>Albums</span></a>
        <a href="#/library" data-nav="library">${icons.library}<span>Your Library</span></a>
      </nav>
    </div>
    <div id="auth-view"></div>
    <div id="toast" class="toast" role="status"></div>`;

  const renderSideList = () => {
    const s = S();
    const el = $('#side-list'); if (!el) return;
    const curShow = Player.episode?.showId;
    el.innerHTML = `
      <a class="side-item" href="#/collection/episodes"><span class="side-art saved">${icons.bookmarked}</span><span><b>Your Episodes</b><small>Saved · ${s.saved.length} episodes</small></span></a>
      <a class="side-item" href="#/collection/downloads"><span class="side-art dl">${icons.downloaded}</span><span><b>Downloads</b><small>Offline · ${s.downloads.length} episodes</small></span></a>
      ${s.follows.map(showById).filter(Boolean).map(sh => `<a class="side-item ${curShow === sh.id ? 'is-current' : ''}" href="#/show/${sh.id}">${cover(sh, 'xs')}<span><b>${esc(sh.title)}</b><small>Podcast · ${esc(sh.host)}</small></span></a>`).join('')}
      ${s.savedAlbums.map(UI.albumById).filter(Boolean).map(al => `<a class="side-item ${curShow === al.id ? 'is-current' : ''}" href="#/album/${al.id}">${cover(al, 'xs album')}<span><b>${esc(al.title)}</b><small>${al.type} · ${esc(al.artist)}</small></span></a>`).join('')}
      ${s.follows.length || s.savedAlbums.length ? '' : '<div class="side-empty"><b>Follow your first podcast</b><p>We\'ll keep you updated on new episodes.</p><a class="btn btn-primary btn-sm" href="#/search">Browse podcasts</a></div>'}`;
  };

  const renderTopbar = (route) => {
    const s = S();
    const isSearch = route.name === 'search';
    $('#topbar').innerHTML = `
      <div class="nav-arrows"><button class="round" data-hist="-1" title="Go back">${icons.left}</button><button class="round" data-hist="1" title="Go forward">${icons.right}</button></div>
      ${isSearch ? `<form class="searchbox" id="searchform">${icons.search}<input id="q" type="search" placeholder="What do you want to listen to?" value="${esc(route.query.get('q') || '')}" autocomplete="off"></form>` : '<div class="spacer"></div>'}
      <div class="top-right">
        <a class="btn btn-light btn-sm hide-sm" href="#/charts">Charts</a>
        <a class="round" href="#/notifications" title="What's New">${icons.bell}</a>
        <button class="avatar" data-user-menu title="${esc(s.user?.name)}">${esc((s.user?.name || '?')[0].toUpperCase())}</button>
      </div>`;
    const f = $('#searchform');
    if (f) {
      const inp = $('#q');
      let t;
      inp.oninput = () => { clearTimeout(t); t = setTimeout(() => { history.replaceState(null, '', `#/search?q=${encodeURIComponent(inp.value)}`); renderView(parse(), true, true); }, 220); };
      f.onsubmit = (e) => { e.preventDefault(); Store.pushSearch(inp.value.trim()); inp.blur(); };
      if (!route.query.get('q')) setTimeout(() => inp.focus(), 0);
    }
  };

  const renderPlayer = () => {
    const bar = $('#playerbar'); if (!bar) return;
    const ep = Player.episode;
    document.body.classList.toggle('has-player', !!ep);
    if (!ep) { bar.innerHTML = ''; return; }
    const sh = showById(ep.showId), st = S().settings;
    if (bar.dataset.ep !== ep.id) {
      bar.dataset.ep = ep.id;
      bar.innerHTML = `
        <div class="pb-left">
          <a href="#/now-playing" class="pb-cover">${cover(sh, 'sm')}</a>
          <div class="pb-txt"><a href="#/episode/${ep.id}" class="pb-title">${esc(ep.title)}</a><a href="${UI.srcHref(sh)}" class="pb-show">${esc(sh.title)}</a></div>
          <button class="icon-btn" data-save="${ep.id}" data-pb-save title="Save to Your Episodes"></button>
        </div>
        <div class="pb-center">
          <div class="pb-controls">
            <button class="icon-btn hide-sm" data-speed title="Playback speed"></button>
            <button class="icon-btn hide-sm" data-prev title="Previous">${icons.prev}</button>
            <button class="icon-btn" data-skip="-back" title="Skip back">${icons.back}</button>
            <button class="play-btn white" data-toggle title="Play/Pause">${icons.play}${icons.pause}</button>
            <button class="icon-btn" data-skip="fwd" title="Skip forward">${icons.fwd}</button>
            <button class="icon-btn hide-sm" data-next title="Next in queue">${icons.next}</button>
            <button class="icon-btn hide-sm" data-sleep title="Sleep timer">${icons.moon}</button>
          </div>
          <div class="pb-seek"><span data-pos></span><input type="range" min="0" step="1" data-seekbar><span data-remain></span></div>
        </div>
        <div class="pb-right">
          <a class="icon-btn" href="#/now-playing" title="Now playing view">${icons.expand}</a>
          <a class="icon-btn" href="#/queue" title="Queue">${icons.queue}</a>
          <button class="icon-btn" data-mute title="Mute"></button>
          <input type="range" class="vol" min="0" max="1" step="0.01" data-volume>
        </div>
        <div class="pb-mini-progress"><i></i></div>`;
    }
    const saved = S().saved.includes(ep.id);
    const sb = bar.querySelector('[data-pb-save]'); sb.innerHTML = saved ? icons.bookmarked : icons.bookmark; sb.classList.toggle('on', saved);
    bar.querySelector('[data-speed]').textContent = st.speed + 'x';
    bar.querySelector('[data-sleep]').classList.toggle('on', !!Player.sleep);
    bar.querySelector('[data-mute]').innerHTML = st.volume > 0 ? icons.volume : icons.mute;
    const vol = bar.querySelector('[data-volume]'); if (document.activeElement !== vol) vol.value = st.volume;
    bar.querySelector('.pb-mini-progress i').style.width = (Player.position / ep.duration * 100) + '%';
    bar.querySelectorAll('[data-skip]').forEach(b => {
      const back = b.dataset.skip === '-back';
      b.title = back ? `Back ${st.skipBack}s` : `Forward ${st.skipFwd}s`;
      const txt = b.querySelector('text'); if (txt) txt.textContent = back ? st.skipBack : st.skipFwd;
    });
  };

  // Light-weight updates every tick (no full re-render).
  const syncPlayback = () => {
    renderPlayer();
    const ep = Player.episode;
    document.querySelectorAll('[data-play]').forEach(b => b.classList.toggle('is-playing', Player.playing && b.dataset.play === ep?.id));
    document.querySelectorAll('[data-toggle]').forEach(b => b.classList.toggle('is-playing', Player.playing));
    if (!ep) return;
    const pos = Player.position;
    document.querySelectorAll('[data-seekbar]').forEach(r => { r.max = ep.duration; if (document.activeElement !== r) r.value = pos; r.style.setProperty('--p', (pos / ep.duration * 100) + '%'); });
    document.querySelectorAll('[data-pos]').forEach(e => e.textContent = clock(pos));
    document.querySelectorAll('[data-remain]').forEach(e => e.textContent = '-' + clock(ep.duration - pos));
    document.querySelectorAll(`[data-progress-for="${ep.id}"]`).forEach(e => e.style.width = (pos / ep.duration * 100) + '%');
    document.querySelectorAll(`[data-left-for="${ep.id}"]`).forEach(e => e.textContent = dur(ep.duration - pos) + ' left');
    document.querySelectorAll('.np [data-speed]').forEach(e => e.textContent = S().settings.speed + 'x');
    document.querySelectorAll('.np [data-sleep]').forEach(e => e.classList.toggle('on', !!Player.sleep));
    document.querySelectorAll('.ep-row').forEach(r => r.classList.toggle('is-current', !!r.querySelector(`[data-play="${ep.id}"]`)));
  };

  // ---------------- views ----------------
  let lastView = null;
  const renderView = (route, keepScroll = false, keepTopbar = false) => {
    const view = Views[route.name] || Views.notFound;
    const main = $('#main');
    const top = keepScroll ? main.scrollTop : 0;
    const target = view.auth ? $('#auth-view') : $('#view');
    document.body.classList.toggle('auth-mode', !!view.auth);
    target.innerHTML = view.render(route);
    if (view.mount) view.mount(target, route);
    if (!view.auth) {
      if (!keepTopbar) renderTopbar(route);
      renderSideList();
      document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === route.name || (route.name === 'album' && a.dataset.nav === 'albums') || (route.name === 'library' && a.dataset.nav === 'library')));
      main.scrollTop = top;
      main.classList.toggle('np-mode', route.name === 'nowplaying');
    } else {
      $('#auth-view').scrollTop = 0;
    }
    lastView = route;
    syncPlayback();
  };

  const route = () => {
    UI.closeMenu();
    let r = parse();
    if (S().user && !Auth.stillValid()) { logout(true); return; }
    const loggedIn = !!S().user;
    const view = Views[r.name];
    if (!r.name) return (location.hash = loggedIn ? '#/home' : '#/welcome');
    if (!loggedIn && !(view && view.auth)) return (location.hash = '#/welcome');
    if (loggedIn && ['welcome', 'login', 'signup', 'reset'].includes(r.name)) return (location.hash = '#/home');
    renderView(r);
    document.title = { home: 'Zest – Podcasts', search: 'Search – Zest' }[r.name] || `Zest – ${r.name[0].toUpperCase() + r.name.slice(1)}`;
  };

  const refresh = () => renderView(parse(), true);

  // ---------------- interactions ----------------
  const episodeMenu = (btn, id) => {
    const s = S(), ep = EPISODES[id];
    UI.menu(btn, [
      { label: 'Play next', run: () => { Store.addToQueue(id, true); UI.toast('Will play next'); } },
      { label: 'Add to queue', run: () => { Store.addToQueue(id); UI.toast('Added to queue'); } },
      '-',
      { label: s.saved.includes(id) ? 'Remove from Your Episodes' : 'Save to Your Episodes', run: () => { const on = Store.toggleSaved(id); UI.toast(on ? 'Saved to Your Episodes' : 'Removed from Your Episodes'); refresh(); } },
      { label: s.downloads.includes(id) ? 'Remove download' : 'Download', run: () => { const on = Store.toggleDownload(id); UI.toast(on ? 'Downloaded' : 'Download removed'); refresh(); } },
      { label: s.played.includes(id) ? 'Mark as unplayed' : 'Mark as played', run: () => { if (S().current === id && Player.playing) Player.pause(); Store.togglePlayed(id); refresh(); } },
      '-',
      { label: ep.kind === 'track' ? 'Go to ' + showById(ep.showId).type.toLowerCase() : 'Go to podcast', run: () => (location.hash = UI.srcHref(showById(ep.showId))) },
      { label: 'Go to episode', run: () => (location.hash = `#/episode/${id}`) },
      { label: 'Share – copy link', run: () => share(`#/episode/${id}`) },
    ]);
  };

  const share = (hash) => {
    const url = location.href.split('#')[0] + hash;
    (navigator.clipboard?.writeText(url) || Promise.reject()).then(() => UI.toast('Link copied to clipboard'), () => UI.toast(url));
  };

  const speedMenu = (btn) => UI.menu(btn, [0.5, 0.8, 1, 1.2, 1.5, 1.8, 2, 3].map(v => ({ label: v + 'x', active: S().settings.speed === v, run: () => Player.setSpeed(v) })));
  const sleepMenu = (btn) => UI.menu(btn, [
    ...[5, 15, 30, 45, 60].map(m => ({ label: `${m} minutes`, run: () => { Player.setSleep(m); UI.toast(`Sleep timer set for ${m} minutes`); } })),
    { label: 'End of episode', active: Player.sleep === 'end', run: () => { Player.setSleep('end'); UI.toast('Sleep timer: end of episode'); } },
    ...(Player.sleep ? ['-', { label: 'Turn off timer', run: () => { Player.setSleep(null); UI.toast('Sleep timer off'); } }] : []),
  ]);

  document.addEventListener('click', (e) => {
    const t = e.target.closest('button, a, [data-play]');
    if (!e.target.closest('.menu') && !e.target.closest('[data-more],[data-speed],[data-sleep],[data-user-menu],[data-show-more]')) UI.closeMenu();
    if (!t) return;
    const d = t.dataset;
    const st = S().settings;
    if (d.playAlbum) {
      e.preventDefault(); e.stopPropagation();
      const al = UI.albumById(d.playAlbum);
      const shuffle = d.shuffle !== undefined || (S().settings.shuffleAlbums && t.classList.contains('play-btn'));
      if (!shuffle && al.tracks.includes(S().current) && t.classList.contains('play-btn')) return Player.toggle();
      Player.playAlbum(al, shuffle); renderSideList(); if (shuffle) UI.toast('Shuffling ' + al.title); return;
    }
    if (d.saveAlbum) { const on = Store.toggleAlbum(d.saveAlbum); UI.toast(on ? 'Saved to Your Library' : 'Removed from Your Library'); refresh(); return; }
    if (d.downloadAlbum) {
      const al = UI.albumById(d.downloadAlbum), dl = S().downloads, all = al.tracks.every(x => dl.includes(x));
      S().downloads = all ? dl.filter(x => !al.tracks.includes(x)) : [...al.tracks.filter(x => !dl.includes(x)), ...dl];
      Store.save(); UI.toast(all ? 'Downloads removed' : `Downloaded ${al.tracks.length} tracks`); refresh(); return;
    }
    if (d.play) { e.preventDefault(); e.stopPropagation(); Player.playEpisode(d.play); renderSideList(); return; }
    if (d.toggle !== undefined) return Player.toggle();
    if (d.skip) return Player.skip(d.skip === '-back' ? -st.skipBack : d.skip === 'fwd' ? st.skipFwd : +d.skip);
    // player controls only (forms elsewhere also use data-next)
    if (d.next !== undefined && t.closest('.playerbar, .np')) return Player.next();
    if (d.prev !== undefined && t.closest('.playerbar, .np')) return Player.previous();
    if (d.speed !== undefined) return speedMenu(t);
    if (d.sleep !== undefined) return sleepMenu(t);
    if (d.mute !== undefined) { Player.setVolume(st.volume > 0 ? 0 : 0.8); return; }
    if (d.hist) return history.go(+d.hist);
    if (d.back !== undefined) return history.length > 1 ? history.back() : (location.hash = '#/home');
    if (d.save) { e.preventDefault(); const on = Store.toggleSaved(d.save); UI.toast(on ? 'Saved to Your Episodes' : 'Removed from Your Episodes'); refresh(); return; }
    if (d.download) { e.preventDefault(); const on = Store.toggleDownload(d.download); UI.toast(on ? 'Downloaded' : 'Download removed'); refresh(); return; }
    if (d.follow) { const on = Store.toggleFollow(d.follow); UI.toast(on ? `Following ${showById(d.follow).title}` : `Unfollowed ${showById(d.follow).title}`); refresh(); return; }
    if (d.notify) {
      if (!S().follows.includes(d.notify)) Store.toggleFollow(d.notify);
      const on = Store.toggleNotify(d.notify); UI.toast(on ? "You'll be notified about new episodes" : 'Notifications off'); refresh(); return;
    }
    if (d.share) return share(d.share);
    if (d.more) { e.preventDefault(); e.stopPropagation(); return episodeMenu(t, d.more); }
    if (d.seek) { const [id, sec] = d.seek.split(':'); if (S().current !== id) Player.load(id, true); Player.seek(+sec); return; }
    if (d.showMore) {
      const id = d.showMore, sh = showById(id);
      return UI.menu(t, [
        { label: 'Add latest episode to queue', run: () => { Store.addToQueue(sh.episodes[0]); UI.toast('Added to queue'); } },
        { label: 'Mark all as played', run: () => { sh.episodes.forEach(x => { if (!S().played.includes(x)) Store.togglePlayed(x); }); refresh(); } },
        { label: S().follows.includes(id) ? 'Unfollow' : 'Follow', run: () => { Store.toggleFollow(id); refresh(); } },
        { label: 'Share – copy link', run: () => share(`#/show/${id}`) },
      ]);
    }
    if (d.rate) {
      const m = UI.modal(`<h2>Rate ${esc(showById(d.rate).title)}</h2><div class="stars">${[1, 2, 3, 4, 5].map(n => `<button data-star="${n}">${icons.star}</button>`).join('')}</div><div class="modal-actions"><button class="btn btn-ghost" data-close>Cancel</button></div>`);
      m.querySelectorAll('[data-star]').forEach(b => b.onclick = () => { m.remove(); UI.toast(`Thanks! You rated it ${b.dataset.star} star${b.dataset.star > 1 ? 's' : ''}.`); });
      return;
    }
    if (d.userMenu !== undefined) {
      return UI.menu(t, [
        { label: 'Profile', run: () => (location.hash = '#/profile') },
        { label: 'Settings', run: () => (location.hash = '#/settings') },
        { label: "What's New", run: () => (location.hash = '#/notifications') },
        '-',
        { label: 'Log out', run: () => logout() },
      ]);
    }
  });

  document.addEventListener('dblclick', (e) => {
    const row = e.target.closest('[data-row-play]');
    if (row && !e.target.closest('button')) Player.playEpisode(row.dataset.rowPlay);
  });

  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t.matches('[data-seekbar]')) { Player.seek(+t.value); }
    if (t.matches('[data-volume]')) Player.setVolume(+t.value);
  });
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.matches('[data-setting]')) { S().settings[t.dataset.setting] = t.checked; Store.save(); UI.toast('Saved'); if (t.dataset.setting === 'explicit') refresh(); }
  });

  document.addEventListener('keydown', (e) => {
    if (e.target.matches('input, textarea, select') || !S().user) return;
    if (e.code === 'Space') { e.preventDefault(); Player.toggle(); }
    if (e.key === 'ArrowRight' && e.shiftKey) Player.skip(S().settings.skipFwd);
    if (e.key === 'ArrowLeft' && e.shiftKey) Player.skip(-S().settings.skipBack);
    if (e.key === 'Escape') { UI.closeMenu(); document.querySelectorAll('.modal-wrap').forEach(m => m.remove()); }
  });

  let lastEp = null, lastPlaying = null;
  Player.onChange(() => {
    syncPlayback();
    if (Player.episode?.id !== lastEp || Player.playing !== lastPlaying) {
      if (lastView?.name === 'nowplaying' || lastView?.name === 'queue') refresh();
      else renderSideList();
      lastEp = Player.episode?.id; lastPlaying = Player.playing;
    }
  });

  function logout(expired = false) {
    Player.pause();
    if (Auth.server) {
      // Save what's pending, end the session on the server, then reload so the
      // full catalogue is dropped from memory.
      window.Sync && Sync.stop();
      Promise.resolve(Auth.clearSession()).finally(() => {
        try { sessionStorage.setItem('zest-flash', expired ? 'Your session ended. Please log in again.' : ''); } catch {}
        location.replace(location.pathname + '#/welcome'); location.reload();
      });
      return;
    }
    Auth.clearSession();
    Store.signOut();
    UI.closeMenu();
    location.hash = '#/welcome';
    if (expired) setTimeout(() => UI.toast('Your session ended. Please log in again.'), 50);
  }

  window.App = { logout, refresh, renderChrome: () => { const r = parse(); renderTopbar(r); renderSideList(); } };

  document.getElementById('root').innerHTML = shell();
  window.addEventListener('hashchange', route);
  window.addEventListener('beforeunload', () => Store.save());
  // Re-check the session every minute so expired / revoked sessions sign out.
  setInterval(() => { if (S().user && !Auth.stillValid()) logout(true); }, 60000);
  if (window.Api) Api.onUnauthorized = () => { if (S().user) { Auth.markInvalid && Auth.markInvalid(); logout(true); } };
  Auth.restore().then(u => {
    if (u) {
      Store.useAccount(u.username, u.name, u.state); window.Sync && Sync.start(u.state);
      // first visit after an account is created: pick topics and shows
      if (!S().interests.length && !/^#\/(onboarding|settings|profile)/.test(location.hash)) history.replaceState(null, '', '#/onboarding/1');
    }
    route();
    try { const f = sessionStorage.getItem('zest-flash'); if (f) UI.toast(f); sessionStorage.removeItem('zest-flash'); } catch {}
  }).catch(() => route());
})();
