# BLB-MASTER-115 — Existing Remediation Worktree Review

**Date:** 2026-12-04  
**Mode:** STRICTLY READ-ONLY (no worktree switch)

## Worktree/branch inspected

| Item | Value |
|---|---|
| Path | `C:\Users\Admin\Documents\bakery-ecommerce-vercel-fix` |
| Branch | `fix/vercel-remove-legacy-backend-internal-url` |
| HEAD | `3aec670bd3903c4f7e48a7c9b3e0094eaf0d6a44` |
| Working tree | clean |
| Remote tracking | `origin/fix/vercel-remove-legacy-backend-internal-url` (same SHA) |
| Associated PR | #3 (OPEN, not draft, CLEAN/MERGEABLE per GH, Vercel SUCCESS on 2026-11-17) |

## Commit history (relative to main)

- Merge base with `origin/main`: `cf7b779e22c0842d1ecc9e4a5430312c32188d18` (old)
- Branch commits ahead of merge base: 4
  1. `913a3a1` fix: remove obsolete Vercel backend secret references
  2. `27985eb` fix: remove remaining legacy Vercel secret references
  3. `e881f4b` fix: update pnpm lockfile for frozen CI installs
  4. `3aec670` fix: remove obsolete Vercel Next.js builder
- `origin/main` commits not in branch: includes `60d24dc`, `4551418`, `6c916a5`, `06b8475` (and later main history). **Branch is stale/diverged.**

## Exact changed files vs main

`git diff --name-only origin/main...HEAD`: `pnpm-lock.yaml`, `vercel.json`

## Final vercel.json in remediation branch

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "version": 2,
  "framework": "nextjs",
  "regions": ["bom1"],
  "env": {},
  "headers": [.../api CORS headers...],
  "crons": []
}
```

## What it fixes

- **VERIFIED:** Removes all 5 legacy `@secret` aliases from `vercel.json` (`NEXT_PUBLIC_API_URL`, `BACKEND_INTERNAL_URL`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, `JWT_SECRET`).
- **VERIFIED:** Removes obsolete `builds` block (but `main` already did this in `06b8475`).

## Technical assessment

| Check | Assessment |
|---|---|
| Removes `@backend-internal-url` refs? | YES — verified in final file |
| Matches Next.js/Vercel conventions? | PARTIALLY. Using Vercel dashboard env vars is standard. Empty `"env": {}` is harmless but unnecessary. Better to remove `env` key entirely or leave absent. |
| Frontend/backend API URLs remain correct? | CONDITIONAL. Code still reads from `process.env` (`next.config.mjs`, `middleware.ts`, `api/auth/me`). Removing vercel.json mappings is safe **only if** equivalent Vercel Project Environment Variables are configured for Preview/Production. Not verifiable here. |
| Preview/production handled safely? | UNVERIFIED — depends on Vercel dashboard env config per environment. |
| Exposes internal URLs/credentials? | NO exposure introduced. It removes hardcoded secret-alias mappings. Risk is operational (missing env vars) not leakage. |
| Stale/divergence risk | HIGH. Based on `cf7b779`; main has advanced. Duplicates builder removal already in `06b8475`. |
| pnpm-lock.yaml change | RISK/STALE. `e881f4b` modified `pnpm-lock.yaml` for old frozen-CI issue; main has since moved and lockfile may differ. Blind merge/rebase could regress lockfile. |
| PR #3 status | OPEN, CLEAN/MERGEABLE, old CI+Vercel green (2026-11-17) — but outdated relative to current main. |

## Verdict on existing remediation

**NOT SAFE AS-IS for direct merge/cherry-pick without update.**

Reasons:
1. Stale base (`cf7b779`) missing main commits through `06b8475`.
2. Duplicates builder removal already on main (potential conflict/noise).
3. Includes pnpm-lock.yaml change that may be obsolete/conflicting against current main.
4. Correct core fix (remove legacy env secret aliases) is small and should be re-applied on current `main` in a fresh, minimal change/PR after owner approval.
5. Vercel dashboard env vars must be confirmed before/when removing aliases (operational dependency).