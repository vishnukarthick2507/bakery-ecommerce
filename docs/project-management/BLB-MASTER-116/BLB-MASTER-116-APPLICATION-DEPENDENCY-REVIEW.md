# BLB-MASTER-116 — Application Dependency Review

**Date:** 2026-12-04  
**Mode:** STRICTLY READ-ONLY

## Code references (verified)

### `BACKEND_INTERNAL_URL`
- `next.config.mjs:5,10` — preferred backend URL for rewrites; production throws if neither `BACKEND_INTERNAL_URL` nor `NEXT_PUBLIC_API_URL` set.
- `middleware.ts:38-39` — admin auth backend verification fetch.
- `app/api/auth/me/route.ts:4-5` — server-side proxy to backend.
- `.env.example`, `DEPLOYMENT_WORKFLOW.md`.

### `NEXT_PUBLIC_API_URL`
- Same server-side fallback locations as above (`next.config.mjs`, `middleware.ts`, `app/api/auth/me/route.ts`).
- No browser-side direct usage found by grep in source (frontend uses relative `/api/*` rewritten by Next.js).
- **Classification:** public-named but used server-side as fallback; confusing, but currently functional as fallback.

### `JWT_SECRET`
- `middleware.ts:78` — used for local edge JWT verification when present. If absent, code skips local verify and falls back to backend `/api/auth/verify` call (still needs backend to validate token). Middleware still functions but loses fast local rejection path.
- `backend/src/config/jwt.ts:2` and backend controllers/tests require JWT secret for backend auth.
- Frontend/Vercel runtime needs `JWT_SECRET` only if middleware local verification is intended; backend deployment needs it separately.

### `NEXT_PUBLIC_SITE_URL`
- `app/layout.tsx:18` — `metadataBase`.
- `app/robots.ts:9` — sitemap URL.
- Backend notification/email link builders use `process.env.NEXT_PUBLIC_SITE_URL` with fallback `https://bakery-ecommerce-topaz.vercel.app` (`backend/src/services/customCakeNotifications.ts:25`, `customerOrderNotifications.ts:115,216`, `emailService.ts:746`).
- Missing Preview value can degrade preview metadata/robots/links; fallbacks reduce breakage.

### `NEXT_PUBLIC_GOOGLE_CLIENT_ID`
- Found in `.env.example`, `vercel.json`, `DEPLOYMENT_WORKFLOW.md` only by grep.
- **No confirmed source-code usage found.** Necessity UNVERIFIED.

## Dependency conclusions

| Variable | Needed for production build? | Needed at runtime? | Actual requirement |
|---|---|---|---|
| `BACKEND_INTERNAL_URL` | YES (next.config throws in production if no backend URL) | YES | Required (or NEXT_PUBLIC_API_URL fallback) |
| `NEXT_PUBLIC_API_URL` | Fallback only | Fallback only | Conditionally required if BACKEND_INTERNAL_URL absent |
| `JWT_SECRET` | Not required by next build itself (runtime) | YES for middleware local auth check / backend auth | Required for intended auth architecture; missing in Vercel project envs is a gap |
| `NEXT_PUBLIC_SITE_URL` | No hard build fail observed | YES for canonical metadata/robots/links | Recommended; Preview missing |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | No evidence | No evidence | UNVERIFIED |

## Preview/Production isolation risk

- **UNVERIFIED but important:** no values inspected. If Preview and Production share same backend URL/DB, preview actions could hit production. Cannot confirm or deny.
- Backend link fallbacks point to production domain (`bakery-ecommerce-topaz.vercel.app`) when `NEXT_PUBLIC_SITE_URL` missing.