# BLB-MASTER-116 — Vercel Environment Inventory

**Date:** 2026-12-04  
**Mode:** STRICTLY READ-ONLY (metadata only; no values accessed/recorded)

## Inventory (names/targets only)

Source: `vercel env ls` metadata output for linked `bakery-ecommerce` project (redacted scope). Values not recorded.

| Variable | Present | Type | Production | Preview | Development | Notes |
|---|---|---|---|---|---|---|
| `BACKEND_INTERNAL_URL` | YES | Encrypted/Config | YES | YES | NOT SHOWN | Present for Preview and Production |
| `NEXT_PUBLIC_SITE_URL` | YES | Encrypted/Config | YES | **NO** | NOT SHOWN | Production only |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | YES | Encrypted/Config | YES | YES | NOT SHOWN | Present for Preview and Production |
| `NEXT_PUBLIC_API_URL` | YES | Encrypted/Config | YES | YES | NOT SHOWN | Present for Preview and Production |
| `JWT_SECRET` | **NO** | — | **NO** | **NO** | **NO** | **Not listed in project env inventory** |

## Required-variable assessment

| Variable | Expected classification | App actually requires? | Readiness |
|---|---|---|---|
| `BACKEND_INTERNAL_URL` | Server-side backend URL | YES (preferred server-side backend URL used by `next.config.mjs`, `middleware.ts`, `app/api/auth/me/route.ts`; production fails fast if neither backend URL is set) | **PRESENT** Preview+Production (name/target only; value correctness unknown) |
| `NEXT_PUBLIC_SITE_URL` | Public canonical website URL | YES (used by `app/layout.tsx`, `app/robots.ts`; backend notifications/email links also use it with hardcoded fallback) | **PARTIAL** (Production present; Preview missing) |
| `JWT_SECRET` | Server-side secret | YES for middleware fast-path verification (`middleware.ts` uses it when present); backend also requires JWT secret. Missing in Vercel env list means edge middleware cannot do local JWT verification and may rely on backend verification path; also vercel.json currently references missing legacy secret alias `@jwt-secret`. | **MISSING** (not present in Vercel project env inventory) |
| `NEXT_PUBLIC_API_URL` | Legacy/public-named backend URL fallback | CONDITIONAL fallback (used when `BACKEND_INTERNAL_URL` absent; same code paths). Public-prefixed but server-side usage. | PRESENT Preview+Production (name/target only) |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | Public OAuth client identifier | NOT CONFIRMED in source usage by grep (found in `.env.example`, `vercel.json`, docs only). May be planned/unused. | PRESENT Preview+Production, but necessity unverified |

## Limitations

- Values not inspected (by design). Existence/name/target does not prove correct value.
- Development environment not shown/confirmed.
- No confirmation that Vercel envs are non-empty or point to intended Preview/Production backends.
- Could not verify Vercel dashboard "Sensitive/Secret" settings.