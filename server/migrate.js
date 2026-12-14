// Applies server/migrations/*.sql in order, once each.
const fs = require('fs');
const path = require('path');
const { pool, tx } = require('./db');

async function migrate() {
  await pool.query('CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())');
  const done = new Set((await pool.query('SELECT name FROM schema_migrations')).rows.map(r => r.name));
  const dir = path.join(__dirname, 'migrations');
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort();
  for (const f of files) {
    if (done.has(f)) continue;
    const sql = fs.readFileSync(path.join(dir, f), 'utf8');
    await tx(async (c) => {
      await c.query(sql);
      await c.query('INSERT INTO schema_migrations (name) VALUES ($1)', [f]);
    });
    console.log('applied', f);
  }
}

if (require.main === module) {
  migrate().then(() => { console.log('migrations up to date'); return pool.end(); })
    .catch((e) => { console.error(e); process.exit(1); });
}
module.exports = migrate;
