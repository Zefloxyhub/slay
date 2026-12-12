/* Shared helpers, icons and reusable components. */
(function () {
  const { CATEGORIES, SHOWS, EPISODES, ALBUMS } = window.ZEST_DATA;
  const NOW = new Date('2026-12-12T12:00:00Z');

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const showById = (id) => SHOWS.find(s => s.id === id) || ALBUMS.find(a => a.id === id);
  const albumById = (id) => ALBUMS.find(a => a.id === id);
  // Link to a show or album page.
  const srcHref = (src) => src.kind === 'album' ? `#/album/${src.id}` : `#/show/${src.id}`;
  // Release types the listener has switched on in Settings.
  const typeAllowed = (a) => Store.get().settings.releaseTypes[a.type] !== false;
  const catById = (id) => CATEGORIES.find(c => c.id === id);

  const clock = (sec) => {
    sec = Math.max(0, Math.floor(sec));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0');
  };
  const dur = (sec) => {
    const m = Math.round(sec / 60);
    return m >= 60 ? `${Math.floor(m / 60)} hr ${m % 60 ? (m % 60) + ' min' : ''}`.trim() : `${m} min`;
  };
  const date = (iso) => {
    const d = new Date(iso);
    const days = Math.floor((NOW - d) / 86400000);
    if (days < 1) return 'Today';
    if (days < 2) return 'Yesterday';
    if (days < 7) return `${days} days ago`;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(d.getFullYear() !== NOW.getFullYear() ? { year: 'numeric' } : {}) });
  };

  const I = (d, extra = '') => `<svg viewBox="0 0 24 24" aria-hidden="true" ${extra}>${d}</svg>`;
  const icons = {
    home: I('<path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z"/>'),
    search: I('<circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="m15.5 15.5 5 5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>'),
    library: I('<path d="M4 3h3v18H4zM9.5 3h3v18h-3zM15 4.2l2.9-.8 4 17.3-2.9.8z"/>'),
    play: I('<path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z"/>'),
    pause: I('<rect x="5.5" y="4" width="4.5" height="16" rx="1.2"/><rect x="14" y="4" width="4.5" height="16" rx="1.2"/>'),
    back: I('<path d="M12 5V2L7 6l5 4V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8z"/><text x="12" y="16.5" font-size="6.5" text-anchor="middle" font-weight="700" font-family="sans-serif">15</text>'),
    fwd: I('<path d="M12 5V2l5 4-5 4V7a6 6 0 1 0 6 6h2a8 8 0 1 1-8-8z"/><text x="12" y="16.5" font-size="6.5" text-anchor="middle" font-weight="700" font-family="sans-serif">30</text>'),
    next: I('<path d="M5 5v14l10-7zM16 5h3v14h-3z"/>'),
    prev: I('<path d="M19 5v14L9 12zM5 5h3v14H5z"/>'),
    plus: I('<path d="M11 4h2v7h7v2h-7v7h-2v-7H4v-2h7z"/>'),
    plusCircle: I('<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M11 7.5h2v3.5h3.5v2H13v3.5h-2V13H7.5v-2H11z"/>'),
    check: I('<circle cx="12" cy="12" r="10"/><path d="m7.5 12.3 3 3 6-6.3" fill="none" stroke="var(--on-accent)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'),
    bell: I('<path d="M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22zm7-6V11a7 7 0 0 0-5.5-6.84V3a1.5 1.5 0 0 0-3 0v1.16A7 7 0 0 0 5 11v5l-2 2v1h18v-1z"/>'),
    bellOff: I('<path d="M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22zm7-6V11a7 7 0 0 0-5.5-6.84V3a1.5 1.5 0 0 0-3 0v1.16A7 7 0 0 0 5 11v5l-2 2v1h18v-1z" fill="none" stroke="currentColor" stroke-width="1.6"/>'),
    download: I('<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M11 7h2v6l2.3-2.3 1.4 1.4L12 16.8l-4.7-4.7 1.4-1.4L11 13z"/>'),
    downloaded: I('<circle cx="12" cy="12" r="10"/><path d="M11 6.5h2v6.2l2.3-2.3 1.4 1.4L12 16.5l-4.7-4.7 1.4-1.4 2.3 2.3z" fill="var(--on-accent)"/>'),
    more: I('<circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/>'),
    queue: I('<path d="M3 5h13v2H3zm0 6h13v2H3zm0 6h8v2H3zm15-4v-8h2v8h3l-4 5-4-5z"/>'),
    moon: I('<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>'),
    volume: I('<path d="M4 9h4l5-4v14l-5-4H4zM16 8.5a5 5 0 0 1 0 7l-1.4-1.4a3 3 0 0 0 0-4.2zm2.8-2.8a9 9 0 0 1 0 12.6l-1.4-1.4a7 7 0 0 0 0-9.8z"/>'),
    mute: I('<path d="M4 9h4l5-4v14l-5-4H4zm12.3.3 1.4-1.4 2.1 2.1 2.1-2.1 1.4 1.4-2.1 2.1 2.1 2.1-1.4 1.4-2.1-2.1-2.1 2.1-1.4-1.4 2.1-2.1z"/>'),
    left: I('<path d="M15.4 5.4 14 4l-8 8 8 8 1.4-1.4L8.8 12z"/>'),
    right: I('<path d="M8.6 5.4 10 4l8 8-8 8-1.4-1.4 6.6-6.6z"/>'),
    down: I('<path d="M5.4 8.6 4 10l8 8 8-8-1.4-1.4-6.6 6.6z"/>'),
    share: I('<path d="M18 16a3 3 0 0 0-2.4 1.2l-6.7-3.4a3 3 0 0 0 0-1.6l6.7-3.4A3 3 0 1 0 15 7l-6.7 3.4a3 3 0 1 0 0 3.2L15 17a3 3 0 1 0 3-1z"/>'),
    close: I('<path d="m6.4 5 5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6l5.6-5.6L5 6.4z"/>'),
    bookmark: I('<path d="M6 3h12v18l-6-4-6 4z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>'),
    bookmarked: I('<path d="M6 3h12v18l-6-4-6 4z"/>'),
    user: I('<circle cx="12" cy="8" r="4.2"/><path d="M3.5 21a8.5 8.5 0 0 1 17 0z"/>'),
    gear: I('<path d="M19.4 13a7.5 7.5 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.6 7.6 0 0 0-1.7-1L15 3.2h-4l-.4 2.7a7.6 7.6 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.5 7.5 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1a7.6 7.6 0 0 0 1.7 1l.3 2.7h4l.4-2.7a7.6 7.6 0 0 0 1.7-1l2.5 1 2-3.5zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z" transform="translate(-1 0)"/>'),
    star: I('<path d="m12 2.8 2.8 5.8 6.4.9-4.6 4.5 1.1 6.3L12 17.3l-5.7 3 1.1-6.3-4.6-4.5 6.4-.9z"/>'),
    expand: I('<path d="M4 4h6v2H7.4l4 4L10 11.4l-4-4V10H4zm16 16h-6v-2h2.6l-4-4 1.4-1.4 4 4V14h2z"/>'),
    shuffle: I('<path d="M16 3h5v5l-1.8-1.8-4.4 4.4-1.4-1.4 4.4-4.4zM3 5.4 4.4 4l15.8 15.8L19.4 18H21v3h-5v-.2l1.8-1.8z"/><path d="M3 18.6l5.6-5.6 1.4 1.4L4.4 20z"/>'),
    clock: I('<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M11 7h2v5.4l3.5 2.1-1 1.7L11 13.5z"/>'),
    album: I('<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="3" fill="var(--panel)"/><circle cx="12" cy="12" r="6" fill="none" stroke="var(--panel)" stroke-width=".7" opacity=".6"/>'),
    eye: I('<path d="M12 5C6.5 5 2.7 9.4 1.5 12c1.2 2.6 5 7 10.5 7s9.3-4.4 10.5-7C21.3 9.4 17.5 5 12 5z" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="1.7"/>'),
    eyeOff: I('<path d="M12 5C6.5 5 2.7 9.4 1.5 12c1.2 2.6 5 7 10.5 7s9.3-4.4 10.5-7C21.3 9.4 17.5 5 12 5z" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M3 3l18 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'),
    explicit: '<span class="explicit" title="Explicit">E</span>',
  };

  const logo = (size = 32) => `
    <span class="logo" style="--s:${size}px">
      <svg viewBox="0 0 40 40" aria-hidden="true"><ellipse cx="20" cy="21" rx="15" ry="12.5" transform="rotate(-30 20 21)" fill="var(--lemon)" stroke="var(--ink)" stroke-width="2.4"/><path d="M29 9c2-3 5-4 7-3-1 3-4 4-7 3z" fill="#7BC950" stroke="var(--ink)" stroke-width="1.6"/><path d="M12 22c3-4 9-7 14-6" stroke="var(--ink)" stroke-width="2" fill="none" stroke-linecap="round"/></svg>
      <b>Zest</b>
    </span>`;

  // Generated cover art: gradient + simple shapes + initials. No external images needed.
  const cover = (show, cls = '') => {
    const [a, b] = show.colors;
    const initials = show.title.split(/\s+/).filter(w => /^[A-Za-z]/.test(w) && !/^(of|the|&)$/i.test(w)).slice(0, 2).map(w => w[0]).join('');
    const shape = show.id.length % 3;
    return `<div class="cover ${cls}" style="--a:${a};--b:${b}">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        ${shape === 0 ? '<circle cx="78" cy="22" r="30" fill="rgba(255,255,255,.28)"/>' : shape === 1 ? '<path d="M0 70 Q50 40 100 75 V100 H0z" fill="rgba(255,255,255,.25)"/>' : '<rect x="55" y="-10" width="60" height="60" rx="14" transform="rotate(20 85 20)" fill="rgba(0,0,0,.12)"/>'}
      </svg>
      <span class="cover-initials">${esc(initials)}</span>
      <span class="cover-title">${esc(show.title)}</span>
    </div>`;
  };

  const isCurrent = (id) => Store.get().current === id;
  const playBtn = (epId, cls = '') =>
    `<button class="play-btn ${cls} ${isCurrent(epId) && Player.playing ? 'is-playing' : ''}" data-play="${epId}" aria-label="Play or pause">${icons.play}${icons.pause}</button>`;

  const progressOf = (ep) => {
    const s = Store.get();
    if (s.played.includes(ep.id)) return { played: true, pct: 100, left: 0 };
    const p = s.progress[ep.id] || 0;
    return { played: false, pct: (p / ep.duration) * 100, left: ep.duration - p, started: p > 0 };
  };

  const metaLine = (ep) => {
    const pr = progressOf(ep);
    const t = pr.played ? `<span class="played-tag">${icons.check} Played</span>`
      : pr.started ? `<span class="ep-bar"><i style="width:${pr.pct}%" data-progress-for="${ep.id}"></i></span> <span data-left-for="${ep.id}">${dur(pr.left)} left</span>`
      : dur(ep.duration);
    return `${ep.explicit ? icons.explicit : ''}<span>${date(ep.date)}</span><span class="dot">·</span>${t}`;
  };

  const episodeRow = (id, { showCover = true, showName = true } = {}) => {
    const ep = EPISODES[id]; if (!ep) return '';
    if (ep.explicit && !Store.get().settings.explicit) return '';
    const show = showById(ep.showId);
    const s = Store.get();
    return `<article class="ep-row ${isCurrent(id) ? 'is-current' : ''}">
      ${showCover ? `<a href="#/episode/${id}" class="ep-row-cover">${cover(show, 'sm')}</a>` : ''}
      <div class="ep-row-body">
        <a href="#/episode/${id}" class="ep-row-title">${esc(ep.title)}</a>
        ${showName ? `<a href="${srcHref(show)}" class="ep-row-show">${esc(show.title)}</a>` : ''}
        <p class="ep-row-desc">${esc(ep.description)}</p>
        <div class="ep-row-foot">
          <div class="ep-meta">${metaLine(ep)}</div>
          <div class="ep-actions">
            <button class="icon-btn ${s.saved.includes(id) ? 'on' : ''}" data-save="${id}" title="${s.saved.includes(id) ? 'Remove from Your Episodes' : 'Save to Your Episodes'}">${s.saved.includes(id) ? icons.bookmarked : icons.bookmark}</button>
            <button class="icon-btn ${s.downloads.includes(id) ? 'on' : ''}" data-download="${id}" title="Download">${s.downloads.includes(id) ? icons.downloaded : icons.download}</button>
            <button class="icon-btn" data-more="${id}" title="More options">${icons.more}</button>
            ${playBtn(id)}
          </div>
        </div>
      </div>
    </article>`;
  };

  const showCard = (show, sub) => `
    <a class="card" href="${srcHref(show)}">
      ${cover(show)}
      <div class="card-title">${esc(show.title)}</div>
      <div class="card-sub">${esc(sub ?? show.host)}</div>
    </a>`;

  const albumCard = (al, sub) => `
    <div class="card">
      <a href="#/album/${al.id}" class="card-cover-wrap">${cover(al, 'album')}${playBtn(al.tracks[0], 'card-play')}</a>
      <a href="#/album/${al.id}" class="card-title">${esc(al.title)}</a>
      <div class="card-sub">${esc(sub ?? `${al.year} · ${al.type === 'Album' ? al.artist : al.type + ' · ' + al.artist}`)}</div>
    </div>`;

  const episodeCard = (id) => {
    const ep = EPISODES[id], show = showById(ep.showId), pr = progressOf(ep);
    return `<div class="card ep-card">
      <a href="#/episode/${id}" class="card-cover-wrap">${cover(show)}${playBtn(id, 'card-play')}</a>
      <a href="#/episode/${id}" class="card-title">${esc(ep.title)}</a>
      <div class="card-sub">${date(ep.date)} · ${pr.started ? `<span data-left-for="${id}">${dur(pr.left)} left</span>` : dur(ep.duration)}</div>
      ${pr.started ? `<span class="ep-bar wide"><i style="width:${pr.pct}%" data-progress-for="${id}"></i></span>` : ''}
    </div>`;
  };

  const section = (title, body, link) => body ? `
    <section class="shelf">
      <div class="shelf-head"><h2>${title}</h2>${link ? `<a href="${link}" class="show-all">Show all</a>` : ''}</div>
      ${body}
    </section>` : '';

  const empty = (title, text, cta) => `
    <div class="empty">
      <div class="empty-icon">${logo(56)}</div>
      <h3>${title}</h3><p>${text}</p>${cta || ''}
    </div>`;

  // ---------- toast / menu / modal ----------
  let toastTimer;
  const toast = (msg) => {
    const el = document.getElementById('toast');
    el.textContent = msg; el.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
  };

  const closeMenu = () => document.querySelectorAll('.menu').forEach(m => m.remove());
  const menu = (anchor, items) => {
    closeMenu();
    const m = document.createElement('div');
    m.className = 'menu';
    m.innerHTML = items.map((it, i) => it === '-' ? '<hr>' : `<button data-i="${i}" ${it.active ? 'class="active"' : ''}>${esc(it.label)}${it.active ? ' ✓' : ''}</button>`).join('');
    document.body.appendChild(m);
    const r = anchor.getBoundingClientRect();
    const mw = m.offsetWidth, mh = m.offsetHeight;
    m.style.left = Math.max(8, Math.min(window.innerWidth - mw - 8, r.right - mw)) + 'px';
    m.style.top = (r.bottom + mh + 8 > window.innerHeight ? r.top - mh - 6 : r.bottom + 6) + 'px';
    m.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-i]'); if (!b) return;
      closeMenu(); items[+b.dataset.i].run();
    });
  };

  const modal = (html) => {
    const wrap = document.createElement('div');
    wrap.className = 'modal-wrap';
    wrap.innerHTML = `<div class="modal" role="dialog">${html}</div>`;
    wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-close]')) wrap.remove(); });
    document.body.appendChild(wrap);
    return wrap;
  };

  window.UI = { albumById, srcHref, typeAllowed, albumCard, esc, showById, catById, clock, dur, date, icons, logo, cover, playBtn, progressOf, metaLine, episodeRow, showCard, episodeCard, section, empty, toast, menu, closeMenu, modal, NOW };
})();
