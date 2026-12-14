// Builds window.ZEST_DATA from the database, in the shape the front end expects.
// Logged-out visitors only get a small teaser (for the welcome page); the full
// catalogue is sent only with a valid session.
const express = require('express');
const db = require('../db');
const mail = require('../mail');

const router = express.Router();

async function buildCatalog(full) {
  const cats = (await db.query('SELECT id, name, color FROM categories ORDER BY sort')).rows;
  const shows = (await db.query(`SELECT * FROM shows ORDER BY sort ${full ? '' : 'LIMIT 9'}`)).rows;
  const EPISODES = {};
  const SHOWS = shows.map((s) => ({
    id: s.id, title: s.title, host: s.host, cat: s.category_id, colors: [s.color_a, s.color_b], freq: s.frequency,
    description: s.description, rating: Number(s.rating).toFixed(1), ratings: s.ratings_count, episodes: [],
  }));
  if (!full) return { CATEGORIES: cats, SHOWS, EPISODES, ALBUMS: [], RELEASE_TYPES: ['Album', 'EP', 'Single', 'Compilation'] };

  const albums = (await db.query('SELECT * FROM albums ORDER BY sort')).rows;
  const eps = (await db.query('SELECT * FROM episodes ORDER BY show_id, published_at DESC, album_id, number')).rows;
  const byShow = Object.fromEntries(SHOWS.map((s) => [s.id, s]));
  const ALBUMS = albums.map((a) => ({
    id: a.id, title: a.title, host: a.artist, artist: a.artist, type: a.release_type, cat: a.category_id,
    colors: [a.color_a, a.color_b], kind: 'album', date: new Date(a.release_date).toISOString(),
    year: String(new Date(a.release_date).getUTCFullYear()), label: a.label, tracks: [], description: a.description, plays: a.plays,
  }));
  const byAlbum = Object.fromEntries(ALBUMS.map((a) => [a.id, a]));
  for (const e of eps) {
    EPISODES[e.id] = {
      id: e.id, showId: e.show_id || e.album_id, number: e.number, title: e.title, description: e.description,
      duration: e.duration_sec, date: new Date(e.published_at).toISOString(), explicit: e.explicit,
      ...(e.album_id ? { albumId: e.album_id, kind: 'track' } : {}), ...(e.audio_url ? { audio: e.audio_url } : {}),
    };
    if (e.show_id && byShow[e.show_id]) byShow[e.show_id].episodes.push(e.id);
    if (e.album_id && byAlbum[e.album_id]) byAlbum[e.album_id].tracks.push(e.id);
  }
  return { CATEGORIES: cats, SHOWS, EPISODES, ALBUMS, RELEASE_TYPES: ['Album', 'EP', 'Single', 'Compilation'] };
}

// Loaded with a plain <script> tag before the app, like the static data.js was.
router.get('/catalog.js', async (req, res, next) => {
  try {
    const data = await buildCatalog(!!req.user);
    const { signupMode } = require('./auth').helpers;
    const server = { codes: mail.codesEnabled, loggedIn: !!req.user, signup: signupMode() };
    // JSON inside <script>: escape "<" so no text can close the tag.
    const js = (v) => JSON.stringify(v).replace(/</g, '\\u003c');
    res.set('Cache-Control', 'no-store').type('application/javascript')
      .send(`window.ZEST_DATA = ${js(data)};\nwindow.ZEST_SERVER = ${js(server)};\n`);
  } catch (e) { next(e); }
});

router.get('/catalog', async (req, res, next) => {
  try {
    if (!req.user) return res.status(401).json({ error: 'Not logged in.' });
    res.set('Cache-Control', 'no-store').json(await buildCatalog(true));
  } catch (e) { next(e); }
});

module.exports = router;
