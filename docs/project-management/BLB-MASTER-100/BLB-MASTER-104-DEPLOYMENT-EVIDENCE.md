# BLB-MASTER-104 — Deployment Evidence

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers (bakery-ecommerce)  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**GitHub:** https://github.com/vishnukarthick2507/bakery-ecommerce  
**Report date:** 2026-12-03  
**Maintained by:** DevOps Engineer / Delivery Lead  
**Source:** GitHub API (statuses), vercel.json, render.yaml — read-only

---

## 1. Vercel Evidence

### 1.1 Vercel Configuration (vercel.json)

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

**Known issue:** `NEXT_PUBLIC_API_URL` references Vercel Secret `@backend-internal-url`, which **does not exist**. This causes Vercel deployment failures.

### 1.2 Vercel Status by PR Head SHA

| PR | Head SHA | Vercel Status | Description | Created |
|----|----------|---------------|-------------|---------|
| #4 | `02b14f8237bbc9eccafecbfb75c29f24b880428b` | **success** | Deployment has completed | 2026-12-02T04:37:37Z |
| #4 | `02b14f8237bbc9eccafecbfb75c29f24b880428b` | pending | Vercel is deploying your app | 2026-12-02T04:37:09Z |
| #5 | `269851a92e7192da69fef63052a49697d00523c9` | **failure** | Deployment failed — Environment Variable "NEXT_PUBLIC_API_URL" references Secret "backend-internal-url", which does not exist. | 2026-12-03T14:33:59Z |
| #6 | `98b66d19b406a601b90ca9c92d2e139d397e9691` | **failure** | Deployment failed — Environment Variable "NEXT_PUBLIC_API_URL" references Secret "backend-internal-url", which does not exist. | 2026-12-03T15:28:26Z |

### 1.3 Vercel Deployment URLs

| PR | Deployment URL | State |
|----|---------------|-------|
| #4 | https://vercel.com/vishnukarthick2507-4760/bakery-ecommerce/9cwgoKE3P6YxZKXFM2ZYMLgUju6p | success |
| #5 | https://vercel.com/docs/environment-variables (error page) | failure |
| #6 | https://vercel.com/docs/environment-variables (error page) | failure |

### 1.3 Vercel Frontend Identity

- **Frontend domain:** `https://bakery-ecommerce-topaz.vercel.app`
- **Vercel project:** `bakery-ecommerce`
- **Vercel region:** `bom1`
- **Deployed commit SHA:** UNVERIFIED (no direct Vercel API access for deployment metadata beyond GitHub status API)
- **Preview deployment status:** PR #4 preview READY (success status); PR #5 and PR #6 previews FAILED (missing secret)

### 1.4 Vercel Fix Worktree

- **Worktree:** `C:\Users\Admin\Documents\bakery-ecommerce-vercel-fix`
- **Branch:** `fix/vertex-remove-legacy-backend-internal-url`
- **HEAD:** `3aec670` ("fix: remove obsolete Vercel Next.js builder")
- **Changes:** Removed `env` section (including `@backend-internal-url` reference) and obsolete `builds` config from `vercel.json`
- **Status:** NOT applied to current working tree (`fix/public-product-api-security` @ `3a94d87`)
- **Cannot be applied without explicit approval** (vercel.json modification is approval-gated)

---

## 2. Render Evidence

### 2.1 Render Configuration (render.yaml)

```yaml
services:
  - type: web
    name: bakery-ecommerce-backend
    env: node
    region: oregon
    branch: main
    buildCommand: cd backend && pnpm install --frozen-lockfile
    startCommand: cd backend && npx tsx src/server.ts
    envVars:
      - key: NODE_ENV
        value: production
      - key: PORT
        value: 5000
      - key: CORS_ORIGIN
        sync: false
      - key: MONGODB_URI
        sync: false
      - key: JWT_SECRET
        sync: false
      - ... (other secrets sync: false)
      - key: BREVO_FROM_NAME
        value: S.V. Sweets & Bakers
      - key: ADMIN_NOTIFICATION_EMAIL
        sync: false
```

**Key observations:**
- All sensitive values (`sync: false`) are dashboard-managed, not stored in render.yaml
- Service branch is `main` — not any feature branch
- No Render connector available in tools for live inspection

### 2.2 Render Deployment Status

| Item | Value | Status |
|------|-------|--------|
| Service name | `bakery-ecommerce-backend` | Identified from render.yaml |
| Region | oregon | Identified from render.yaml |
| Branch | `main` | Identified from render.yaml |
| Backend URL | `https://bakery-ecommerce-txuz.onrender.com` | Identified from README (not independently verified) |
| Deployed commit SHA | **UNVERIFIED** | No Render connector available |
| Staging database identity | **UNVERIFIED** | Intended name `bakery_staging` (config name only) |
| Database isolation | **UNVERIFIED** | No Render access |
| External side-effect blocking | **UNVERIFIED** | `STAGING_SAFE_MODE=true`, `EMAIL_EXTERNAL_DELIVERY_BLOCKED=true` not verified as set |
| Razorpay test-mode | **UNVERIFIED** | No Render access |

### 2.3 Render Unknowns

The following Render-related items are **UNVERIFIED** and cannot be confirmed without Render dashboard access:

1. Actual deployed backend SHA — cannot confirm if `main` is deployed or if any feature branch is deployed
2. Staging database `bakery_staging` — cannot confirm it exists or is isolated from production
3. `STAGING_SAFE_MODE=true` — cannot confirm it is set at runtime
4. `EMAIL_EXTERNAL_DELIVERY_BLOCKED=true` — cannot confirm it is set at runtime
5. Razorpay test-mode configuration — cannot confirm

**Rule:** Never point staging at Production data. No Render deployment or configuration changes attempted.

---

## 3. Frontend/Backend Environment Compatibility

| Variable | Source | Vercel Secret Reference | Status |
|----------|--------|------------------------|--------|
| `NEXT_PUBLIC_API_URL` | vercel.json | `@backend-internal-url` | **SECRET DOES NOT EXIST** — deployment failure |
| `NEXT_PUBLIC_SITE_URL` | vercel.json | `@next-public-site-url` | Unknown (not checked via statuses API) |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | vercel.json | `@next-public-google-client-id` | Unknown (not checked via statuses API) |
| `BACKEND_INTERNAL_URL` | vercel.json | `@backend-internal-url` | **SECRET DOES NOT EXIST** — same as NEXT_PUBLIC_API_URL |
| `JWT_SECRET` | vercel.json | `@jwt-secret` | Unknown (not checked via statuses API) |

**Frontend/backend env compatibility:** Cannot be fully verified because `backend-internal-url` secret does not exist, causing Vercel deployment failures for PR #5 and PR #6.

---

## 4. Deployment Evidence Summary

| Deployment Aspect | Evidence Source | Status |
|------------------|-----------------|--------|
| Vercel project identity | vercel.json + GitHub statuses API | Identified (`bakery-ecommerce`) |
| Vercel frontend domain | README + statuses API | `bakery-ecommerce-topaz.vercel.app` |
| Vercel secret `backend-internal-url` | GitHub statuses API | **DOES NOT EXIST** — confirmed failure |
| PR #4 Vercel deployment | GitHub statuses API | **success** (deployment completed) |
| PR #5 Vercel deployment | GitHub statuses API | **failure** (missing secret) |
| PR #6 Vercel deployment | GitHub statuses API | **failure** (missing secret) |
| Render service identity | render.yaml | Identified (`bakery-ecommerce-backend`) |
| Render deployed SHA | — | **UNVERIFIED** (no Render connector) |
| Render staging DB | — | **UNVERIFIED** (`bakery_staging` intended only) |
| Render safety controls | — | **UNVERIFIED** (not confirmed as set) |

### 4.1 Vercel Fix Worktree Status

The separate worktree `bakery-ecommerce-vercel-fix` (@ `3aec670`) contains a fix that removes the `env` section from `vercel.json`, which would resolve the missing secret issue. However:
- This fix is **NOT applied** to the current working tree
- Applying it requires modifying `vercel.json`, which is approval-gated
- No deployment configuration changes have been made or authorized

---

## 5. Key Deployment Findings

1. **Vercel secret `backend-internal-url` does not exist** — confirmed by GitHub statuses API for PR #5 and PR #6. This is BLK-01.
2. **PR #4 is the only PR with a successful Vercel deployment** — head `02b14f82` deployed successfully on 2026-12-02.
3. **PR #5 and PR #6 both fail Vercel deployment** — same missing secret error, causing `mergeable_state: unstable`.
4. **Render deployed SHA and staging database are unverified** — no Render connector available.
5. **Frontend/backend environment compatibility is blocked** by the missing Vercel secret.
