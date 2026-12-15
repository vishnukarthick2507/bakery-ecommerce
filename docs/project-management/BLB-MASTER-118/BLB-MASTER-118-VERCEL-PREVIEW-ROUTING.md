# BLB-MASTER-118 — Vercel Preview Routing

**Date:** 2026-12-04  
**Mode:** STRICTLY READ-ONLY

## Evidence

| Check | Finding | Status |
|---|---|---|
| Vercel frontend project | `bakery-ecommerce` (local `.vercel/repo.json`, IDs redacted) | VERIFIED |
| `BACKEND_INTERNAL_URL` name/target presence | Present for Preview and Production (BLB-116 metadata, no values) | PARTIALLY VERIFIED |
| `NEXT_PUBLIC_API_URL` name/target presence | Present for Preview and Production (BLB-116 metadata) | PARTIALLY VERIFIED |
| `NEXT_PUBLIC_SITE_URL` | Production present, Preview missing (BLB-116 metadata) | PARTIALLY VERIFIED |
| Actual Preview backend destination hostname | Not safely verifiable without exposing value | UNKNOWN |
| Actual Production backend destination hostname | Not safely verifiable without exposing value | UNKNOWN |
| Whether Preview targets `https://bakery-ecommerce-staging.onrender.com` | Unknown (value not inspected) | UNKNOWN |
| Whether Preview targets production backend | Unknown | UNKNOWN |
| Fallback behavior | `next.config.mjs` uses `BACKEND_INTERNAL_URL || NEXT_PUBLIC_API_URL`; middleware and auth-me route also use same fallback. Conflict possible if values differ. | VERIFIED (code) |
| PR #4 Vercel preview | SUCCESS on 2026-12-02 (Vercel status context success) | VERIFIED |
| PR #5/#6 Vercel preview | FAILURE due legacy `vercel.json` secret alias (`@backend-internal-url`) — config parsing issue, not backend routing proof | VERIFIED |

## Assessment

- Code supports a single backend URL resolution pattern; it does not select staging vs prod automatically by environment.
- Vercel Preview/Production env vars exist by name, but their destinations are unknown.
- Therefore we **cannot confirm** Preview routes to staging backend.
- If Preview points to production Render backend, staging isolation is defeated regardless of separate staging Render service.

## Verdict

**UNVERIFIED.** Vercel Preview-to-staging-backend routing is not proven. Owner must confirm (by hostname only, not secret values) that Preview `BACKEND_INTERNAL_URL`/`NEXT_PUBLIC_API_URL` point to `bakery-ecommerce-staging.onrender.com` and Production points to `https://bakery-ecommerce-txuz.onrender.com`.