# Figma references

Source file: **PaySplit** (`lvhOGOmnrBQYJDRNdbIP9D`)

The SVG files in this folder are exported reference frames. They are documentation only and are not shipped in the web build. `FIGMA_TOKEN` lives in the gitignored `.env`; never commit it.

## Exports

| File | Figma node | Screen |
| --- | --- | --- |
| `dashboard.svg` | frame containing `6003:23395` | Desktop dashboard |
| `phase-2/01-splash.svg` | `6119:2154` | Splash |
| `phase-2/02-login.svg` | `6528:2941` | Login |
| `phase-2/03-create-account.svg` | `6127:2805` | Create Account |
| `phase-2/04-otp-verification.svg` | `6127:3256` | Check Your Email |
| `phase-2/05-account-success.svg` | `6143:2143` | Account Creation Success |
| `phase-2/06-forgot-password.svg` | `6565:9296` | Forgot Password |
| `phase-2/07-reset-password.svg` | `6565:9532` | Reset Password |
| `phase-2/08-kyc-basics.svg` | `6146:3479` | Profile Basics |
| `phase-2/09-kyc-identity.svg` | `6155:6115` | Identity Verification |
| `phase-2/10-kyc-liveness.svg` | `6166:8823` | Liveness |
| `phase-2/11-kyc-success.svg` | `6166:8980` | Identity Approved |
| `phase-2/12-salary-info.svg` | `6365:12847` | Salary Income (Phase 3) |

The original link node `6003:23395` is a small rectangle named “Revenue bar”, not a full frame. The exported `dashboard.svg` is the desktop frame used as the visual source of truth.

## Pulling more frames

```
GET https://api.figma.com/v1/files/{key}/nodes?ids={node}
GET https://api.figma.com/v1/images/{key}?ids={node}&format=svg&scale=1
```

Use `X-Figma-Token: $FIGMA_TOKEN`. Node IDs use a colon (`6003:23395`) in the API; the share URL displays a dash (`6003-23395`).
