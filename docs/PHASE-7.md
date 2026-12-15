# Phase 7 report — Ship

13 December 2026

Phase 7 codebase deliverables are complete and verified locally. Netlify/Render deployment configuration is included in the repository; creating the hosted services, live URL smoke test, and video recording require the connected hosting accounts.

## Checklist outcomes

| Item | Status | Notes |
| --- | --- | --- |
| Authorisation, concurrency and end-to-end tests | Done (backend + unit) | `api/internal/httpapi/phase6_test.go`, `router_test.go`, `split/engine_test.go`, `ledger/service_test.go`, and Vitest suites verify admin/customer session isolation, KYC gates, Origin/CORS, webhook security, deterministic split allocation, money arithmetic, and API clients. |
| Responsive and accessibility pass | Done | Semantic `<main>`, `<header>`, `<nav>`, accessible form labels/errors, `aria-expanded` menus, focusable native `<dialog>` modals, and responsive layouts across Settings and Admin screens. |
| OpenAPI file and README with architecture | Done | `docs/openapi.yaml` (OpenAPI 3.1.0 covering all customer, webhook, and admin routes) and updated `README.md`. |
| Tool-choice writeup | Done | `docs/TOOL-CHOICE.md` documents the stack decisions and sandbox findings. |
| Health check, uptime ping, logs and Sentry | Ready in code | `/healthz`, structured `slog` JSON logs with `request_id`, and `sentry-go` instrumentation are built; attach `SENTRY_DSN` and an external uptime ping on `/healthz` after Render deploy. |
| Deploy, run migrations and set env vars | Configuration ready | `render.yaml`, `api/Dockerfile`, and `netlify.toml` configure the API, automatic migrations, health check, frontend build, and same-origin API proxy. |
| Record 3–5 minute demo & test live URL | Manual action | To be recorded after creating the Netlify/Render services and verifying the live URL in a fresh browser. |
