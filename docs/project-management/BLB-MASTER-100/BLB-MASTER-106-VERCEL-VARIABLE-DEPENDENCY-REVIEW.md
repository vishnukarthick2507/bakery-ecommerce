# BLB-MASTER-106 — Vercel Variable Dependency Review

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers (bakery-ecommerce)  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Branch:** `fix/public-product-api-security`  
**HEAD:** `3a94d876eebae3147510558d3b8ded32f32c4075`  
**Report date:** 2026-12-03  
**Maintained by:** DevOps Engineer / Delivery Lead  
**Source:** `vercel.json` (primary worktree), `vercel.json` (fix worktree), `next.config.mjs`, `middleware.ts` — read-only

---

## 1. Preflight

| Item | Value |
|------|-------|
| Repository path | `C:\Users\Admin\Documents\bakery-ecommerce` |
| Branch | `fix/public-product-api-security` |
| HEAD commit | `3a94d876eebae3147510558d3b8ded32f32c4075` |
| Working tree status | 3 modified test files + untracked docs/ + test-results/ |
| All worktrees | Preserved (6 worktrees) |

No environment variables, secrets, or deployment configurations were created, changed, or deleted.

---

## 2. Primary Worktree `vercel.json`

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

### Variables referenced (all are Vercel Secret references `@secret-name`)

| Variable | Source | Type | Used in production? | Used in preview? |
|----------|--------|------|---------------------|------------------|
| `NEXT_PUBLIC_API_URL` | `vercel.json` | `@backend-internal-url` | Yes (frontend) | Yes (frontend) |
| `NEXT_PUBLIC_SITE_URL` | `vercel.json` | `@next-public-site-url` | Yes (metadata) | Yes (metadata) |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | `vercel.json` | `@next-public-google-client-id` | Yes (Google OAuth) | Yes (Google OAuth) |
| `BACKEND_INTERNAL_URL` | `vercel.json` | `@backend-internal-url` | Yes (server-side) | Yes (server-side) |
| `JWT_SECRET` | `vercel.json` | `@jwt-secret` | Yes (admin middleware) | Yes (admin middleware) |

---

## 3. Fix Worktree `vercel.json`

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

### Change: Entire `env` section removed
All 5 Vercel Secret references removed. This is **overly aggressive** — it removes variables that are needed at runtime.

---

## 4. `next.config.mjs` Variable Usage

```javascript
let backendUrl =
  process.env.BACKEND_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL

if (!backendUrl) {
  if (isProduction) {
    throw new Error(
      'Missing backend URL configuration: set BACKEND_INTERNAL_URL or NEXT_PUBLIC_API_URL in production.',
    )
  }
  backendUrl = 'http://localhost:5000'
}
```

### Usage analysis

| Variable | Read in `next.config.mjs` | Build time? | Runtime? | Production? | Fallback? |
|----------|--------------------------|-------------|----------|-------------|-----------|
| `BACKEND_INTERNAL_URL` | Yes (`process.env.BACKEND_INTERNAL_URL`) | Yes | Yes | Yes | Falls back to `NEXT_PUBLIC_API_URL` |
| `NEXT_PUBLIC_API_URL` | Yes (`process.env.NEXT_PUBLIC_API_URL`) | Yes | Yes | Yes | Falls back to `localhost:5000` in dev |

**Key finding:** In production, if neither `BACKEND_INTERNAL_URL` nor `NEXT_PUBLIC_API_URL` is set, `next.config.mjs` throws an error and the build fails. In development, it falls back to `http://localhost:5000`.

---

## 4. `middleware.ts` Variable Usage

```typescript
const rawApiUrl =
  process.env.BACKEND_INTERNAL_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://127.0.0.1:5000'

const apiUrl = rawApiUrl.trim().replace(/\/+$/, '')

const response = await fetch(`${apiUrl}/api/auth/verify`, { ... })
```

And:

```typescript
const jwtSecret = process.env.JWT_SECRET
if (jwtSecret) {
  const secretKey = new TextEncoder().encode(jwtSecret)
  const { payload } = await jwtVerify(token, secretKey)
  ...
}
```

### Usage analysis

| Variable | Read in `middleware.ts` | Build time? | Runtime? | Production? | Fallback? |
|----------|------------------------|-------------|----------|-------------|-----------|
| `BACKEND_INTERNAL_URL` | Yes | No | Yes (edge runtime) | Yes | Falls back to `NEXT_PUBLIC_API_URL` |
| `NEXT_PUBLIC_API_URL` | Yes | No | Yes (edge runtime) | Yes | Falls back to `localhost:5000` |
| `JWT_SECRET` | Yes | No | Yes (edge runtime) | Yes | No fallback — if undefined, admin JWT verification is skipped |

**Key finding:** `JWT_SECRET` is used at runtime in the edge middleware for admin token verification. If it's undefined, the local JWT shape check is skipped, but the backend verification still runs via `verifyWithBackend()`.

---

## 5. Variable Criticality Summary

| Variable | Required at build? | Required at runtime? | Required by middleware? | Exposed to browser? | Safe default? | Removing causes build failure? | Removing causes runtime failure? |
|----------|-------------------|---------------------|------------------------|---------------------|-------------|-------------------------------|---------------------------------|
| `NEXT_PUBLIC_API_URL` | Yes (config) | Yes (API proxy) | Yes (admin verify fallback) | Yes (browser) | No (localhost in dev) | Yes (in production) | Yes |
| `BACKEND_INTERNAL_URL` | Yes (config) | Yes (API proxy) | Yes (admin verify primary) | No (server-only) | No | Yes (in production) | Yes |
| `NEXT_PUBLIC_SITE_URL` | No | No (metadata only) | No | Yes (Open Graph) | Yes (localhost) | No | No |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | No | No (OAuth only) | No | Yes (OAuth) | Yes (no OAuth) | No | No |
| `JWT_SECRET` | No | Yes (edge middleware) | Yes (admin JWT verification) | No (server-only) | No (admin JWT check skipped) | No | Yes (admin auth weakened) |

---

## 6. Would Removing the Entire `env` Section Break Anything?

**Yes.** Removing the entire `env` section (as the fix worktree does) would cause:

| Variable | Impact of removal |
|----------|-------------------|
| `NEXT_PUBLIC_API_URL` | Frontend cannot reach backend in production; `next.config.mjs` throws build error in production |
| `BACKEND_INTERNAL_URL` | Server-side API proxy fails; admin verification cannot reach backend |
| `NEXT_PUBLIC_SITE_URL` | Metadata/Open Graph URLs use localhost fallback — cosmetic only |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | Google OAuth fails — no client ID |
| `JWT_SECRET` | Admin JWT verification skipped — admin route protection weakened |

**The fix worktree's approach of removing the entire `env` section is overly aggressive.** It would break frontend-backend connectivity and admin authentication.

---

## 7. Vercel Deployment Status by PR

| PR | Head SHA | Vercel Status | Error Message |
|----|----------|---------------|---------------|
| #4 | `02b14f8237bbc9eccafecbfb75c29f24b880428b` | **success** | Deployment completed (2026-12-02T04:37:37Z) |
| #5 | `269851a92e7192da69fef63052a49697d00523c9` | **failure** | Environment Variable "NEXT_PUBLIC_API_URL" references Secret "backend-internal-url", which does not exist. (2026-12-03T14:33:59Z) |
| #6 | `98b66d19b406a601b90ca9c92d2e139d397e9691` | **failure** | Environment Variable "NEXT_PUBLIC_API_URL" references Secret "backend-internal-url", which does not exist. (2026-12-03T15:28:26Z) |

**Key finding:** PR #4's deployment succeeded, but PR #5 and PR #6 both fail with the same Vercel secret error. This suggests the `backend-internal-url` secret either didn't exist at the time PR #4 was deployed, or was removed afterward.

---

## 8. Documents Created

This document is part of BLB-MASTER-106. Related documents:
- `BLB-MASTER-106-PR5-INDEPENDENT-VERIFICATION.md` — PR #5 failure analysis
- `BLB-MASTER-106-PR6-INDEPENDENT-VERIFICATION.md` — PR #6 verification
- `BLB-MASTER-106-LOCAL-CHANGES-PRESERVATION.md` — Local vs PR #6 comparison
- `BLB-MASTER-106-PR4-SECURITY-EVIDENCE.md` — PR #4 source vs deployed evidence
- `BLB-MASTER-106-CORRECTED-DEPENDENCY-MAP.md` — Corrected dependency map
- `BLB-MASTER-106-OWNER-DECISION-REGISTER.md` — Owner decision table
- `BLB-MASTER-106-FINAL-REPORT.md` — Final report
