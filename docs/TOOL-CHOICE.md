# PaySplit Tool-Choice Writeup

BiShOp · December 2026

This note explains why each technology in PaySplit was selected for a Nigerian NGN salary-splitting product, what trade-offs it accepted, and how it behaved in practice.

## 1. Backend: Go 1.27 + chi + pgx

- **Why Go + chi:** PaySplit handles money, webhook verification, and concurrent background workers (webhook consumption, transfer initiation, and reconciliation). Go gives static binaries, low memory overhead on free/starter containers (Render), explicit error handling, and safe concurrency primitives without runtime surprises. `chi` adds clean route grouping and middleware composition (`requireAuth`, `requireApprovedKYC`, `requireAdmin`, Origin checks, rate limiting) with almost zero abstraction tax.
- **Why raw SQL via `pgx` instead of an ORM:** The double-entry ledger depends on `FOR UPDATE` row locks, deferred database constraint triggers (every transaction must sum to zero), partial unique indexes (one active rule per destination), and `FOR UPDATE SKIP LOCKED` job claiming. Explicit SQL with `pgx` keeps those invariants visible and reviewable. The deployment uses a direct Neon connection because migrations take a session-level advisory lock.

## 2. Database: Postgres 18 on Neon

- **Why Postgres:** Relational ACID transactions are non-negotiable for double-entry bookkeeping. In PaySplit, the database enforces two critical financial invariants directly at the schema level:
  1. `ledger_entries` is append-only (update/delete triggers raise an error).
  2. Every `ledger_transactions` commit must sum to `0` across its `ledger_entries`.
- **Why Neon:** Instant branching/provisioning, TLS by default, and low-friction managed Postgres compatible with PgBouncer pooling.

## 3. Background Processing: Postgres `SKIP LOCKED` Loop (embedded in API)

- **Design vs. separate worker:** The original design considered River as a Postgres-backed queue. During Phase 4, an explicit `FOR UPDATE SKIP LOCKED` worker loop (`api/internal/httpapi/jobs.go`) running inside the API process achieved the exact same transactional safety (claim `webhook_events` and `transfers` rows atomically inside Postgres) with zero extra queue schema overhead and simple graceful shutdown on `SIGTERM`. It also avoids needing a separate paid worker dyno on Render.

## 4. Frontend: React 19 + TypeScript + Vite 8 + Tailwind CSS 4

- **Why React + Vite:** Fast local feedback loop, strict TypeScript checking (`tsc -b`), and a clean `/api` dev proxy in Vite. Netlify's production redirects proxy API requests to the Go service so `HttpOnly`, `SameSite=Lax` session cookies remain same-origin without fragile cross-site cookie flags.
- **Why TanStack Query + React Hook Form + Zod:** Server state (balances, rules, runs, notifications) benefits from automatic cache invalidation after mutations, while integer-kobo parsing (`parseNairaToKobo`) converts user naira strings to kobo using string splitting—never `parseFloat`.
- **Why Tailwind CSS 4:** Semantic design tokens in `src/index.css` allowed rapid alignment with the PaySplit Figma designs across landing, auth modals, KYC, dashboard, destinations, rules, transactions, settings, and the `/admin` console.

## 5. External Providers (Nigeria-focused)

- **Monnify (Payments & Virtual Accounts):** Supports NGN reserved virtual accounts (`Wema` / `Sterling`) and single disbursements with bank list + account-name lookup. Sandbox testing revealed two important operational details that shaped the adapter: (a) sandbox webhooks omit `monnify-signature`, so signature enforcement is gated on `APP_ENV=production`, and (b) accounts with transfer MFA enabled return `PENDING_AUTHORIZATION`, so the UI includes an inline OTP authorization flow until Monnify waives OTP for production automation.
- **Dojah (KYC):** Provides Nigerian BVN validation, NIN lookup, and server-side `/ml/liveness`. Raw BVN/NIN values and selfie images are discarded immediately after verification; only masked identifiers, keyed HMAC hashes, and provider decisions are persisted.
- **SendPulse / Mailgun / Brevo (Email):** Built behind a single `Mailer` interface (`internal/mail`) so transactional OTPs, password resets, and notifications keep working regardless of which provider account is activated.
- **Sentry (Observability):** Captures panics and server errors with `SendDefaultPII: false` and structured `slog` JSON logs correlated by `X-Request-Id`.

## 6. Security & Testing Choices

- **Auth:** Argon2id password hashing + SHA-256 hashed revocable cookie sessions (`ps_session` and `ps_admin_session` completely isolated).
- **Testing:** Go `testing` + `httptest` covers money arithmetic, split engine priority/rounding/skip rules, ledger invariants, webhook signatures, rate limiting, and authorisation boundaries (customer vs. admin, unverified KYC vs. approved). Vitest + Testing Library covers frontend money formatting/parsing and API error/query behavior.

## 7. Languages, Tools, Sandboxes & Platforms

- **Languages and web framework:** Go is used for the API, background jobs, integrations, and migration utilities; TypeScript is used for the React web application; SQL defines the PostgreSQL schema, migrations, and financial constraints; HTML and CSS are used through React and Tailwind CSS. React, Vite, Tailwind CSS, TanStack Query, React Hook Form, and Zod were chosen to build typed, responsive screens with reusable UI and predictable server/form state.
- **Development and delivery tools:** The Go toolchain and `go test` provide compilation and backend tests; Node.js/npm run the web build, Vitest, Testing Library, and ESLint; Make provides short, repeatable project commands; Docker packages the API consistently for hosting; Git and GitHub provide version control and the public source repository. These tools fit the project's Go-plus-React stack and make local checks reproducible.
- **Sandboxes and test doubles:** Monnify's sandbox is used for account, bank-list, and payment-provider integration checks; Dojah's sandbox is used for identity/liveness integration checks. Go unit/HTTP tests and local simulated webhook events cover deterministic behavior such as signature validation, idempotency, ledger balance, and allocation rules without moving live money or depending on provider availability. Provider sandbox limitations (including disabled disbursements) are recorded in the README; sandbox success is not presented as proof of production payout readiness.
- **Hosting platforms selected in the repository:** Netlify serves the static frontend and proxies same-origin API requests; Render runs the containerized Go API and its always-on polling worker; Neon hosts PostgreSQL. This split matches the frontend's static build, the API's long-lived worker, and the database's transactional requirements. The checked-in Render Blueprint selects a paid `starter` plan, so that configuration is not a free-host deployment. OCI Always Free was considered as a self-managed alternative, but no OCI service or live deployment has been created; its capacity and availability are not guaranteed.
- **External service choices:** Monnify and Dojah provide Nigeria-focused payment and identity integrations; SendPulse is the currently tested transactional email option, with Mailgun and Brevo adapters available; Sentry is optional error monitoring. Adapters keep provider-specific behavior behind interfaces/configuration so local development and sandbox use do not require live credentials.
