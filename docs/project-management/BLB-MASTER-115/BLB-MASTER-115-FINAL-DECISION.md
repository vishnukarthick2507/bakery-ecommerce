# BLB-MASTER-115 — Final Decision

**Date:** 2026-12-04  
**Mode:** STRICTLY READ-ONLY

## Decision

**B. REMEDIATION NEEDS CHANGES**

A solution exists (PR #3 / `fix/vercel-remove-legacy-backend-internal-url` / worktree `C:\Users\Admin\Documents\bakery-ecommerce-vercel-fix`), but it is **not safe as-is** to merge/cherry-pick without updates.

## Why not A/C/D

- Not **A**: branch is stale (base `cf7b779`, missing main commits through `06b8475`), duplicates builder removal already on main, includes potentially stale `pnpm-lock.yaml` change, and operational Vercel dashboard env configuration is unverified.
- Not **C**: the core repo-side fix is known and small (remove legacy `@secret` mappings from `vercel.json` on current main).
- Not **D** overall: repo-side root cause is verified; dashboard state is unverified but does not block planning a safe repo remediation.

## Exact root cause

**VERIFIED:** `vercel.json` on `main` maps env vars to legacy Vercel Secret aliases (`@backend-internal-url`, `@next-public-site-url`, `@next-public-google-client-id`, `@jwt-secret`). Vercel cannot resolve missing secret `backend-internal-url`, causing deployment config failure (seen on PR #6/#5).

## PR impact

| Item | Finding |
|---|---|
| PR #6 affected by its code? | NO. PR #6 changes only 3 backend test files. |
| PR #6 affected by external/repo Vercel config? | YES. Vercel failure is from legacy `vercel.json` secret alias. |
| PR #5 affected? | YES (same Vercel config failure visible). Backend test failure on PR #5 is separate (fixture issue). |
| Production impact verified? | NO. UNVERIFIED. Likely risk because config is repo-wide, but no production deployment/dashboard evidence. |

## Existing remediation branch safety

**Unsafe as-is.** PR #3 / worktree has right direction but needs refresh on current `main`, removal of stale lockfile/build-dup concerns, and Vercel env-var confirmation.

## Files that would need modification in a future approved mission

Minimal repo-side:
- `vercel.json` (remove legacy `env` secret-alias mappings; keep/remove empty `env` as chosen)

Possibly (only if needed after verification): none in code. Docs may be updated.
**Not** to change blindly: `pnpm-lock.yaml` (unless separately justified), unrelated source files.

## Required owner decisions

1. Confirm Vercel Project Environment Variables exist appropriately for Preview/Production (`BACKEND_INTERNAL_URL`, `NEXT_PUBLIC_SITE_URL`, `JWT_SECRET`; confirm need for `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID`).
2. Decide whether to supersede/close/rebase PR #3 or create a fresh PR from current `main`.
3. Approve minimal repo change to `vercel.json` on a fresh branch from current `main`.
4. Approve whether to merge Vercel-config fix before/independently of PR #6/#5.

## Safest next implementation mission (owner-approved, not executed)

1. Fresh branch from `origin/main`.
2. Edit only `vercel.json` to remove legacy `@secret` alias env block (no secret values).
3. Validate JSON/build expectations locally where safe.
4. Open focused PR; verify Vercel preview succeeds.
5. After merge, refresh PR #5/#6 as needed.

## Final safety confirmation

- No source/configuration/environment changes made.
- No branch or worktree switches made.
- No PR modifications made.
- No commits or pushes made.
- No merges, rebases, or cherry-picks made.
- No deployments or workflow triggers made.
- All existing worktrees and user changes preserved.