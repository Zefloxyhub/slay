/* Server mode: saves the listener's library and settings to the database.
 * Changes are batched (a few seconds) and flushed when the page closes. */
(function () {
  const FIELDS = ['interests', 'follows', 'notify', 'saved', 'savedAlbums', 'downloads', 'played', 'progress', 'history', 'queue', 'recentSearches', 'current', 'settings'];
  let timer = null, firstChange = 0, lastSent = '', active = false;

  const payload = () => {
    const s = Store.get();
    return Object.fromEntries(FIELDS.map((k) => [k, s[k]]));
  };

  async function flush(keepalive = false) {
    clearTimeout(timer); timer = null; firstChange = 0;
    if (!active || !Store.get().user) return;
    const body = payload(), json = JSON.stringify(body);
    if (json === lastSent) return;
    try { await Api.put('/api/me/state', body, { keepalive }); lastSent = json; }
    catch (e) { if (e.status !== 401) { timer = setTimeout(() => flush(), 10000); } }
  }

  Store.subscribe(() => {
    if (!active) return;
    const now = Date.now();
    if (!firstChange) firstChange = now;
    clearTimeout(timer);
    // wait for 2 s of quiet, but never more than 8 s after the first change
    timer = setTimeout(flush, now - firstChange > 6000 ? 0 : 2000);
  });

  window.addEventListener('pagehide', () => flush(true));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(true); });

  window.Sync = {
    start(serverState) { lastSent = JSON.stringify(Object.fromEntries(FIELDS.map((k) => [k, serverState?.[k]]))); active = true; },
    stop() { active = false; clearTimeout(timer); },
    flush,
  };
})();
