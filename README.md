# PaySplit

PaySplit gives every verified salaried employee a dedicated salary account, then splits each confirmed salary into savings wallets and the people they support. The remainder stays in the salary account.

Built for the Talent Nation assessment. Nigeria, NGN only. Money is stored as integer kobo in a double-entry ledger.

**Status:** Phase 2 (auth, email verification, password reset, profile, KYC and onboarding) is built. A new user can register, verify by email OTP, complete BVN/NIN + liveness and reach approved status. Provider and deployment blockers remain listed in [Provider status](#provider-status).

## Stack

| Layer | Choice |
| --- | --- |
| Web | React 19, TypeScript, Vite 8, Tailwind CSS 4, TanStack Query, React Hook Form, Zod |
| API | Go 1.27, chi, pgx |
| Database | Postgres 18 on Neon |
| Payments | Monnify sandbox (reserved accounts, transfers) |
| KYC | Dojah (BVN/NIN + liveness widget) |
| Email | SendPulse, Mailgun or Brevo (first configured wins) |
| Monitoring | Sentry |
| Jobs | River (Phase 4) |

## Repository layout

```
api/
  cmd/server            API entry point
  cmd/migrate           migration CLI (up | status)
  cmd/providercheck     sandbox credential and reachability proof
  internal/auth, kyc    Phase 2
  internal/auth         Argon2id, sessions, OTP and token hashing
  internal/config       environment loading and validation
  internal/db           pgx pool + embedded migration runner
  internal/httpapi      router, middleware, auth/KYC/profile handlers
  internal/ledger, split Phase 3
  internal/monnify      collections + disbursements adapter
  internal/dojah        KYC adapter (BVN, NIN, liveness)
  internal/brevo        transactional email adapter
  internal/mail         verification and reset email
  internal/money        naira <-> kobo without floats
  internal/ratelimit    fixed-window limits for sensitive routes
  migrations            embedded SQL migrations
web/
  src/components/ui     base component library
  src/features/auth     login, register, OTP, reset, guards
  src/features/onboarding profile, identity, liveness, success
  src/features/dashboard Figma-matched dashboard
  src/lib               API client, money helpers
docs/                   PRD, technical design, phase reports, Figma exports
```

## Local setup

Requirements: Go 1.27+, Node 22+, and access to the Neon database.

```bash
cp .env.example .env      # fill in credentials
make setup                # npm install + go mod download
make migrate              # apply embedded migrations
make api                  # terminal 1: http://localhost:8080
make web                  # terminal 2: http://localhost:5173
```

The Vite dev server proxies `/api` and `/healthz` to the API, so session cookies stay same-origin in development too.

Useful commands:

| Command | Purpose |
| --- | --- |
| `make migrate-status` | show applied and pending migrations |
| `make providercheck` | verify DB, Monnify, Dojah, SendPulse/Mailgun/Brevo and webhook signing |
| `make test` | Go tests + Vitest |
| `make build` | API binary + production web bundle |
| `make lint` | `go vet` + ESLint |

### Provider proofs

```bash
# Auth, banks, DB, migrations, Brevo, webhook signature vector
make providercheck

# Create a real sandbox reserved account (test BVN)
make providercheck ARGS="-create-reserved"
# or:
cd api && go run ./cmd/providercheck -create-reserved

# Validate the sandbox BVN automatically (free and deterministic)
make providercheck

# Look up the sandbox NIN
cd api && go run ./cmd/providercheck -dojah-nin 70123456789

# Check a selfie image for liveness
cd api && go run ./cmd/providercheck -dojah-liveness ./selfie.jpg

# Name enquiry (needs sandbox-supported account data)
cd api && go run ./cmd/providercheck -name-enquiry "058:0123456789"

# Initiate a sandbox transfer (moves sandbox money; explicit opt-in)
cd api && go run ./cmd/providercheck \
  -transfer-bank 058 -transfer-account 0123456789 \
  -transfer-name "Test User" -transfer-amount 10
```

`providercheck` never prints secrets, and only moves money when the transfer flags are supplied.

## Architecture

```
Browser ── /api ──► Go service (Render) ──► Neon Postgres
                          │
                          ├── Monnify (reserved accounts, disbursements)
                          ├── Dojah (identity + liveness)
                          ├── Brevo (email)
                          └── Sentry (errors)
```

Salary flow, implemented across the phases:

```
Monnify webhook → verify + store once → job credits ledger → split run
→ wallet postings and transfer jobs → provider result → final status + notification
```

The API is stateless apart from Postgres; background work will run in the same process via River. Vercel proxies `/api` to Render so the browser only talks to one origin.

### Auth and onboarding

`POST /api/v1/auth/register`, `/verify-email`, `/resend`, `/login`, `/logout`, `/forgot-password` and `/reset-password`; `GET/PATCH /api/v1/me`; `GET /api/v1/kyc/status`, `POST /api/v1/kyc/identity` and `POST /api/v1/kyc/liveness`. Email verification uses a six-digit OTP hashed with the session secret; reset links use a 32-byte single-use token. Sessions last 30 days and are revocable.

### Ledger

Debits are positive, credits are negative, and every transaction must sum to zero. A deferred constraint trigger rejects any unbalanced transaction at commit, and entries are append-only.

| Event | Debit | Credit |
| --- | --- | --- |
| Salary received | Provider clearing | User salary |
| Wallet allocation | User salary | Wallet |
| Transfer started | User salary | Pending payout |
| Transfer succeeded | Pending payout | Provider clearing |
| Transfer failed | Pending payout | User salary |
| Transfer reversed | Provider clearing | User salary |
| Wallet to salary | Wallet | User salary |

The migration seeds one `provider_clearing` ledger account. User salary, wallet and pending-payout accounts are liabilities, so their balance is the negated sum of entries.

### Webhooks

`POST /api/v1/webhooks/monnify` verifies the `monnify-signature` HMAC-SHA512 header (production only; Monnify does not sign sandbox notifications), then stores the raw event idempotently on `(provider, event_key)` and returns 200 immediately. Phase 4 adds the queue/worker that processes the stored event.

## Provider status

Verified on 9 December 2026 against the configured sandbox:

| Check | Result |
| --- | --- |
| Neon connection + migrations | Pass |
| Monnify auth + bank list | Pass (`374` banks) |
| Monnify reserved account creation | Pass (`ACTIVE`, Wema/Sterling accounts returned) |
| Monnify name enquiry | Adapter works; sandbox returned "invalid account details" for test numbers |
| Monnify transfer | Blocked: disbursements not enabled on the account |
| Monnify webhook signature | Pass (published HMAC-SHA512 vector) |
| Brevo API key | Valid, but transactional sending is blocked pending Brevo account activation |
| Mailgun | Adapter built; add credentials to test |
| SendPulse | Adapter built; add credentials and a verified sender to test |
| Webhook store + duplicate handling | Pass (local simulated events, duplicate detected) |
| Dojah KYC | Pass: app id/public key present; sandbox BVN matched and NIN lookup returned a record |

Actions needed before the Phase 1 exit check can pass in full:

1. **Monnify disbursements.** Enable *Disbursements to third party accounts* in Settings → Preferences. Then email `integration-support@monnify.com` to (a) waive payout MFA/OTP for automated transfers and (b) whitelist the server's static IP. Set `MONNIFY_WALLET_ACCOUNT` to the funding wallet.
2. **Webhook delivery.** Configure the Monnify sandbox webhook URL to `https://<api-host>/api/v1/webhooks/monnify` and run a simulator payment. The local receiver and dedupe path are already proven with signed/simulated payloads.
3. **Sentry, Render, Vercel.** Create the projects and add `SENTRY_DSN`; deployment is Phase 7.
4. **Email provider (choose one).** Provider priority is SendPulse → Mailgun → Brevo.
   - **SendPulse:** add `SENDPULSE_CLIENT_ID`, `SENDPULSE_CLIENT_SECRET`, `SENDPULSE_FROM_EMAIL` and optionally `SENDPULSE_FROM_NAME`; the from address must be verified under SendPulse SMTP senders.
   - **Mailgun:** add `MAILGUN_API_KEY`, `MAILGUN_DOMAIN`, the correct `MAILGUN_BASE_URL` (US or EU) and optionally `MAILGUN_FROM`. Sandbox domains only send to authorised recipients; custom domains need DNS verification.
   - **Brevo:** kept as a fallback but currently blocked by account activation.

The liveness step is built as a camera capture that sends a selfie to Dojah’s liveness endpoint and is confirmed server-side. Real email delivery still needs the Brevo sender verified; development logs verification codes for local testing.

## Configuration

All secrets live in `.env` server-side and are never included in the web build.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Neon Postgres connection string |
| `SESSION_SECRET` | cookie signing; at least 32 chars in production |
| `APP_URL`, `WEB_ORIGIN` | public web origin, used for CORS and Origin checks |
| `API_PORT` | API listen port (default 8080) |
| `SENTRY_DSN` | error reporting (optional locally) |
| `MONNIFY_BASE_URL` | sandbox or live base URL |
| `MONNIFY_API_KEY`, `MONNIFY_SECRET_KEY`, `MONNIFY_CONTRACT_CODE` | Monnify credentials |
| `MONNIFY_WALLET_ACCOUNT` | source wallet for disbursements |
| `DOJAH_APP_ID`, `DOJAH_SECRET_KEY`, `DOJAH_PUBLIC_KEY` | KYC API credentials and browser widget public key |
| `DOJAH_BASE_URL` | optional; sandbox outside production, live in production |
| `SENDPULSE_CLIENT_ID`, `SENDPULSE_CLIENT_SECRET`, `SENDPULSE_FROM_EMAIL` | SendPulse API credentials and verified sender |
| `MAILGUN_API_KEY`, `MAILGUN_DOMAIN`, `MAILGUN_BASE_URL`, `MAILGUN_FROM` | Mailgun email credentials and sender (fallback) |
| `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME` | Brevo fallback email |

## Design system

The dashboard follows the supplied Paysplit Figma reference: white top navigation, a dark hero with a notification carousel, balance and stat cards, the cash-flow chart, activity table, salary-partition donut and wallet list. It uses the `ps-*` colour tokens in `src/index.css` and the embedded reference avatar.

The public landing page follows the **Web App design** hero: centred nav links, the four-line headline, store badges and the laptop product artwork. Login and Get Started open the auth modals.

The auth screens follow the **Web App design** frames: a dimmed marketing backdrop with the login, create-account, OTP and account-success modals. KYC follows the desktop two-column layout: Complete KYC header, left step rail and right form card for profile basics, identity verification, biometric liveness and the approved modal.

The create-account frame omitted password fields, so password + confirmation were added to satisfy the PRD and the password login flow. The earlier mobile App Design frames are kept under `docs/figma/phase-2/` only as references.

The original warm-paper token set and component inventory remain at `/design` while later screens wait for their designs.

Accessibility baseline: skip link, semantic landmarks, visible focus, labelled fields with described errors, status text alongside colour, keyboard-operable dialog and drawer, and reduced-motion support.

## Phase progress

- **Phase 1 — Foundation:** built, with provider-account blockers listed above.
- **Phase 2 — Auth and onboarding:** built. Register → email OTP → profile → BVN/NIN → liveness → approved, plus sign-in, sign-out, reset and route guards.
- **Phase 3 — Money core:** next.
- Phases 4–7: not started.

See [docs/PHASE-CHECKLIST.md](docs/PHASE-CHECKLIST.md) for the full plan, [docs/PHASE-1.md](docs/PHASE-1.md) and [docs/PHASE-2.md](docs/PHASE-2.md) for evidence, and [docs/IMPLEMENTATION-LOG.md](docs/IMPLEMENTATION-LOG.md) for a file-by-file explanation, including Phase 2.

## Security notes

- Passwords use Argon2id; session tokens, email OTPs and reset tokens are stored hashed and expire.
- httpOnly, SameSite=Lax cookies; Origin checks on every write; CORS restricted to the configured web origin.
- Sign-in, register, resend, reset and KYC routes are rate limited; login timing is equalised for unknown emails.
- Raw BVN, NIN and liveness images are never stored; only masked identifiers, keyed hashes and decisions.
- Money-moving routes mount behind an approved-KYC gate; user queries are scoped to the session user.
- Provider secrets stay in server environment variables and are never logged.
- Webhook bodies are verified before storage and deduplicated; processing happens after the 200.
