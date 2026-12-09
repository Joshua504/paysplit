# PaySplit Phase Checklist

BiShOp · 9 December 2026

Tick each item only when it works. Finish a phase’s exit check before relying on it in the next one.

## Phase 1: Foundation (8 Dec)

- [ ] Create Monnify, Dojah, Neon, Brevo, Sentry, Render and Vercel accounts
- [ ] Set up the repo, `.gitignore` and `.env`
- [ ] Prove reserved account creation and a webhook from a test payment
- [ ] Prove a transfer without manual OTP
- [ ] Prove BVN or NIN verification and the liveness widget
- [ ] Write the first database migrations
- [ ] Add design tokens, app layout and base components

**Exit check:** all provider tests pass and the layout renders.

## Phase 2: Auth and onboarding (9 Dec)

- [ ] Register, verify email and resend
- [ ] Sign in, sign out and password reset
- [ ] Sessions, Origin checks and rate limits
- [ ] Profile, BVN or NIN, liveness and KYC statuses
- [ ] Block restricted actions in the backend
- [ ] Build the sign-up and onboarding screens

**Exit check:** a new user can register and reach approved status.

## Phase 3: Money core (10 Dec)

- [ ] Provision the salary account and save the salary day
- [ ] Build ledger accounts, transactions and entries
- [ ] Wallet and beneficiary endpoints, bank list and name lookup
- [ ] Split engine with priority, rounding and skip rules
- [ ] Unit tests for the engine and ledger balance
- [ ] Wallet and beneficiary screens

**Exit check:** engine tests pass and every ledger transaction sums to zero.

## Phase 4: Payments and rules (11 Dec)

- [ ] Verify, store and process webhooks once
- [ ] Transfer jobs with a fixed reference per transfer
- [ ] Reconcile timeouts, failures and reversals
- [ ] Rule endpoints: create, edit, activate, pause, delete
- [ ] Run Now preview and confirmation
- [ ] Wallet-to-salary movement
- [ ] Rule builder and Run Now screens

**Exit check:** one test salary splits once, even if its webhook arrives twice.

## Phase 5: Records (12 Dec)

- [ ] Dashboard summary
- [ ] Split history and run detail
- [ ] Transaction search, filters and detail
- [ ] Receipts and CSV and PDF statements
- [ ] Matching screens with loading, empty and error states

**Exit check:** dashboard and statement totals match the ledger.

## Phase 6: Admin and settings (13 Dec)

- [ ] Admin sign-in, password reset and profile
- [ ] Stats, users and salary transactions
- [ ] Test pay-in and run history
- [ ] In-app and email notifications with preferences
- [ ] Settings, data export and account closure
- [ ] Audit log

**Exit check:** an admin pay-in produces a visible split, and customers cannot open admin routes.

## Phase 7: Ship (14 Dec)

- [ ] Authorisation, concurrency and end-to-end tests
- [ ] Responsive and accessibility pass
- [ ] Deploy, run migrations and set environment variables
- [ ] Health check, uptime ping, logs and Sentry
- [ ] OpenAPI file and README with architecture
- [ ] Tool-choice writeup
- [ ] Record the 3–5 minute demo
- [ ] Test the live URL in a fresh browser

**Exit check:** repo, live URL, video and writeup are ready to submit.

## If time runs short

Protect the path from sign-up to verified user, salary received, correct split and receipt. Simplify screens and extras first, and list anything unfinished in the README.
