/* Persistent state in localStorage. */
(function () {
  const KEY = 'zest-state-v1';
  const defaults = () => ({
    user: null,            // { name, email, birth, gender }
    interests: [],
    follows: [],           // show ids
    notify: [],            // show ids with new-episode alerts on
    saved: [],             // episode ids ("Your Episodes")
    downloads: [],         // episode ids
    played: [],            // episode ids marked as finished
    progress: {},          // episodeId -> seconds
    history: [],           // recently played episode ids (newest first)
    queue: [],             // episode ids
    recentSearches: [],
    current: null,         // episode id loaded in the player
    settings: { speed: 1, autoplay: true, skipBack: 15, skipFwd: 30, explicit: true, dataSaver: false, volume: 0.8 },
  });

  let state;
  try { state = Object.assign(defaults(), JSON.parse(localStorage.getItem(KEY) || '{}')); }
  catch { state = defaults(); }
  state.settings = Object.assign(defaults().settings, state.settings);

  const listeners = new Set();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} listeners.forEach(fn => fn(state)); };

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
    reset: () => { state = defaults(); save(); },
    toggleFollow: (id) => toggleIn('follows', id),
    toggleNotify: (id) => toggleIn('notify', id),
    toggleSaved: (id) => toggleIn('saved', id),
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
