# Zest — a podcast-only listening app (light lemon theme)

A complete, clickable podcast app built with plain HTML, CSS and JavaScript. There's no build step and no dependencies.
Open `index.html` in a browser, or serve the folder (`npx serve .` / `python3 -m http.server`).

All shows, hosts, artwork and episodes are fictional demo data generated in `js/data.js`.

## Pages and flows

| Flow | Route |
|---|---|
| Welcome / landing | `#/welcome` |
| Invite-only notice (public sign-up is closed) | `#/signup` |
| Log in / forgot password (contact admin) | `#/login`, `#/reset` |
| Onboarding: pick 3+ topics → follow shows | `#/onboarding/1`, `#/onboarding/2` |
| Home: greeting, filter chips, quick tiles, continue listening, new episodes, "because you like", top podcasts, short listens, recently played | `#/home` |
| Search: recent searches, browse-all categories, live results (top result, episodes, podcasts, tabs) | `#/search?q=` |
| Category page | `#/genre/:id` |
| Albums & Singles discovery: featured release, type chips (Albums, EPs, Singles, Compilations), new releases, fresh singles, top 10, by genre | `#/albums`, `#/albums?type=Single` |
| Album page: play, shuffle, save, download all, share, tracklist, release info, more like this | `#/album/:id` |
| Charts (top podcasts) / New releases | `#/charts`, `#/new` |
| Your Library: Podcasts (sortable), Your Episodes, Downloads, Played | `#/library?t=` |
| Your Episodes / Downloads collections | `#/collection/episodes`, `#/collection/downloads` |
| Podcast page: follow, notifications bell, share, more menu, Episodes/About tabs, sort, unplayed filter, rating | `#/show/:id` |
| Episode page: play, save, download, share, chapters (tap to seek), more from show | `#/episode/:id` |
| Queue: reorder, remove, clear, autoplay | `#/queue` |
| Now playing (full screen) | `#/now-playing` |
| What's New (new releases from followed shows) | `#/notifications` |
| Profile (edit name, stats) / Settings (playback, content, data, logout, reset) | `#/profile`, `#/settings` |

## Player
Play/pause, skip back and forward (the intervals can be changed in Settings), previous and next from the queue, seek, speed (0.5x–3x), sleep timer (minutes or end of episode), volume and mute.
Listening progress is saved for each episode, and the next episode in the queue plays automatically. Keyboard: `Space` plays or pauses, and `Shift+←/→` skips.

State (account, follows, saved items, downloads, progress, queue, settings) is kept in `localStorage`.

## Using real audio
The demo has no audio files, so `js/player.js` simulates playback with a clock. To play real audio:
1. Add an `audio: 'https://…mp3'` field to each episode (or load episodes from an RSS feed or a podcast API).
2. In `player.js`, create one `new Audio()`. In `play()`/`pause()`, call `audio.play()`/`audio.pause()`, read `audio.currentTime` in place of the clock, and use the `ended` event for `finish()`.

## Files
- `index.html`: entry point
- `css/styles.css`: theme and layout (desktop sidebar layout, plus a mobile layout with a bottom tab bar and mini player)
- `js/data.js`: catalogue · `js/store.js`: persisted state · `js/player.js`: playback engine
- `js/ui.js`: icons, cover art, shared components · `js/views.js`: every page · `js/app.js`: shell, router, events

## Access control (invite-only)
- Only the accounts in `js/users.js` can sign in. That file holds **salted PBKDF2-SHA256 hashes only**: no passwords.
- Generate or reset accounts with `python3 tools/gen_users.py 50`. This writes `js/users.js` (commit it) and `private/zest-users.csv` (usernames + passwords). The CSV is git-ignored, so **never commit or share it publicly**.
- To revoke one person, set `"active": false` for them in `js/users.js` and push. Their session ends at the next page load or within a minute.
- Login protections: generic error messages, 5 wrong attempts → 5-minute lock (doubling each time), sessions expire after 12 h (30 days with "Keep me signed in"), and a forged or stale session is rejected.
- Every account keeps its own library, progress and settings.
- **Limits:** this is a static site, so the check runs in the browser. It stops anyone without a password from using the app, but the code and the demo catalogue themselves are still readable in the public repo. For content that must stay secret, put the site behind a real backend (e.g. Supabase/Firebase auth) or an access proxy such as Cloudflare Access.
- Sign-in needs HTTPS (GitHub Pages, githack) or `http://localhost`. It won't work when `index.html` is opened directly as a file.

---

# Server mode (Node.js + PostgreSQL)

The same front end runs against a real backend: real login sessions, accounts and listening data in Postgres, and the catalogue is only sent to logged-in users.

```
server/
  index.js            Express app: security headers, sessions, CSRF guard, serves the app
  routes/auth.js      password login, login codes, lockout, logout, /me
  routes/state.js     each listener's library & settings (GET/PUT /api/me/state, PATCH /api/me/profile)
  routes/catalog.js   catalogue from the database (/api/catalog.js; full only when logged in)
  migrations/*.sql    schema (users, sessions, login codes, audit log, catalogue, library tables)
  seed.js             loads the catalogue + imports the accounts from js/users.js
  cli.js              account admin
  test/api.test.js    integration tests (need a database)
```

## Run it locally
With Docker:
```
cp .env.example .env        # set SESSION_SECRET (see the comment in the file)
docker compose up --build   # http://localhost:3000
```
Without Docker (Postgres 14+ installed):
```
npm install
cp .env.example .env        # set DATABASE_URL and SESSION_SECRET
npm run setup               # create tables, load catalogue, import accounts
npm start                   # http://localhost:3000
npm test                    # 20 API tests against the database in DATABASE_URL
```

## Deploy (public URL)
**Render:** push this repo, then in Render choose *New → Blueprint* and pick the repo. `render.yaml` creates the web service and a Postgres database, generates `SESSION_SECRET`, and runs migrations and the seed on every start.
Any host that runs Node and offers Postgres works the same way (Railway, Fly.io, a VPS). Set `DATABASE_URL`, `SESSION_SECRET`, `NODE_ENV=production`, `TRUST_PROXY=1`, and `DATABASE_SSL=true` if the provider needs it.

## Accounts
The 50 accounts from `js/users.js` are imported, so **the passwords in `private/zest-users.csv` keep working**. Each one is upgraded to bcrypt the first time that person logs in.
```
npm run users -- list
npm run users -- add jane "Jane Doe" jane@example.com     # prints a password
npm run users -- generate 20                              # writes private/new-users-*.csv
npm run users -- reset-password zest.user07               # prints a new password, signs them out
npm run users -- set-email zest.user07 them@example.com   # needed for login codes
npm run users -- disable zest.user07                      # blocks and signs out immediately
npm run users -- enable | unlock | make-admin <username>
npm run users -- log [username]                           # recent sign-in activity
```

## Security
- bcrypt password hashes (legacy PBKDF2 hashes are upgraded on login); a wrong username takes as long as a wrong password.
- Sessions stored in Postgres; the cookie is `HttpOnly`, `SameSite=Lax` and `Secure` in production. The session id is regenerated at login.
- 5 failed attempts lock the account (5 min, doubling). Auth routes are also rate-limited per IP.
- Login codes: 6 digits, stored only as an HMAC, valid for 10 minutes, 5 tries, single use, at most one every 45 seconds. They need `SMTP_URL`. Without it, codes are printed to the server log in development and switched off in production.
- CSRF: every change must send the `X-Zest: 1` header, which other sites can't add.
- Disabled accounts are signed out on their next request. Every sign-in event goes to `audit_log`.
- Logged-out visitors get only a small teaser catalogue. `server/`, `private/`, `.env` and `js/users.js` are never served.

## Sign-up
Sign-up has 4 steps: email → create a password → about you (name, date of birth, gender) → terms. It ends with the person logged in and on the topic picker.
- `SIGNUP_MODE=open` (default): anyone can create an account.
- `SIGNUP_MODE=invite`: an invite code is needed. Create one with `npm run users -- invite 25 30 "launch"` (25 uses, valid 30 days). List them with `npm run users -- invites`.
- `SIGNUP_MODE=closed`: no new accounts; the page shows the invite-only notice.

Rules checked on the server: valid and unused email, a password of 10+ characters with a letter and a number or symbol, a name, a real date of birth (13+), a gender, and accepted terms.
Usernames are made from the email (`jane.doe@…` → `jane.doe`, with digits added if taken). People log in with the email or the username.
Sign-up is rate-limited per IP (30 an hour by default, `SIGNUP_RATE_LIMIT`).
