-- 0004_wallet_accent.sql
-- Wallet cards use a selected accent colour in the Web App design.

ALTER TABLE wallets
	ADD COLUMN accent_color text NOT NULL DEFAULT 'green'
	CHECK (accent_color IN ('green', 'orange', 'purple', 'blue', 'gold', 'red'));
