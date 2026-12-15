# PaySplit Testing Guide

This guide covers how to properly test both the **Go backend** (`api/`) and the **React frontend** (`web/`)—from automated unit/HTTP tests and provider sandbox checks to end-to-end API, UI, security, ledger-reconciliation, and accessibility verification.

---

## 1. Prerequisites & Environment

Before running integration or manual tests:

1. Ensure `.env` exists at the repository root (copied from `.env.example`) with valid `DATABASE_URL`, `SESSION_SECRET` (32+ characters in production), `APP_URL=http://localhost:5173`, `WEB_ORIGIN=http://localhost:5173`, and sandbox credentials for Monnify, Dojah, and an email provider (SendPulse, Mailgun, or Brevo).
2. Install `curl` and `jq` for the manual API examples, then install project dependencies and apply database migrations:

```bash
make setup
make migrate
make migrate-status   # should report 5 applied, 0 pending
```

3. Seed an administrator account for `/admin` testing:

```bash
read -rp 'Admin email [admin@paysplit.app]: ' ADMIN_EMAIL
ADMIN_EMAIL=${ADMIN_EMAIL:-admin@paysplit.app}
read -rsp 'Admin password: ' ADMIN_PASSWORD
printf '\n'
ADMIN_EMAIL="$ADMIN_EMAIL" ADMIN_PASSWORD="$ADMIN_PASSWORD" make seed-admin ARGS="-name 'PaySplit Admin'"
unset ADMIN_EMAIL ADMIN_PASSWORD
```

---

## 2. Automated Tests & Static Checks
Run the full automated suite from the repository root:

```bash
make test
make lint
make build
```

### What `make test` & `make lint` Cover

#### Backend (`cd api && go test -count=1 ./...` and `go vet ./...`)
| Package | What is verified |
| --- | --- |
| `internal/auth` | Argon2id password hashing/verification, password policy, OTP & reset-token HMAC/SHA-256 hashing |
| `internal/config` | `.env` loading, production `SESSION_SECRET` validation, provider config detection |
| `internal/money` | Naira ↔ kobo integer parsing, comma/symbol handling, rejection of malformed/negative inputs, percentage basis-point rounding |
| `internal/split` | Priority ordering, tie-breaking (older rule wins), basis-point floor rounding on original salary, insufficient-funds skip without halting later rules, never over-allocating |
| `internal/ledger` | Zero-sum double-entry validation, liability balance sign negation, account creation |
| `internal/monnify` | `monnify-signature` HMAC-SHA512 verification vector, tampering rejection, kobo-to-naira JSON serialization |
| `internal/dojah` | BVN/NIN response parsing, name matching, local identifier masking |
| `internal/ratelimit` | Fixed-window throttling and reset behavior |
| `internal/sendpulse`, `internal/mailgun` | Email provider payload formatting and error handling |
| `internal/httpapi` (`router_test.go`, `payments_test.go`, `phase6_test.go`) | Degraded `/healthz` without DB, CORS & `Origin` write enforcement, production webhook signature requirement, `ErrorBody` shape, `requireApprovedKYC` across all non-approved statuses, `requireAdmin` isolation (customer `ps_session` rejected on `/api/v1/admin/*`), `requireAuth` isolation (admin `ps_admin_session` rejected on customer routes), `parseKobo`, `normalizeProviderTransferStatus`, `maskAccountNumber`, split allocation concurrency determinism |

#### Frontend (`cd web && npm test -- --run`, `npm run lint`, `npm run build`)
| Check | What is verified |
| --- | --- |
| `src/lib/money.test.ts` | `formatNaira`, `koboToPlain`, `parseNairaToKobo` without floating-point drift, invalid input rejection, `formatBps` |
| `src/features/settings/api.test.ts` | Export URL, query parameter serialization for admin endpoints, `ApiError` parsing (`code`, `status`, `requestId`) |
| `eslint .` | React hooks rules, React Refresh component-only exports, TypeScript lint rules |
| `tsc -b && vite build` | Full TypeScript type check and production bundle compilation |

> **Tip:** Run `cd api && go test -race ./...` periodically to detect data races in concurrent handlers or the background worker.

---

## 3. Database & External Provider Checks (`providercheck`)

Verify database connectivity, migrations, and sandbox provider integrations without starting the full UI:

```bash
# Default checks: config, Neon DB, migrations, ledger seed, Monnify auth + banks,
# Dojah widget keys + sandbox BVN, email key, webhook HMAC vector
make providercheck
```

Optional targeted checks:

```bash
# Create a real Monnify sandbox reserved account
make providercheck ARGS="-create-reserved"

# Look up Dojah sandbox NIN (70123456789)
cd api && go run ./cmd/providercheck -dojah-nin 70123456789

# Test Dojah liveness with a local selfie image
cd api && go run ./cmd/providercheck -dojah-liveness /path/to/selfie.jpg

# Test Monnify bank account name enquiry (bankCode:accountNumber)
cd api && go run ./cmd/providercheck -name-enquiry "058:0123456789"

# Send a test email through the configured mailer
cd api && go run ./cmd/providercheck -send-test-email you@example.com

# Initiate a real sandbox transfer (only moves sandbox funds when explicitly passed)
cd api && go run ./cmd/providercheck -transfer-bank 058 -transfer-account 0123456789 -transfer-name "Test User" -transfer-amount 10
```

---

## 4. Running the Full Stack Locally

Start the API and web dev server in two terminals:

```bash
# Terminal 1: Go API + background webhook/transfer worker on :8080
make api

# Terminal 2: Vite React app on :5173 (proxies /api and /healthz to :8080)
make web
```

Why the proxy matters: `web/vite.config.ts` forwards `/api` and `/healthz` to `http://localhost:8080`, so cookies (`ps_session` and `ps_admin_session`) remain strictly same-origin on `localhost:5173`. Always open the app via `http://localhost:5173`, not `:8080` directly.

---

## 5. Backend Integration & Security Testing (End-to-End via `curl`)

Use a temporary cookie jar (`-c /tmp/ps.cookies -b /tmp/ps.cookies`) and pass `-H "Origin: http://localhost:5173"` on every `POST`/`PATCH`/`PUT`/`DELETE` request (since the Origin middleware rejects mutating browser/API requests without an allowed origin).

### A. Health, Origin & Error Contract
```bash
# 1. Health check (expect 200 {"status":"ok",...})
curl -i http://localhost:8080/healthz

# 2. Disallowed Origin on write (expect 403 origin_not_allowed)
curl -i -X POST http://localhost:8080/api/v1/auth/login \
  -H "Origin: https://evil.example" -H "Content-Type: application/json" -d '{}'

# 3. Unknown route (expect 404 with code, message, request_id)
curl -i http://localhost:8080/api/v1/does-not-exist
```

### B. Customer Registration, OTP, KYC & Gate Enforcement
```bash
# 1. Register (watch Terminal 1 API logs for the 6-digit development OTP)
read -rsp 'Test user password: ' TEST_USER_PASSWORD
printf '\n'
curl -i -X POST http://localhost:5173/api/v1/auth/register \
  -H "Origin: http://localhost:5173" -H "Content-Type: application/json" \
  -d "$(jq -n --arg password "$TEST_USER_PASSWORD" '{first_name: "Ada", last_name: "Okafor", email: "ada@example.com", password: $password, password_confirmation: $password}')"
unset TEST_USER_PASSWORD

# 2. Verify email using the OTP from Terminal 1 logs (stores ps_session cookie)
curl -i -c /tmp/user.cookies -X POST http://localhost:5173/api/v1/auth/verify-email \
  -H "Origin: http://localhost:5173" -H "Content-Type: application/json" \
  -d '{"email":"ada@example.com","code":"123456"}'

# 3. Confirm restricted money action is blocked BEFORE KYC approval (expect 403 kyc_required)
curl -i -b /tmp/user.cookies -X POST http://localhost:5173/api/v1/salary-account \
  -H "Origin: http://localhost:5173" -H "Content-Type: application/json" -d '{}'

# 4. Save Nigerian phone number
curl -i -b /tmp/user.cookies -X PATCH http://localhost:5173/api/v1/me \
  -H "Origin: http://localhost:5173" -H "Content-Type: application/json" \
  -d '{"phone":"+2348034567890","country":"NG"}'

# 5. Verify sandbox BVN (22222222222) or NIN (70123456789)
curl -i -b /tmp/user.cookies -X POST http://localhost:5173/api/v1/kyc/identity \
  -H "Origin: http://localhost:5173" -H "Content-Type: application/json" \
  -d '{"method":"bvn","identifier":"22222222222"}'

# 6. Complete liveness using a base64-encoded selfie (>= 1 KB)
# Then verify GET /api/v1/kyc/status returns "status":"approved"
```

### C. Salary Account, Destinations, Rules & Idempotency
```bash
# 1. Provision salary account (expect 201 with Monnify account_number & account_reference)
curl -i -b /tmp/user.cookies -X POST http://localhost:5173/api/v1/salary-account \
  -H "Origin: http://localhost:5173" -H "Content-Type: application/json" -d '{}'

# 2. Create wallet & activate a 30% rule (value = 3000 basis points)
curl -i -b /tmp/user.cookies -X POST http://localhost:5173/api/v1/wallets \
  -H "Origin: http://localhost:5173" -H "Content-Type: application/json" \
  -d '{"name":"Rent","category":"rent","target_amount":50000000,"accent_color":"green"}'

# Create rule (replace WALLET_ID) -> then POST /api/v1/rules/RULE_ID/activate
```

### D. Webhook Deduplication, Split Execution & Ledger Reconciliation
Replace `ACCOUNT_REF` and `ACCOUNT_NUMBER` with values from `GET /api/v1/salary-account`:

```bash
PAYLOAD='{"eventType":"SUCCESSFUL_TRANSACTION","eventData":{"transactionReference":"TX-TEST-001","paymentReference":"PAY-TEST-001","accountReference":"ACCOUNT_REF","paymentStatus":"PAID","amountPaid":100000,"paidOn":"2026-12-13T10:00:00Z","customer":{"name":"Acme Payroll","email":"payroll@acme.ng"},"destinationAccountInformation":{"accountNumber":"ACCOUNT_NUMBER","bankCode":"035"}}}'

# 1. First delivery -> {"received":true,"duplicate":false}
curl -i -X POST http://localhost:8080/api/v1/webhooks/monnify \
  -H "Content-Type: application/json" -d "$PAYLOAD"

# 2. Duplicate delivery -> {"received":true,"duplicate":true} (must NOT double-credit)
curl -i -X POST http://localhost:8080/api/v1/webhooks/monnify \
  -H "Content-Type: application/json" -d "$PAYLOAD"

# 3. Verify dashboard & CSV statement reconcile
curl -s -b /tmp/user.cookies http://localhost:5173/api/v1/dashboard
curl -s -b /tmp/user.cookies "http://localhost:5173/api/v1/statements?format=csv"
```

**Ledger checks to verify directly in Neon (`psql "$DATABASE_URL"`):**
- Every `ledger_transactions` row sums to `0` across `ledger_entries`.
- `salary_balance + wallet_total + pending_total` on `GET /dashboard` equals `total_in - total_out` in the CSV statement.
- Replaying `POST /api/v1/wallets/{id}/move` or `POST /api/v1/split-runs` with the same `Idempotency-Key` returns the original result without creating a second ledger transaction.

### E. Authorisation & Isolation Checks
```bash
# 1. Customer cookie MUST be rejected on admin routes (expect 401 unauthorized)
curl -i -b /tmp/user.cookies http://localhost:5173/api/v1/admin/stats

# 2. Sign in as admin into a separate cookie jar
read -rp 'Admin email [admin@paysplit.app]: ' ADMIN_EMAIL
ADMIN_EMAIL=${ADMIN_EMAIL:-admin@paysplit.app}
read -rsp 'Admin password: ' ADMIN_PASSWORD
printf '\n'
curl -i -c /tmp/admin.cookies -X POST http://localhost:5173/api/v1/admin/login \
  -H "Origin: http://localhost:5173" -H "Content-Type: application/json" \
  -d "$(jq -n --arg email "$ADMIN_EMAIL" --arg password "$ADMIN_PASSWORD" '{email: $email, password: $password}')"
unset ADMIN_EMAIL ADMIN_PASSWORD

# 3. Admin cookie MUST be rejected on customer routes (expect 401 unauthorized)
curl -i -b /tmp/admin.cookies http://localhost:5173/api/v1/me

# 4. Trigger admin test pay-in (replace USER_ID; amount is in kobo, e.g. 25000000 = ₦250,000)
curl -i -b /tmp/admin.cookies -X POST http://localhost:5173/api/v1/admin/payins \
  -H "Origin: http://localhost:5173" -H "Content-Type: application/json" \
  -d '{"user_id":"USER_ID","amount":25000000,"narration":"QA test salary"}'

# 5. Verify audit log recorded the pay-in and login
curl -s -b /tmp/admin.cookies http://localhost:5173/api/v1/admin/audit
```

### F. Account Closure & Data Retention
```bash
# 1. Export user data
curl -i -b /tmp/user.cookies http://localhost:5173/api/v1/export

# 2. Close account (expect 204)
curl -i -b /tmp/user.cookies -X DELETE http://localhost:5173/api/v1/me \
  -H "Origin: http://localhost:5173"

# 3. Verify existing session and future logins are blocked (401 / 403 account_closed)
curl -i -b /tmp/user.cookies http://localhost:5173/api/v1/me
```

---

## 6. Frontend Testing Strategy

### A. Component & Hook Testing (Vitest + Testing Library)
`web/vitest.config.ts` runs in `jsdom` with `@testing-library/jest-dom` loaded in `web/src/test/setup.ts`. When adding new frontend tests:
- **Pure helpers & parsers:** test kobo/naira edge cases, basis points, and URL builders without DOM overhead.
- **API & error mapping:** mock `globalThis.fetch` and verify `credentials: 'include'`, `Idempotency-Key` headers, and `ApiError` field error extraction.
- **Component tests:** wrap components in `<QueryClientProvider>` (with `retry: false`) and `<MemoryRouter>`, use `@testing-library/user-event` to test form validation, loading skeletons, empty states, error alerts, and modal confirmations (such as typing `CLOSE` in `SettingsPage` or validating amounts in `AdminPayinsPage`).

### B. Full Manual Browser QA Walkthrough

Walk through both portals in a fresh incognito browser window (`http://localhost:5173`):

#### Customer Portal
1. **Guest guards & Auth:**
   - Visiting `/dashboard` while logged out redirects to `/login`.
   - Register on `/register`, verify 6-digit OTP on `/verify-email`, land on `/onboarding` success modal.
   - Test **Forgot Password** (`/forgot-password`) and **Reset Password** (`/reset-password`).
2. **KYC & Setup Wizard:**
   - Complete `/onboarding/profile` (Nigerian phone `+234...`), `/onboarding/identity` (`22222222222`), and `/onboarding/liveness` (camera or file upload fallback).
   - Confirm `/onboarding/complete` transitions to `/onboarding/setup` and provisions a salary account, first wallet, beneficiary (via bank name lookup), and split rule.
3. **Money & Split Rules:**
   - `/wallets` & `/wallets/:id`: edit wallet, verify progress bar, test **Move to salary** (try moving more than balance to confirm inline error, then valid amount).
   - `/beneficiaries`: verify masked account numbers (`****6789`) and account-name lookup.
   - `/rules`: create draft, activate, pause, edit priority, verify allocation bar adds up correctly and live "about ₦x per salary" hint updates.
   - `/splits`: run **Run Now** preview → confirm → verify split run detail shows requested vs. actual amounts and skipped reasons if underfunded. If a transfer is `PENDING_AUTHORIZATION`, test **Authorize payout** OTP form and **Resend code**.
4. **Dashboard, Records & Notifications:**
   - `/dashboard`: verify live salary balance, total received/allocated/wallets, cash-flow chart, salary-partition donut, and copy-account interaction.
   - **TopNav Bell:** verify unread dot appears after a salary/KYC/transfer event, click an item to mark read and navigate, and test **Mark all read**.
   - `/transactions`: search by reference/destination, filter by type & direction, open double-entry detail modal, click **Download receipt** (PDF), and export **CSV** and **PDF** statements.
5. **Settings & Closure:**
   - `/settings`: update profile & salary day, change password, toggle notification preferences (reload page to verify persistence), download JSON export, and verify **Close account** requires typing `CLOSE` and signs out cleanly.

#### Admin Portal (`/admin/login`)
1. Verify visiting `/admin` while signed in only as a customer redirects to `/admin/login`.
2. Sign in with the seeded admin credentials from `make seed-admin`.
3. `/admin`: confirm totals (`users`, `approved_users`, `unverified_users`, `salary_volume`, `split_runs`, `successful_transfers`).
4. `/admin/users`: search by email/name, filter by KYC status, click **Inspect** to verify KYC record, salary account, wallets, masked beneficiaries, rules, and runs.
5. `/admin/payins`: select an approved user with a salary account, trigger a test pay-in, inspect the resulting split run breakdown, then check the customer's `/dashboard`, `/transactions`, and notification bell to confirm the split appeared live.
6. `/admin/salaries`: filter by run status and open a split run breakdown.
7. `/admin/audit`: filter by actor (`admin`, `user`) and verify login, pay-in, password change, and closure actions are recorded.
8. `/admin/profile`: update admin display name and rotate password.

### C. Responsive & Accessibility Checklist
Test every main screen at **1440 × 900** (desktop) and **390 × 844** (mobile):
- **No horizontal overflow:** `document.documentElement.scrollWidth <= window.innerWidth` on all pages (tables should scroll inside their own `overflow-x-auto` wrapper, not widen the page).
- **Keyboard & Focus:** Tab through forms, `TopNav` / `AdminShell` dropdowns, and modals; verify visible focus rings, `Escape` closes `<dialog>` modals (`DestinationDialog`, `Modal`), and mobile drawer toggles update `aria-expanded`.
- **Labels & Statuses:** Every `<input>` / `<select>` has a visible `<label>` or `aria-label`, validation errors appear as text alongside border color, and status pills always include readable text (never color alone).

### D. Automated E2E Testing with Playwright
`playwright-core` is installed in `web/package.json` (`devDependencies`). You can run a headless Chromium smoke script against `http://localhost:5173` (with `make api` and `make web` running) to assert zero console/page errors, zero horizontal overflow at 390 px, and full login → pay-in → receipt flows automatically.

---

## 7. Production Deployment Smoke Test (Post-Deploy)

Once deployed to **Render** (API) and **Vercel** (Web):
1. Verify `GET https://<live-url>/healthz` returns `200` with `"status":"ok"` and your uptime monitor is pinging it.
2. Confirm `SESSION_SECRET` is ≥ 32 chars, `APP_ENV=production`, and `WEB_ORIGIN` / `APP_URL` match the Vercel HTTPS origin.
3. Verify an unsigned `POST /api/v1/webhooks/monnify` returns `401 missing_signature` in production, while a Monnify-signed simulator webhook returns `200`.
4. Run through registration → KYC → test pay-in → dashboard → PDF receipt in a fresh browser and check **Sentry** for zero unhandled errors.
