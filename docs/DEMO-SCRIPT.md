# PaySplit Demo Video Script (3–5 minutes)

Target length: about 4 minutes. Record against the deployed URL once it is working, using a dedicated demo account and non-sensitive demo data. Keep the walkthrough read-only: do not initiate real transfers, create test pay-ins against production, or show real users' personal/financial information, passwords, cookies, or provider credentials.

## Before recording

- Confirm the public frontend and its `/healthz` proxy both work; open the deployed URL in a clean browser session.
- Use a demo account whose KYC/setup state is already suitable for the screens you plan to show. Do not display BVN, NIN, account numbers, email OTPs, or other private details.
- Prepare sample wallets, beneficiaries, split rules, and transaction history ahead of time; avoid mutating the live demo during recording.
- Hide browser bookmarks and notifications. Use a readable browser zoom and capture at 1080p if available.
- If a section is unavailable in the deployed sandbox, briefly state that provider capability is sandbox-limited rather than implying it works live.

## Timed walkthrough

### 0:00–0:25 — Introduction

Show the landing page and introduce PaySplit as a Nigeria-focused salary allocation product. Explain the core idea: when salary is confirmed, active rules allocate funds to savings wallets and chosen beneficiaries, while the remainder stays in the salary account.

### 0:25–1:05 — Sign-in and dashboard

Sign in to the prepared demo account without showing or narrating the password. Show the dashboard summary, cash-flow visualization, salary partition, and wallet/activity panels. Mention that the dashboard is backed by the API rather than static mock cards.

### 1:05–1:45 — Destinations

Open Destinations and briefly show a savings wallet and a beneficiary. Explain the distinction: wallets hold allocated savings inside the product, while beneficiaries represent supported bank recipients. Avoid exposing full account numbers or personal identifiers.

### 1:45–2:25 — Split rules

Open Split Rules and show an existing rule's destination, fixed/percentage allocation, priority, and status. Explain that percentage rules use the original salary and the split engine skips allocations that cannot be fully funded. Do not activate or change a rule during the recording.

### 2:25–3:05 — Splits and transaction history

Show the salary-allocation history and Transactions search/category filters. Open a receipt or detail panel only if it contains safe demo data. Explain that money amounts are represented as integer kobo and that ledger postings are balanced and append-only.

### 3:05–3:35 — Settings or admin (optional)

Choose one short view: show user settings without saving changes, or show the admin overview using synthetic/demo records. Do not open real user profiles or reveal personal data. Skip this section if no sanitized demo data is available.

### 3:35–4:00 — Architecture and close

Summarize the stack: React/TypeScript frontend, Go API, PostgreSQL ledger, and sandbox integrations for Monnify and Dojah. State clearly that the recording uses a sandbox/demo environment and that production disbursements require provider approval. End on the product dashboard or landing page.

## Final checks

- Keep the exported video between 3 and 5 minutes; remove pauses and accidental sensitive information.
- Use an unlisted/private share link if the assessment does not require public video access, and add that link to the submission notes.
- Do not claim a live deployment, production payout, or provider approval unless each has been independently verified.