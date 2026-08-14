-- dialect: postgres
-- Security fix: Add token expiry for email verification tokens
-- Tokens now expire after 24 hours

-- Add token_expires_at column (nullable — NULL means no token pending)
ALTER TABLE users ADD COLUMN IF NOT EXISTS token_expires_at TIMESTAMPTZ;

-- Expire any existing unexpired tokens (old tokens have no expiry set)
UPDATE users SET token_expires_at = NOW() - INTERVAL '1 day'
WHERE email_verification_token IS NOT NULL AND token_expires_at IS NULL;
