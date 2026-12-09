# Phase 1 report — Foundation

9 December 2026

This phase set up the repo, proved the parts of the provider stack that the account allows, wrote the first schema and built the design foundation. It is complete as code; the provider-account actions below are needed before the phase exit check can pass in full.

## Checklist outcomes

| Checklist item | Status | Evidence |
| --- | --- | --- |
| Create Monnify, Dojah, Neon, Brevo, Sentry, Render and Vercel accounts | Partial | Monnify, Dojah, Neon and Brevo credentials work. Sentry, Render and Vercel are not created yet. |
| Set up the repo, `.gitignore` and `.env` | Done | Go API + React app in one repo; `.env` ignored and quoted correctly; `.env.example` documents every variable; `make` targets for setup, run, migrate, test and build. |
| Prove reserved account creation and a webhook from a test payment | Partial | Reserved account created through the adapter: `ACTIVE`, Wema and Sterling accounts returned. Webhook receiver verifies signatures, stores once and rejects duplicates (proven locally). Monnify has not delivered a real event because no public webhook URL is configured yet. |
| Prove a transfer without manual OTP | Blocked | Adapter implemented and exercised; Monnify reports disbursements are not enabled on the account. Requires disbursement approval, MFA/OTP waiver, static IP whitelist and `MONNIFY_WALLET_ACCOUNT`. |
| Prove BVN or NIN verification and the liveness widget | Partial | Dojah adapter implemented. Sandbox BVN validation matched and NIN lookup returned a record. The browser liveness widget is a Phase 2 onboarding screen; the public key is configured and the server-side liveness endpoint is implemented. |
| Write the first database migrations | Done | `0001_init.sql` and `0002_dojah.sql` applied to Neon. 23 product tables + `schema_migrations`. Ledger balance and append-only constraints proven. |
| Add design tokens, app layout and base components | Done | Tokens, app shell, mobile drawer, dashboard and `/design` inventory. Production build, ESLint and Vitest pass. |

## Provider evidence

### Monnify

```
✓ monnify auth + banks          374 banks returned
✓ monnify reserved account      ACTIVE · Wema bank 0018684487, Sterling bank 2108892283
✓ webhook signature             HMAC-SHA512 test vector matches
```

A preferred-bank request returned `503 Service unavailable`; requesting all partner banks succeeded. The adapter now always uses `getAllAvailableBanks: true` and selects the first returned account for display while storing the full payload.

Transfer attempt with a placeholder wallet account:

```
monnify: Supplied account number does not belong to merchant
```

That is the expected provider response until `MONNIFY_WALLET_ACCOUNT` is set to the real sandbox wallet. Even then, the account currently lacks disbursement entitlement. Monnify's documentation confirms MFA/OTP is enabled by default and must be waived by integration support for automated payouts.

Name enquiry is implemented against `/api/v2/disbursements/account/validate`, but sandbox returns `Invalid account details supplied` for test-only account numbers. The path will be validated with a sandbox-supported beneficiary.

### Webhook receiver

`POST /api/v1/webhooks/monnify`:

- verifies `monnify-signature` as HMAC-SHA512 of the raw body, in constant time;
- allows unsigned events only outside production because Monnify does not sign sandbox notifications;
- stores the raw payload in `webhook_events` and deduplicates on `(provider, event_key)`;
- returns 200 immediately; Phase 4 adds async processing.

Local simulation:

```
first delivery  → 200 {"received":true,"duplicate":false}
second delivery → 200 {"received":true,"duplicate":true}
```

### Database and ledger

- `make migrate` applies `0001_init.sql` with an advisory lock, one transaction per file.
- 23 product tables cover users/admins/sessions, KYC, salary accounts, wallets, beneficiaries, rules, payments, runs, transfers, ledger, webhooks, admin pay-ins, notifications, audit and idempotency.
- An unbalanced transaction was rejected at commit: `ledger transaction … is unbalanced by 500 kobo`.
- A balanced transaction committed with sum `0`, and deleting an entry was rejected: `ledger_entries is append-only`.
- Unique constraints cover provider references, account numbers, one run per salary payment, one transfer per run item, one rule per destination and one ledger account per wallet/salary/payout.

### Dojah

```
✓ dojah widget keys            app id and public key present
✓ dojah bvn validate           matched · 2*******222
✓ dojah nin lookup             7*******789 · John Musa
```

The adapter sends the secret key raw in `Authorization` plus `AppId`, never a Bearer token. Sandbox BVN `22222222222` matched the documented John Musa profile, and NIN `70123456789` returned an identity record. Identifiers are masked locally before they leave the adapter.

Liveness can be checked server-side through `/api/v1/ml/liveness` (`-dojah-liveness <image>`). The hosted browser widget will be built into onboarding in Phase 2 with the configured public key; the server confirms its result through `/api/v1/kyc/verification?reference_id=...`.

## Frontend evidence

- React 19 + TypeScript + Vite 8 + Tailwind 4.
- Design tokens: warm paper, deep pine, marigold accent; Manrope + Instrument Serif.
- App shell: desktop sidebar, sticky top bar, API status indicator, mobile drawer with focus handling and Escape close.
- Base components: button, text field, textarea, card, badge, progress, alert, table, empty state, skeleton and native-dialog modal.
- Dashboard demonstrates the intended information hierarchy with clearly labelled sample data.
- `/design` documents colour, type, controls, feedback and dialog states.
- `npm run build`, `npm run lint` and `npm run test:run` pass; desktop and 390 px layouts were screenshot-checked with no horizontal overflow.

## Decisions made

1. **Dojah for KYC** — the PRD's original choice and the credentials now in `.env`. Migration `0002_dojah.sql` makes it the default provider and allows Dojah webhook events.
2. **All partner banks for reserved accounts** — sandbox rejected a preferred-bank request; asking for all also gives the customer multiple funding options.
3. **Webhook storage now, processing later** — proves receipt and dedupe without pre-empting Phase 4's River job.
4. **pgx `exec` mode for Neon** — Neon's pooled endpoint runs PgBouncer; disabling the prepared-statement cache avoids cross-transaction surprises.
5. **Embedded migrations** — one binary can apply schema on Render; no separate tool to install.

## Blockers before the Phase 1 exit check

1. Enable Monnify disbursements, request the OTP waiver, whitelist the static IP, set `MONNIFY_WALLET_ACCOUNT`.
2. Configure the Monnify sandbox webhook URL to a public API host and run one simulator payment.
3. Create Sentry/Render/Vercel projects; add `SENTRY_DSN` when available.
4. Verify the Brevo sender address.
5. Build the Dojah liveness widget into the Phase 2 onboarding screen (no credential blocker).

Until Monnify disbursements and webhook delivery are resolved, the provider portion of the exit check cannot be marked green. The code paths and diagnostics are ready.

## Phase 2 inputs

Phase 2 can start on the current schema without another migration:

- Argon2id password hashing and hashed, expiring, single-use tokens.
- httpOnly cookie sessions in `sessions` / `admin_sessions`.
- Email verification and reset endpoints with rate limits.
- KYC session creation and status mapping into `kyc_verifications` + `users.kyc_status`.
- Backend eligibility gate: unverified users can save wallets, beneficiaries and draft rules but cannot move money.
- Sign-up and onboarding screens behind the existing design system.

Dojah credentials are already working, so onboarding can show a real liveness widget without waiting on another provider account. Monnify disbursement approval remains the long-lead item.
