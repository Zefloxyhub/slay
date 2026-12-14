-- Self-service sign-up

ALTER TABLE users
  ADD COLUMN birth_date         DATE,
  ADD COLUMN gender             TEXT,
  ADD COLUMN marketing_opt_out  BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN share_data         BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN terms_accepted_at  TIMESTAMPTZ,
  ADD COLUMN email_verified_at  TIMESTAMPTZ,
  ADD COLUMN signup_source      TEXT NOT NULL DEFAULT 'admin' CHECK (signup_source IN ('admin', 'import', 'signup', 'invite'));

UPDATE users SET signup_source = 'import' WHERE legacy_hash IS NOT NULL OR password_hash IS NULL;

-- Invite codes for SIGNUP_MODE=invite (only a hash of the code is stored)
CREATE TABLE invite_codes (
  id          BIGSERIAL PRIMARY KEY,
  code_hash   TEXT NOT NULL UNIQUE,
  label       TEXT,
  uses_left   INTEGER NOT NULL CHECK (uses_left >= 0),
  expires_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE invite_redemptions (
  invite_id   BIGINT NOT NULL REFERENCES invite_codes(id) ON DELETE CASCADE,
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (invite_id, user_id)
);
