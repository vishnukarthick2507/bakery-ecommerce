# BLB-MASTER-115 — Vercel Config Audit

**Date:** 2026-12-04  
**Mode:** STRICTLY READ-ONLY

## Inspected files (read-only)

- `vercel.json` (main/worktree HEAD)
- `next.config.mjs`
- `middleware.ts`
- `app/api/auth/me/route.ts`
- `app/layout.tsx`
- `app/robots.ts`
- `.env.example`
- `backend/.env.example` (names only)
- `DEPLOYMENT_WORKFLOW.md` (reference found by grep)
- `git show 06b8475 -- vercel.json`

## Current `vercel.json` (main, `06b8475`)

```json
{
  "version": 2,
  "framework": "nextjs",
  "regions": ["bom1"],
  "env": {
    "NEXT_PUBLIC_API_URL": "@backend-internal-url",
    "NEXT_PUBLIC_SITE_URL": "@next-public-site-url",
    "NEXT_PUBLIC_GOOGLE_CLIENT_ID": "@next-public-google-client-id",
    "BACKEND_INTERNAL_URL": "@backend-internal-url",
    "JWT_SECRET": "@jwt-secret"
  },
  "headers": [.../api CORS headers...],
  "crons": []
}
```

## Legacy secret alias inventory

| Variable | vercel.json alias | Required? | Used by (verified) | Public/Secret | Risk |
|---|---|---|---|---|---|
| `NEXT_PUBLIC_API_URL` | `@backend-internal-url` | Conditionally required (fallback for backend URL) | `next.config.mjs:5,10` (rewrite dest), `middleware.ts:38-39` (admin verify fetch), `app/api/auth/me/route.ts:4-5`; documented in `.env.example`, `DEPLOYMENT_WORKFLOW.md` | **PUBLIC** (`NEXT_PUBLIC_` exposed to browser/build) but used here as backend URL input; value may be internal URL depending on deployment | HIGH: legacy secret alias fails deploy when secret missing; also semantically confusing (public name mapped to "backend-internal-url" secret) |
| `BACKEND_INTERNAL_URL` | `@backend-internal-url` | Conditionally required (preferred server-side backend URL) | `next.config.mjs:5,10`, `middleware.ts:38-39`, `app/api/auth/me/route.ts:4-5`; `.env.example` | **SERVER-SIDE** (no `NEXT_PUBLIC_`), but must not contain credentials in URL; still a sensitive infra value | HIGH: same missing secret alias breaks deploy; if ever set to credential-bearing URL, exposure risk |
| `NEXT_PUBLIC_SITE_URL` | `@next-public-site-url` | Recommended (has fallbacks) | `app/layout.tsx:18` metadataBase, `app/robots.ts:9` sitemap; backend notification/email links (`customCakeNotifications.ts:25`, `customerOrderNotifications.ts:115,216`, `emailService.ts:746`) with hardcoded fallback | **PUBLIC** | MEDIUM: deploy breaks on missing alias; fallback exists in some code paths but build/runtime config may still need it |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | `@next-public-google-client-id` | Unknown/feature-dependent (no source usage found in repo grep) | Not found in source code by grep (only `.env.example`, `vercel.json`, docs). May be planned/unused | **PUBLIC** identifier (not secret) | MEDIUM: missing secret alias breaks deploy; naming as "secret" is semantically wrong for a public OAuth client ID |
| `JWT_SECRET` | `@jwt-secret` | Required for admin auth/middleware verification | `middleware.ts:78` (edge jwtVerify), `backend/src/config/jwt.ts:2`, `backend/src/controllers/customCakeController.ts:148`, tests | **SECRET (server-side)** | CRITICAL: missing alias breaks deploy; secret must never be exposed client-side or committed; Vercel dashboard secret env var is appropriate mechanism, but vercel.json `@secret` alias is legacy/broken here |

## Root cause (verified)

- **VERIFIED:** Vercel deployment fails because `vercel.json` `env` maps variables to legacy Vercel Secret aliases (`@backend-internal-url`, etc.). Vercel error states secret `backend-internal-url` does not exist. PR #6 bot comment confirms same.
- **VERIFIED:** This is repo-tracked config (`vercel.json`) unchanged by PR #6 and present on `main`.
- **PARTIALLY VERIFIED:** Vercel-side secret absence is reported by Vercel but dashboard not inspected.

## Why PR #5/#6 are affected

- **VERIFIED:** PR #5 and PR #6 both show Vercel FAILURE with docs URL; PR #6 has Vercel bot comment citing missing `backend-internal-url` secret. Both branches are based on main-era config containing the same `vercel.json` issue; the failure is configuration-side, not caused by PR code changes.

## Production impact

- **UNVERIFIED.** Same `vercel.json` is used by Vercel deployments generally; likely affects preview and possibly production deployments that rely on this config, but no production deployment evidence/log/dashboard was inspected. Main/older PR #3 had Vercel success historically (2026-11-17) when secrets may have existed or project behaved differently — cannot confirm current production state.