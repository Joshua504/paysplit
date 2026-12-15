# Phase 6 report — Admin and settings

13 December 2026

Phase 6 is complete across the backend and web app: separate administrator authentication, operations overview, customer search and detail, salary & run inspection, test salary pay-ins, live in-app and email notifications with user preferences, customer settings (profile, salary day, password change, JSON export, account closure), and an immutable audit log.

## Checklist outcomes

| Item | Status | Notes |
| --- | --- | --- |
| Admin sign-in, password reset and profile | Done | `ps_admin_session` cookie isolated from `ps_session`; `/admin/login`, `/admin/forgot-password`, `/admin/reset-password`, `/admin/profile`, plus `cmd/admin` CLI (`make seed-admin`). |
| Stats, users and salary transactions | Done | `GET /admin/stats`, `GET /admin/users`, `GET /admin/users/{id}` (KYC, salary account, wallets, masked beneficiaries, rules, runs), and `GET /admin/salaries` with search/status filters. |
| Test pay-in and run history | Done | `POST /admin/payins` validates active approved KYC + salary account, credits salary, triggers `ensureSplitRun`, and records result; `GET /admin/payins`, `GET /admin/payins/{id}`, `GET /admin/runs`, `GET /admin/runs/{id}`. |
| In-app and email notifications with preferences | Done | `notifyUser` wired to salary credits, KYC decisions, and transfer outcomes (`successful`, `failed`, `reversed`) respecting `notification_preferences`; `TopNav` bell popover reads live `/notifications` with unread badge and mark-read actions. |
| Settings, data export and account closure | Done | `/settings` covers personal profile, KYC status, salary account & salary day, password change (`POST /me/password`), notification toggles (`GET/PATCH /preferences`), JSON export (`GET /export`), and closure (`DELETE /me`). |
| Audit log | Done | `writeAudit` records admin login, profile/password changes, test pay-ins, customer login/password changes, KYC checks, wallet moves, rule changes, manual runs, exports, and account closure; viewable at `/admin/audit`. |

## Security & isolation

- Customer cookies (`ps_session`) cannot access `/api/v1/admin/*` routes (`requireAdmin` returns `401 unauthorized`), and admin cookies (`ps_admin_session`) cannot access customer routes (`requireAuth` returns `401 unauthorized`).
- Closed customer accounts (`status = 'closed'`) are blocked from signing in, verifying, resetting, or using existing sessions, while ledger and audit records remain intact.
