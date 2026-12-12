/* Playback engine.
 * The demo catalogue has no real audio files, so playback is simulated with a clock.
 * To use real audio, give episodes an `audio` URL and swap the clock for an <audio> element
 * (see README). Everything else (progress, queue, speed, sleep timer) stays the same.
 */
(function () {
  const { EPISODES } = window.ZEST_DATA;
  const TICK = 250;
  let timer = null;
  let sleepAt = null;   // ms timestamp, or 'end' to stop at end of episode
  const listeners = new Set();

  const P = {
    playing: false,
    get episode() { return EPISODES[Store.get().current] || null; },
    get position() { const s = Store.get(); return s.current ? (s.progress[s.current] || 0) : 0; },
    onChange(fn) { listeners.add(fn); },
    emit() { listeners.forEach(fn => fn(P)); },

    load(id, autoplay = true) {
      const s = Store.get();
      if (!EPISODES[id]) return;
      s.current = id;
      if (s.played.includes(id)) { s.played = s.played.filter(x => x !== id); s.progress[id] = 0; }
      s.queue = s.queue.filter(q => q !== id);
      Store.pushHistory(id);
      autoplay ? P.play() : (Store.save(), P.emit());
    },
    play() {
      if (!P.episode) return;
      P.playing = true;
      clearInterval(timer);
      let lastSave = Date.now();
      timer = setInterval(() => {
        const s = Store.get();
        const ep = P.episode;
        const pos = Math.min(ep.duration, P.position + (TICK / 1000) * s.settings.speed);
        s.progress[ep.id] = pos;
        if (pos >= ep.duration) return P.finish();
        if (typeof sleepAt === 'number' && Date.now() >= sleepAt) { sleepAt = null; P.pause(); UI.toast('Sleep timer: playback paused'); return; }
        if (Date.now() - lastSave > 3000) { Store.save(); lastSave = Date.now(); } else P.emit();
      }, TICK);
      Store.save(); P.emit();
    },
    pause() { P.playing = false; clearInterval(timer); Store.save(); P.emit(); },
    toggle() { P.playing ? P.pause() : P.play(); },
    playEpisode(id) {
      if (Store.get().current === id) return P.toggle();
      P.load(id, true);
    },
    seek(sec) {
      const ep = P.episode; if (!ep) return;
      Store.get().progress[ep.id] = Math.max(0, Math.min(ep.duration - 1, sec));
      Store.save(); P.emit();
    },
    skip(delta) { P.seek(P.position + delta); },
    setSpeed(v) { Store.get().settings.speed = v; Store.save(); P.emit(); },
    setVolume(v) { Store.get().settings.volume = v; Store.save(); P.emit(); },
    finish() {
      const s = Store.get();
      const ep = P.episode;
      clearInterval(timer); P.playing = false;
      if (!s.played.includes(ep.id)) s.played.unshift(ep.id);
      delete s.progress[ep.id];
      if (sleepAt === 'end') { sleepAt = null; Store.save(); P.emit(); return; }
      if (s.settings.autoplay && s.queue.length) return P.load(s.queue[0], true);
      Store.save(); P.emit();
    },
    next() {
      const s = Store.get();
      if (s.queue.length) P.load(s.queue[0], true);
      else UI.toast('Your queue is empty');
    },
    previous() {
      if (P.position > 5) return P.seek(0);
      const prev = Store.get().history[1];
      if (prev) P.load(prev, true); else P.seek(0);
    },
    // Play an album/EP/single from the top (or shuffled); the rest of it becomes the queue.
    playAlbum(album, shuffle = false) {
      let ids = album.tracks.filter(id => !(EPISODES[id].explicit && !Store.get().settings.explicit));
      if (!ids.length) return;
      if (shuffle) ids = ids.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
      const s = Store.get();
      ids.forEach(id => { s.progress[id] = 0; s.played = s.played.filter(p => p !== id); });
      s.queue = ids.slice(1);
      P.load(ids[0], true);
    },
    setSleep(minutes) {
      if (minutes === null) sleepAt = null;
      else if (minutes === 'end') sleepAt = 'end';
      else sleepAt = Date.now() + minutes * 60000;
      P.emit();
    },
    get sleep() { return sleepAt; },
  };

  window.Player = P;
})();
