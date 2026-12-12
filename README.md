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
