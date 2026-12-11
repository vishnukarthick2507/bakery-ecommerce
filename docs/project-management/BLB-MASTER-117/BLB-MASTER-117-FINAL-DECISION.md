# BLB-MASTER-117 — Final Decision

**Date:** 2026-12-04  
**Mode:** STRICTLY READ-ONLY

## Decision

**A. ARCHITECTURE VERIFIED**

Hosting and JWT/environment ownership are sufficiently established from repo evidence to prepare a safe, minimal remediation plan. (Backend live env values remain unverified without Render dashboard access, but architecture/ownership is clear.)

## Hosting provider/service identification

- **Frontend:** Vercel project `bakery-ecommerce` (`.vercel/repo.json`, redacted IDs). Preview + Production deployments.
- **Backend:** Render web service `bakery-ecommerce-backend` (`render.yaml`, region oregon, branch main, Node). Public URL referenced in docs: `https://bakery-ecommerce-txuz.onrender.com`.
- **DB:** MongoDB via `MONGODB_URI` (provider/account unverified).

## Frontend/backend architecture

- Split deployment: Vercel frontend + Render backend.
- Frontend proxies `/api/*` and server-side auth calls to backend via `BACKEND_INTERNAL_URL` / `NEXT_PUBLIC_API_URL` fallback.
- Backend owns JWT issuance/verification and business APIs.

## JWT creation and verification flow

- Backend creates/signs/verifies JWTs with `JWT_SECRET`.
- Frontend middleware optionally does local admin JWT pre-check only if `JWT_SECRET` exists, but always falls back to backend `/api/auth/verify` for authoritative admin verification.
- Customer auth is backend-verified via proxied `/api/auth/me`/auth endpoints.
- Frontend does not need its own `JWT_SECRET` copy for correctness with current code; backend does.

## Missing/attention variables by service/environment

| Service/Env | Missing / attention |
|---|---|
| Vercel Preview | `NEXT_PUBLIC_SITE_URL` missing. `JWT_SECRET` missing (optional for current code). Confirm backend URL points to intended non-prod backend if isolation required. |
| Vercel Production | `JWT_SECRET` missing (optional). Confirm backend URL correctness. |
| Render backend (prod) | `JWT_SECRET`/other secrets declared in render.yaml but live dashboard values UNVERIFIED. |
| Render preview/staging backend | No service evidenced. |

## Preview/Production isolation assessment

- **Risk (HIGH, unverified):** only one Render backend service evidenced; Vercel Preview may target same backend as Production. No separate preview DB evidenced.
- **Confirmed fallback risk:** backend notification links default to production site URL when `NEXT_PUBLIC_SITE_URL` missing.

## Security concerns

- Legacy `vercel.json` secret aliases still break Vercel deploy parsing (BLB-115/116).
- Do not add `JWT_SECRET` to frontend unless intentionally required; sharing increases exposure.
- If frontend JWT_SECRET is set, it must exactly match backend secret.
- Preview-to-production backend coupling is an operational/data risk.

## Evidence limitations

- No Render dashboard/API access; backend live env values unknown.
- No Vercel env values inspected.
- No production/preview backend URL values compared.
- No DB environment separation verified.

## Exact next implementation mission

Owner-approved minimal mission: (1) confirm Render backend has `JWT_SECRET` and other required secrets; (2) decide frontend JWT_SECRET = omit (recommended for current code) or set matching backend secret; (3) add/confirm `NEXT_PUBLIC_SITE_URL` for Vercel Preview; (4) confirm Preview backend isolation (separate Render preview/staging service + env) or explicitly accept shared-backend risk; (5) then implement BLB-115 minimal `vercel.json` cleanup on fresh branch from `origin/main` removing legacy `@secret` aliases only, verify Vercel preview. No code/auth architecture change required.