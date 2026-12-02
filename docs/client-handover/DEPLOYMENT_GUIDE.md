# Bluebell Bakehouse — Deployment Guide

## 1. Hosting Targets
- **Frontend (Vercel):** `https://bakery-ecommerce-topaz.vercel.app` (`vercel.json` specifies `pnpm --frozen-lockfile`, Next.js framework).
- **Backend Staging (Render):** `https://bakery-ecommerce-staging.onrender.com`
- **Backend Production (Render):** `https://bakery-ecommerce-txuz.onrender.com` (`render.yaml` defines `bakery-ecommerce-backend`, `cd backend && pnpm install --frozen-lockfile`, `cd backend && npx tsx src/server.ts`).

## 2. Pre-Deployment Requirements
1. **GitHub PR #4:** PR #4 is OPEN/DRAFT with approved commits pushed to head `c413793...`. Verify CI on latest head, obtain owner approval, then merge/deploy per approved path. Do not merge without explicit approval.
2. **Vercel Configuration Fix (Current Blocker):**
   - Resolve the missing `backend-internal-url` secret reference on `NEXT_PUBLIC_API_URL`.
   - Set `BACKEND_INTERNAL_URL` and `NEXT_PUBLIC_API_URL` per environment in Vercel Project Settings:
     - **Preview / Staging:** `https://bakery-ecommerce-staging.onrender.com` (or approved isolated staging backend)
     - **Production:** `https://bakery-ecommerce-txuz.onrender.com`
3. **Render Configuration:**
   - Ensure separate Staging and Production Render services point to isolated MongoDB Atlas databases and use `NODE_ENV=production`.
   - Staging must use dedicated DB `bakery_staging`; production DB `test` must not be used by staging.
   - Set `CORS_ORIGIN` to the exact Vercel frontend origin(s) for each environment.
4. **Staging Safety Mode (required before staging UAT on Atlas):**
   - Set `STAGING_SAFE_MODE=true` on staging only.
   - Keep `UAT_SAFE_MODE=false` on Atlas staging (UAT_SAFE_MODE is local-only and rejects Atlas/SRV targets).
   - `STAGING_SAFE_MODE` fail-closes external side effects: real email/WhatsApp blocked, live Razorpay keys rejected (`rzp_test_...` required), and unsafe/prod DB targets rejected.
   - Do not enable `STAGING_SAFE_MODE` on production. Do not enable both safety modes.
5. **Post-Deploy Verification:**
   - Check `GET <backend-url>/health` returns `200` with DB ready.
   - Verify public product endpoints (`/api/products`, `/api/products/slug/:slug`, `/api/products/:id`) do not expose `stock,cost,reorderLevel,leadTimeDays`.
   - Run `node scripts/health-check.mjs` against target URLs and complete staging UAT before any production cutover.
