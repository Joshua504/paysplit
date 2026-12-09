-- 0003_auth.sql
-- Phase 2 auth support: OTP attempt limiting and fast lookup of active tokens.

ALTER TABLE auth_tokens
	ADD COLUMN attempts integer NOT NULL DEFAULT 0;

CREATE INDEX auth_tokens_active_idx
	ON auth_tokens (user_id, purpose, created_at DESC)
	WHERE used_at IS NULL;
