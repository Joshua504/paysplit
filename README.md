# PaySplit

PaySplit gives every verified salaried employee a dedicated salary account, then splits each confirmed salary into savings wallets and the people they support. The remainder stays in the salary account.

Built for the Talent Nation assessment. Nigeria, NGN only. Money is stored as integer kobo in a double-entry ledger.

**Status:** Phases 1–6 (foundation, auth & KYC, salary accounts & ledger, webhooks/payouts/rules, records/receipts/statements, admin console, notifications, settings & audit log) are built and verified locally. Netlify/Render deployment configuration is included; creating the hosted services and recording the demo remain external steps.

## Submission deliverables

- [x] Public repository: [github.com/Joshua504/paysplit](https://github.com/Joshua504/paysplit).
- [x] README with project overview, architecture, setup, run commands, and current status.
- [ ] Working live deployment on a free host. No live URL is verified yet; the checked-in API deployment uses Render's paid `starter` plan, so it does not meet the free-host requirement as-is.
- [ ] 3–5 minute demo video. The timed walkthrough in [docs/DEMO-SCRIPT.md](docs/DEMO-SCRIPT.md) is ready to record; the video itself has not been made.
- [x] Required tool-choice writeup: [docs/TOOL-CHOICE.md](docs/TOOL-CHOICE.md).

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
| Jobs | Embedded PostgreSQL polling worker in the API process |

## Repository layout

```
api/
  cmd/server            API entry point + background webhook/transfer worker
  cmd/migrate           migration CLI (up | status)
  cmd/admin             admin bootstrap CLI (create/upsert admin user)
  cmd/providercheck     sandbox credential and reachability proof
  internal/auth         Argon2id, sessions, OTP and token hashing
  internal/config       environment loading and validation
  internal/db           pgx pool + embedded migration runner
  internal/httpapi      router, middleware, customer, records, settings & admin handlers
  internal/ledger       double-entry ledger posting and balance queries
  internal/split        priority, percentage/fixed, rounding and skip allocation engine
  internal/monnify      collections + disbursements adapter
  internal/dojah        KYC adapter (BVN, NIN, liveness)
  internal/sendpulse    transactional email adapter (primary)
  internal/mailgun      transactional email adapter (fallback)
  internal/brevo        transactional email adapter (fallback)
  internal/mail         verification, password reset and notification emailer
  internal/money        naira <-> kobo without floats
  internal/ratelimit    fixed-window limits for sensitive routes
  migrations            embedded SQL migrations (0001–0005)
web/
  src/components/ui     base component library
  src/features/auth     login, register, OTP, reset, guards
  src/features/onboarding profile, identity, liveness, setup checklist
  src/features/dashboard Figma-matched live dashboard + cash-flow & partition charts
  src/features/destinations wallets, wallet detail/move, beneficiaries
  src/features/rules    split rule builder and activation
  src/features/splits   Run Now preview, split history, OTP payout authorization
  src/features/transactions search, filters, ledger entries, PDF receipts, CSV/PDF statements
  src/features/settings profile, salary day, password, notification preferences, export, closure
  src/features/admin    separate admin auth, stats, users, salaries/runs, test pay-ins, audit log
  src/lib               API client, money helpers
docs/                   PRD, technical design, OpenAPI 3.1 spec, tool-choice writeup, demo script, phase reports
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
| `make seed-admin ARGS="-email ... -password ..."` | create or update an administrator account |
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
Browser ──► Netlify (web + /api proxy) ──► Go service (Render) ──► Neon Postgres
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

The API's durable state is in Postgres, and its polling worker runs in the API process. Netlify proxies `/api` to Render so the browser only talks to one origin.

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
| SendPulse | Pass: sender verified, test email and OTP accepted |
| Webhook store + duplicate handling | Pass (local simulated events, duplicate detected) |
| Dojah KYC | Pass: app id/public key present; sandbox BVN matched and NIN lookup returned a record |

Actions needed before the Phase 1 exit check can pass in full:

1. **Monnify disbursements.** Enable *Disbursements to third party accounts* in Settings → Preferences. Then email `integration-support@monnify.com` to (a) waive payout MFA/OTP for automated transfers and (b) whitelist the server's static IP. Set `MONNIFY_WALLET_ACCOUNT` to the funding wallet.
2. **Webhook delivery.** Configure the Monnify sandbox webhook URL to `https://<api-host>/api/v1/webhooks/monnify` and run a simulator payment. The local receiver and dedupe path are already proven with signed/simulated payloads.
3. **Sentry and hosting.** Add `SENTRY_DSN` after creating the monitoring project; configure Netlify and Render using the included deployment files.
4. **Email provider.** SendPulse is configured and working; OTP and reset emails are accepted and delivered. For a branded sender later, verify a custom domain or sender in SendPulse and update `SENDPULSE_FROM_EMAIL`. Mailgun and Brevo remain as fallbacks.

The liveness step is built as a camera capture that sends a selfie to Dojah’s liveness endpoint and is confirmed server-side. Real email delivery still needs the Brevo sender verified; development logs verification codes for local testing.

## Configuration

All secrets live in `.env` server-side and are never included in the web build.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Neon Postgres connection string |
| `SESSION_SECRET` | cookie signing; at least 32 chars in production |
| `APP_URL`, `WEB_ORIGIN` | public web origin, used for CORS and Origin checks |
| `API_PORT` | API listen port (default 8080; falls back to the host-provided `PORT`) |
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

- **Phase 1 — Foundation:** complete (with Monnify OTP-waiver note in [docs/PHASE-1.md](docs/PHASE-1.md)).
- **Phase 2 — Auth and onboarding:** complete ([docs/PHASE-2.md](docs/PHASE-2.md)).
- **Phase 3 — Money core:** complete ([docs/PHASE-3.md](docs/PHASE-3.md)).
- **Phase 4 — Payments and rules:** complete ([docs/PHASE-4.md](docs/PHASE-4.md)).
- **Phase 5 — Records:** complete ([docs/PHASE-5.md](docs/PHASE-5.md)).
- **Phase 6 — Admin and settings:** complete ([docs/PHASE-6.md](docs/PHASE-6.md)).
- **Phase 7 — Ship:** tests, accessibility pass, [docs/openapi.yaml](docs/openapi.yaml), [docs/TOOL-CHOICE.md](docs/TOOL-CHOICE.md), and deployment configuration complete ([docs/PHASE-7.md](docs/PHASE-7.md)); hosted deployment and demo video remain for submission.

See [docs/PHASE-CHECKLIST.md](docs/PHASE-CHECKLIST.md) for the checklist and [docs/IMPLEMENTATION-LOG.md](docs/IMPLEMENTATION-LOG.md) for early architectural notes.

## Security notes

- Passwords use Argon2id; session tokens, email OTPs and reset tokens are stored hashed and expire.
- httpOnly, SameSite=Lax cookies; Origin checks on every write; CORS restricted to the configured web origin.
- Sign-in, register, resend, reset and KYC routes are rate limited; login timing is equalised for unknown emails.
- Raw BVN, NIN and liveness images are never stored; only masked identifiers, keyed hashes and decisions.
- Money-moving routes mount behind an approved-KYC gate; user queries are scoped to the session user.
- Provider secrets stay in server environment variables and are never logged.
- Webhook bodies are verified before storage and deduplicated; processing happens after the 200.
