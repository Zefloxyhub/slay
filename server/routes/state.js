// A listener's library and settings, stored in normal tables.
// The app sends its whole state (debounced); the server rewrites that user's rows in
// one transaction, dropping unknown ids. Array order is kept (newest first).
const express = require('express');
const db = require('../db');

const router = express.Router();

const LIMITS = { follows: 500, saved: 2000, savedAlbums: 500, downloads: 2000, played: 5000, progress: 5000, history: 30, queue: 300, interests: 20, recentSearches: 8 };
const ids = (v, max) => (Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === 'string' && x.length <= 120))].slice(0, max) : []);
const SETTINGS_KEYS = ['speed', 'autoplay', 'skipBack', 'skipFwd', 'explicit', 'dataSaver', 'volume', 'albumsOnHome', 'singlesOnHome', 'shuffleAlbums', 'libraryDefault', 'releaseTypes'];

function cleanSettings(s) {
  const out = {};
  if (!s || typeof s !== 'object') return out;
  for (const k of SETTINGS_KEYS) {
    const v = s[k];
    if (k === 'releaseTypes' && v && typeof v === 'object') out[k] = Object.fromEntries(['Album', 'EP', 'Single', 'Compilation'].map((t) => [t, v[t] !== false]));
    else if (typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && v.length < 40)) out[k] = v;
  }
  return out;
}

router.get('/state', async (req, res, next) => {
  try {
    const uid = req.user.id;
    const q = (sql) => db.query(sql, [uid]).then((r) => r.rows);
    const [settings, follows, saved, savedAlbums, downloads, progress, queue, history] = await Promise.all([
      q('SELECT * FROM user_settings WHERE user_id = $1'),
      q('SELECT show_id, notify FROM follows WHERE user_id = $1 ORDER BY created_at DESC'),
      q('SELECT episode_id FROM saved_episodes WHERE user_id = $1 ORDER BY created_at DESC'),
      q('SELECT album_id FROM saved_albums WHERE user_id = $1 ORDER BY created_at DESC'),
      q('SELECT episode_id FROM downloads WHERE user_id = $1 ORDER BY created_at DESC'),
      q('SELECT episode_id, position_sec, completed FROM listening_progress WHERE user_id = $1 ORDER BY updated_at DESC'),
      q('SELECT episode_id FROM queue_items WHERE user_id = $1 ORDER BY position'),
      q('SELECT episode_id FROM play_history WHERE user_id = $1 ORDER BY played_at DESC'),
    ]);
    const st = settings[0];
    res.json({
      user: { username: req.user.username, name: req.user.display_name },
      interests: st?.interests || [],
      recentSearches: st?.recent_searches || [],
      current: st?.current_item || null,
      settings: st?.settings || {},
      follows: follows.map((r) => r.show_id),
      notify: follows.filter((r) => r.notify).map((r) => r.show_id),
      saved: saved.map((r) => r.episode_id),
      savedAlbums: savedAlbums.map((r) => r.album_id),
      downloads: downloads.map((r) => r.episode_id),
      played: progress.filter((r) => r.completed).map((r) => r.episode_id),
      progress: Object.fromEntries(progress.filter((r) => !r.completed && r.position_sec > 0).map((r) => [r.episode_id, r.position_sec])),
      queue: queue.map((r) => r.episode_id),
      history: history.map((r) => r.episode_id),
    });
  } catch (e) { next(e); }
});

router.put('/state', async (req, res, next) => {
  try {
    const uid = req.user.id;
    const b = req.body || {};
    const follows = ids(b.follows, LIMITS.follows);
    const notify = ids(b.notify, LIMITS.follows);
    const played = ids(b.played, LIMITS.played);
    const progressEntries = b.progress && typeof b.progress === 'object'
      ? Object.entries(b.progress).filter(([k, v]) => typeof k === 'string' && k.length <= 120 && Number.isFinite(v) && v >= 0).slice(0, LIMITS.progress)
      : [];
    const progIds = progressEntries.map(([k]) => k).filter((k) => !played.includes(k));
    const progPos = progressEntries.filter(([k]) => !played.includes(k)).map(([, v]) => v);
    const current = typeof b.current === 'string' ? b.current.slice(0, 120) : null;

    await db.tx(async (c) => {
      // ordered insert helper: keeps array order via descending timestamps
      const ordered = (table, col, list, ts = 'created_at', parent = 'episodes') => c.query(
        `INSERT INTO ${table} (user_id, ${col}, ${ts})
         SELECT $1, x.id, now() - (x.ord * interval '1 millisecond') FROM unnest($2::text[]) WITH ORDINALITY AS x(id, ord)
         JOIN ${parent} p ON p.id = x.id`, [uid, list]);

      await c.query(`INSERT INTO user_settings (user_id, settings, interests, recent_searches, current_item, updated_at)
        VALUES ($1, $2, $3, $4, (SELECT id FROM episodes WHERE id = $5), now())
        ON CONFLICT (user_id) DO UPDATE SET settings = EXCLUDED.settings, interests = EXCLUDED.interests,
          recent_searches = EXCLUDED.recent_searches, current_item = EXCLUDED.current_item, updated_at = now()`,
        [uid, cleanSettings(b.settings), ids(b.interests, LIMITS.interests), ids(b.recentSearches, LIMITS.recentSearches).map((s) => s.slice(0, 100)), current]);

      for (const t of ['follows', 'saved_episodes', 'saved_albums', 'downloads', 'listening_progress', 'queue_items', 'play_history']) {
        await c.query(`DELETE FROM ${t} WHERE user_id = $1`, [uid]);
      }
      await c.query(`INSERT INTO follows (user_id, show_id, notify, created_at)
        SELECT $1, x.id, x.id = ANY($3::text[]), now() - (x.ord * interval '1 millisecond')
        FROM unnest($2::text[]) WITH ORDINALITY AS x(id, ord) JOIN shows s ON s.id = x.id`, [uid, follows, notify]);
      await ordered('saved_episodes', 'episode_id', ids(b.saved, LIMITS.saved));
      await ordered('saved_albums', 'album_id', ids(b.savedAlbums, LIMITS.savedAlbums), 'created_at', 'albums');
      await ordered('downloads', 'episode_id', ids(b.downloads, LIMITS.downloads));
      await ordered('play_history', 'episode_id', ids(b.history, LIMITS.history), 'played_at');
      await c.query(`INSERT INTO queue_items (user_id, episode_id, position)
        SELECT $1, x.id, x.ord FROM unnest($2::text[]) WITH ORDINALITY AS x(id, ord) JOIN episodes e ON e.id = x.id`, [uid, ids(b.queue, LIMITS.queue)]);
      await c.query(`INSERT INTO listening_progress (user_id, episode_id, position_sec, completed)
        SELECT $1, x.id, x.pos, false FROM unnest($2::text[], $3::real[]) AS x(id, pos) JOIN episodes e ON e.id = x.id`, [uid, progIds, progPos]);
      await c.query(`INSERT INTO listening_progress (user_id, episode_id, position_sec, completed, updated_at)
        SELECT $1, x.id, 0, true, now() - (x.ord * interval '1 millisecond') FROM unnest($2::text[]) WITH ORDINALITY AS x(id, ord) JOIN episodes e ON e.id = x.id
        ON CONFLICT (user_id, episode_id) DO UPDATE SET completed = true, position_sec = 0`, [uid, played]);
    });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// Display name change (the only profile field listeners can edit).
router.patch('/profile', async (req, res, next) => {
  try {
    const name = typeof req.body.name === 'string' ? req.body.name.trim().slice(0, 60) : '';
    if (!name) return res.status(400).json({ error: 'Name cannot be empty.' });
    await db.query('UPDATE users SET display_name = $2 WHERE id = $1', [req.user.id, name]);
    res.json({ ok: true, name });
  } catch (e) { next(e); }
});

module.exports = router;
