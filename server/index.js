require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const session = require('express-session');
const PgSession = require('connect-pg-simple')(session);
const db = require('./db');

const isProd = process.env.NODE_ENV === 'production';
if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
  console.error('SESSION_SECRET must be set to a random string of at least 32 characters.');
  process.exit(1);
}

const ROOT = path.join(__dirname, '..');
const app = express();
app.disable('x-powered-by');
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY);

app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: true,
    directives: { 'script-src': ["'self'"], 'style-src': ["'self'", "'unsafe-inline'"], 'img-src': ["'self'", 'data:'], 'media-src': ["'self'", 'blob:', 'https:'] },
  },
  crossOriginEmbedderPolicy: false,
}));
app.use(express.json({ limit: '256kb' }));

app.use(session({
  store: new PgSession({ pool: db.pool, tableName: 'session', pruneSessionInterval: 15 * 60 }),
  name: process.env.SESSION_COOKIE || 'zest.sid',
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  rolling: false,
  cookie: { httpOnly: true, sameSite: 'lax', secure: isProd, maxAge: 12 * 3600 * 1000 },
}));

// Load the logged-in user on every request; sign out deactivated accounts immediately.
app.use(async (req, res, next) => {
  if (!req.session?.userId) return next();
  try {
    const { rows } = await db.query('SELECT * FROM users WHERE id = $1', [req.session.userId]);
    if (rows[0]?.active) req.user = rows[0];
    else return req.session.destroy(() => next());
    next();
  } catch (e) { next(e); }
});

// CSRF guard: state-changing API calls must carry a custom header, which other sites
// can't add to a cross-site request without a CORS preflight (and no CORS is enabled).
app.use('/api', (req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.get('X-Zest') !== '1') return res.status(403).json({ error: 'Missing request header.' });
  next();
});

const requireUser = (req, res, next) => (req.user ? next() : res.status(401).json({ error: 'Not logged in.' }));

app.use('/api/auth/signup', require('./routes/signup'));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/me', requireUser, require('./routes/state'));
app.use('/api', require('./routes/catalog'));
app.get('/healthz', async (req, res) => {
  try { await db.query('SELECT 1'); res.json({ ok: true }); } catch { res.status(503).json({ ok: false }); }
});
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));

// ---------- front end ----------
// Only these folders are public; server code, tools, private/ and js/users.js are never served.
app.get('/js/users.js', (req, res) => res.status(404).end());
app.get('/js/data.js', (req, res) => res.status(404).end());
app.use('/css', express.static(path.join(ROOT, 'css'), { maxAge: isProd ? '1h' : 0 }));
app.use('/js', express.static(path.join(ROOT, 'js'), { maxAge: isProd ? '1h' : 0 }));

// index.html switched to server mode: catalogue and login come from the API.
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')
  .replace('<script src="js/data.js"></script>', '<script src="/api/catalog.js"></script>')
  .replace(/\s*<script src="js\/users\.js"><\/script>/, '')
  .replace('<script src="js/auth.js"></script>', '<script src="js/api.js"></script>\n  <script src="js/server-auth.js"></script>')
  .replace('<script src="js/store.js"></script>', '<script src="js/store.js"></script>\n  <script src="js/sync.js"></script>')
  .replace(/href="css\//g, 'href="/css/').replace(/src="js\//g, 'src="/js/');
app.get(['/', '/index.html'], (req, res) => res.set('Cache-Control', 'no-store').type('html').send(html));

app.use((req, res) => res.status(404).type('text').send('Not found'));
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  console.error(err);
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
});

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  app.listen(port, () => console.log(`Zest listening on http://localhost:${port}`));
}
module.exports = app;
