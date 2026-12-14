/* Persistent state in localStorage, kept separately for each account. */
(function () {
  const PREFIX = 'zest-state-v2:';
  const defaults = () => ({
    user: null,            // { username, name }
    interests: [],
    follows: [],           // show ids
    notify: [],            // show ids with new-episode alerts on
    saved: [],             // episode ids ("Your Episodes")
    savedAlbums: [],       // album ids
    downloads: [],         // episode / track ids
    played: [],            // ids marked as finished
    progress: {},          // id -> seconds
    history: [],           // recently played ids (newest first)
    queue: [],             // ids
    recentSearches: [],
    current: null,         // id loaded in the player
    settings: {
      speed: 1, autoplay: true, skipBack: 15, skipFwd: 30, explicit: true, dataSaver: false, volume: 0.8,
      albumsOnHome: true, singlesOnHome: true, shuffleAlbums: false, libraryDefault: 'shows',
      releaseTypes: { Album: true, EP: true, Single: true, Compilation: true },
    },
  });

  let account = null;      // username whose data is loaded
  let remote = false;      // server mode: data lives in the database, not this browser
  let state = defaults();
  const listeners = new Set();

  const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

  const save = () => { if (account && !remote) write(PREFIX + account, state); listeners.forEach(fn => fn(state)); };

  const toggleIn = (list, id) => {
    const i = state[list].indexOf(id);
    if (i >= 0) state[list].splice(i, 1); else state[list].unshift(id);
    save();
    return i < 0;
  };

  window.Store = {
    get: () => state,
    save,
    subscribe: (fn) => listeners.add(fn),
    // Load (or create) the saved data of one account.
    // serverState (server mode) replaces this browser's copy.
    useAccount: (username, name, serverState) => {
      account = username;
      remote = !!serverState;
      const d = defaults();
      const saved = serverState || read(PREFIX + username) || {};
      const settings = { ...d.settings, ...(saved.settings || {}) };
      settings.releaseTypes = { ...d.settings.releaseTypes, ...(saved.settings?.releaseTypes || {}) };
      state = Object.assign(d, saved, { settings });
      state.user = { username, name: saved.user?.name || name };
      save();
    },
    signOut: () => { account = null; remote = false; state = defaults(); listeners.forEach(fn => fn(state)); },
    resetAccount: () => { if (!account) return; const u = state.user; state = defaults(); state.user = u; save(); },
    toggleFollow: (id) => toggleIn('follows', id),
    toggleNotify: (id) => toggleIn('notify', id),
    toggleSaved: (id) => toggleIn('saved', id),
    toggleAlbum: (id) => toggleIn('savedAlbums', id),
    toggleDownload: (id) => toggleIn('downloads', id),
    togglePlayed: (id) => {
      const nowPlayed = toggleIn('played', id);
      if (nowPlayed) delete state.progress[id];
      save();
      return nowPlayed;
    },
    addToQueue: (id, next = false) => {
      state.queue = state.queue.filter(q => q !== id);
      next ? state.queue.unshift(id) : state.queue.push(id);
      save();
    },
    removeFromQueue: (id) => { state.queue = state.queue.filter(q => q !== id); save(); },
    pushHistory: (id) => { state.history = [id, ...state.history.filter(h => h !== id)].slice(0, 30); save(); },
    pushSearch: (q) => {
      if (!q) return;
      state.recentSearches = [q, ...state.recentSearches.filter(s => s !== q)].slice(0, 8);
      save();
    },
  };
})();
