# PaySplit PRD

BiShOp · 9 December 2026

## Overview

PaySplit helps salaried people split their pay automatically. Each verified user gets a dedicated salary account. When salary is confirmed, active rules move money into savings wallets and to beneficiaries, and the remainder stays in the salary account.

This is a full-stack assessment build for Talent Nation: a web app, backend and sandbox integrations, targeting Nigeria and NGN. It is based on the PaySplit PRD v1.2, project brief and project scope.

## Users

- Salaried employees allocating pay to savings, rent, bills and family
- People saving toward several goals
- People who send money to family regularly
- Administrators who monitor users and run test salary payments

## Customer features

### Account and verification

- Register with first name, last name, email, password and confirmation
- Email verification with resend and rate limits
- Sign in, sign out and password reset
- Country and phone setup
- BVN or NIN verification, then liveness
- Verification statuses: not started, in progress, pending review, action required, approved, rejected, re-verification required
- Unverified users can save wallets, beneficiaries and draft rules, but cannot move money

### Salary account

- Dedicated virtual account with copy and share
- Provisioning status and next step
- Expected salary day (1–31), using the month’s last day if needed. It never triggers a split

### Wallets

- Name, category, optional target and description
- Categories: Savings, Emergency, Rent, Bills, Education, Travel, Investment, Other
- Balance, target progress, totals, linked rule and activity
- Edit; block deletion while there is a balance or pending transaction
- Move money back to the salary account (should have, if supported)

### Beneficiaries

- Name, category, bank, account number and optional narration
- Categories: Family, Personal, Rent, Utilities, Education, Bills, Other
- Account-name lookup and confirmation
- Masked details, linked rule and transfer history
- Edit and remove without losing history

### Split rules and execution

- Name, one destination, fixed amount or percentage, priority 1–10
- One rule per destination
- Review before activation; draft, active and paused states
- Edit, pause, resume and delete
- Automatic split on confirmed salary
- Run Now with a preview and confirmation
- Split history with requested and actual amounts, status and skip reason

### Dashboard and records

- Salary account, balances, salary received, total allocated and remainder
- Next expected date, recent splits and transactions, setup prompts
- Transaction search and filters by type, status, destination and date
- Transaction details and downloadable receipts
- CSV and PDF statements

### Notifications and settings

- Emails: welcome and verification, KYC result, salary received, disbursement receipt, failed transfer, monthly summary
- In-app notifications and preferences
- Profile, security, salary account and salary day
- Data export and account closure that keeps required financial records

## Admin features

- Separate sign-in and password reset
- Totals for registered, verified and unverified users, and confirmed salary
- User search and detail: verification, account, wallets, beneficiaries, rules and runs
- Salary transaction list with filters
- Test salary pay-in for verified users with an account, through the provider’s event flow
- Run history with per-rule results
- Profile and password settings

## Business rules

- Money is stored as integer kobo in a double-entry ledger
- Percentages use the original salary amount
- Priority 1 runs first; ties go to the older rule
- A rule that cannot be fully funded is skipped, and later rules still run
- Rounding never allocates more than is available
- The same salary is never split twice
- Uncertain transfers are reconciled before any retry
- Split status is successful, partially completed, failed or pending

## Quality requirements

- Backend authorisation and eligibility checks on every restricted action
- Rate limiting, audit log, masked identifiers and secrets kept server-side
- Duplicate, late and out-of-order webhooks handled safely
- Structured logs, error monitoring and a health check
- Responsive UI, WCAG 2.2 AA, and loading, empty and error states
- Unit, integration and end-to-end tests, plus OpenAPI documentation

## Tech stack

| Layer | Choice | Why |
| --- | --- | --- |
| Frontend | React, TypeScript, Vite | Familiar and fast to build with |
| Styling | Tailwind CSS | Figma tokens map to one theme |
| Data and forms | TanStack Query, React Hook Form, Zod | Handles server state and validation |
| Backend | Go with chi | Simple, typed API |
| Data access | pgx and sqlc | Typed queries with explicit SQL |
| Database | Postgres on Neon | Transactions and constraints for the ledger |
| Background jobs | River | Postgres-backed retries |
| Auth | Argon2id and httpOnly cookie sessions | Revocable, hidden from scripts |
| KYC | Dojah | BVN, NIN and liveness |
| Payments | Monnify (to be proven) | Reserved accounts and transfers |
| Email | Brevo HTTP API | Works without SMTP |
| Monitoring | Sentry | Error tracking |
| Hosting | Vercel and Render | Free tiers |
| Testing | Go test, Vitest, Playwright | Covers API, UI and full journeys |

## Out of scope

- Mobile app
- Linking personal bank accounts or funding wallets externally
- Direct withdrawals from wallets
- Weekly or custom split schedules
- Investment, lending and credit
- Countries outside Nigeria for this build

## Delivery plan

| Day | Backend | UI |
| --- | --- | --- |
| 1 · 8 Dec | Provider tests, schema | Design tokens, layout, components |
| 2 · 9 Dec | Auth, KYC | Sign-up and onboarding |
| 3 · 10 Dec | Salary account, ledger, split engine | Wallets, beneficiaries |
| 4 · 11 Dec | Webhooks, transfers, retries | Rule builder, Run Now |
| 5 · 12 Dec | History, receipts, statements | Dashboard, history, transactions |
| 6 · 13 Dec | Notifications, admin API | Admin, settings, notifications |
| 7 · 14 Dec | Deployment checks, documentation | Responsive and accessibility pass |

## Deliverables

- Code repository and README with architecture
- Live URL
- 3–5 minute demo video
- Tool-choice writeup

## Risks and open questions

- Can Monnify sandbox send transfers without a manual OTP?
- Can the admin test pay-in be started from the app?
- Is moving wallet money back to the salary account supported?
- Render’s free service sleeps when idle, which can delay jobs and webhooks
- How are salary payments told apart from other credits to the account?
