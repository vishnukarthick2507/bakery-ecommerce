# BLB-MASTER-116 — Final Decision

**Date:** 2026-12-04  
**Mode:** STRICTLY READ-ONLY

## Decision

**B. ENVIRONMENT INCOMPLETE**

## Rationale

Required Vercel Project Environment Variables are not fully confirmed for the relevant environments. A minimal `vercel.json` remediation (BLB-MASTER-115) should **not** proceed to implementation until missing/unclear env targets are resolved by owner in Vercel dashboard.

## Missing / attention required (names + targets only)

| Variable | Issue | Action required (owner, Vercel dashboard) |
|---|---|---|
| `JWT_SECRET` | **Missing** from project env inventory (no Preview/Production/Development entry shown) | Confirm/create for required environments (at minimum where middleware/backend auth expects it). Do not store in repo. |
| `NEXT_PUBLIC_SITE_URL` | Present for Production only; **missing Preview** | Confirm if Preview needs it; add Preview if required for canonical/robots/links. |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | Present Preview+Production but **no confirmed source usage** | Confirm whether actually needed; if unused, avoid carrying forward unnecessarily. |
| `BACKEND_INTERNAL_URL` | Present Preview+Production (name/target only) | Confirm values/targets are correct for each environment (no value inspection performed). |
| `NEXT_PUBLIC_API_URL` | Present Preview+Production fallback | Confirm needed or can be retired; avoid ambiguous public-named internal URL usage. |

## Preview readiness

**NOT READY / INCOMPLETE.** `JWT_SECRET` missing; `NEXT_PUBLIC_SITE_URL` missing in Preview. Backend URL vars present by name only.

## Production readiness

**NOT READY / INCOMPLETE.** `JWT_SECRET` missing from inventory. Other required names present but value correctness unverified.

## Exact next recommended mission

Owner-approved Vercel dashboard env remediation (metadata/value-entry by owner only; no secrets in chat/repo): create/confirm `JWT_SECRET` (Preview+Production as appropriate), confirm `NEXT_PUBLIC_SITE_URL` Preview, confirm backend URL targets per environment and preview/prod isolation. After env readiness confirmed, run a small owner-approved implementation mission to remove legacy `@secret` aliases from `vercel.json` on a fresh branch from current `main` (BLB-MASTER-115 plan), then verify Vercel preview.

## Safety confirmation

- No environment variable values accessed or exposed.
- No Vercel settings changed.
- No source/configuration files modified.
- No branches or worktrees switched.
- No PR modifications.
- No commits, pushes, merges, rebases, or cherry-picks.
- No deployments or workflow triggers.
- All existing user work preserved.