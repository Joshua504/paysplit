-- 0002_dojah.sql
-- KYC now uses Dojah. Keep didit in the allowed set for historical rows, but
-- default new verifications to the active provider and allow Dojah webhooks.

ALTER TABLE kyc_verifications
	ALTER COLUMN provider SET DEFAULT 'dojah';

ALTER TABLE webhook_events
	DROP CONSTRAINT IF EXISTS webhook_events_provider_check;

ALTER TABLE webhook_events
	ADD CONSTRAINT webhook_events_provider_check
	CHECK (provider IN ('monnify', 'dojah', 'didit'));
