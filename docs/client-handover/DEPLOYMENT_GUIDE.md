# Bluebell Bakehouse — Deployment Guide

## 1. Hosting Targets
- **Frontend (Vercel):** `https://bakery-ecommerce-topaz.vercel.app` (`vercel.json` specifies `pnpm --frozen-lockfile`, Next.js framework).
- **Backend Staging (Render):** `https://bakery-ecommerce-staging.onrender.com`
- **Backend Production (Render):** `https://bakery-ecommerce-txuz.onrender.com` (`render.yaml` defines `bakery-ecommerce-backend`, `cd backend && pnpm install --frozen-lockfile`, `cd backend && npx tsx src/server.ts`).

## 2. Pre-Deployment Requirements
1. **GitHub PR #4:** Push approved local commits (`b862320`, `9268d65`) after review, verify GitHub Actions CI passes (`typecheck`, `frontend-production-build`, `backend-tests`, `playwright-e2e`), and merge PR #4 only after owner approval.
2. **Vercel Configuration Fix (Current Blocker):**
   - Resolve the missing `backend-internal-url` secret reference on `NEXT_PUBLIC_API_URL`.
   - Set `BACKEND_INTERNAL_URL` and `NEXT_PUBLIC_API_URL` per environment in Vercel Project Settings:
     - **Preview / Staging:** `https://bakery-ecommerce-staging.onrender.com`
     - **Production:** `https://bakery-ecommerce-txuz.onrender.com`
3. **Render Configuration:**
   - Ensure separate Staging and Production Render services point to isolated MongoDB Atlas databases/clusters and use `NODE_ENV=production`.
   - Set `CORS_ORIGIN` to the exact Vercel frontend origin(s) for each environment.
4. **Post-Deploy Verification:**
   - Check `GET <backend-url>/health` returns `200` with DB ready.
   - Run `node scripts/health-check.mjs` against target URLs and complete staging UAT before any production cutover.
