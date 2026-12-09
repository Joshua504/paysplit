# Phase 2 report — Auth and onboarding

9 December 2026

Phase 2 is complete. A new user can create an account, verify their email with a six-digit code, sign in, edit their profile, verify a BVN or NIN, complete a camera liveness check and reach **approved** KYC status. Sign-out, resend, forgot-password and reset-password also work.

## Checklist outcomes

| Checklist item | Status | Evidence |
| --- | --- | --- |
| Register, verify email and resend | Done | Register creates the user and a hashed 10-minute OTP; `/verify-email` consumes it once and starts a session; `/resend` invalidates old codes and issues a new one. |
| Sign in, sign out and password reset | Done | Argon2id login, 30-day revocable session cookie, logout, 30-minute single-use reset token, and all sessions revoked on reset. |
| Sessions, Origin checks and rate limits | Done | Hashed session tokens, httpOnly/SameSite cookies, Origin checks on writes, CORS allowlist, fixed-window limits on register/login/resend/forgot/reset/KYC. |
| Profile, BVN or NIN, liveness and KYC statuses | Done | Profile phone/country saved; Dojah BVN validation and NIN lookup; Dojah ML liveness; status endpoint returns not started, in progress, action required, approved and the next step. |
| Block restricted actions in the backend | Done | `requireApprovedKYC` middleware returns `403 kyc_required`; covered by tests. Money routes in Phase 3 will mount behind it. |
| Build the sign-up and onboarding screens | Done | Login, create account, check email, forgot/reset, account success, profile basics, identity, liveness and identity-approved screens from the Figma frames. |

**Exit check:** a new user can register and reach approved status — verified end-to-end against Neon and Dojah sandbox.

## API added

| Method and path | Purpose |
| --- | --- |
| `POST /api/v1/auth/register` | Create account and email a six-digit code |
| `POST /api/v1/auth/verify-email` | Consume OTP, mark email verified, start session |
| `POST /api/v1/auth/resend` | Replace the active verification code |
| `POST /api/v1/auth/login` | Password sign-in, sets session cookie |
| `POST /api/v1/auth/logout` | Revoke current session and clear cookie |
| `POST /api/v1/auth/forgot-password` | Always 202; email a reset link when the account exists |
| `POST /api/v1/auth/reset-password` | Consume reset token, update password, revoke sessions |
| `GET /api/v1/me` | Current user |
| `PATCH /api/v1/me` | Names, phone and country |
| `GET /api/v1/kyc/status` | Latest KYC status and next step |
| `POST /api/v1/kyc/identity` | Validate BVN/NIN with Dojah and store a masked record |
| `POST /api/v1/kyc/liveness` | Check a selfie with Dojah and approve or return action required |

## Security

- **Passwords:** Argon2id, 64 MiB, 3 iterations, 2 lanes, 16-byte salt, 32-byte key. Minimum 8 characters with a letter and a number.
- **Sessions:** 32 random bytes, only SHA-256 hashes stored, 30-day expiry, cookie `ps_session` is httpOnly, SameSite=Lax and Secure in production.
- **OTP:** six digits, HMAC-SHA256 bound to the email with `SESSION_SECRET`, 10-minute expiry, five attempts, one active code per user.
- **Reset:** 32-byte single-use token hashed at rest, 30-minute expiry, all sessions revoked on use.
- **Rate limits:** register 5/hour/IP and 3/hour/email; login 20/15 min/IP and 10/15 min/email; resend 10/hour/IP and 3/15 min/email; forgot 10/hour/IP and 3/15 min/email; reset 10/15 min/IP; KYC identity 5/hour/user; liveness 10/hour/user.
- **Enumeration:** resend and forgot always return 202; login uses a dummy Argon2 check for unknown emails.
- **PII:** raw BVN/NIN and selfie images are never persisted. The database stores a masked identifier, a keyed hash for audit, Dojah decisions and liveness probability.
- **Authorisation:** `/me` and all KYC routes require a session; protected web routes require `/me` to succeed; money-moving routes have an approved-KYC gate ready for Phase 3.

## Start-to-finish evidence

Backend, against live Neon and Dojah sandbox:

```
POST /auth/register            201
POST /auth/verify-email        200  (session cookie set)
GET  /me                       200  email_verified=true
PATCH /me                      200  phone +2348034567890
POST /kyc/identity             200  matched · 2*******222
POST /kyc/liveness             200  approved
GET  /kyc/status               200  approved · next_step=complete
POST /auth/login               200
POST /auth/logout              204
POST /auth/forgot-password     202
POST /auth/reset-password      204
POST /auth/login (new pass)    200
```

Browser end-to-end (Playwright, 430 × 900):

- Register with First Name, Last Name, Email, Password and Confirm Password
- OTP read from the development log and accepted
- Account success screen → Continue to KYC
- Profile basics with Nigerian phone
- BVN `22222222222` matched
- Liveness selfie uploaded through the camera/upload fallback → approved
- Identity Approved screen → Setup Checklist placeholder → dashboard
- Unverified banner disappears after approval
- Logout and login with the new password
- Forgot/reset flow with a new password
- Unauthenticated `/dashboard` redirects to `/login`
- Desktop layouts checked at 1440 × 951 against the Web App design frames
- No horizontal overflow at 390 px on auth, KYC or route-guard screens

## Tests

- `go test ./...` — auth hashing and policy, OTP/token hashing, Dojah client parsing, rate limiter, approved-KYC middleware, Origin/CORS and webhook security.
- `npm run test:run` — money parsing/formatting.
- `npm run lint`, `npm run build`, `go vet`, `go build`.
- Live API and browser flows above.

## Design notes and deliberate deviations

1. **Password fields added to Create Account.** The Web App modal only has first name, last name and email, but the login modal needs a password and the PRD requires password + confirmation. The fields sit in the same visual language.
2. **Liveness is a custom camera capture, not the hosted Dojah widget.** It matches the supplied desktop camera frame and green face guide. The selfie is checked by Dojah's `/ml/liveness` endpoint server-side; a widget result lookup adapter also exists. This verifies liveness but does not perform a BVN-photo face match. That stronger check would require holding the raw BVN/NIN between steps, which the PRD forbids.
3. **Salary income screen is deferred.** The Figma flow continues to employer, salary amount and payday, but those belong to Phase 3 salary-account provisioning. The KYC-complete CTA currently lands on a small “Setup Checklist” placeholder.
4. **Landing page.** The public `/` route is the Web App design hero with the nav, headline, store badges and laptop artwork. Auth modals close back to it.
5. **Dashboard date and name are live.** The Figma dashboard has fixed “Paul” data; the implemented page uses the signed-in user's first name and today's date. Sample financial figures remain until Phase 3.
6. **Web design correction.** The first Phase 2 pass used the App Design mobile frames. After review, the Web App design Authentication and KYC sections were pulled into `docs/figma/web-app/` and the UI was rebuilt as desktop modals and the two-column KYC layout.

## Blockers and follow-ups

- **Email provider.** SendPulse, Mailgun and Brevo adapters exist with priority SendPulse → Mailgun → Brevo. Add the credentials for whichever account you want to use, plus a verified sender/domain. Until a provider is active, OTPs/reset links remain available in the development log. Brevo is currently blocked by account activation (`403 SMTP account is not yet activated`).
- **Camera access** requires HTTPS outside localhost. The upload fallback keeps the flow usable.
- **Dojah production credits** and a live API key/base URL are needed for go-live; sandbox BVN/NIN/liveness all work.
- **Sentry DSN** is still empty; errors currently go to structured logs.
- **Admin auth** remains Phase 6.

## Phase 3 inputs

Phase 2 leaves the salary account ready for Phase 3:

- Authenticated and approved users exist.
- The session middleware exposes the current user to every query.
- The approved-KYC gate is ready for wallet, beneficiary, rule and transfer routes.
- Profile has names, email, phone and country.
- `salary_accounts` already stores provisioning status and salary day.
- The dashboard shell and auth visual language are established.

Phase 3 should provision the Monnify reserved account, write the ledger, add wallets/beneficiaries and save the salary day.
