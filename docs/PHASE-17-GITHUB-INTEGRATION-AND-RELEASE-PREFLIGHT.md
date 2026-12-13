# PHASE 17 — GITHUB INTEGRATION AND RELEASE PREFLIGHT

**Date:** 2026-12-10 (local)  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce` (main only)  
**Working branch:** `fix/public-product-api-security-pr5-ci-remediation`  
**Vercel production branch:** `main`  
**No merge / no production deployment / no force push / no env changes / no Render deploy / no DB/provider changes**

## 1) Preservation

- Inspected Git status/diffs before action.
- Preserved Phase 15 changes and all unrelated untracked files.
- Unrelated untracked files preserved (not committed): `"e HEAD"`, `"ersAdminDocumentsbakery-ecommerce..."` (junk names), `test-results/`.
- Incidental build-generated change observed during verification: `next-env.d.ts` switched by Next build to `.next/types/...` (unstaged, not committed).
- No reset/clean/stash/overwrite.

## 2) Phase 15 commit + push (feature branch only)

### Intended files (only these committed)
- `proxy.ts`
- `tests/proxy.security.test.ts`
- `docs/PHASE-15-PRODUCTION-BLOCKER-REMEDIATION-REPORT.md`

### Mandatory tests rerun before commit/push
- Root TS (`pnpm exec tsc --noEmit --incremental false`): **PASS** (exit 0)
- Backend TS (`pnpm -C backend exec tsc --noEmit`): **PASS** (exit 0)
- Proxy security tests (5): **PASS** (5/5, exit 0) — includes prefetch fail-closed case
- Payment logging redaction test (`backend/tests/payment.logging.redaction.test.ts`, ephemeral local MongoMemoryServer, cached local binary only): **PASS** (1/1, exit 0)
- Frontend production build (`pnpm run build`): **PASS** (exit 0)

### Commit
- Message: `fix: resolve production build and admin prefetch security blockers`
- Commit SHA: `b31f7001b7c241055c4a5bde164ef48ba197afa7`
- Branch: `fix/public-product-api-security-pr5-ci-remediation` (feature branch only)

### Push verification
- Pushed to: `origin/fix/public-product-api-security-pr5-ci-remediation`
- Local SHA: `b31f7001b7c241055c4a5bde164ef48ba197afa7`
- Remote SHA: `b31f7001b7c241055c4a5bde164ef48ba197afa7`
- **MATCH: YES**

## 3) Draft PR against main

- PR: https://github.com/vishnukarthick2507/bakery-ecommerce/pull/7
- Number: #7
- State: OPEN (Draft)
- Base: `main`
- Head: `fix/public-product-api-security-pr5-ci-remediation`
- Head SHA: `b31f7001b7c241055c4a5bde164ef48ba197afa7`
- Title: `fix: resolve production build and admin prefetch security blockers`
- PR body includes: Phase 15 fixes, test evidence, security rationale, production deployment prerequisites, and explicit note that **no production release is authorized by this PR alone**.
- **Not merged.**

## 4) CI and Vercel preview (PR #7 head)

### GitHub Actions (run 48731184347, PR head `b31f7001b7c241055c4a5bde164ef48ba197afa7`)
- TypeScript typecheck: **SUCCESS**
- Backend unit & integration tests: **SUCCESS**
- Playwright end-to-end tests: **SUCCESS**

### Vercel
- Vercel status check: **FAILURE** (target URL points to Vercel environment-variables docs; not a Ready preview deployment).
- Ready Vercel preview deployment confirmed: **NO** (failure status; no preview marked Ready from this check).
- Production deployment: **NO** (not performed/confused).

## 5) PR #4 findings / public product API exposure investigation

### Existing PR #4
- PR #4: https://github.com/vishnukarthick2507/bakery-ecommerce/pull/4 (OPEN, DRAFT, NOT MERGED, `fix/api-product-data-access` -> `main`).
- PR #4 body reports active release blocker: live preview public product API responses still included internal `stock` despite source-side projection fix; origin identified as Render; exact Render service/deployed SHA/DB isolation unverified.

### Local source inspection (main repo, current branch)
- `backend/src/controllers/productController.ts` defines:
  - `PUBLIC_PRODUCT_FIELDS = "name slug description price category images availability preparationTime"`
- Public reads use `PUBLIC_PRODUCT_FIELDS`:
  - `GET /api/products` (list): `findQuery.select(PUBLIC_PRODUCT_FIELDS)` (line ~156)
  - `GET /api/products/slug/:slug`: `.select(PUBLIC_PRODUCT_FIELDS)` (line ~222)
  - `GET /api/products/:id`: `.select(PUBLIC_PRODUCT_FIELDS)` (line ~271)
- **Expected public response excludes:** `stock`, `cost`, `reorderLevel`, `leadTimeDays` — **YES in source**.
- Sensitive/internal fields (`stock`, `cost`, `reorderLevel`, `leadTimeDays`) exist in model/schema/admin flows but are not selected by the public product read projections.

### Live Render/backend deployment identity
- `render.yaml` (repo) configures service name `bakery-ecommerce-backend`, env `node`, branch `main`, start command `cd backend && npx tsx src/server.ts`.
- **Actual deployed Render service identity/SHA:** **NOT ACCESSIBLE/NOT VERIFIED** from this environment (no Render connector/API credentials/tool access). PR #4 previously reached same limit.
- **No backend deployment performed. No production data modified.**

### Conclusion (public API exposure)
- Source-level fix appears present for list/slug/id public reads.
- Live exposure reported by PR #4 remains an **open release blocker** until an isolated staging/target backend is identified and fresh unauthenticated responses for `GET /api/products`, `GET /api/products/slug/{slug}`, `GET /api/products/{id}` confirm `stock`, `cost`, `reorderLevel`, `leadTimeDays` are absent.

## 6) JWT_SECRET Vercel configuration mismatch investigation

### Evidence
- `vercel.json` maps `"JWT_SECRET": "@jwt-secret"` (and also maps backend/public URL keys).
- Vercel project env var names (Phase 16, values not exposed): `BACKEND_INTERNAL_URL` (Prod/Preview), `NEXT_PUBLIC_SITE_URL` (Prod), `NEXT_PUBLIC_GOOGLE_CLIENT_ID` (Prod/Preview), `NEXT_PUBLIC_API_URL` (Prod/Preview). **`JWT_SECRET` not present** in listed Vercel env vars.
- PR #7 Vercel status check failed with env-vars docs URL (consistent with missing/misconfigured env reference).
- `proxy.ts` behavior (current code): reads `process.env.JWT_SECRET`; if present performs local JWT signature/shape/admin-claim check, then still requires authoritative backend verification via `/api/auth/verify`. If absent, it skips local JWT fast-check but still performs authoritative backend verification and fails closed on verification unavailability.

### Decision / recommendation (no env change made)
- **Current architecture:** backend verification is authoritative and already fail-closed; `JWT_SECRET` is used for optional local fast-check/early reject in proxy.
- **Config risk:** `vercel.json` references `@jwt-secret` but Vercel env does not show `JWT_SECRET`; this can break Vercel builds/deployments (matches observed Vercel failure) or create ambiguous config.
- **Recommended decision (owner/Vercel admin action, not taken):** either (A) add the correct `JWT_SECRET` Vercel env/secret mapping consistent with backend admin JWT verification model, or (B) intentionally remove/adjust the `vercel.json`/proxy dependency if architecture decides Vercel must not hold JWT secret. This requires an explicit security/config decision; do not guess. **No environment variable added/changed.**

## 7) Remaining release blockers

1. **PR #7 not reviewed/merged** (draft; no release authorization).
2. **Vercel check failing / no Ready preview** for PR #7 head (likely env config mismatch, especially `JWT_SECRET` mapping).
3. **JWT_SECRET Vercel config mismatch unresolved** (decision + env/config change needed by authorized owner; not performed).
4. **Public product API live exposure blocker unresolved** (source fixed locally; deployed Render backend identity/SHA/DB isolation unverified; PR #4 evidence still indicates live `stock` exposure on preview backend origin).
5. **Production deploy prerequisites incomplete:** production branch is `main`; merge/promotion path needs review; Vercel production env/config must be confirmed; isolated staging verification required before release claims.
6. **Incidental local `next-env.d.ts` build-generated change** remains unstaged/uncommitted (not part of Phase 15 fix).

## 8) Safety statement

No merge, no production deployment, no force push, no production environment changes, no Render deployment, no database/provider modifications performed.
