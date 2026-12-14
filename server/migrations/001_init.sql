-- Zest schema v1

-- ---------- accounts ----------
CREATE TABLE users (
  id               BIGSERIAL PRIMARY KEY,
  username         TEXT NOT NULL,
  email            TEXT,
  display_name     TEXT NOT NULL,
  password_hash    TEXT,                       -- bcrypt
  legacy_salt      TEXT,                       -- PBKDF2 hashes imported from the static site;
  legacy_hash      TEXT,                       -- upgraded to bcrypt on first successful login
  legacy_iter      INTEGER,
  role             TEXT NOT NULL DEFAULT 'listener' CHECK (role IN ('listener', 'admin')),
  active           BOOLEAN NOT NULL DEFAULT TRUE,
  failed_attempts  INTEGER NOT NULL DEFAULT 0,
  lock_strikes     INTEGER NOT NULL DEFAULT 0,
  locked_until     TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_login_at    TIMESTAMPTZ,
  CONSTRAINT users_has_password CHECK (password_hash IS NOT NULL OR legacy_hash IS NOT NULL)
);
CREATE UNIQUE INDEX users_username_key ON users (lower(username));
CREATE UNIQUE INDEX users_email_key ON users (lower(email)) WHERE email IS NOT NULL;

-- one-time login codes (only a keyed hash of the code is stored)
CREATE TABLE login_codes (
  id          BIGSERIAL PRIMARY KEY,
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash   TEXT NOT NULL,
  attempts    INTEGER NOT NULL DEFAULT 0,
  expires_at  TIMESTAMPTZ NOT NULL,
  used_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX login_codes_user_idx ON login_codes (user_id, created_at DESC);

-- sessions (format used by connect-pg-simple)
CREATE TABLE "session" (
  sid    VARCHAR NOT NULL PRIMARY KEY,
  sess   JSON NOT NULL,
  expire TIMESTAMP(6) NOT NULL
);
CREATE INDEX session_expire_idx ON "session" (expire);

CREATE TABLE audit_log (
  id          BIGSERIAL PRIMARY KEY,
  user_id     BIGINT REFERENCES users(id) ON DELETE SET NULL,
  event       TEXT NOT NULL,          -- login_ok, login_fail, locked, code_sent, code_ok, code_fail, logout
  detail      TEXT,
  ip          TEXT,
  user_agent  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX audit_log_user_idx ON audit_log (user_id, created_at DESC);

-- ---------- catalogue ----------
CREATE TABLE categories (
  id     TEXT PRIMARY KEY,
  name   TEXT NOT NULL,
  color  TEXT NOT NULL,
  sort   INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE shows (
  id             TEXT PRIMARY KEY,
  title          TEXT NOT NULL,
  host           TEXT NOT NULL,
  category_id    TEXT NOT NULL REFERENCES categories(id),
  color_a        TEXT NOT NULL,
  color_b        TEXT NOT NULL,
  frequency      TEXT NOT NULL,
  description    TEXT NOT NULL,
  rating         NUMERIC(2,1) NOT NULL DEFAULT 0,
  ratings_count  INTEGER NOT NULL DEFAULT 0,
  sort           INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE albums (
  id            TEXT PRIMARY KEY,
  title         TEXT NOT NULL,
  artist        TEXT NOT NULL,
  release_type  TEXT NOT NULL CHECK (release_type IN ('Album', 'EP', 'Single', 'Compilation')),
  category_id   TEXT NOT NULL REFERENCES categories(id),
  color_a       TEXT NOT NULL,
  color_b       TEXT NOT NULL,
  release_date  DATE NOT NULL,
  label         TEXT NOT NULL,
  description   TEXT NOT NULL,
  plays         INTEGER NOT NULL DEFAULT 0,
  sort          INTEGER NOT NULL DEFAULT 0
);

-- podcast episodes and album tracks
CREATE TABLE episodes (
  id            TEXT PRIMARY KEY,
  show_id       TEXT REFERENCES shows(id) ON DELETE CASCADE,
  album_id      TEXT REFERENCES albums(id) ON DELETE CASCADE,
  number        INTEGER NOT NULL,
  title         TEXT NOT NULL,
  description   TEXT NOT NULL,
  duration_sec  INTEGER NOT NULL CHECK (duration_sec > 0),
  published_at  TIMESTAMPTZ NOT NULL,
  explicit      BOOLEAN NOT NULL DEFAULT FALSE,
  audio_url     TEXT,
  CONSTRAINT episode_has_one_parent CHECK ((show_id IS NULL) <> (album_id IS NULL))
);
CREATE INDEX episodes_show_idx ON episodes (show_id, published_at DESC);
CREATE INDEX episodes_album_idx ON episodes (album_id, number);

-- ---------- per-listener data ----------
CREATE TABLE user_settings (
  user_id          BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  settings         JSONB NOT NULL DEFAULT '{}',
  interests        TEXT[] NOT NULL DEFAULT '{}',
  recent_searches  TEXT[] NOT NULL DEFAULT '{}',
  current_item     TEXT REFERENCES episodes(id) ON DELETE SET NULL,
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE follows (
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  show_id     TEXT NOT NULL REFERENCES shows(id) ON DELETE CASCADE,
  notify      BOOLEAN NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, show_id)
);

CREATE TABLE saved_episodes (
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  episode_id  TEXT NOT NULL REFERENCES episodes(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, episode_id)
);

CREATE TABLE saved_albums (
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  album_id    TEXT NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, album_id)
);

CREATE TABLE downloads (
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  episode_id  TEXT NOT NULL REFERENCES episodes(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, episode_id)
);

CREATE TABLE listening_progress (
  user_id       BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  episode_id    TEXT NOT NULL REFERENCES episodes(id) ON DELETE CASCADE,
  position_sec  REAL NOT NULL DEFAULT 0,
  completed     BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, episode_id)
);

CREATE TABLE queue_items (
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  episode_id  TEXT NOT NULL REFERENCES episodes(id) ON DELETE CASCADE,
  position    INTEGER NOT NULL,
  PRIMARY KEY (user_id, episode_id)
);

CREATE TABLE play_history (
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  episode_id  TEXT NOT NULL REFERENCES episodes(id) ON DELETE CASCADE,
  played_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, episode_id)
);
