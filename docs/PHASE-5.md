# Phase 5 report — Records

12 December 2026

Phase 5 is complete: the dashboard reads the ledger, transactions are
searchable with receipts, and statements export to CSV and PDF with totals that
reconcile to the ledger.

## Checklist outcomes

| Item | Status | Notes |
| --- | --- | --- |
| Dashboard summary | Done | `GET /dashboard` returns ledger-derived balances, totals and recent runs/transactions. |
| Split history and run detail | Done | Carried forward from Phase 4; the dashboard and `/splits` surface it. |
| Transaction search, filters and detail | Done | `GET /transactions` supports `q`, `type`, `direction`, `from`, `to`, `limit` and `offset`; `GET /transactions/{id}` returns the double-entry rows. |
| Receipts and CSV/PDF statements | Done | `GET /transactions/{id}/receipt` (PDF), `GET /statements?format=csv|pdf`. |
| Matching screens with loading, empty and error states | Done | `/transactions` and the dashboard list render real data with loading/empty/error handling. |

**Exit check:** dashboard totals come from the ledger, and the statement CSV
ends with total-in and total-out whose difference equals the user's combined
salary + wallet + pending balance.

## How transactions reconcile

Every `ledger_transactions` row is grouped by its entries on the user's own
accounts (salary, wallet, pending payout) and classified:

- `in` — net increase in the user's money (salary received, reversed payouts).
- `out` — net decrease (successful payouts).
- `internal` — moves within the platform (allocations, payout reservation,
  failed-payout refunds, wallet-to-salary), reported as the moved amount.

Because the classification is derived from the entries, the statement totals
always equal the ledger, and the balances on the dashboard equal the statement
net.

## API added

| Method & path | Purpose | Gate |
| --- | --- | --- |
| `GET /dashboard` | Ledger summary and recent activity | auth |
| `GET /transactions` | Money movements with search and filters | auth |
| `GET /transactions/{id}` | Transaction detail with entries | auth |
| `GET /transactions/{id}/receipt` | PDF receipt download | auth |
| `GET /statements?format=csv\|pdf` | Statement export with totals | auth |

## Frontend

- The dashboard now shows the real salary balance, total received, total
  allocated, total in wallets and the next salary date, plus live recent
  activity and wallets.
- `/transactions` lists ledger-derived movements with search, type and direction
  filters, a detail modal showing the double-entry rows, a **Download receipt**
  button and CSV/PDF statement export.

## Verification

Against the seeded test account:

```
salary_balance   ₦178,500
wallet_total     ₦89,500
pending_total    ₦1,000
total_received   ₦270,000
total_allocated  ₦89,500
total_paid_out   ₦2,000
```

Salary + wallets + pending equals the statement net (total in − total out),
and `go test ./...` plus the web build/lint/tests pass.

## Next

Phase 6: notifications, admin (stats, users, test pay-ins) and settings.
