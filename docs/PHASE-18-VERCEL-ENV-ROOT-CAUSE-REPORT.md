# PHASE 18 — VERCEL ENV ROOT-CAUSE REPORT

**Date:** 2026-12-10 (local)  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce` (read-only investigation)  
**PR:** #7 (Draft, OPEN) — https://github.com/vishnukarthick2507/bakery-ecommerce/pull/7  
**Branch / PR head:** `fix/public-product-api-security-pr5-ci-remediation` @ `b31f7001b7c241055c4a5bde164ef48ba197afa7`  
**No deploy / no commit / no push / no merge / no Vercel/source/env changes made.**

## 1) Exact failure (reported)

Vercel check failure:

`Environment Variable "NEXT_PUBLIC_API_URL" references Secret "backend-internal-url", which does not exist.`

Observed on PR #7 status check (Vercel, FAILURE, target URL pointed to Vercel environment-variables docs). No new Ready/preview deployment was created for the PR head (latest preview deployments in project list predate this PR).

## 2) Root cause

`vercel.json` uses **legacy Vercel Secret references** (`@secret-name`) in the top-level `env` block. Vercel tried to resolve `@backend-internal-url` as a Vercel Secret (legacy "secrets" feature) and failed because that secret does not exist.

The project’s actual backend URL values are configured as **Vercel Environment Variables** (project settings), not legacy Vercel Secrets. So the mapping is the wrong mechanism.

## 3) Relevant configuration (paths + line numbers)

### `vercel.json`
- Line 6-12 (`env` block):
  - Line 7: `"NEXT_PUBLIC_API_URL": "@backend-internal-url"`  ← **matches reported failure**
  - Line 8: `"NEXT_PUBLIC_SITE_URL": "@next-public-site-url"`
  - Line 9: `"NEXT_PUBLIC_GOOGLE_CLIENT_ID": "@next-public-google-client-id"`
  - Line 10: `"BACKEND_INTERNAL_URL": "@backend-internal-url"`
  - Line 11: `"JWT_SECRET": "@jwt-secret"`

### `next.config.mjs`
- Line 4-5: `backendUrl = process.env.BACKEND_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL`
- Line 7-14: throws in production if missing; falls back to `http://localhost:5000` in non-production.
- Line 28-35: rewrites `/api/:path*` to `${backendUrl}/api/:path*`.
- Uses normal `process.env` environment variables (no secret-reference syntax).

### `.env.example` (names only)
- Declares: `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, `BACKEND_INTERNAL_URL`, `JWT_SECRET`.

### `backend/.env.example` (names only)
- Backend-only vars (MONGODB_URI, JWT_SECRET, OTP_SECRET, Razorpay/Brevo/Cloudinary/WhatsApp etc.) — not Vercel frontend build vars.

## 4) Current Vercel env/secret mapping (names only; no values)

### Vercel project Environment Variables present (Phase 16 / CLI name listing)
- `BACKEND_INTERNAL_URL` — present (Production, Preview)
- `NEXT_PUBLIC_SITE_URL` — present (Production)
- `NEXT_PUBLIC_GOOGLE_CLIENT_ID` — present (Production, Preview)
- `NEXT_PUBLIC_API_URL` — present (Production, Preview)

### Vercel project Environment Variables NOT present
- `JWT_SECRET` — not present in Vercel env list (all envs checked)

### vercel.json legacy secret references (all `@...`, not Environment Variables)
- `@backend-internal-url` (used by NEXT_PUBLIC_API_URL and BACKEND_INTERNAL_URL)
- `@next-public-site-url`
- `@next-public-google-client-id`
- `@jwt-secret`

### Mismatch
`vercel.json` references legacy secrets that do not exist; Vercel already has same-named Environment Variables for 4 of 5 keys. The 5th (`JWT_SECRET`) is missing as an Environment Variable and also referenced as a missing legacy secret.

## 5) Why the Vercel build failed

- Vercel config parsing/secret resolution failed before a successful deployment build.
- `NEXT_PUBLIC_API_URL` in `vercel.json` line 7 references legacy secret `backend-internal-url`; that secret does not exist in Vercel Secrets.
- Because resolution fails at config/env binding stage, Vercel reports the env-vars error and the deployment does not become a Ready preview. This matches: PR #7 Vercel status FAILURE + no new preview deployment.

## 6) JWT_SECRET (separate investigation)

- **Not the reported failure.** The reported failure is on `NEXT_PUBLIC_API_URL` -> `@backend-internal-url` (line 7).
- **But it is a real config mismatch:** `vercel.json` line 11 references `@jwt-secret` (legacy secret) which would also fail resolution if reached; and `JWT_SECRET` is not present as a Vercel Environment Variable.
- **Runtime relevance:** `proxy.ts` reads `process.env.JWT_SECRET` for optional local JWT signature/shape/admin-claim fast-check, then still performs authoritative backend verification via `/api/auth/verify` and fails closed when verification is unavailable. So missing JWT_SECRET does not bypass backend verification in current code, but removes local fast rejection/defense-in-depth and leaves config inconsistent.
- **Recommendation:** handle as a separate explicit owner security/config decision. Do not guess or change.

## 7) Recommended correction (safest)

**Safest correction (owner-authorized, not applied):** remove the legacy `env` block from `vercel.json` (lines 6-12) and rely on Vercel Project Environment Variables (already configured for 4/5 names) per environment. Keep `next.config.mjs`/code unchanged.

Why safest:
- Aligns with modern Vercel Environment Variables already present.
- Removes all 4 missing legacy-secret references at once.
- Avoids creating legacy secrets.
- Keeps runtime variable names unchanged (`NEXT_PUBLIC_API_URL`, `BACKEND_INTERNAL_URL`, etc.).

**Before applying (decision required):**
- Confirm `JWT_SECRET` should exist as a Vercel Production/Preview Environment Variable (name only) for proxy local-check parity, or intentionally decide it is not required in Vercel. Current code works without it but with reduced local check.
- Confirm `NEXT_PUBLIC_SITE_URL` is set for Preview if needed (currently seen as Production only).
- Confirm no other deployment depends on legacy Vercel Secrets named `@backend-internal-url` etc.

**Not recommended:** creating legacy Vercel Secrets with `@` names unless intentionally using legacy secret model.

## 8) Impact on preview/production

- **Current state:** both preview and production deployments that use this `vercel.json` will fail config/secret resolution.
- **After removing legacy `env` block (if env vars are correctly set per environment):** Vercel will use project Environment Variables. Production has required 4 vars; Preview has 3 of 4 (`NEXT_PUBLIC_SITE_URL` missing in Preview listing). `JWT_SECRET` missing in both.
- **No code behavior change** from removing vercel.json env mapping itself; only config source changes.

## 9) Required owner action (no action taken)

1. Decide JWT_SECRET handling for Vercel (add env var or intentionally omit with documented acceptance).
2. Authorize removal of legacy `vercel.json` `env` block (or equivalent safe mapping change).
3. Confirm Preview/Production env var presence for required names.
4. After authorized change, commit/push via normal flow and verify Vercel preview becomes Ready for PR head.
5. Re-check public product API exposure blocker (Render backend identity/SHA) separately before any production release.

## 10) Verification steps after an authorized change

- Vercel preview deployment for PR head becomes **Ready** (not just status check).
- Build log shows no missing-secret resolution error.
- Preview smoke test (safe): homepage, product list/detail, login/register, cart/checkout, admin login load. No real orders/payments/customer-data mutations.
- Confirm `/api/products`, `/api/products/slug/{slug}`, `/api/products/{id}` responses on the deployed backend origin omit `stock,cost,reorderLevel,leadTimeDays` (separate backend blocker).
- Confirm admin prefetch fail-closed behavior remains intact (already fixed in source).

## Evidence summary

- Failing mapping: `vercel.json:7` `NEXT_PUBLIC_API_URL -> @backend-internal-url` (legacy secret, missing).
- Same legacy pattern also at `vercel.json:8-11`.
- Runtime expects normal env vars: `next.config.mjs:4-5,32`.
- Vercel env vars exist (names): `NEXT_PUBLIC_API_URL`, `BACKEND_INTERNAL_URL`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID`; `JWT_SECRET` missing.
- PR #7 Vercel status: FAILURE; no new preview deployment created.
