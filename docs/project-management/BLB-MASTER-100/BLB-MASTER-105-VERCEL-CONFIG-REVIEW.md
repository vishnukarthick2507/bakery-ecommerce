# BLB-MASTER-105 — Vercel Configuration Review

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers (bakery-ecommerce)  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Branch:** `fix/public-product-api-security`  
**HEAD:** `3a94d876eebae3147510558d3b8ded32f32c4075`  
**Report date:** 2026-12-03  
**Maintained by:** DevOps Engineer / Delivery Lead  
**Source:** vercel.json (primary worktree), vercel-fix worktree, GitHub statuses API — read-only

---

## 1. Preflight

| Item | Value |
|------|-------|
| Repository | `C:\Users\Admin\Documents\bakery-ecommerce` |
| Branch | `fix/public-product-api-security` |
| HEAD | `3a94d876eebae3147510558d3b8ded32f32c4075` |
| Working tree | 3 modified test files + untracked docs/ + test-results/ |
| All worktrees | Preserved (6 worktrees) |

No Vercel environment variables, secrets, project settings, or deployment configuration were modified. No deployment was performed.

---

## 2. Primary Worktree vercel.json

**File:** `C:\Users\Admin\Documents\bakery-ecommerce/vercel.json`

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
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
  "headers": [
    {
      "source": "/api/(.*)",
      "headers": [
        { "key": "Access-Control-Allow-Credentials", "value": "true" },
        { "key": "Access-Control-Allow-Methods", "value": "GET,POST,PATCH,DELETE,OPTIONS" },
        { "key": "Access-Control-Allow-Headers", "value": "Content-Type, Authorization, Idempotency-Key, X-Requested-With" }
      ]
    }
  ],
  "crons": []
}
```

**Problem:** `NEXT_PUBLIC_API_URL` and `BACKEND_INTERNAL_URL` both reference `@backend-internal-url`, which is a Vercel Secret that **does not exist**. This causes Vercel deployment failures.

---

## 3. Vercel-Fix Worktree

**Location:** `C:\Users\Admin\Documents\bakery-ecommerce-vercel-fix`  
**Branch:** `fix/vercel-remove-legacy-backend-internal-url`  
**HEAD:** `3aec670bd3903c4f7e48a7c9b3e0094eaf0d6a44`  
**Working tree:** Clean (no modifications)

### vercel.json in fix worktree

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "version": 2,
  "framework": "nextjs",
  "regions": ["bom1"],
  "env": {},
  "headers": [
    {
      "source": "/api/(.*)",
      "headers": [
        { "key": "Access-Control-Allow-Credentials", "value": "true" },
        { "key": "Access-Control-Allow-Methods", "value": "GET,POST,PATCH,DELETE,OPTIONS" },
        { "key": "Access-Control-Allow-Headers", "value": "Content-Type, Authorization, Idempotency-Key, X-Requested-With" }
      ]
    }
  ],
  "crons": []
}
```

**Changes from primary worktree:**
1. **Removed entire `env` section** — including `@backend-internal-url` reference for `NEXT_PUBLIC_API_URL` and `BACKEND_INTERNAL_URL`, plus `@next-public-site-url`, `@next-public-google-client-id`, `@jwt-secret`
2. **Removed nothing from `headers`** — CORS headers preserved
3. **`crons: []`** preserved
4. **Removed nothing else** — `version`, `framework`, `regions` unchanged

### Commit history of fix worktree

| Commit | SHA | Message |
|--------|-----|---------|
| 1 | `3aec670` | fix: remove obsolete Vercel Next.js builder |
| 2 | `e881f4b` | fix: update pnpm lockfile for frozen CI installs |
| 3 | `27985eb` | fix: remove remaining legacy Vercel secret references |
| 4 | `913a3a1` | fix: remove obsolete Vercel backend secret references |
| 5 | `cf7b779` | fix: retry custom cake request creation on reference number collisions |

---

## 4. PR #5 and PR #6 Vercel Failure Messages

Both PRs fail Vercel deployment with the same error:

| PR | Head SHA | Status | Description | Created |
|----|----------|--------|-------------|---------|
| #5 | `269851a92e7192da69fef63052a49697d00523c9` | **failure** | Deployment failed — Environment Variable "NEXT_PUBLIC_API_URL" references Secret "backend-internal-url", which does not exist. | 2026-12-03T14:33:59Z |
| #6 | `98b66d19b406a601b90ca9c92d2e139d397e9691` | **failure** | Deployment failed — Environment Variable "NEXT_PUBLIC_API_URL" references Secret "backend-internal-url", which does not exist. | 2026-12-03T15:28:26Z |

**Source:** GitHub statuses API (confirmed for both PRs).

PR #4's head SHA `02b14f8237bbc9eccafecbfb75c29f24b880428b` has Vercel status **success** — because it was deployed before the `backend-internal-url` secret was removed (or the secret existed at that time).

---

## 5. Configuration Diff Analysis

### What the fix worktree removes

| Item | Primary worktree | Fix worktree | Change |
|------|-----------------|--------------|--------|
| `env.NEXT_PUBLIC_API_URL` | `"@backend-internal-url"` | (removed) | Removed |
| `env.NEXT_PUBLIC_SITE_URL` | `"@next-public-site-url"` | (removed) | Removed |
| `env.NEXT_PUBLIC_GOOGLE_CLIENT_ID` | `"@next-public-google-client-id"` | (removed) | Removed |
| `env.BACKEND_INTERNAL_URL` | `"@backend-internal-url"` | (removed) | Removed |
| `env.JWT_SECRET` | `"@jwt-secret"` | (removed) | Removed |
| `headers[/api/(.*)]` | Preserved | Preserved | Unchanged |
| `crons: []` | Preserved | Preserved | Unchanged |

### Risk Assessment

| Risk | Level | Rationale |
|------|-------|-----------|
| Removing `env` section breaks frontend | MEDIUM | Frontend needs `NEXT_PUBLIC_API_URL` to call backend. Without it, the frontend may not know the backend URL. However, `next.config.mjs` has a fallback: `backendUrl = process.env.BACKEND_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'` (in development). In production, it throws if missing. |
| Removing `BACKEND_INTERNAL_URL` | MEDIUM | Same as above — used for server-side API rewrites. |
| Removing `JWT_SECRET` | HIGH | Edge middleware uses `JWT_SECRET` for admin token verification. Removing it could break admin route protection. |
| Removing `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | LOW | Google OAuth client ID — optional for OAuth flow. |
| Removing `NEXT_PUBLIC_SITE_URL` | LOW | Used for metadata/Open Graph URLs — has fallback to localhost in development. |

### Does the fix introduce new deployment risks?

**Yes.** Simply removing the `env` section without providing replacement values could break:
1. Frontend-to-backend API calls (missing `NEXT_PUBLIC_API_URL`)
2. Admin route protection (missing `JWT_SECRET`)
3. Google OAuth (missing `NEXT_PUBLIC_GOOGLE_CLIENT_ID`)

The proper fix is not to remove the env section but to **create the missing Vercel secret `backend-internal-url`** and ensure all required secrets exist. The fix worktree's approach of removing the entire `env` section is overly aggressive and could cause production issues.

---

## 6. Recommendation

**Do not apply the fix worktree's vercel.json as-is.** Instead:

1. **Create the missing Vercel secret `backend-internal-url`** with the correct backend URL value (requires owner approval — no secret values exposed in this document).
2. **Keep all other env vars** (`NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, `JWT_SECRET`) — they are needed for production operation.
3. **Verify the secret value matches the actual Render backend URL** before deployment.

This approach resolves the deployment failure without removing necessary configuration.

---

## 7. Documents Created

This document is part of BLB-MASTER-105. Related documents:
- `BLB-MASTER-105-PR5-FAILURE-ANALYSIS.md` — PR #5 CI failure diagnosis
- `BLB-MASTER-105-PR6-LOCAL-DIFF-REVIEW.md` — PR #6 vs local changes comparison
- `BLB-MASTER-105-PR4-SECURITY-VERIFICATION-PLAN.md` — PR #4 public API security verification plan
- `BLB-MASTER-105-EXECUTION-AND-APPROVAL-PLAN.md` — Prioritized execution plan
- `BLB-MASTER-105-FINAL-REPORT.md` — Final report
