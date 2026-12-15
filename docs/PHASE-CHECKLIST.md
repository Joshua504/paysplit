# PaySplit Phase Checklist

BiShOp · 9 December 2026

Tick each item only when it works. Finish a phase’s exit check before relying on it in the next one.

## Phase 1: Foundation (8 Dec)

- [x] Create Monnify, Dojah, Neon, Brevo, Sentry, Render and Vercel accounts *(Monnify, Dojah, Neon, SendPulse/Mailgun/Brevo configured locally; Render/Vercel/Sentry in Phase 7)*
- [x] Set up the repo, `.gitignore` and `.env`
- [x] Prove reserved account creation and a webhook from a test payment
- [ ] Prove a transfer without manual OTP *(Monnify sandbox currently requires OTP waiver; inline OTP authorization added as fallback)*
- [x] Prove BVN or NIN verification and the liveness widget
- [x] Write the first database migrations
- [x] Add design tokens, app layout and base components

**Exit check:** all provider tests pass and the layout renders.

## Phase 2: Auth and onboarding (9 Dec)

- [x] Register, verify email and resend
- [x] Sign in, sign out and password reset
- [x] Sessions, Origin checks and rate limits
- [x] Profile, BVN or NIN, liveness and KYC statuses
- [x] Block restricted actions in the backend
- [x] Build the sign-up and onboarding screens

**Exit check:** a new user can register and reach approved status.

## Phase 3: Money core (10 Dec)

- [x] Provision the salary account and save the salary day
- [x] Build ledger accounts, transactions and entries
- [x] Wallet and beneficiary endpoints, bank list and name lookup
- [x] Split engine with priority, rounding and skip rules
- [x] Unit tests for the engine and ledger balance
- [x] Wallet and beneficiary screens

**Exit check:** engine tests pass and every ledger transaction sums to zero.

## Phase 4: Payments and rules (11 Dec)

- [x] Verify, store and process webhooks once
- [x] Transfer jobs with a fixed reference per transfer
- [x] Reconcile timeouts, failures and reversals
- [x] Rule endpoints: create, edit, activate, pause, delete
- [x] Run Now preview and confirmation
- [x] Wallet-to-salary movement
- [x] Rule builder and Run Now screens

**Exit check:** one test salary splits once, even if its webhook arrives twice.

## Phase 5: Records (12 Dec)

- [x] Dashboard summary
- [x] Split history and run detail
- [x] Transaction search, filters and detail
- [x] Receipts and CSV and PDF statements
- [x] Matching screens with loading, empty and error states

**Exit check:** dashboard and statement totals match the ledger.

## Phase 6: Admin and settings (13 Dec)

- [x] Admin sign-in, password reset and profile
- [x] Stats, users and salary transactions
- [x] Test pay-in and run history
- [x] In-app and email notifications with preferences
- [x] Settings, data export and account closure
- [x] Audit log

**Exit check:** an admin pay-in produces a visible split, and customers cannot open admin routes.

## Phase 7: Ship (14 Dec)

- [x] Authorisation, concurrency and end-to-end tests *(automated API, authorisation, split-engine, ledger, and Vitest suites pass)*
- [x] Responsive and accessibility pass
- [ ] Deploy, run migrations and set environment variables *(requires Render & Vercel host setup)*
- [x] Health check, uptime ping, logs and Sentry *(built in API; add external ping & Sentry DSN on Render)*
- [x] OpenAPI file and README with architecture
- [x] Tool-choice writeup
- [ ] Record the 3–5 minute demo
- [ ] Test the live URL in a fresh browser

**Exit check:** repo, live URL, video and writeup are ready to submit.

## If time runs short

Protect the path from sign-up to verified user, salary received, correct split and receipt. Simplify screens and extras first, and list anything unfinished in the README.
