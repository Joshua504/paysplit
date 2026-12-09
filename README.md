# PaySplit

PaySplit gives every verified salaried employee a dedicated salary account, then splits each confirmed salary into savings wallets and the people they support. The remainder stays in the salary account.

Built for the Talent Nation assessment. Nigeria, NGN only. Money is stored as integer kobo in a double-entry ledger.

**Status:** Phase 1 (foundation) is built. Provider credentials are proven where possible; Monnify transfer entitlement and the deployment accounts still block the full Phase 1 exit check. See [Provider status](#provider-status) and [docs/PHASE-1.md](docs/PHASE-1.md).

## Stack

| Layer | Choice |
| --- | --- |
| Web | React 19, TypeScript, Vite 8, Tailwind CSS 4, TanStack Query, React Hook Form, Zod |
| API | Go 1.27, chi, pgx |
| Database | Postgres 18 on Neon |
| Payments | Monnify sandbox (reserved accounts, transfers) |
| KYC | Dojah (BVN/NIN + liveness widget) |
| Email | Brevo HTTP API |
| Monitoring | Sentry |
| Jobs | River (Phase 4) |

## Repository layout

```
api/
  cmd/server            API entry point
  cmd/migrate           migration CLI (up | status)
  cmd/providercheck     sandbox credential and reachability proof
  internal/auth, kyc    Phase 2
  internal/config       environment loading and validation
  internal/db           pgx pool + embedded migration runner
  internal/httpapi      router, middleware, errors, webhook receiver
  internal/ledger, split Phase 3
  internal/monnify      collections + disbursements adapter
  internal/dojah        KYC adapter (BVN, NIN, liveness, widget results)
  internal/brevo        transactional email adapter
  internal/money        naira <-> kobo without floats
  migrations            embedded SQL migrations
web/
  src/components/ui     base component library
  src/features          one folder per product area
  src/lib               API client, money helpers
docs/                   PRD, technical design, phase checklist, Phase 1 report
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
| `make providercheck` | verify DB, Monnify, Dojah, Brevo and webhook signing |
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
| Brevo API key | Pass |
| Webhook store + duplicate handling | Pass (local simulated events, duplicate detected) |
| Dojah KYC | Pass: app id/public key present; sandbox BVN matched and NIN lookup returned a record |

Actions needed before the Phase 1 exit check can pass in full:

1. **Monnify disbursements.** Enable *Disbursements to third party accounts* in Settings → Preferences. Then email `integration-support@monnify.com` to (a) waive payout MFA/OTP for automated transfers and (b) whitelist the server's static IP. Set `MONNIFY_WALLET_ACCOUNT` to the funding wallet.
2. **Webhook delivery.** Configure the Monnify sandbox webhook URL to `https://<api-host>/api/v1/webhooks/monnify` and run a simulator payment. The local receiver and dedupe path are already proven with signed/simulated payloads.
3. **Sentry, Render, Vercel.** Create the projects and add `SENTRY_DSN`; deployment is Phase 7.
4. **Brevo sender.** Verify `no-reply@paysplit.app` (or change `BREVO_SENDER_EMAIL`) before real email sends.

The Dojah liveness widget will be wired in Phase 2 using the public key that is already configured; the API adapter can already verify widget results server-side.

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
| `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME` | email |

## Design system

The dashboard follows the supplied Paysplit Figma reference: white top navigation, a dark hero with a notification carousel, balance and stat cards, the cash-flow chart, activity table, salary-partition donut and wallet list. It uses the `ps-*` colour tokens in `src/index.css` and the embedded reference avatar.

The original warm-paper token set, app shell and base component inventory are still available at `/design` while the remaining screens wait for their designs. New screens are built from the supplied Figma/SVG reference rather than invented.

Accessibility baseline: skip link, semantic landmarks, visible focus, labelled fields with described errors, status text alongside colour, keyboard-operable dialog and drawer, and reduced-motion support.

## Phase progress

- **Phase 1 — Foundation:** built, with provider-account blockers listed above.
- **Phase 2 — Auth and onboarding:** next.
- Phases 3–7: not started.

See [docs/PHASE-CHECKLIST.md](docs/PHASE-CHECKLIST.md) for the full plan, [docs/PHASE-1.md](docs/PHASE-1.md) for this phase's evidence, and [docs/IMPLEMENTATION-LOG.md](docs/IMPLEMENTATION-LOG.md) for a file-by-file explanation of what was built and why.

## Security notes

- Passwords will use Argon2id; sessions are hashed, expiring and revocable (Phase 2).
- httpOnly, SameSite=Lax cookies; Origin checks on every write; CORS restricted to the configured web origin.
- Every restricted query will be scoped to the signed-in user; admin routes get separate middleware.
- Raw BVN, NIN and liveness images are never stored; only masked identifiers, hashes and decisions.
- Provider secrets stay in server environment variables and are never logged.
- Webhook bodies are verified before storage and deduplicated; processing happens after the 200.
