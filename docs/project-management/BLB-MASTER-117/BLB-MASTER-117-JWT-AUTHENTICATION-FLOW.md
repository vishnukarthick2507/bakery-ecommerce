# BLB-MASTER-117 — JWT Authentication Flow

**Date:** 2026-12-04  
**Mode:** STRICTLY READ-ONLY

## Source evidence

- `middleware.ts` (Next.js edge middleware)
- `backend/src/config/jwt.ts`
- `backend/src/middleware/auth.ts`
- `backend/src/routes/authRoutes.ts`
- `backend/src/controllers/authController.ts` (admin login/verify/adminMe/logout)
- `backend/src/controllers/customerAuthController.ts` (customer token sign/verify paths)
- `app/api/auth/me/route.ts`

## Flow (verified)

### Token creation (signing)
- **Backend signs JWTs** using `getJwtSecret()` (`process.env.JWT_SECRET`, min 32 chars) from `backend/src/config/jwt.ts`.
- Admin login (`authController.adminLogin`) signs admin token (`adminId`, `username`, `role`, `tokenVersion`) with 7d expiry, sets `admin-token` httpOnly cookie.
- Customer flows (`customerAuthController`) sign customer tokens (`customerId`, `accountType=CUSTOMER`, `tokenVersion`) with 7d expiry, set `customer-token` cookie; also short-lived OTP/registration/reset proof tokens.
- **Frontend does not sign JWTs.**

### Token verification
- **Backend verifies JWTs** via `jwt.verify(token, getJwtSecret())` in `authenticateAdmin`, `resolveCustomerToken`, `verifyToken`, `adminMe`, customer flows.
- Backend also checks DB tokenVersion/active status (admin/customer) after decode.
- **Frontend middleware (optional local check)**: for `/admin` routes (except `/admin/login`), reads `admin-token` cookie. If `process.env.JWT_SECRET` exists, it locally `jwtVerify`s signature and checks basic admin claims (rejects missing adminId / CUSTOMER). It then **always** calls backend `GET /api/auth/verify` for authoritative version-aware verification. If `JWT_SECRET` is absent, it skips local check and still calls backend verify.
- `app/api/auth/me/route.ts` proxies to backend `/api/auth/me` server-side (no local JWT verification).

## Answers to required questions

1. **Where are JWTs created?** Backend controllers (`authController`, `customerAuthController`).
2. **Which service signs them?** Backend (Render) only.
3. **Which service verifies them?** Backend authoritatively; frontend middleware optionally pre-checks admin tokens locally.
4. **Does middleware use local `JWT_SECRET` verification?** Yes, only when `JWT_SECRET` is configured and only for admin-route local pre-check.
5. **What happens when middleware has no `JWT_SECRET`?** It skips local cryptographic pre-check and proceeds to backend `/api/auth/verify` over HTTP using `BACKEND_INTERNAL_URL`/`NEXT_PUBLIC_API_URL` fallback. On backend verify error/network failure it redirects (except prefetch cases). 
6. **Does backend verification fallback work for both admin and customer authentication?** Admin: yes (middleware uses `/api/auth/verify`; route handlers also use backend auth). Customer: customer auth is not handled by middleware local JWT check; customer session resolution goes through backend (`/api/auth/me` proxy -> backend auth chain). So backend verification is the actual authority for both.
7. **Does backend require same secret used by frontend middleware?** Yes, if frontend middleware performs local JWT verification. If frontend has no `JWT_SECRET`, it does not verify locally and no frontend copy is needed for correctness.
8. **Is JWT secret configured on backend hosting provider?** UNKNOWN (Render dashboard not inspected). `render.yaml` declares `JWT_SECRET` `sync: false` (expected in dashboard). Backend code requires it.
9. **Does frontend need its own copy of the secret, or can it safely use backend verification?** For current code, frontend can function without local `JWT_SECRET` because middleware falls back to backend `/api/auth/verify` (and customer path is backend-proxied). Local copy is an optimization/defense-in-depth only; it must match backend secret exactly if set. **Safest minimal option:** keep JWT_SECRET authoritative on backend; omit from frontend unless deliberately wanted.
10. **Are Preview and Production authentication environments isolated?** UNVERIFIED. No preview backend service defined in repo. If Vercel Preview points to production Render backend (common with single BACKEND_INTERNAL_URL), auth/data are shared with production.

## Security notes

- Shared secret across services increases leakage surface.
- Middleware local bypass is limited (still calls backend verify). Without backend reachability, middleware fails closed (redirect) except prefetch.
- Backend enforces tokenVersion/active checks; this is good.