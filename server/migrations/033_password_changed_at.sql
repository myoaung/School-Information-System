-- Migration 033: Add password_changed_at for JWT revocation
-- When a user changes their password, we record the timestamp.
-- Auth middleware checks: if password_changed_at > token.iat, reject the token.

-- Supabase (PostgreSQL)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'users' AND column_name = 'password_changed_at'
  ) THEN
    ALTER TABLE users ADD COLUMN password_changed_at TIMESTAMPTZ DEFAULT NOW();
    -- Default existing rows to created_at so old accounts aren't treated as "just changed"
    UPDATE users SET password_changed_at = created_at WHERE password_changed_at IS NULL;
  END IF;
END $$;
