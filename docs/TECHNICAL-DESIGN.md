PaySplit Technical Documentation
BiShOp · 9 December 2026


Purpose
This is the proposed technical design for the features in the PaySplit PRD. It describes
what will be built, not what exists yet. Provider behaviour must be confirmed in sandbox.


Architecture
    Web: React single-page app on Vercel, with customer routes and /admin routes.
    Vercel forwards /api requests to the backend so session cookies stay same-origin.
    API: one Go service on Render, with HTTP handlers and River workers in the same
    process.
    Database: Neon Postgres for app data, the ledger and the job queue.
    Providers: Monnify (accounts and payments), Dojah (KYC), Brevo (email), Sentry
    (errors).

Salary flow: Monnify webhook → verify and store event → job credits the ledger → split
run → wallet postings and transfer jobs → provider result → final status and notification.




                                                                                             1/7
Project structure

 Path                           Contents

 api/cmd/server                 Entry point and wiring

 api/internal/auth , kyc        Accounts, sessions, verification

 api/internal/ledger , split    Money logic

 api/internal/payments          Provider interface and Monnify adapter

 api/internal/http              Routes and middleware

 api/migrations                 Database migrations

 web/src/features               One folder per product area

 web/src/components             Shared UI




Data model
All IDs are UUIDs, money is bigint kobo and times are UTC.


 Table                                        Key fields and constraints

 users                                        Unique email, password hash, verification
                                              time, country, phone

 admin_users                                  Separate admin credentials and profile

 sessions , auth_tokens                       Hashed token, owner, expiry

 kyc_verifications                            User, provider reference, status, masked
                                              identifier

 salary_accounts                              Unique user, unique account number, status,
                                              salary day

 wallets                                      User, name, category, optional target

 beneficiaries                                User, bank code, account number, account
                                              name




                                                                                            2/7
 Table                                        Key fields and constraints

  split_rules                                 Wallet or beneficiary (exactly one), method,
                                              value, priority, status. Unique per destination
                                              among rules not deleted

  salary_payments                             Unique provider reference, user, amount

  split_runs                                  Unique salary payment, trigger, status

  split_run_items                             Rule snapshot, requested and actual
                                              amounts, status, reason

  transfers                                   Unique reference, unique run item, provider
                                              status, attempts

  ledger_accounts                             Type, owner

  ledger_transactions                         Unique reference and idempotency key, type,
                                              status

  ledger_entries                              Transaction, account, signed amount. Insert
                                              only

  webhook_events                              Unique provider and event key, payload,
                                              processed time

  admin_payins                                Admin, user, amount, provider reference,
                                              result

  notifications ,                             Event key to prevent duplicates, user choices
  notification_preferences

  audit_logs                                  Actor, action, target, time




Ledger
Debits are positive and credits negative. Entries in each transaction must sum to zero.
User salary, wallet and pending-payout accounts are liabilities, so their balance is the
negated sum of entries.


 Event                          Debit               Credit

 Salary received                Provider clearing   User salary




                                                                                                3/7
 Event                           Debit               Credit

 Wallet allocation               User salary         Wallet

 Transfer started                User salary         Pending payout

 Transfer succeeded              Pending payout      Provider clearing

 Transfer failed                 Pending payout      User salary

 Successful transfer reversed    Provider clearing   User salary

 Wallet to salary                Wallet              User salary


Wallets are ledger accounts, so moving money between a wallet and salary needs no bank
transfer, provided the provider’s operating model allows pooled funds. Fees are assumed
to be zero in this build until confirmed.


Split engine
 1. Lock the user’s salary ledger account in a database transaction.
 2. Check KYC and that this salary payment has no run.
 3. Load active rules ordered by priority, then creation time.
 4. Calculate each request. Percentages are stored in basis points and rounded down
    from the original salary.
 5. Set available funds to the lower of the salary amount and the current salary balance.
 6. If a request exceeds what remains, mark it skipped for insufficient funds. Otherwise
    reserve it.
 7. Post wallet allocations, or post to pending payout and queue a transfer.
 8. Commit. Call providers only after the commit.

Run Now uses the same engine for a salary payment that has not been split, after the user
reviews a preview. The preview is recalculated on confirmation.

Run status is pending while any transfer is unresolved. It is then successful if all items
succeeded, partially completed if only some did, and failed if none did.




                                                                                             4/7
Webhooks, transfers and reconciliation
   Verify the webhook signature against the raw body, then confirm the transaction with
   the provider.
   Store the event and queue its job in one database transaction, then respond quickly.
   Transfer states are queued, processing, successful, failed and reversed.
   Reuse the same transfer reference on every attempt.
   After a timeout, keep the transfer processing and query its status. Never assume
   failure.
   A periodic job checks stale transfers. Final states do not move backwards, except a
   confirmed reversal.
   All credits to a salary account are treated as salary in this build.


API
JSON under /api/v1 . The OpenAPI file will hold request and response schemas.


 Area              Endpoints

 Auth              POST /auth/register , /verify-email , /resend ,
                   /login , /logout , /forgot-password , /reset-
                   password

 Profile and KYC   GET, PATCH /me ; POST /kyc/identity ,
                   /kyc/liveness ; GET /kyc/status

 Salary account    GET, POST /salary-account ; PATCH /salary-
                   account/salary-day

 Wallets           GET, POST /wallets ; GET, PATCH, DELETE
                   /wallets/{id} ; POST /wallets/{id}/move

 Beneficiaries     GET /banks ; POST /beneficiaries/lookup ; list,
                   create, read, update, delete under
                   /beneficiaries

 Rules             List and create /rules ; read, update, delete
                   /rules/{id} ; POST /rules/{id}/activate ,
                   /pause




                                                                                          5/7
 Area             Endpoints

 Splits            POST /splits/preview , /splits/run ; GET
                  /splits , /splits/{id}

 Records           GET /dashboard , /transactions ,
                   /transactions/{id} ,
                   /transactions/{id}/receipt , /statements

 Settings          GET /notifications ; GET, PATCH /preferences ;
                   GET /export ; DELETE /me

 Admin            Auth, profile and password under /admin ; GET
                  /admin/stats , /users , /salaries ; GET, POST
                  /admin/payins ; GET /admin/payins/{id}

 System            POST /webhooks/monnify , /webhooks/dojah ; GET
                  /healthz


Errors use one shape: code , message , optional fields and request_id . Lists are
paginated. Money-moving requests require an Idempotency-Key header.



Frontend
   Public routes cover registration, sign-in, verification and password reset.
   Protected routes cover onboarding, dashboard, wallets, beneficiaries, rules, splits,
   transactions and settings.
   TanStack Query holds server data and refreshes pending items.
   Zod validates forms; the API validates everything again.
   The UI converts naira input to kobo without floating-point arithmetic.
   Every data screen has loading, empty and error states.


Security
   Argon2id passwords; secure, httpOnly, SameSite=Lax cookies; Origin checks on
   writes
   Hashed, expiring, single-use email and reset tokens
   Every query scoped to the signed-in user; separate admin middleware
   Rate limits on sign-in, resend, reset, KYC and account lookup



                                                                                          6/7
    Do not store raw BVN, NIN or liveness images; mask identifiers and account numbers
    Secrets in host environment variables, never in the web build or logs


Configuration and deployment
Environment variables: DATABASE_URL , APP_URL , SESSION_SECRET , MONNIFY_API_KEY ,
MONNIFY_SECRET_KEY , MONNIFY_CONTRACT_CODE , MONNIFY_WALLET_ACCOUNT ,
DOJAH_APP_ID , DOJAH_SECRET_KEY , BREVO_API_KEY , SENTRY_DSN .

Run migrations before starting a new API version. Render’s free service sleeps when idle,
so an external uptime ping on /healthz is planned. Logs are structured and include a
request ID.


Testing
    Unit: priority ties, rounding, insufficient funds, status calculation
    Integration: balanced ledger, duplicate webhooks, concurrent Run Now, timeout then
    success, failure and reversal
    Authorisation: unverified users, other users’ records, customer access to admin
    End to end: register, verify, create a rule, receive salary, view receipt


To confirm
    Monnify transfers without manual OTP, and a way to trigger test pay-ins from the app
    Liveness result delivery and webhook signature formats
    Whether pooled wallet funds are acceptable




                                                                                            7/7
