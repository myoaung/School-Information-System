-- Migration 033: Add password_changed_at for JWT revocation
-- When a user changes their password, we record the timestamp.
-- Auth middleware checks: if password_changed_at > token.iat, reject the token.

-- Supabase (PostgreSQL)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'password_changed_at'
  ) THEN
    -- Add column WITHOUT a default first: a DEFAULT would stamp every existing
    -- row with NOW() (PostgreSQL fast default), making the backfill's
    -- `WHERE password_changed_at IS NULL` match nothing.
    ALTER TABLE users ADD COLUMN password_changed_at TIMESTAMPTZ;
    -- Backfill existing rows from created_at — never from the current time,
    -- which would revoke every pre-existing session. Rows with NULL created_at
    -- stay NULL so their sessions are not revoked (matches server/db.js).
    UPDATE users SET password_changed_at = created_at
     WHERE password_changed_at IS NULL AND created_at IS NOT NULL;
    -- Apply the default only after backfill, so future inserts get NOW().
    ALTER TABLE users ALTER COLUMN password_changed_at SET DEFAULT NOW();
  END IF;
END $$;
