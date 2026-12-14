// Loads the demo catalogue (js/data.js) into Postgres and imports the invite-only
// accounts from js/users.js. Safe to run repeatedly: catalogue rows are upserted,
// existing users are left untouched.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { pool, tx } = require('./db');

const ROOT = path.join(__dirname, '..');
function loadBrowserScript(file) {
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), sandbox, { filename: file });
  return sandbox.window;
}

async function seed() {
  const { ZEST_DATA } = loadBrowserScript('js/data.js');
  const { CATEGORIES, SHOWS, EPISODES, ALBUMS } = ZEST_DATA;

  await tx(async (c) => {
    for (const [i, cat] of CATEGORIES.entries()) {
      await c.query(`INSERT INTO categories (id, name, color, sort) VALUES ($1,$2,$3,$4)
        ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, color=EXCLUDED.color, sort=EXCLUDED.sort`, [cat.id, cat.name, cat.color, i]);
    }
    for (const [i, s] of SHOWS.entries()) {
      await c.query(`INSERT INTO shows (id, title, host, category_id, color_a, color_b, frequency, description, rating, ratings_count, sort)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
        ON CONFLICT (id) DO UPDATE SET title=EXCLUDED.title, host=EXCLUDED.host, category_id=EXCLUDED.category_id, color_a=EXCLUDED.color_a,
          color_b=EXCLUDED.color_b, frequency=EXCLUDED.frequency, description=EXCLUDED.description, rating=EXCLUDED.rating,
          ratings_count=EXCLUDED.ratings_count, sort=EXCLUDED.sort`,
        [s.id, s.title, s.host, s.cat, s.colors[0], s.colors[1], s.freq, s.description, s.rating, s.ratings, i]);
    }
    for (const [i, a] of ALBUMS.entries()) {
      await c.query(`INSERT INTO albums (id, title, artist, release_type, category_id, color_a, color_b, release_date, label, description, plays, sort)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
        ON CONFLICT (id) DO UPDATE SET title=EXCLUDED.title, artist=EXCLUDED.artist, release_type=EXCLUDED.release_type,
          category_id=EXCLUDED.category_id, color_a=EXCLUDED.color_a, color_b=EXCLUDED.color_b, release_date=EXCLUDED.release_date,
          label=EXCLUDED.label, description=EXCLUDED.description, plays=EXCLUDED.plays, sort=EXCLUDED.sort`,
        [a.id, a.title, a.artist, a.type, a.cat, a.colors[0], a.colors[1], a.date.slice(0, 10), a.label, a.description, a.plays, i]);
    }
    for (const e of Object.values(EPISODES)) {
      await c.query(`INSERT INTO episodes (id, show_id, album_id, number, title, description, duration_sec, published_at, explicit)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
        ON CONFLICT (id) DO UPDATE SET number=EXCLUDED.number, title=EXCLUDED.title, description=EXCLUDED.description,
          duration_sec=EXCLUDED.duration_sec, published_at=EXCLUDED.published_at, explicit=EXCLUDED.explicit`,
        [e.id, e.albumId ? null : e.showId, e.albumId || null, e.number, e.title, e.description, e.duration, e.date, e.explicit]);
    }
  });
  console.log(`catalogue: ${CATEGORIES.length} categories, ${SHOWS.length} shows, ${ALBUMS.length} albums, ${Object.keys(EPISODES).length} episodes/tracks`);

  // Import the invite-only accounts (PBKDF2 hashes) so the existing CSV passwords keep working.
  const usersFile = path.join(ROOT, 'js', 'users.js');
  if (fs.existsSync(usersFile)) {
    const { ZEST_USERS } = loadBrowserScript('js/users.js');
    let added = 0;
    for (const [username, u] of Object.entries(ZEST_USERS.users)) {
      const r = await pool.query(`INSERT INTO users (username, display_name, legacy_salt, legacy_hash, legacy_iter, active)
        VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING`, [username, u.name, u.salt, u.hash, ZEST_USERS.iterations, u.active]);
      added += r.rowCount;
    }
    console.log(`accounts: imported ${added} new (${Object.keys(ZEST_USERS.users).length} in js/users.js)`);
  }
}

if (require.main === module) {
  seed().then(() => pool.end()).catch((e) => { console.error(e); process.exit(1); });
}
module.exports = seed;
