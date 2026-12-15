# BLB-MASTER-117 — Environment Ownership Matrix

**Date:** 2026-12-04  
**Mode:** STRICTLY READ-ONLY (no values)

| Variable | Frontend Vercel | Backend Render | Preview | Production | Required? | Evidence / status |
|---|---|---|---|---|---|---|
| `BACKEND_INTERNAL_URL` | Present (name/target only) | Not used by backend app itself | Present (Vercel) | Present (Vercel) | YES for frontend server-side rewrites/middleware/auth-me proxy | Vercel inventory BLB-116; used by `next.config.mjs`, `middleware.ts`, `app/api/auth/me/route.ts`. Value correctness unknown. |
| `NEXT_PUBLIC_API_URL` | Present (name/target only) | Not used | Present | Present | CONDITIONAL fallback if `BACKEND_INTERNAL_URL` missing | Same code paths as fallback. Public-named but server-side usage. |
| `JWT_SECRET` | **Missing** in Vercel env inventory | Declared required (`render.yaml` sync:false) but dashboard value UNVERIFIED | Frontend: missing. Backend preview: no preview backend service evidenced | Frontend: missing. Backend prod: UNVERIFIED | YES on backend. OPTIONAL on frontend (only for middleware local pre-check; middleware falls back to backend verify) | Backend `getJwtSecret()` requires it. Vercel missing (BLB-116). Render live config unknown. |
| `NEXT_PUBLIC_SITE_URL` | Present (name/target only) | Also referenced by backend notification/email link builders | **Missing** on Vercel | Present on Vercel | Recommended frontend+backend canonical URL; backend has prod fallback | Vercel inventory BLB-116; frontend layout/robots; backend services use fallback prod URL. |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | Present (name/target only) | Not evidenced | Present | Present | UNVERIFIED/possibly unused | No source usage found by grep; only env/docs/vercel.json. |

## Ownership summary

- **Frontend-only (Vercel):** `BACKEND_INTERNAL_URL` (server-side), `NEXT_PUBLIC_API_URL` fallback, `NEXT_PUBLIC_SITE_URL` public metadata, `NEXT_PUBLIC_GOOGLE_CLIENT_ID` if used.
- **Backend-only (Render):** `MONGODB_URI`, `OTP_SECRET`, Razorpay/Brevo/Cloudinary/admin email secrets, and `JWT_SECRET` (authoritative).
- **Shared only if chosen:** `JWT_SECRET` would need to be identical on frontend and backend only when frontend local JWT verification is desired. Current code does not require frontend copy.
- **Both may read but differently:** `NEXT_PUBLIC_SITE_URL` is used by frontend and backend code (backend has fallback).

## Isolation concerns

- Single Render backend service (`branch: main`) — no preview backend evidenced. Vercel Preview likely points to same backend URL unless configured differently (unknown).
- This creates Preview->Production backend/data coupling risk.