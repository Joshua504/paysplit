-- 0005_income_profile.sql
-- Captures the salary/business details collected during account setup.

CREATE TABLE income_profiles (
	user_id           uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
	income_source     text NOT NULL CHECK (income_source IN ('salary', 'business')),
	employer_name     text CHECK (employer_name IS NULL OR (btrim(employer_name) <> '' AND length(employer_name) <= 160)),
	business_type     text,
	business_category text,
	monthly_amount    bigint NOT NULL CHECK (monthly_amount >= 0),
	payday            smallint CHECK (payday BETWEEN 1 AND 31),
	created_at        timestamptz NOT NULL DEFAULT now(),
	updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER income_profiles_set_updated_at BEFORE UPDATE ON income_profiles
	FOR EACH ROW EXECUTE FUNCTION set_updated_at();
