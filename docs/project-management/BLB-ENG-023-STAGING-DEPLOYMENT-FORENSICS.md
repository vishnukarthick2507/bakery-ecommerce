# BLB-ENG-023 â€” Staging Deployment Forensics (READ-ONLY)

**Date:** 2026-12-02
**Scope:** Read-only inspection only. No Render/Vercel deployment, no env/config changes, no DB writes, no API write requests, no production changes, no PR merge/draft changes. No secrets printed.

## 1. Repo deployment configuration
| File | Evidence | Notes |
|---|---|---|
| `render.yaml` | `bakery-ecommerce-backend`, web/node, `region=oregon`, `branch=main`, `buildCommand=cd backend && pnpm install --frozen-lockfile`, `startCommand=cd backend && npx tsx src/server.ts`; env keys declared (no values). | IaC only; does not prove running service identity/SHA/DB isolation. |
| `next.config.mjs` | Rewrites `/api/:path*` to `BACKEND_INTERNAL_URL || NEXT_PUBLIC_API_URL`; throws in production if missing. | Backend target baked in at build time. |
| `vercel.json` | Next.js framework, bom1, CORS headers for `/api/(.*)`, no rewrites/env mapping. | No backend URL configured here. |
| `.github/workflows/ci.yml` | Push/PR to `main`; typecheck, frontend build, backend tests, Playwright. No deploy job. | CI only. |
| `DEPLOYMENT_WORKFLOW.md` | Render/Vercel env + health-check guidance; addendum states preview returned `stock` despite source fix; live verification OPEN. | Known discrepancy documented. |

## 2. Known URLs / classification
| URL | Classification (evidence-based) | Evidence | Status |
|---|---|---|---|
| `https://bakery-ecommerce-topaz.vercel.app` | Vercel frontend (preview candidate) | Homepage 200 previously; `/api/products` timed out (45s). | Env/deployed commit **unverified**. |
| `https://bakery-ecommerce-staging.onrender.com` | Render backend staging candidate | `/health` 200 `{"status":"ok","service":"bakery-api","database":"connected"}`; product APIs 200. | Service identity/SHA/branch/DB isolation **unverified**. |
| `https://bakery-ecommerce-txuz.onrender.com` | Render backend production candidate | Repo docs reference; `/api/products` returned 500 (single read-only check). | **Unverified**; not probed further. |

## 3. PUBLIC_PRODUCT_FIELDS source history
- Introduced: `ed8fa652a23b6eddfc31d05375179d9afac487b` (2026-11-26) â€” `security: limit public product fields`; adds `PUBLIC_PRODUCT_FIELDS` and `.select(PUBLIC_PRODUCT_FIELDS)` for public list/slug/id, admin `includeInactive` path remains full.
- Present at PR #4 head: **Yes**. `c413793f8c594278b1283c7764333dce726a44b5` (PR #4 OPEN/DRAFT, base `main`) contains `PUBLIC_PRODUCT_FIELDS` in `backend/src/controllers/productController.ts`.

## 4. Local env var NAMES only (no values)
- Root `.env.example`: `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, `BACKEND_INTERNAL_URL`, `JWT_SECRET`.
- Backend `.env.example`: `MONGODB_URI`, `PORT`, `CORS_ORIGIN`, `JWT_SECRET`, `OTP_SECRET`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `ADMIN_NOTIFICATION_EMAIL`, `BREVO_API_KEY`, `BREVO_FROM_EMAIL`, `BREVO_FROM_NAME`, `EMAIL_EXTERNAL_DELIVERY_BLOCKED`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_API_VERSION`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`.
- Only `.env.example` files present in inspected locations; no secret values inspected/printed.

## 5. Vercel Preview backend target
- **Unverified.** Build-time rewrite depends on `BACKEND_INTERNAL_URL || NEXT_PUBLIC_API_URL`; Vercel dashboard/envs inaccessible. Topaz `/api/products` timeout consistent with misconfigured/unreachable backend proxy, but root cause unconfirmed.

## 6. Render staging definition vs running service
- `render.yaml` defines one service (`bakery-ecommerce-backend`, branch `main`) and no separate staging service. `bakery-ecommerce-staging.onrender.com` responds, but service identity/SHA/branch/env/DB isolation **unverified**. **Do not assume render.yaml describes the running staging service.**

## 7. Public API exposure findings (read-only GET, 2026-12-02)
| Endpoint | Status | Sensitive fields observed |
|---|---:|---|
| `GET /api/products` (staging) | 200 | `stock` present; `cost/reorderLevel/leadTimeDays` not observed in sampled item |
| `GET /api/products/slug/glazed-donut` (staging) | 200 | `stock` present; `cost/reorderLevel/leadTimeDays` not observed |
| `GET /api/products/6adee81a2d9598353eb3a567` (staging) | 200 | `stock` present; `cost/reorderLevel/leadTimeDays` not observed |
| `GET /api/products` (topaz vercel) | timeout 45s | Unverifiable (connectivity failure) |
| `GET /api/products` (txuz render) | 500 | Unverifiable (single read-only check) |

**Conclusion:** Staging serves stale product payloads including `stock`; source at PR #4 head has public-field filtering. Deployment/config mismatch.

## 8. Missing information / owner action
| Missing info | Why needed | Owner |
|---|---|---|
| Vercel env mapping, deployed commit, preview/prod backend targets | Fix Vercel->backend 500/timeout | Vercel admin |
| Render staging service identity, branch, deployed SHA, auto-deploy | Explain stale staging | Render admin |
| Staging MongoDB identity/isolation from prod | Safe staging writes/UAT | Render/Atlas admin |
| Prod 500 logs/service/SHA | Prod risk assessment | Render admin |
| Approved isolated staging DB + sandbox credentials | Safe integration/UAT | Owner |

## 9. Safest sequence to establish isolated staging
1. Confirm Render staging service identity/SHA/branch/env names (redacted) and that it is not prod.
2. Prove staging MongoDB is isolated from production (separate cluster/db/user).
3. Decide approved merge/deploy path for PR #4 (no merge without approval).
4. Deploy approved PR4 commit to staging only after DB isolation confirmed; record SHA.
5. Configure Vercel Preview to isolated staging backend; redeploy; verify `/api/products` has no `stock/cost/reorderLevel/leadTimeDays`.
6. Run staging smoke + BLB-05A 18 + UAT in isolated staging only.
7. Production only after staging evidence, approval, backup/rollback readiness.

**No external mutation performed.**