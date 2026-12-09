-- 0001_init.sql
-- PaySplit foundation schema.
-- Money is integer kobo (bigint). Times are timestamptz (UTC). IDs are UUIDs.
-- Tables use text + CHECK instead of PostgreSQL enums so values can evolve
-- without blocking migrations.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
	NEW.updated_at = now();
	RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION reject_append_only_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
	RAISE EXCEPTION '% is append-only', TG_TABLE_NAME;
END;
$$;

-- ---------------------------------------------------------------------------
-- People and sessions
-- ---------------------------------------------------------------------------

CREATE TABLE users (
	id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	first_name        text NOT NULL CHECK (btrim(first_name) <> '' AND length(first_name) <= 80),
	last_name         text NOT NULL CHECK (btrim(last_name) <> '' AND length(last_name) <= 80),
	email             text NOT NULL CHECK (position('@' IN email) > 1 AND length(email) <= 254),
	password_hash     text NOT NULL,
	email_verified_at timestamptz,
	country           text NOT NULL DEFAULT 'NG' CHECK (country ~ '^[A-Z]{2}$'),
	phone             text,
	kyc_status        text NOT NULL DEFAULT 'not_started' CHECK (kyc_status IN (
		'not_started', 'in_progress', 'pending_review', 'action_required',
		'approved', 'rejected', 'reverification_required'
	)),
	status            text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'closed')),
	created_at        timestamptz NOT NULL DEFAULT now(),
	updated_at        timestamptz NOT NULL DEFAULT now(),
	closed_at         timestamptz
);

CREATE UNIQUE INDEX users_email_lower_idx ON users (lower(email));
CREATE INDEX users_kyc_status_idx ON users (kyc_status);
CREATE TRIGGER users_set_updated_at BEFORE UPDATE ON users
	FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE admin_users (
	id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	name          text NOT NULL CHECK (btrim(name) <> '' AND length(name) <= 120),
	email         text NOT NULL CHECK (position('@' IN email) > 1 AND length(email) <= 254),
	password_hash text NOT NULL,
	status        text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
	last_login_at timestamptz,
	created_at    timestamptz NOT NULL DEFAULT now(),
	updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX admin_users_email_lower_idx ON admin_users (lower(email));
CREATE TRIGGER admin_users_set_updated_at BEFORE UPDATE ON admin_users
	FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE sessions (
	id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	token_hash   text NOT NULL UNIQUE,
	ip           inet,
	user_agent   text,
	created_at   timestamptz NOT NULL DEFAULT now(),
	last_seen_at timestamptz NOT NULL DEFAULT now(),
	expires_at   timestamptz NOT NULL
);

CREATE INDEX sessions_user_idx ON sessions (user_id);
CREATE INDEX sessions_expires_idx ON sessions (expires_at);

CREATE TABLE admin_sessions (
	id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	admin_id     uuid NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
	token_hash   text NOT NULL UNIQUE,
	ip           inet,
	user_agent   text,
	created_at   timestamptz NOT NULL DEFAULT now(),
	last_seen_at timestamptz NOT NULL DEFAULT now(),
	expires_at   timestamptz NOT NULL
);

CREATE INDEX admin_sessions_admin_idx ON admin_sessions (admin_id);
CREATE INDEX admin_sessions_expires_idx ON admin_sessions (expires_at);

CREATE TABLE auth_tokens (
	id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	user_id    uuid REFERENCES users(id) ON DELETE CASCADE,
	admin_id   uuid REFERENCES admin_users(id) ON DELETE CASCADE,
	purpose    text NOT NULL CHECK (purpose IN ('verify_email', 'reset_password')),
	token_hash text NOT NULL UNIQUE,
	created_at timestamptz NOT NULL DEFAULT now(),
	expires_at timestamptz NOT NULL,
	used_at    timestamptz,
	CHECK (num_nonnulls(user_id, admin_id) = 1)
);

CREATE INDEX auth_tokens_user_idx ON auth_tokens (user_id);
CREATE INDEX auth_tokens_admin_idx ON auth_tokens (admin_id);

-- ---------------------------------------------------------------------------
-- KYC
-- ---------------------------------------------------------------------------

CREATE TABLE kyc_verifications (
	id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	user_id           uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	provider          text NOT NULL DEFAULT 'didit' CHECK (provider IN ('didit', 'dojah')),
	provider_reference text,
	method            text NOT NULL CHECK (method IN ('bvn', 'nin', 'document')),
	status            text NOT NULL DEFAULT 'in_progress' CHECK (status IN (
		'not_started', 'in_progress', 'pending_review', 'action_required',
		'approved', 'rejected', 'reverification_required'
	)),
	identifier_masked text,
	identifier_hash   text,
	liveness_required boolean NOT NULL DEFAULT true,
	liveness_status   text NOT NULL DEFAULT 'not_started' CHECK (liveness_status IN (
		'not_started', 'pending', 'passed', 'failed'
	)),
	provider_url      text,
	provider_decision jsonb,
	failure_reason    text,
	submitted_at      timestamptz,
	decided_at        timestamptz,
	created_at        timestamptz NOT NULL DEFAULT now(),
	updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX kyc_verifications_user_idx ON kyc_verifications (user_id, created_at DESC);
CREATE UNIQUE INDEX kyc_verifications_provider_ref_idx
	ON kyc_verifications (provider, provider_reference)
	WHERE provider_reference IS NOT NULL;
CREATE TRIGGER kyc_verifications_set_updated_at BEFORE UPDATE ON kyc_verifications
	FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- Salary account, wallets, beneficiaries
-- ---------------------------------------------------------------------------

CREATE TABLE salary_accounts (
	id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	user_id           uuid NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
	provider          text NOT NULL DEFAULT 'monnify' CHECK (provider IN ('monnify')),
	account_reference text NOT NULL UNIQUE,
	account_number    text NOT NULL UNIQUE,
	bank_name         text NOT NULL,
	bank_code         text NOT NULL,
	account_name      text NOT NULL,
	status            text NOT NULL DEFAULT 'provisioning' CHECK (status IN (
		'provisioning', 'active', 'failed', 'suspended'
	)),
	salary_day        smallint CHECK (salary_day BETWEEN 1 AND 31),
	provider_payload  jsonb,
	created_at        timestamptz NOT NULL DEFAULT now(),
	updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER salary_accounts_set_updated_at BEFORE UPDATE ON salary_accounts
	FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE wallets (
	id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	name          text NOT NULL CHECK (btrim(name) <> '' AND length(name) <= 80),
	category      text NOT NULL CHECK (category IN (
		'savings', 'emergency', 'rent', 'bills', 'education', 'travel', 'investment', 'other'
	)),
	target_amount bigint CHECK (target_amount IS NULL OR target_amount > 0),
	description   text CHECK (description IS NULL OR length(description) <= 500),
	created_at    timestamptz NOT NULL DEFAULT now(),
	updated_at    timestamptz NOT NULL DEFAULT now(),
	deleted_at    timestamptz
);

CREATE UNIQUE INDEX wallets_user_name_idx
	ON wallets (user_id, lower(name)) WHERE deleted_at IS NULL;
CREATE INDEX wallets_user_idx ON wallets (user_id) WHERE deleted_at IS NULL;
CREATE TRIGGER wallets_set_updated_at BEFORE UPDATE ON wallets
	FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE beneficiaries (
	id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	user_id        uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	name           text NOT NULL CHECK (btrim(name) <> '' AND length(name) <= 120),
	category       text NOT NULL CHECK (category IN (
		'family', 'personal', 'rent', 'utilities', 'education', 'bills', 'other'
	)),
	bank_code      text NOT NULL,
	bank_name      text NOT NULL,
	account_number text NOT NULL CHECK (account_number ~ '^[0-9]{10}$'),
	account_name   text NOT NULL,
	narration      text CHECK (narration IS NULL OR length(narration) <= 200),
	created_at     timestamptz NOT NULL DEFAULT now(),
	updated_at     timestamptz NOT NULL DEFAULT now(),
	deleted_at     timestamptz
);

CREATE INDEX beneficiaries_user_idx ON beneficiaries (user_id) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX beneficiaries_user_account_idx
	ON beneficiaries (user_id, bank_code, account_number) WHERE deleted_at IS NULL;
CREATE TRIGGER beneficiaries_set_updated_at BEFORE UPDATE ON beneficiaries
	FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- Split rules
-- ---------------------------------------------------------------------------

CREATE TABLE split_rules (
	id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	user_id          uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	name             text NOT NULL CHECK (btrim(name) <> '' AND length(name) <= 80),
	destination_type text NOT NULL CHECK (destination_type IN ('wallet', 'beneficiary')),
	wallet_id        uuid REFERENCES wallets(id) ON DELETE RESTRICT,
	beneficiary_id   uuid REFERENCES beneficiaries(id) ON DELETE RESTRICT,
	method           text NOT NULL CHECK (method IN ('fixed', 'percentage')),
	value            bigint NOT NULL,
	priority         smallint NOT NULL CHECK (priority BETWEEN 1 AND 10),
	status           text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'paused')),
	activated_at     timestamptz,
	created_at       timestamptz NOT NULL DEFAULT now(),
	updated_at       timestamptz NOT NULL DEFAULT now(),
	deleted_at       timestamptz,
	CHECK (
		(destination_type = 'wallet' AND wallet_id IS NOT NULL AND beneficiary_id IS NULL) OR
		(destination_type = 'beneficiary' AND beneficiary_id IS NOT NULL AND wallet_id IS NULL)
	),
	-- fixed values are kobo; percentages are basis points of the original salary
	CHECK (
		(method = 'fixed' AND value > 0) OR
		(method = 'percentage' AND value BETWEEN 1 AND 10000)
	)
);

CREATE UNIQUE INDEX split_rules_wallet_destination_idx
	ON split_rules (user_id, wallet_id)
	WHERE deleted_at IS NULL AND wallet_id IS NOT NULL;
CREATE UNIQUE INDEX split_rules_beneficiary_destination_idx
	ON split_rules (user_id, beneficiary_id)
	WHERE deleted_at IS NULL AND beneficiary_id IS NOT NULL;
CREATE INDEX split_rules_active_idx
	ON split_rules (user_id, priority, created_at)
	WHERE status = 'active' AND deleted_at IS NULL;
CREATE TRIGGER split_rules_set_updated_at BEFORE UPDATE ON split_rules
	FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- Salary payments, runs, transfers
-- ---------------------------------------------------------------------------

CREATE TABLE salary_payments (
	id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	user_id            uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
	provider           text NOT NULL DEFAULT 'monnify' CHECK (provider IN ('monnify')),
	provider_reference text NOT NULL UNIQUE,
	amount             bigint NOT NULL CHECK (amount > 0),
	paid_at            timestamptz NOT NULL,
	sender_name        text,
	sender_bank        text,
	narration          text,
	account_number     text,
	webhook_event_id   uuid,
	created_at         timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX salary_payments_user_idx ON salary_payments (user_id, paid_at DESC);
CREATE INDEX salary_payments_paid_idx ON salary_payments (paid_at DESC);

CREATE TABLE split_runs (
	id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	salary_payment_id uuid NOT NULL UNIQUE REFERENCES salary_payments(id) ON DELETE RESTRICT,
	user_id           uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
	trigger           text NOT NULL CHECK (trigger IN ('automatic', 'manual')),
	status            text NOT NULL DEFAULT 'pending' CHECK (status IN (
		'pending', 'successful', 'partially_completed', 'failed'
	)),
	requested_total   bigint NOT NULL DEFAULT 0 CHECK (requested_total >= 0),
	allocated_total   bigint NOT NULL DEFAULT 0 CHECK (allocated_total >= 0),
	created_at        timestamptz NOT NULL DEFAULT now(),
	completed_at      timestamptz
);

CREATE INDEX split_runs_user_idx ON split_runs (user_id, created_at DESC);
CREATE INDEX split_runs_status_idx ON split_runs (status) WHERE status = 'pending';

CREATE TABLE split_run_items (
	id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	run_id           uuid NOT NULL REFERENCES split_runs(id) ON DELETE CASCADE,
	rule_id          uuid REFERENCES split_rules(id) ON DELETE SET NULL,
	destination_type text NOT NULL CHECK (destination_type IN ('wallet', 'beneficiary')),
	wallet_id        uuid REFERENCES wallets(id) ON DELETE SET NULL,
	beneficiary_id   uuid REFERENCES beneficiaries(id) ON DELETE SET NULL,
	destination_name text NOT NULL,
	method           text NOT NULL CHECK (method IN ('fixed', 'percentage')),
	value            bigint NOT NULL,
	priority         smallint NOT NULL,
	requested_amount bigint NOT NULL DEFAULT 0 CHECK (requested_amount >= 0),
	actual_amount    bigint NOT NULL DEFAULT 0 CHECK (actual_amount >= 0),
	status           text NOT NULL DEFAULT 'pending' CHECK (status IN (
		'pending', 'succeeded', 'skipped', 'failed'
	)),
	reason           text,
	created_at       timestamptz NOT NULL DEFAULT now(),
	updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX split_run_items_run_idx ON split_run_items (run_id);
CREATE UNIQUE INDEX split_run_items_rule_idx
	ON split_run_items (run_id, rule_id) WHERE rule_id IS NOT NULL;
CREATE TRIGGER split_run_items_set_updated_at BEFORE UPDATE ON split_run_items
	FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE transfers (
	id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	run_item_id         uuid NOT NULL UNIQUE REFERENCES split_run_items(id) ON DELETE RESTRICT,
	user_id             uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
	reference           text NOT NULL UNIQUE,
	amount              bigint NOT NULL CHECK (amount > 0),
	bank_code           text NOT NULL,
	account_number      text NOT NULL,
	account_name        text NOT NULL,
	narration           text,
	provider            text NOT NULL DEFAULT 'monnify' CHECK (provider IN ('monnify')),
	provider_reference  text,
	status              text NOT NULL DEFAULT 'queued' CHECK (status IN (
		'queued', 'processing', 'successful', 'failed', 'reversed'
	)),
	attempts            integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
	last_error          text,
	last_checked_at     timestamptz,
	created_at          timestamptz NOT NULL DEFAULT now(),
	updated_at          timestamptz NOT NULL DEFAULT now(),
	completed_at        timestamptz
);

CREATE INDEX transfers_user_idx ON transfers (user_id, created_at DESC);
CREATE INDEX transfers_unresolved_idx ON transfers (status, created_at)
	WHERE status IN ('queued', 'processing');
CREATE TRIGGER transfers_set_updated_at BEFORE UPDATE ON transfers
	FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- Double-entry ledger
-- ---------------------------------------------------------------------------

CREATE TABLE ledger_accounts (
	id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	type       text NOT NULL CHECK (type IN (
		'provider_clearing', 'user_salary', 'wallet', 'pending_payout'
	)),
	user_id    uuid REFERENCES users(id) ON DELETE RESTRICT,
	wallet_id  uuid REFERENCES wallets(id) ON DELETE RESTRICT,
	name       text NOT NULL,
	created_at timestamptz NOT NULL DEFAULT now(),
	updated_at timestamptz NOT NULL DEFAULT now(),
	CHECK (
		(type = 'provider_clearing' AND user_id IS NULL AND wallet_id IS NULL) OR
		(type IN ('user_salary', 'pending_payout') AND user_id IS NOT NULL AND wallet_id IS NULL) OR
		(type = 'wallet' AND user_id IS NOT NULL AND wallet_id IS NOT NULL)
	)
);

CREATE UNIQUE INDEX ledger_accounts_clearing_idx
	ON ledger_accounts ((type)) WHERE type = 'provider_clearing';
CREATE UNIQUE INDEX ledger_accounts_salary_idx
	ON ledger_accounts (user_id) WHERE type = 'user_salary';
CREATE UNIQUE INDEX ledger_accounts_pending_idx
	ON ledger_accounts (user_id) WHERE type = 'pending_payout';
CREATE UNIQUE INDEX ledger_accounts_wallet_idx
	ON ledger_accounts (wallet_id) WHERE type = 'wallet';
CREATE INDEX ledger_accounts_user_idx ON ledger_accounts (user_id);
CREATE TRIGGER ledger_accounts_set_updated_at BEFORE UPDATE ON ledger_accounts
	FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE ledger_transactions (
	id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	reference        text NOT NULL UNIQUE,
	idempotency_key  text UNIQUE,
	type             text NOT NULL CHECK (type IN (
		'salary_received', 'wallet_allocation', 'transfer_started',
		'transfer_succeeded', 'transfer_failed', 'transfer_reversed',
		'wallet_to_salary'
	)),
	status           text NOT NULL DEFAULT 'posted' CHECK (status IN ('posted')),
	description      text,
	salary_payment_id uuid REFERENCES salary_payments(id) ON DELETE RESTRICT,
	split_run_item_id uuid REFERENCES split_run_items(id) ON DELETE RESTRICT,
	transfer_id      uuid REFERENCES transfers(id) ON DELETE RESTRICT,
	metadata         jsonb NOT NULL DEFAULT '{}'::jsonb,
	created_at       timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX ledger_transactions_created_idx ON ledger_transactions (created_at DESC);
CREATE INDEX ledger_transactions_type_idx ON ledger_transactions (type, created_at DESC);
CREATE INDEX ledger_transactions_salary_idx ON ledger_transactions (salary_payment_id);
CREATE INDEX ledger_transactions_item_idx ON ledger_transactions (split_run_item_id);
CREATE INDEX ledger_transactions_transfer_idx ON ledger_transactions (transfer_id);

CREATE TABLE ledger_entries (
	id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	transaction_id uuid NOT NULL REFERENCES ledger_transactions(id) ON DELETE RESTRICT,
	account_id     uuid NOT NULL REFERENCES ledger_accounts(id) ON DELETE RESTRICT,
	-- debits positive, credits negative; every transaction sums to zero
	amount         bigint NOT NULL CHECK (amount <> 0),
	created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX ledger_entries_transaction_idx ON ledger_entries (transaction_id);
CREATE INDEX ledger_entries_account_idx ON ledger_entries (account_id, created_at DESC);

CREATE OR REPLACE FUNCTION assert_ledger_transaction_balanced() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
	total bigint;
BEGIN
	SELECT COALESCE(sum(amount), 0) INTO total
	FROM ledger_entries
	WHERE transaction_id = NEW.transaction_id;

	IF total <> 0 THEN
		RAISE EXCEPTION 'ledger transaction % is unbalanced by % kobo', NEW.transaction_id, total;
	END IF;
	RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER ledger_entries_balanced
	AFTER INSERT ON ledger_entries
	DEFERRABLE INITIALLY DEFERRED
	FOR EACH ROW EXECUTE FUNCTION assert_ledger_transaction_balanced();

CREATE TRIGGER ledger_entries_append_only
	BEFORE UPDATE OR DELETE ON ledger_entries
	FOR EACH ROW EXECUTE FUNCTION reject_append_only_mutation();

-- The single clearing account represents funds held at the provider.
INSERT INTO ledger_accounts (id, type, name)
VALUES ('00000000-0000-0000-0000-000000000001', 'provider_clearing', 'Monnify clearing')
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------------------
-- Webhooks, admin pay-ins, notifications, audit
-- ---------------------------------------------------------------------------

CREATE TABLE webhook_events (
	id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	provider        text NOT NULL CHECK (provider IN ('monnify', 'didit')),
	event_key       text NOT NULL,
	event_type      text NOT NULL,
	payload         jsonb NOT NULL,
	signature_valid boolean NOT NULL DEFAULT false,
	attempts        integer NOT NULL DEFAULT 0,
	processed_at    timestamptz,
	error           text,
	created_at      timestamptz NOT NULL DEFAULT now(),
	updated_at      timestamptz NOT NULL DEFAULT now(),
	UNIQUE (provider, event_key)
);

CREATE INDEX webhook_events_unprocessed_idx
	ON webhook_events (provider, created_at) WHERE processed_at IS NULL;
CREATE TRIGGER webhook_events_set_updated_at BEFORE UPDATE ON webhook_events
	FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE admin_payins (
	id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	admin_id           uuid NOT NULL REFERENCES admin_users(id) ON DELETE RESTRICT,
	user_id            uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
	amount             bigint NOT NULL CHECK (amount > 0),
	provider_reference text NOT NULL UNIQUE,
	status             text NOT NULL DEFAULT 'queued' CHECK (status IN (
		'queued', 'processing', 'completed', 'failed'
	)),
	result             jsonb,
	error              text,
	created_at         timestamptz NOT NULL DEFAULT now(),
	updated_at         timestamptz NOT NULL DEFAULT now(),
	completed_at       timestamptz
);

CREATE INDEX admin_payins_created_idx ON admin_payins (created_at DESC);
CREATE TRIGGER admin_payins_set_updated_at BEFORE UPDATE ON admin_payins
	FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE notifications (
	id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
	event_key  text NOT NULL,
	type       text NOT NULL,
	title      text NOT NULL,
	body       text NOT NULL,
	metadata   jsonb NOT NULL DEFAULT '{}'::jsonb,
	read_at    timestamptz,
	created_at timestamptz NOT NULL DEFAULT now(),
	UNIQUE (user_id, event_key)
);

CREATE INDEX notifications_user_idx ON notifications (user_id, created_at DESC);
CREATE INDEX notifications_unread_idx ON notifications (user_id)
	WHERE read_at IS NULL;

CREATE TABLE notification_preferences (
	user_id                 uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
	email_kyc               boolean NOT NULL DEFAULT true,
	email_salary_received   boolean NOT NULL DEFAULT true,
	email_receipt           boolean NOT NULL DEFAULT true,
	email_transfer_failed   boolean NOT NULL DEFAULT true,
	email_monthly_summary   boolean NOT NULL DEFAULT true,
	in_app_enabled          boolean NOT NULL DEFAULT true,
	updated_at              timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER notification_preferences_set_updated_at BEFORE UPDATE ON notification_preferences
	FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE audit_logs (
	id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	actor_type  text NOT NULL CHECK (actor_type IN ('user', 'admin', 'system')),
	actor_id    uuid,
	action      text NOT NULL,
	target_type text,
	target_id   uuid,
	metadata    jsonb NOT NULL DEFAULT '{}'::jsonb,
	ip          inet,
	request_id  text,
	created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX audit_logs_created_idx ON audit_logs (created_at DESC);
CREATE INDEX audit_logs_actor_idx ON audit_logs (actor_type, actor_id, created_at DESC);
CREATE INDEX audit_logs_target_idx ON audit_logs (target_type, target_id, created_at DESC);

CREATE TABLE idempotency_keys (
	id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	scope           text NOT NULL CHECK (scope IN ('customer', 'admin')),
	subject_id      uuid NOT NULL,
	key             text NOT NULL,
	endpoint        text NOT NULL,
	request_hash    text NOT NULL,
	response_status integer,
	response_body   jsonb,
	created_at      timestamptz NOT NULL DEFAULT now(),
	expires_at      timestamptz NOT NULL,
	UNIQUE (scope, subject_id, key)
);

CREATE INDEX idempotency_keys_expiry_idx ON idempotency_keys (expires_at);
