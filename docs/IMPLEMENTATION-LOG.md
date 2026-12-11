# PaySplit implementation log

**Phase 1 — Foundation**
9 December 2026 · commit `0be0c22`

This document records what was built, every file that was created, and why it exists. It is written so the next phase can start without re-deriving decisions from the code. The product source of truth is [PRD.md](PRD.md), [TECHNICAL-DESIGN.md](TECHNICAL-DESIGN.md) and [PHASE-CHECKLIST.md](PHASE-CHECKLIST.md); the Phase 1 evidence is in [PHASE-1.md](PHASE-1.md).

---

## 1. Context and decisions

The brief describes a full-stack product: a dedicated salary account per verified user, a double-entry ledger, a split engine, Monnify payments, Dojah KYC, email, receipts, an admin area and deployment. It is deliberately split into seven phases, with a working exit check at the end of each.

Three decisions shaped Phase 1:

1. **Dojah for KYC.** The PRD's original choice, and the credentials now in `.env`. The adapter is isolated in one package and the schema stores a `provider` value. Migration `0002_dojah.sql` makes Dojah the default and allows Dojah webhook events.
2. **Build phase by phase.** No Phase 2 code was started. The phase exit check is not declared green just because the code compiles; provider-account blockers are listed openly.
3. **Money is integer kobo, always.** Amounts cross the Go API, Postgres and the TypeScript client as integers. Conversion to naira decimals happens only at the provider boundary and for display. The ledger is append-only and every transaction must sum to zero.

### Figma handoff

Design link: `https://www.figma.com/design/lvhOGOmnrBQYJDRNdbIP9D/PaySplit?node-id=6003-23395`

I could not read the frames from this environment. The oEmbed endpoint returns only a blank blue placeholder thumbnail, and both the direct file and the public embed return a CloudFront `403 Request blocked` page in headless Chromium. Figma is refusing the request rather than reporting that the file is private, so I cannot confirm whether it is a sharing issue or a network block.

The current UI was therefore built from the product language and the PRD, not copied from the file. It is intentionally token-based, so remapping it to the Figma palette, spacing, typography and screen structure is contained work.

To unblock the design alignment, do one of the following:

- set the file's share setting to **Anyone with the link can view** and send the link again, or
- export the relevant frames as PNG/PDF and drop them into `docs/figma/`, or
- paste screenshots into the conversation.

Once I can see the file, the first task of the next session will be a design-token and layout comparison against `/design` and `/dashboard`, before any Phase 2 screen is built.

---

## 2. What Phase 1 delivers

| Area | Delivered |
| --- | --- |
| Repo | One Go + React repository, ignored `.env`, documented environment template, Make targets |
| Database | 23 product tables, indexes, constraints, updated-at triggers, ledger balance trigger, append-only entries, seeded clearing account |
| Provider layer | Monnify collections + disbursements, Dojah BVN/NIN/liveness, Brevo email, Sentry bootstrap |
| API | chi service, structured logs, request IDs, CORS, Origin checks, body limits, uniform errors, health check, webhook receiver |
| Tooling | Migration CLI, provider proof CLI, Go tests, Vitest, ESLint, production build |
| UI | Design tokens, app shell, responsive navigation, base components, dashboard, design-system inventory, route skeletons |
| Documentation | README, Phase 1 report, this implementation log, copied source documents |

### What is deliberately not built yet

Auth, sessions, KYC status transitions, salary account provisioning, the ledger writer, the split engine, transfers, rule CRUD, record screens, notifications, admin, deployment. Those belong to Phases 2–7. Their tables and interfaces exist now so those phases do not require schema rewrites.

---

## 3. File inventory

### 3.1 Repository root

- **`.env.example`** — Template for every environment variable, with comments explaining production versus sandbox values. Why: a new machine or Render service can be configured without reading the code, and the template is the one env file that is safe to commit.
- **`.gitignore`** — Ignores `.env`, dependencies, builds, editor state and local logs. Why: secrets and large generated directories must never reach git. `.env` was verified as ignored before the commit.
- **`Makefile`** — `setup`, `api`, `web`, `migrate`, `migrate-status`, `providercheck`, `test`, `build`, `lint`. Why: one discoverable entry point for local work, CI and later deployment. `ARGS` forwards flags to the provider checker.
- **`README.md`** — Product summary, stack, layout, local setup, commands, architecture, ledger table, provider status, environment table, design-system notes, security notes and phase progress. Why: the assessment deliverable requires a README with architecture, and it is the first file a reviewer opens.
- **`.env` (local only, not tracked)** — Real local development values. Why not tracked: contains Monnify, Brevo, Dojah and database credentials. Values are now quoted because a connection string containing `&` breaks plain shell sourcing.
- **`docs/PRD.md`** — Copy of the supplied product requirements. Why: the repository should be self-contained when submitted.
- **`docs/TECHNICAL-DESIGN.md`** — Extracted text of the supplied technical PDF. Why: readable in git and searchable, without requiring a PDF viewer.
- **`docs/PHASE-CHECKLIST.md`** — Copy of the delivery checklist. Why: keeps the phase-by-phase contract next to the code.
- **`docs/PHASE-1.md`** — Phase 1 evidence, checklist outcomes, provider findings, decisions and blockers. Why: a short, honest gate document for review before Phase 2.
- **`docs/IMPLEMENTATION-LOG.md`** — This file. Why: explains every file and decision, including the Figma access status, so future work has context.

### 3.2 API: build and operations

- **`api/go.mod`** — Module `paysplit/api` and direct dependencies: chi, pgx, godotenv, Sentry. Why: explicit dependency surface and reproducible builds.
- **`api/go.sum`** — Dependency checksums. Why: supply-chain integrity; generated by Go, not edited.
- **`api/cmd/server/main.go`** — Loads config, initialises Sentry when a DSN exists, connects to Neon with bounded retries, starts the HTTP server with read/write/idle timeouts, and shuts down gracefully on SIGINT/SIGTERM. Why: a deployable service should fail visibly, not hang, and should drain requests during a Render restart.
- **`api/cmd/migrate/main.go`** — `up` and `status` subcommands over the embedded migrations. Why: schema changes must be repeatable on a fresh database and in deployment; a separate tool install is one more thing to break.
- **`api/cmd/providercheck/main.go`** — Opt-in proof harness for database/migrations, Monnify auth, bank list, name enquiry, reserved account creation, transfer status, Dojah BVN/NIN/liveness checks, Brevo key/email and the webhook signature vector. Why: the riskiest part of this build is unproven provider behaviour. The harness produces evidence before product code depends on it, never prints secrets, and only moves money when transfer flags are supplied.

### 3.3 API: configuration and plumbing

- **`api/internal/config/config.go`** — Loads `.env` from the current directory or a parent, with process environment taking priority; validates the database URL and production session secret; exposes `MonnifyConfigured`, `DojahConfigured`, `DojahWidgetConfigured` and `BrevoConfigured`. Why: one configuration surface, no secrets in the web bundle, and provider checks that degrade to a clear "not configured" instead of a panic.
- **`api/internal/obs/log.go`** — JSON `slog` logger with a service field. Why: structured logs are required, and JSON is readable by Render and log aggregators.
- **`api/internal/version/version.go`** — `Version`, `Commit`, `BuildTime` variables for linker injection. Why: later deploys need to prove which build is running.
- **`api/internal/db/db.go`** — pgx pool with Neon-safe settings: query exec mode without a prepared-statement cache (Neon's pooler runs PgBouncer), connection lifetime, idle time and health period, plus a startup ping. Why: prepared statements across a transaction pooler are a classic intermittent production failure.
- **`api/internal/db/migrate.go`** — Migration runner with an advisory lock, a `schema_migrations` table, filename ordering, and one transaction per file. Why: two Render instances starting together must not race, and a failed migration must roll back cleanly.
- **`api/migrations/embed.go`** — Embeds `*.sql` into the binary. Why: deployment can run migrations without shipping loose files.
- **`api/migrations/0001_init.sql`** — The complete first schema. Why each part:
  - `users`, `admin_users`, `sessions`, `admin_sessions`, `auth_tokens` for separate customer/admin identities and revocable sessions.
  - `kyc_verifications` for provider references, masked identifiers, hashes, liveness state and decisions without storing raw BVN/NIN.
  - `salary_accounts` with unique provider reference and account number, salary day 1–31, provisioning status.
  - `wallets`, `beneficiaries`, `split_rules` with destination checks, basis-point percentage bounds, priority 1–10 and partial unique indexes so one destination has at most one non-deleted rule.
  - `salary_payments`, `split_runs`, `split_run_items`, `transfers` with unique provider reference, one run per payment, one transfer per run item, stable transfer references and a status model that distinguishes pending from failed.
  - `ledger_accounts`, `ledger_transactions`, `ledger_entries` with a deferred constraint trigger requiring every transaction to sum to zero, append-only entry triggers, and partial unique indexes for one clearing, salary, pending-payout and wallet account.
  - `webhook_events` with `(provider, event_key)` uniqueness for idempotent receipt.
  - `admin_payins`, `notifications`, `notification_preferences`, `audit_logs`, `idempotency_keys` for Phases 4–6.
  - A deterministic clearing-account row so ledger code has a stable system account.
- **`api/internal/money/money.go`** — `ParseNaira`, `String`, `PercentOf` using integer arithmetic. Why: naira parsing with `parseFloat` produces drifting kobo; percentages must round down predictably for the split engine.
- **`api/internal/money/money_test.go`** — Boundary tests for commas, symbols, decimals, rejection of malformed input, negative values and percentage rounding. Why: money helpers are used by the split engine and provider CLI, so they deserve tests before consumers exist.

### 3.4 API: HTTP layer

- **`api/internal/httpapi/router.go`** — Builds the chi router, middleware order, `/healthz`, `/`, `/api/v1/meta` and the Monnify webhook route, with JSON 404/405 handlers. Why: a single explicit composition point makes security middleware easy to audit.
- **`api/internal/httpapi/middleware.go`** — Request IDs, real IP, security headers, structured request logging, panic recovery with Sentry capture, 30-second timeouts, 1 MB body limit, credentialed CORS for the configured web origin, and an Origin check on writes. Why: the API will handle money and cookies; cross-site writes and oversized bodies must be blocked at the edge of the service, not in each handler.
- **`api/internal/httpapi/response.go`** — One error shape (`code`, `message`, optional `fields`, `request_id`) and a JSON writer. Why: the technical design requires one error contract; the frontend can render server validation errors consistently.
- **`api/internal/httpapi/webhooks.go`** — Verifies `monnify-signature` as HMAC-SHA512 of the raw body in constant time, allows unsigned events only outside production, stores the raw payload once, deduplicates on the event key, and returns 200 immediately. Why: Phase 1 must prove webhook receipt and duplicate handling; Phase 4 will add the job that processes the stored row. Processing is intentionally not done inline because Monnify times out and retries.
- **`api/internal/httpapi/router_test.go`** — Tests degraded health without a database, rejected unknown origins, allowed preflight with credentials, missing production signature, bad webhook payloads, error shape on 404 and security headers. Why: these are the behaviours that are easy to regress and dangerous to get wrong.

### 3.5 API: provider adapters

- **`api/internal/monnify/client.go`** — Token caching with early refresh, one retry on 401, envelope decoding that accepts string or numeric response codes, typed provider errors, reserved account creation, bank list, account validation, transfer initiation, OTP authorisation, resend OTP, transfer status, collection verification and webhook signature verification. Why: the provider is the least controllable dependency; keeping every Monnify quirk in one adapter makes the split engine and handlers provider-agnostic. `Money` marshals kobo as a naira decimal only at this boundary.
- **`api/internal/monnify/client_test.go`** — The published HMAC-SHA512 webhook vector, signature tampering and missing-header cases, Money JSON output and incomplete-config detection. Why: webhook signatures and amount serialisation are silent-failure territory; tests pin them.
- **`api/internal/dojah/client.go`** — BVN validation with per-field match results, NIN lookup with local name/DOB matching, server-side liveness, hosted-widget verification lookup, local identifier masking, and Dojah's raw `Authorization` + `AppId` authentication. Why: KYC is an external, asynchronous flow with sensitive data. The adapter keeps provider quirks and raw identifiers inside one package, returns only masked/normalised results, and gives Phase 2 a single interface for both direct checks and widget confirmation.
- **`api/internal/brevo/client.go`** — Sends transactional HTML/text email and verifies the API key through `/v3/account`. Why: Brevo's HTTP API avoids SMTP configuration on Render and gives a cheap credential check without sending mail.

### 3.6 Web: configuration and entry points

- **`web/package.json`** — React 19, Vite 8, Tailwind 4, React Router, TanStack Query, React Hook Form, Zod, Lucide, font packages, Vitest and Testing Library; scripts for dev/build/lint/test. Why: the PRD's chosen stack, pinned and installable.
- **`web/package-lock.json`** — Exact dependency tree. Why: reproducible installs on Vercel and CI.
- **`web/.gitignore`** — Ignores `node_modules`, `dist` and local env files. Why: keep the repo small and secret-free.
- **`web/vite.config.ts`** — React and Tailwind plugins, `@` alias, dev proxy for `/api` and `/healthz`, devtools only while serving. Why: the browser must talk to one origin in development as it will on Vercel; the proxy preserves cookie behaviour and avoids CORS drift.
- **`web/vitest.config.ts`** — jsdom environment, setup file, React plugin and the same alias. Why: component and money tests should use the same resolution rules as the app.
- **`web/src/test/setup.ts`** — Loads `@testing-library/jest-dom` matchers. Why: readable DOM assertions.
- **`web/tsconfig.app.json` / `tsconfig.json` / `tsconfig.node.json`** — TypeScript project references, strict-ish linting flags, DOM and Vitest types, `@/*` path mapping. Why: catch dead code and unsafe patterns early; the Vite scaffold's strict defaults were kept.
- **`web/index.html`** — `en-NG`, title, theme colour, description and root mount. Why: correct language, first-paint metadata and the browser tab identity.
- **`web/public/favicon.svg`** — The PaySplit mark: a pine tile split into cream and marigold bars. Why: a recognisable identity without image assets, and it scales from tab icon to in-app mark.
- **`web/src/main.tsx`** — React root in StrictMode, CSS import. Why: the single entry point; fonts and tokens load through CSS.
- **`web/src/App.tsx`** — Query client defaults, `ErrorBoundary`, `BrowserRouter`, `AppShell`, the dashboard, all product routes, the design system and 404. Why: establish the route map now so Phase 2+ adds screens without moving navigation. Placeholders are explicit rather than broken links.
- **`web/src/index.css`** — Tailwind import, self-hosted Manrope and Instrument Serif, colour/radius/shadow/type tokens, base styles, focus rings, dialog backdrop, hero texture, reduced-motion rules. Why: the design system must have one source of truth; Tailwind utilities then consume semantic tokens instead of scattered hex codes.
- **`web/src/lib/cn.ts`** — `clsx` + `tailwind-merge`. Why: components accept overrides without class conflicts, which keeps variants predictable.
- **`web/src/lib/money.ts`** — `formatNaira`, compact formatting, `koboToPlain`, `parseNairaToKobo`, `formatBps`. Parsing is regex/string-based so no float touches money. Why: Phase 2 forms and Phase 3 wallets will convert naira input immediately; doing it correctly once prevents a class of ledger bugs.
- **`web/src/lib/money.test.ts`** — Formatting, parsing, rejection and basis-point tests. Why: same rationale as the Go money tests; the browser is where users type amounts.
- **`web/src/lib/api.ts`** — Typed fetch wrapper with `credentials: 'include'`, JSON handling, `ApiError` carrying code/fields/request ID, optional `Idempotency-Key`, and a health type. Why: every phase will call the API; a single wrapper keeps error rendering, cookies and idempotency consistent.

### 3.7 Web: shared components

- **`web/src/components/Brand.tsx`** — Mark and wordmark as a reusable component. Why: the sidebar, mobile header, error page and future auth screens must not drift apart.
- **`web/src/components/Avatar.tsx`** — Initials avatar with size variants. Why: avoids external avatar services and keeps the shell consistent.
- **`web/src/components/ErrorBoundary.tsx`** — Catches render errors and shows a calm reload screen with a reassurance that money is untouched. Why: a blank white screen during a demo is unacceptable; this also gives Sentry a client-side hook later.
- **`web/src/components/app/nav.ts`** — Navigation groups, labels, icons and phase tags in one typed structure. Why: sidebar, breadcrumb and future command palette should read the same source.
- **`web/src/components/app/AppShell.tsx`** — Desktop sidebar, salary-account preview card, grouped navigation, sticky top bar, API status poll, notification affordance, user area, footer, mobile drawer with focus and Escape handling, and copy-account interaction. Why: this is the product frame every screen will use. The API status turns the health endpoint into visible proof that the stack is connected.
- **`web/src/components/ui/buttonStyles.ts`** — Shared button variants, sizes and `buttonClasses` for links. Why: anchors that navigate must look identical to buttons without invalid button-in-link nesting; separating it also satisfies React Fast Refresh's component-only export rule.
- **`web/src/components/ui/Button.tsx`** — Button with variants, sizes, loading, disabled, full width and forwarded ref. Why: one action primitive with accessible `aria-busy` and consistent focus.
- **`web/src/components/ui/TextField.tsx`** — Labelled input and textarea with hint, error, optional marker, generated IDs and `aria-describedby`/`aria-invalid`. Why: Phase 2 is form-heavy; accessible field wiring should not be reinvented per screen.
- **`web/src/components/ui/Card.tsx`** — Surface, header, content and footer composition. Why: consistent grouping and elevation across dashboard and future records.
- **`web/src/components/ui/Badge.tsx`** — Tone variants, optional dot, always textual status. Why: the PRD requires statuses; colour alone is not accessible.
- **`web/src/components/ui/Progress.tsx`** — Labelled progress with a proper `progressbar` role. Why: wallet targets and setup progress.
- **`web/src/components/ui/Alert.tsx`** — Info/success/warning/danger feedback with correct live-region roles. Why: failed transfers and skipped rules need clear, announced feedback.
- **`web/src/components/ui/EmptyState.tsx`** — Icon, title, description and action. Why: every data screen must have an empty state; this makes the requirement cheap to satisfy.
- **`web/src/components/ui/Skeleton.tsx`** — Pulse placeholders and a card skeleton, with reduced-motion handling inherited from CSS. Why: loading states without layout shift.
- **`web/src/components/ui/Modal.tsx`** — Native `<dialog>` with focus trapping, Escape and backdrop close, scroll lock and labelled title/description. Why: confirmation is central to Run Now and destructive actions; the native element gives keyboard behaviour without a dependency.
- **`web/src/components/ui/Table.tsx`** — Table, head, body, row, header and cell primitives with horizontal scrolling. Why: ledger and transaction records need a consistent, mobile-safe table.
- **`web/src/components/ui/PageHeader.tsx`** — Eyebrow, display title, description and actions. Why: every page gets the same hierarchy and responsive action wrapping.

### 3.8 Web: features

- **`web/src/features/dashboard/DashboardPage.tsx`** — The dashboard built from the supplied Figma reference: top navigation, dark hero and notification carousel, salary balance, three summary cards, cash-flow section, activity table, salary-partition donut and wallet list. Why: this is the agreed visual source of truth. Sample data is labelled, and the interactive pieces (balance visibility, tabs, search, export, notification dots) work locally.
- **`web/src/features/dashboard/TopNav.tsx`** — Paysplit mark, centred tab bar, notification popover, search link, avatar and mobile menu. Why: the reference replaces the earlier sidebar shell on the dashboard; future screens can reuse this bar once their designs arrive.
- **`web/src/features/dashboard/CashFlowChart.tsx`** — Responsive bar/grid chart with the reference's positive/negative cash-flow shape, month labels, selected-column marker and tooltip. Why: the chart is the most distinctive part of the dashboard and needed to match the supplied SVG without adding a charting dependency.
- **`web/public/avatar-paul.jpg`** — Avatar extracted from the reference SVG. Why: the design uses a portrait rather than initials; extracting the embedded image keeps the dashboard faithful without an external asset.
- **`web/src/features/design/DesignSystemPage.tsx`** — Living inventory of colours, type, buttons, fields, badges, progress, alerts, tables, empty/loading states and a dialog. Why: a component library that is not rendered somewhere will rot; this page is both documentation and a regression surface.
- **`web/src/features/placeholder/ComingSoonPage.tsx`** — Phase-aware placeholder with planned capabilities. Why: routes exist from day one, so navigation does not shift between phases and the product scope stays visible.
- **`web/src/features/placeholder/NotFoundPage.tsx`** — Friendly 404 with a route back. Why: unknown URLs should not dead-end.
- **`web/README.md`** — Short pointer to the root README and web commands. Why: someone opening the web folder directly should not read stale Vite boilerplate.

### 3.9 Removed scaffold

The Vite starter's `App.css`, `hero.png`, React/Vite logos and `icons.svg` were removed because they were unused, added bundle weight and made the repository look like a template rather than a product. The favicon was replaced with the PaySplit mark.

---

## 4. Proof and verification

All of these were run before the commit:

```bash
make migrate          # applied 0001_init.sql
make migrate-status   # 1 applied, 0 pending
make test             # Go tests + 5 Vitest tests pass
make lint             # go vet + ESLint pass
make build            # API + production web bundle build
make providercheck
```

Provider check result:

```
✓ database config
✓ session secret
✓ database (Neon)
✓ migrations
✓ ledger seed
✓ monnify auth + banks (374)
✓ monnify reserved account (ACTIVE · Wema + Sterling)   # with -create-reserved
✓ dojah widget keys (app id + public key)
✓ dojah bvn validate (matched · 2*******222)
✓ dojah nin lookup (7*******789 · John Musa)             # with -dojah-nin
✓ brevo email key
✓ webhook signature vector
summary: 11 pass · 0 warn · 0 skip · 0 fail
```

Ledger proofs against Neon:

- unbalanced transaction → `ERROR: ledger transaction … is unbalanced by 500 kobo`;
- balanced transaction committed with sum `0`;
- deleting an entry → `ERROR: ledger_entries is append-only`.

Webhook proof against the running API:

```
first delivery  → 200 {"received":true,"duplicate":false}
second delivery → 200 {"received":true,"duplicate":true}
```

Frontend proof: production build, ESLint, Vitest, and headless screenshots at 1440 px and 390 px. A real horizontal-overflow bug on mobile was found and fixed by constraining the implicit grid track (`grid-cols-1`) instead of masking it with `overflow-hidden`.

---

## 5. Decisions worth remembering

1. **All partner banks for reserved accounts.** A preferred-bank request returned `503`; `getAllAvailableBanks: true` succeeded. The adapter stores every returned account but displays the first.
2. **Webhook storage now, processing in Phase 4.** Proving receipt and dedupe is a Phase 1 requirement; queueing and ledger credit belong to Phase 4 and depend on River.
3. **No signed sandbox webhooks.** Monnify only sends `monnify-signature` in production. The receiver therefore accepts an unsigned event only when `APP_ENV != production`; production requires a valid signature.
4. **Account names must come from name enquiry.** The transfer API rejects mismatched names. The future beneficiary flow will call `/api/v2/disbursements/account/validate` before saving, and the transfer request will reuse the resolved name.
5. **No raw identity data.** `kyc_verifications` stores a masked identifier, a hash, provider references and decisions. Liveness images and BVN/NIN values are not persisted.
6. **UI tokens are semantic.** Components use `brand`, `ink`, `muted`, `line`, etc. Re-theming to the Figma palette will change `src/index.css`, not dozens of components.
7. **Sample data is labelled.** The dashboard is a preview, not a fake live account. This avoids confusion during demo and review.
8. **Placeholders are honest.** Routes explain which phase they arrive in rather than pretending to work.

---

## 6. Known gaps and external blockers

| Blocking action | Why it matters | Where it shows |
| --- | --- | --- |
| Enable Monnify disbursements, request OTP waiver, whitelist static IP, set `MONNIFY_WALLET_ACCOUNT` | Transfers cannot be proven or used; the core product is a payout product | `providercheck -transfer-*` |
| Configure a public webhook URL and run one Monnify simulator payment | Proves real provider delivery, not only the local receiver | Monnify dashboard |
| Create Sentry, Render and Vercel projects | Deployment, error monitoring and uptime checks | Phase 7 |
| Verify the Brevo sender address | Real email sends will be rejected even though the key is valid | Brevo dashboard |
| Figma access | UI alignment to the supplied design | This document, §1 |

Sandbox name enquiry also rejected test-only account numbers. The adapter is implemented against the v2 endpoint; it will be proven with a sandbox-supported beneficiary.

---

## 7. What Phase 2 will add

Phase 2 needs no schema change; the tables above were designed for it. Expected files:

- `api/internal/auth/` — Argon2id hashing, token generation/hashing, session creation and revocation.
- `api/internal/httpapi/auth.go` — register, verify email, resend, login, logout, forgot/reset password.
- `api/internal/mail/` — templates and Brevo delivery for verification, reset, welcome and KYC results.
- `api/internal/kyc/` — Dojah status mapping, widget reference handling and KYC state transitions.
- `api/internal/httpapi/kyc.go`, `profile.go` — identity start, liveness start, status, profile.
- `api/internal/httpapi/eligibility.go` — the verified-user gate used by every money-moving route.
- `api/migrations/0003_*.sql` only if a missed constraint or index is discovered.
- `web/src/features/auth/` — sign-in, register, verify, resend, forgot/reset.
- `web/src/features/onboarding/` — country/phone, BVN/NIN, liveness handoff, status screens.
- `web/src/lib/session.ts` and route guards — current-user query, protected routing, admin separation.
- Tests for token expiry, single use, verification gates, rate limits and cross-user access.

Dojah credentials are working, so onboarding can show a real liveness widget immediately. Monnify disbursement approval remains the long-lead external dependency.

---

## 8. How to review this phase

```bash
git show --stat 0be0c22
make migrate-status
make providercheck
make test
```

Then open:

- http://localhost:5173/dashboard — app shell and product hierarchy
- http://localhost:5173/design — tokens and components
- http://localhost:8080/healthz — API + database health

After review, send the Figma access or exports and any corrections to the provider setup. Phase 2 starts only after you confirm Phase 1.


---

## 9. Dashboard design pass

After the initial foundation, the dashboard was rebuilt to match the supplied SVG reference exactly rather than the earlier provisional shell.

- Added the `ps-*` palette (`#33A7F5`, `#171918`, `#555653`, `#E4E4E4`, `#FBFDFF`, `#EAF6FF`, `#11B01E`) to `src/index.css`.
- Extracted the reference avatar from the SVG into `web/public/avatar-paul.jpg`.
- Replaced the dashboard route with a full-bleed design: white top nav, dark hero, notification carousel, balance block, three stat cards, cash-flow chart, activity table with search/tabs, salary-partition donut and wallet list.
- Kept the dashboard outside the old `AppShell`, because the reference uses a top navigation rather than a sidebar. Other routes remain phase placeholders until their designs are supplied.
- Verified desktop layout at 1440 × 1379 against the reference, plus 390/768/1024 widths for overflow. Interactions checked: balance hide/show, activity tabs and search, notification dots, CSV export, notification popover and mobile menu.
- Working rule from this point: ask for the Figma/SVG for each screen before building it.

---

## 10. Phase 2 — auth, KYC and onboarding

The Figma file is readable through `FIGMA_TOKEN`. The first Phase 2 pass used the App Design mobile frames (`docs/figma/phase-2/`). After review, those were replaced by the Web App design Authentication and KYC sections (`docs/figma/web-app/`), rebuilt as desktop modals and a two-column KYC layout. The dashboard node in the original link is a small “Revenue bar” rectangle, not a frame.

### Backend files

- **`api/migrations/0003_auth.sql`** — adds OTP attempt counters and a partial index for active tokens. Applied to Neon.
- **`api/internal/auth/auth.go`** — Argon2id hashing/verification, password policy, random tokens, token hashing, OTP generation, email-bound OTP hashing, keyed BVN/NIN hashing and a dummy hash for equal login timing.
- **`api/internal/auth/auth_test.go`** — hashing, wrong password, malformed PHC, password policy, token/OTP hashing and identifier hashing.
- **`api/internal/mail/mailer.go`** — Brevo verification and reset email templates; development logs the code/link so local testing does not need an inbox.
- **`api/internal/ratelimit/ratelimit.go`** — in-memory fixed-window limiter with reset and opportunistic cleanup.
- **`api/internal/httpapi/session.go`** — user context, hashed sessions, cookie helpers, `/me` lookup, auth middleware and the approved-KYC gate.
- **`api/internal/httpapi/helpers.go`** — JSON decoding, 429 responses, email/name/phone validation, unique-violation detection.
- **`api/internal/httpapi/auth.go`** — register, verify OTP, resend, login, logout, forgot/reset password and profile update.
- **`api/internal/httpapi/kyc.go`** — status, BVN/NIN identity submission, selfie liveness and status transitions.
- **`api/internal/httpapi/router.go`** — mounts auth, protected profile and KYC routes; allows `127.0.0.1` in development; health timeout raised for Neon latency.
- **`api/internal/httpapi/router_test.go`** — adds approved-KYC gate and alternate localhost-origin tests.

### Web files

- **`web/src/features/auth/api.ts`** — typed auth, profile and KYC API calls.
- **`web/src/features/auth/useSession.ts`** — `/me` query and initial helpers.
- **`web/src/features/auth/guards.tsx`** — `RequireAuth` and `RequireGuest`.
- **`web/src/features/auth/ui.tsx`** — auth frame, headings, fields, password field, buttons, errors, back link, step indicator and splash.
- **`web/src/features/auth/SplashPage.tsx`**, **`LoginPage.tsx`**, **`RegisterPage.tsx`**, **`VerifyEmailPage.tsx`**, **`ForgotPasswordPage.tsx`**, **`ResetPasswordPage.tsx`** — the auth flow.
- **`web/src/features/onboarding/OnboardingSuccessPage.tsx`**, **`ProfileBasicsPage.tsx`**, **`IdentityPage.tsx`**, **`LivenessPage.tsx`**, **`KYCCompletePage.tsx`**, **`pieces.tsx`** — onboarding and KYC, including the camera/upload fallback.
- **`web/src/App.tsx`** — public auth routes, protected dashboard and onboarding routes.
- **`web/src/features/dashboard/TopNav.tsx`** — real user name, account menu, verification link, logout.
- **`web/src/features/dashboard/DashboardPage.tsx`** — live name/date and an unverified banner; approved users see the original design.
- **`docs/figma/`** — exported reference SVGs and node map.
- **`docs/PHASE-2.md`** — checklist evidence and security notes.

### Deliberate deviations

- Password and confirmation fields were added to Create Account because the Figma frame omitted them but login and the PRD require them.
- Liveness uses a custom camera/upload screen and Dojah’s server-side liveness API rather than the hosted widget, matching the supplied oval “Take Shot” design.
- The salary-income step is deferred to Phase 3; the KYC-complete button lands on a small setup placeholder.
- Dashboard greeting and date are live rather than fixed to Paul/25 Dec.


---

## 11. Web design correction (auth + KYC)

The first auth/KYC frontend used the 390×844 App Design frames and was therefore the wrong format for a web app. It was replaced entirely; the backend did not change.

### Source frames

Pulled from **Web App design → User Flow**:

- Authentication: marketing frame `6239:53804`, login modal `6016:25416`, create account `6016:25789`, OTP `6016:26064`, success `6026:26835`.
- KYC: `6096:31261`, `6101:32131`, `6517:12778`, `6101:32361`, `6101:32605`, `6412:10465`, plus the approved modal `6101:33210`.
- Exported previews live in `docs/figma/web-app/`.

### Frontend changes

- **`web/src/features/auth/ui.tsx`** — replaced the mobile auth frame with `AuthBackdrop` (blurred marketing image, centred modal), `AuthModal` (540 px auth, 803 px success), desktop fields and buttons.
- **`web/public/auth-bg.png`** — the blurred desktop marketing backdrop exported from the design.
- **Login** — 540 px modal with black Paysplit mark, email/password, remember checkbox, forgot link, Confirm and Create One footer.
- **Create Account** — first/last row, email, password + confirmation (added because the PRD and login require a password), Confirm and Sign In footer.
- **Check Your Email** — six 50 px code boxes, resend link, Verify email.
- **Account success** — 803 px modal with large check, rays, two horizontal step cards and the dashboard/KYC actions.
- **KYC** — `KYCLayout` implements the desktop `Complete KYC` header, breadcrumb, grey outer panel, light-blue step rail with ID-card mark, Previous/Skip bar and white form card.
- **Profile Basics** — country and +234 phone.
- **Identity** — Nigeria/International region cards (International disabled), BVN/NIN segmented method, identifier and encryption note, Verify BVN/NIN.
- **Liveness** — wide camera panel with green face ring, Take shot, upload fallback.
- **Approved** — 415 px overlay modal over the dimmed liveness page.
- **`TopNav`** — added a `kyc` mode with `My Wallet` and the bell/search order from the design.

### Verification

- Desktop screenshots at 1440 × 951 compared with the exported frames.
- Full desktop E2E: register → OTP → account success → profile → BVN → liveness → approved → dashboard.
- Mobile at 390 px has no horizontal overflow on auth or route-guard screens.
- Build, lint and Go tests pass.


---

## 12. Landing page

The public landing page was added from the Web App design hero, separate from the auth backdrop.

- **`web/src/features/landing/LandingPage.tsx`** — dark full-height hero with centred nav, four-line headline, Login/Get Started actions, App Store/Google Play badges and the laptop artwork.
- **`web/public/landing-art.png`** — laptop/dashboard crop from the exported hero, with a left-edge mask so it blends into the dark background.
- **`web/src/App.tsx`** — `/` now renders the landing page for visitors; authenticated users can still use Login/Get Started and are redirected by the guest guards.
- **`web/src/features/auth/ui.tsx`** — auth modal close now returns to the landing page.
- **`docs/figma/web-app/landing-reference.png`** — exported hero reference.

The headline uses explicit line breaks to match the Figma wrapping exactly. The art is hidden on small screens, where the hero becomes a clean dark mobile layout.


---

## 13. Email provider: Mailgun

Brevo accepted API requests but rejected delivery asynchronously because the sender was unverified, then disabled the account's sending platform. A Mailgun adapter was added as the preferred provider; Brevo remains a fallback.

- **`api/internal/mailgun/client.go`** — Mailgun `/v3/{domain}/messages` sender with Basic auth (`api:key`), form fields, domain status lookup and typed errors.
- **`api/internal/mailgun/client_test.go`** — auth headers, form fields, domain check and error parsing.
- **`api/internal/mail/`** — chooses Mailgun when configured, otherwise Brevo. OTP and reset templates are unchanged.
- **`api/internal/config/`** — `MAILGUN_*` configuration; `MAILGUN_FROM` defaults to `PaySplit <no-reply@DOMAIN>`.
- **`api/cmd/providercheck/`** — checks the Mailgun domain state and optionally sends a test.
- **`.env.example`** — Mailgun setup placeholders.

Mailgun sandbox domains only deliver to authorised recipients. Custom domains require DNS verification.


---

## 14. Email provider: SendPulse

SendPulse was added as another transactional provider, preferred over Mailgun and Brevo when configured.

- **`api/internal/sendpulse/client.go`** — OAuth client-credentials token with caching, `/smtp/emails` sender (HTML base64-encoded as SendPulse requires), verified-sender listing and typed errors.
- **`api/internal/sendpulse/client_test.go`** — token request, bearer auth, base64 HTML, sender listing and error parsing.
- **`api/internal/mail/`** — provider priority is SendPulse → Mailgun → Brevo.
- **`api/internal/config/`** — `SENDPULSE_*` settings.
- **`api/cmd/providercheck/`** — verifies the token and that `SENDPULSE_FROM_EMAIL` is a verified sender, then optionally sends a test.

SendPulse requires the from address to be verified in the SendPulse dashboard before sending.


---

## 15. Phase 3 backend

- **`api/internal/split/engine.go`** — pure allocation engine: priority order, older-first ties, basis-point percentages rounding down from the original amount, skip-on-insufficient and no-over-allocation.
- **`api/internal/split/engine_test.go`** — priority, ties, rounding, skips, later-rules-still-run and exact-amount cases.
- **`api/internal/ledger/service.go`** — balanced transaction posting with idempotency keys, entry validation, liability/asset balance sign, and account bootstrap for salary, pending payouts and wallets.
- **`api/internal/ledger/service_test.go`** — entry invariant and balance-sign tests.
- **`api/internal/httpapi/wallets.go`** — wallet CRUD, soft delete with balance/rule guards, and the approved-KYC + Idempotency-Key wallet→salary move.
- **`api/internal/httpapi/beneficiaries.go`** — beneficiary CRUD, masked account numbers, Monnify bank list and account-name lookup.
- **`api/internal/httpapi/rules.go`** — draft rule CRUD, destination validation, value validation (kobo / basis points) and activate/pause transitions.
- **`api/internal/httpapi/salary.go`** — Monnify reserved-account provisioning (strips BVN/NIN from the stored payload) and salary-day save.
- **`docs/PHASE-3.md`** — evidence and endpoint map.

No migration was required; the Phase 1 schema already covered every table.

---

## 16. Phase 3 frontend

- **`web/src/features/destinations/`** — Destinations page (wallets + beneficiaries), wallet cards with accent colours, wallet activity, beneficiary table with search/filter and masked accounts, create/edit dialogs, wallet detail with move-to-salary, and the API client.
- **`web/src/features/onboarding/SetupChecklistPage.tsx`** — 5-step setup wizard (income source, payment method, first wallet, first beneficiary, first rule) matching the Figma modal.
- **`api/internal/httpapi/income.go`** — income profile (employer/business, monthly amount, payday) with `0005_income_profile.sql`.

---

## 17. Phase 4: payments, rules and splits

- **`api/internal/httpapi/payments.go`** — salary payment credit, split-run creation and preview, run/list/detail endpoints, run-status recalculation.
- **`api/internal/httpapi/jobs.go`** — background worker: webhook processing, transfer initiation, reconciliation, and provider-status application (success/failure/reversal).
- **`api/internal/httpapi/transfers.go`** — OTP authorization, resend and retry endpoints for payouts.
- **`api/internal/split/engine.go`** — `AllocateWithAvailable` so percentages use the original salary while only the remaining balance is allocated.
- **`web/src/features/rules/RulesPage.tsx`** — rule builder with baseline, allocation bar and rule modal.
- **`web/src/features/splits/SplitsPage.tsx`** — run history, Run Now preview/confirm, run detail with transfer status, OTP authorize/resend and retry payout.
- **`docs/PHASE-4.md`** — evidence and endpoint map.
