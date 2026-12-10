# Phase 3 report — Money core (backend)

10 December 2026

The Phase 3 backend is complete. Frontend work is intentionally not started yet.

## Checklist outcomes (backend)

| Item | Status | Notes |
| --- | --- | --- |
| Provision the salary account and save the salary day | Done | `POST /salary-account` reserves a Monnify virtual account and creates the user's ledger accounts; `PATCH /salary-account/salary-day` stores day 1–31. |
| Build ledger accounts, transactions and entries | Done | `internal/ledger` posts balanced transactions, creates salary/pending-payout/wallet accounts, and reads liability balances with the correct sign. |
| Wallet and beneficiary endpoints, bank list and name lookup | Done | CRUD for wallets and beneficiaries, `GET /banks`, `POST /beneficiaries/lookup`, soft delete with balance/rule guards. |
| Split engine with priority, rounding and skip rules | Done | `internal/split` allocates in priority order (ties → older), percentage basis points round down, underfunded rules are skipped and later rules run. |
| Unit tests for the engine and ledger balance | Done | Engine tests cover priority, ties, rounding, skips and no-over-allocation; ledger tests cover entry validation and balance sign. |

## API added

| Method & path | Purpose | Gate |
| --- | --- | --- |
| `GET /salary-account` | Current salary account or provisioning state | auth |
| `POST /salary-account` | Reserve the Monnify virtual account | approved KYC |
| `PATCH /salary-account/salary-day` | Save salary day 1–31 | approved KYC |
| `GET /banks` | Monnify bank list | auth |
| `GET/POST /wallets`, `GET/PATCH/DELETE /wallets/{id}` | Wallet CRUD | auth |
| `POST /wallets/{id}/move` | Move wallet balance back to salary (ledger-only) | approved KYC + `Idempotency-Key` |
| `GET/POST /beneficiaries`, `GET/PATCH/DELETE /beneficiaries/{id}` | Beneficiary CRUD | auth |
| `POST /beneficiaries/lookup` | Resolve account name via Monnify | auth |
| `GET/POST /rules`, `GET/PATCH/DELETE /rules/{id}` | Split-rule CRUD (draft) | auth |
| `POST /rules/{id}/activate`, `/pause` | Activate or pause a rule | auth |

## Engine rules

- Percentages are stored in basis points and use the **original** salary, rounded down.
- Rules run in priority order; equal priorities go to the older rule.
- A rule that cannot be fully funded is **skipped**; later rules still run.
- The allocation never exceeds the available amount.

## Ledger

- Debits positive, credits negative; every transaction must sum to zero.
- The database enforces the invariant with a deferred constraint trigger; the service also validates before writing.
- Liability accounts (salary, wallet, pending payout) report balance as the negated entry sum.
- `Idempotency-Key` is required on money movement; replays return the existing transaction.

## Verification

```
GET  /banks                             200  (374 banks)
POST /salary-account                    201  (Wema 4003061019)
PATCH /salary-account/salary-day        200  (day 25)
POST /wallets                           201
POST /beneficiaries                     201
POST /rules                             201  (draft)
POST /rules/{id}/activate               200  (active)
POST /wallets/{id}/move                 409  insufficient_funds (expected; funding arrives in Phase 4)
```

`go test ./...` passes, including the split-engine and ledger suites.

## Next (when frontend begins)

Wallet and beneficiary screens (Phase 3 UI), wired to these endpoints, then the rule-builder and Run Now screens are Phase 4.
