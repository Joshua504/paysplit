# PaySplit Tool-Choice Writeup

BiShOp · December 2026

This note explains why each technology in PaySplit was selected for a Nigerian NGN salary-splitting product, what trade-offs it accepted, and how it behaved in practice.

## 1. Backend: Go 1.27 + chi + pgx

- **Why Go + chi:** PaySplit handles money, webhook verification, and concurrent background workers (webhook consumption, transfer initiation, and reconciliation). Go gives static binaries, low memory overhead on free/starter containers (Render), explicit error handling, and safe concurrency primitives without runtime surprises. `chi` adds clean route grouping and middleware composition (`requireAuth`, `requireApprovedKYC`, `requireAdmin`, Origin checks, rate limiting) with almost zero abstraction tax.
- **Why raw SQL via `pgx` instead of an ORM:** The double-entry ledger depends on `FOR UPDATE` row locks, deferred database constraint triggers (every transaction must sum to zero), partial unique indexes (one active rule per destination), and `FOR UPDATE SKIP LOCKED` job claiming. Writing explicit SQL with `pgx` made those invariants transparent and avoided ORM translation issues across Neon's PgBouncer connection pooler (configured with `QueryExecModeSimpleProtocol`).

## 2. Database: Postgres 18 on Neon

- **Why Postgres:** Relational ACID transactions are non-negotiable for double-entry bookkeeping. In PaySplit, the database enforces two critical financial invariants directly at the schema level:
  1. `ledger_entries` is append-only (update/delete triggers raise an error).
  2. Every `ledger_transactions` commit must sum to `0` across its `ledger_entries`.
- **Why Neon:** Instant branching/provisioning, TLS by default, and low-friction managed Postgres compatible with PgBouncer pooling.

## 3. Background Processing: Postgres `SKIP LOCKED` Loop (embedded in API)

- **Design vs. separate worker:** The original design considered River as a Postgres-backed queue. During Phase 4, an explicit `FOR UPDATE SKIP LOCKED` worker loop (`api/internal/httpapi/jobs.go`) running inside the API process achieved the exact same transactional safety (claim `webhook_events` and `transfers` rows atomically inside Postgres) with zero extra queue schema overhead and simple graceful shutdown on `SIGTERM`. It also avoids needing a separate paid worker dyno on Render.

## 4. Frontend: React 19 + TypeScript + Vite 8 + Tailwind CSS 4

- **Why React + Vite:** Fast local feedback loop, strict TypeScript checking (`tsc -b`), and a clean `/api` dev proxy in Vite (and Vercel rewrites in production) so `httpOnly`, `SameSite=Lax` session cookies remain strictly same-origin without fragile cross-site cookie flags.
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
