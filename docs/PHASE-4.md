# Phase 4 report — Payments and rules

11 December 2026

Phase 4 is complete on the backend: a stored Monnify webhook now credits the
salary account, creates one split run, posts every allocation to the ledger and
queues beneficiary payouts. Transfers are initiated, reconciled and refunded by
a background worker. The web app screens for rules and Run Now come next.

## Checklist outcomes (backend)

| Item | Status | Notes |
| --- | --- | --- |
| Verify, store and process webhooks once | Done | `webhook_events` is claimed with `SKIP LOCKED`; duplicate event keys return `200 {duplicate:true}`; salary payments are unique by provider reference. |
| Transfer jobs with a fixed reference per transfer | Done | Every `transfers` row stores its reference and the worker reuses it on each attempt. |
| Reconcile timeouts, failures and reversals | Done | Queued transfers are initiated; processing transfers are polled after 30 seconds; success, failure and reversal each post their own ledger transaction. Final states never move backwards. |
| Rule endpoints: create, edit, activate, pause, delete | Done | Delivered in Phase 3 and reused by the Run Now preview. |
| Run Now preview and confirmation | Done | `GET /split-runs/preview` recalculates from active rules and the salary balance; `POST /split-runs` creates the run idempotently. |
| Wallet-to-salary movement | Done | Delivered in Phase 3. |
| Rule builder and Run Now screens | Done | `/rules` and `/splits`. |

## API added

| Method & path | Purpose | Gate |
| --- | --- | --- |
| `GET /salary-payments` | Recent salary payments with their run status | auth |
| `GET /split-runs` | Run history with items and transfer status | auth |
| `GET /split-runs/{id}` | One run with every item and transfer | auth |
| `GET /split-runs/preview?salary_payment_id=` | Recalculated allocation preview | auth |
| `POST /split-runs` | Execute a run for an unsplit salary payment | approved KYC |
| `POST /transfers/{id}/authorize` | Submit a Monnify OTP for a pending payout | approved KYC |
| `POST /transfers/{id}/resend-otp` | Resend the payout OTP | approved KYC |

## Money flow

A confirmed collection webhook now does this:

1. Match the salary account by `accountReference` or destination account number.
2. Insert `salary_payments` once (unique provider reference).
3. Post `salary_received`: debit provider clearing, credit the user salary account.
4. Load active rules by priority and creation time.
5. Allocate with the split engine, limited by the salary balance and the salary amount.
6. Post `wallet_allocation` for each wallet item and `transfer_started` for each beneficiary item.
7. Queue the transfers. The worker initiates each one and stores the provider result.

Percentages still use the original salary even when only part of it remains, so
a partly-split salary can never over-allocate.

## Transfer states

`queued → processing → successful | failed`, plus `reversed` from a successful
payout.

- Successful: debit pending payout, credit provider clearing.
- Failed: debit pending payout, credit the salary account (refund).
- Reversed: debit clearing, credit the salary account.

A run is `pending` while any item is pending, `successful` when every item
succeeded, `partially_completed` when a mix succeeded and failed/skipped, and
`failed` when none succeeded.

## Verification

Simulated Monnify webhooks against a sandbox user:

```
salary 100,000.00  -> run successful, 35% split        (Rent 30%, Setup 5%)
salary  50,000.00  -> run successful, 35% split
salary  20,000.00  -> run pending, 45% split           (10% beneficiary payout queued)
duplicate 50,000   -> no second payment, no second run
preview 10,000     -> 30% = 3,000, remaining 7,000
run now 10,000     -> one manual run, duplicate POST returns the same run
FAILED_DISBURSEMENT   -> refund to salary, run partially_completed
SUCCESSFUL_DISBURSEMENT -> pending payout cleared, run successful
REVERSED_DISBURSEMENT -> clearing refunded, salary refunded, run partially_completed
```

Every ledger transaction summed to zero and every generated run matched the
selected rules.

## Configuration note

The transfer worker needs `MONNIFY_WALLET_ACCOUNT` (the Monnify wallet that pays
out) before it can initiate live transfers. Without it, transfers stay `queued`
with a clear `last_error` and no attempts are burned.

## Frontend

- `/rules` now shows the Split Rules design: monthly salary baseline, total
  allocated, spend remainder, a segmented allocation bar with a legend, and the
  full rules table with search and status filters.
- The create/edit rule modal covers name, priority, destination type, wallet or
  beneficiary, percentage or fixed amount, a live "about ₦x per salary" hint and
  an activate-now toggle. Rows can be activated, paused, edited or deleted.
- `/splits` lists run history and the salary payments that still need a run.
  **Run now** fetches the preview, shows requested versus allocated per rule
  (including skipped rules) and confirms the run; the result opens the run
  detail with every item and transfer status.
- Pending Monnify payouts show an inline **Authorize payout** form with an OTP
  field and **Resend code**, so MFA accounts can finish a payout from the app
  without waiting for Monnify to waive OTP.
- Both screens read the Phase 4 API and refresh wallet, salary payment and run
  queries after a mutation.

## Next

Phase 5: records — dashboard totals, split history detail, transaction search,
receipts and CSV/PDF statements.
