-- dialect: postgres
-- Security fix: Add must_change_password flag for CSV-imported accounts

-- Add column (default 0 — no forced change)
ALTER TABLE users ADD COLUMN IF NOT EXISTS must_change_password INTEGER DEFAULT 0;
