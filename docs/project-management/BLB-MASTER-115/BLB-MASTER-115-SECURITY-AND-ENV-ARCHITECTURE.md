# BLB-MASTER-115 — Security & Environment Architecture

**Date:** 2026-12-04  
**Mode:** STRICTLY READ-ONLY

## Actual env consumption (verified)

| Variable | Where consumed | Purpose | Classification |
|---|---|---|---|
| `BACKEND_INTERNAL_URL` | `next.config.mjs` rewrite destination; `middleware.ts` admin backend verify fetch; `app/api/auth/me/route.ts` server-side fetch | Server-side/backend-to-backend URL for Next.js rewrites, middleware, API route proxy | SERVER-SIDE preferred. Should not be public. Must not contain embedded credentials. |
| `NEXT_PUBLIC_API_URL` | Same files as fallback when `BACKEND_INTERNAL_URL` missing | Fallback backend URL; name implies public but used server-side in inspected code | PUBLIC-NAMED but effectively server-side usage in current code. Confusing naming/risk if pointed to internal network URL. |
| `NEXT_PUBLIC_SITE_URL` | `app/layout.tsx` metadataBase; `app/robots.ts` sitemap; backend notification/email link builders | Canonical public site URL | PUBLIC (safe to expose). |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | Not found in source usage by grep; present in `.env.example`/`vercel.json`/docs | Likely Google OAuth client ID (public by design) | PUBLIC identifier if used; not a secret. Missing source usage is a documentation/config smell. |
| `JWT_SECRET` | `middleware.ts` edge `jwtVerify`; backend `config/jwt.ts`; `customCakeController.ts` | JWT signing/verification secret | **SECRET (server-side only). Must never be public or committed.** |

## Architecture observations

- **VERIFIED:** Browser traffic uses same-origin `/api/*` rewritten by Next.js (`next.config.mjs`) to backend URL. This avoids exposing backend URL to browser code in normal flow.
- **VERIFIED:** `middleware.ts` and `app/api/auth/me/route.ts` also call backend directly server-side using env URL.
- **VERIFIED:** `next.config.mjs` throws in production if neither backend URL var is set — good fail-fast.
- **PARTIALLY VERIFIED:** Deployed Vercel frontend may need `BACKEND_INTERNAL_URL` (or fallback) configured in Vercel Project Env Vars for Preview/Production. If missing, production build/runtime behavior may fail.
- **VERIFIED:** `JWT_SECRET` is used by edge middleware; therefore it must be available in Vercel runtime env (server-side/edge) but never as public.

## Security findings

| Finding | Severity | Classification | Evidence |
|---|---|---|---|
| Legacy vercel.json secret aliases break deployments | High (availability) | VERIFIED | `vercel.json:7-11`, Vercel bot PR #6 |
| `JWT_SECRET` mapped through legacy `@jwt-secret` alias in repo config | High | VERIFIED | `vercel.json:11`; secret must be managed in Vercel dashboard secrets/env, not broken alias |
| `NEXT_PUBLIC_API_URL` naming used for backend/internal URL fallback | Medium | VERIFIED | `next.config.mjs`, `middleware.ts`, `api/auth/me` use it server-side; public prefix is misleading |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` in config but no source usage found | Low | PARTIALLY VERIFIED | grep shows no source usage; may be stale/planned |
| Backend notification URLs fall back to hardcoded prod URL | Low/Medium | VERIFIED | `customCakeNotifications.ts:25`, `customerOrderNotifications.ts:115,216`, `emailService.ts:746` fallback to `https://bakery-ecommerce-topaz.vercel.app` — preview/staging could link to prod URL if env missing |
| No secrets printed/exposed in audit | N/A | VERIFIED | only names/paths inspected |
| Removing vercel.json env mappings without dashboard envs configured | Operational High | UNVERIFIED risk | would break rewrites/middleware/auth in deployed envs if vars not set in Vercel project |

## Safe remediation constraints (for future owner-approved mission)

- Remove legacy `@secret` alias references from `vercel.json` (repo fix).
- Do **not** hardcode real URLs/secrets in `vercel.json`.
- Ensure Vercel Project Environment Variables are set (Preview/Production as appropriate) for: `BACKEND_INTERNAL_URL` (server-side), `NEXT_PUBLIC_SITE_URL` (public), `JWT_SECRET` (secret), and only if needed `NEXT_PUBLIC_API_URL`/`NEXT_PUBLIC_GOOGLE_CLIENT_ID`.
- Confirm `NEXT_PUBLIC_GOOGLE_CLIENT_ID` is actually needed before carrying forward.
- Keep `JWT_SECRET` server-side only.
- Avoid preview pointing to production backend/database unintentionally.
- Rebase/recreate fix on current `main` (not stale cf7b779 branch).