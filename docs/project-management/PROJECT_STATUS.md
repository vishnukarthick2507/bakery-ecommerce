# Bluebell Bakehouse — Project Status & Release Tracker

**Status basis:** Verified repository, PR, Vercel, Render and owner-provided environment evidence.  
**Overall release decision:** **NO-GO for client UAT and production** until the staging backend, safety configuration, provider checks and UAT gates below are closed.

## 1. Executive status

The application code and the current security-hardening scope have been implemented, committed and pushed to GitHub PR #4. The local validation report is green. The Vercel Preview for the exact current PR commit is READY.

The project is **not yet ready for client UAT**. The live Render staging backend was previously observed returning public product records with the internal `stock` field. The new backend sanitization and staging-safety code has not yet been deployed and verified on that live staging service. The new staging-safety environment setting has not been applied in Render. Provider sandbox checks, full UAT, operational recovery evidence and client acceptance are still pending.

| Workstream | Current status | Evidence / next gate |
|---|---|---|
| Application implementation | **IMPLEMENTED** | PR #4 contains the implementation and security fixes described below |
| Local automated validation | **PASS** | Backend 761/761; Playwright 106 passed, 4 skipped; typechecks/build passed |
| GitHub PR | **OPEN · DRAFT · UNMERGED** | PR #4 current head is `e97bbaa...` |
| Vercel Preview | **READY** | Exact commit `e97bbaa...`; current preview URL in §3 |
| Render staging backend | **DEPLOYMENT PENDING** | Live staging was last observed serving stale product payloads with `stock` |
| Staging database path | **PARTIALLY VERIFIED** | Render settings showed `bakery_staging`; full Atlas runtime isolation evidence remains pending |
| Staging safety configuration | **CODE IMPLEMENTED; CLOUD CONFIG PENDING** | Set and verify `STAGING_SAFE_MODE=true` on staging only, after owner approval |
| Provider sandbox verification | **PENDING** | Razorpay, email, Cloudinary and Google OAuth checks |
| WhatsApp Business | **BLOCKED / FAIL-CLOSED** | Meta business verification, approved templates and owner authorization required |
| Customer/admin UAT | **NOT STARTED / NOT SIGNED OFF** | Complete staging smoke tests and BLB-05A/UAT evidence |
| Production release | **NO-GO** | Requires UAT, operational readiness and explicit owner approval |

## 2. Project scope and architecture

**Application stack**
- Frontend: Next.js 16 App Router, React 19, TypeScript and Tailwind CSS 4.
- Backend: Express 5, TypeScript and Mongoose.
- Database: MongoDB Atlas.
- Payments: Razorpay.
- Email: Brevo/Nodemailer integration.
- Product/customer media: Cloudinary.
- Authentication: customer and admin JWT sessions using secure HTTP-only cookies; Google OAuth integration.
- Messaging: Meta WhatsApp Business integration, currently fail-closed pending approval.
- Hosting: Vercel frontend and Render backend.

**Implemented product scope (subject to live UAT)**
- Customer storefront, product catalogue, product search/filtering and product detail.
- Cart and guest/registered checkout.
- Payment flow and order creation/tracking.
- Custom cake request flow.
- Customer authentication/account flows.
- Admin authentication and management areas for products, orders, customers, inventory, settings, analytics and WhatsApp operations.

The feature list describes implemented application scope; it does not certify that every live provider integration or business workflow has passed UAT.

## 3. Git, PR and preview deployment

### Current repository state

| Item | Verified state |
|---|---|
| GitHub repository | `vishnukarthick2507/bakery-ecommerce` |
| PR | [#4 — Security: restrict public product data and fix custom cake detail auth](https://github.com/vishnukarthick2507/bakery-ecommerce/pull/4) |
| PR state | **OPEN · DRAFT · NOT MERGED** |
| PR base | `main` |
| PR head branch | `fix/api-product-data-access` |
| Latest staging-hardening code commit pushed to PR | `e97bbaa29e1e282d0b3770b063503ed9d28dfc31` |
| Latest commit message | `fix(staging): add safe staging mode and public product sanitization` |
| Parent commit | `c413793f8c594278b1283c7764333dce726a44b5` |
| Reported local working branch at commit time | `fix/pr4-unknown-product-stock` |

The local working-branch name and GitHub PR head-branch name differ. The staging-hardening code commit `e97bbaa...` was pushed to the existing PR head branch. This status document is maintained through a subsequent docs-only commit on that same PR branch; consult live PR metadata for the exact latest branch HEAD.

### Latest CI snapshot

- GitHub Actions run: [#46810753791](https://github.com/vishnukarthick2507/bakery-ecommerce/actions/runs/46810753791).
- At the latest check, the workflow was **QUEUED** and the TypeScript typecheck check-run was **IN_PROGRESS**.
- Vercel Preview Comments check was **SUCCESS**.
- Do not mark current-head GitHub Actions as fully passed until the workflow completes and all configured jobs are successful.

### Vercel Preview

- Deployment: [Open Vercel Preview](https://bakery-ecommerce-phsx5dk1z-vishnukarthick2507-4760.vercel.app).
- Deployment ID: `dpl_6aBG8HKpkonchNwbZp95yEhvWXvq`.
- Target: Preview.
- Branch: `fix/api-product-data-access`.
- Commit: `e97bbaa29e1e282d0b3770b063503ed9d28dfc31`.
- Status: **READY**.

READY confirms the frontend preview deployment completed. It does not prove that the preview is connected to the correct staging backend or that backend product responses are safe.

## 4. Completed implementation and security work

### Earlier PR implementation and hardening

- Public product listing/detail reads use a backend public-field allowlist; admin-only product management access is separately authenticated.
- Custom cake detail access and customer ownership checks were hardened.
- Guest-order reschedule actions enforce order ownership.
- Deactivated users are prevented from Google OAuth sign-in.
- Search regex inputs are escaped; malformed ObjectIds are rejected with validation responses.
- Checkout, registration, date handling, store settings, admin filters, password visibility, redirects and robots rules were corrected.
- Client handover documentation and UAT materials were added.

### Latest staging/API hardening in commit `e97bbaa`

- Added `STAGING_SAFE_MODE` with strict boolean parsing.
- When enabled, the MongoDB database name must be exactly `bakery_staging`; production/unsafe names such as `test` are rejected.
- Atlas `mongodb+srv` targets are supported for this staging mode.
- `STAGING_SAFE_MODE` and the existing local-only `UAT_SAFE_MODE` cannot both be enabled.
- Startup/database connection validation fails closed for an invalid or unsafe staging target.
- Staging mode blocks external email delivery and applies the shared external-side-effect safety guard for WhatsApp/notifications.
- Razorpay staging operations require test credentials (`rzp_test_...`); live or missing credentials fail closed. Existing UAT mode remains stricter and blocks Razorpay operations.
- Public product list, slug, ID and search responses are allowlist-projected and defensively sanitized in the backend.
- Internal fields including `stock`, `cost`, `reorderLevel` and `leadTimeDays` are excluded from public product responses. Admin management access remains separately protected.
- Regression coverage was added for staging safety and public product API responses.

These are source-level/code-test results. The live staging service must still be deployed and rechecked before the operational blockers can be closed.

## 5. Local validation evidence

The following results were reported from the local checkout after the implementation changes and before the commit was pushed:

| Check | Result | Exit |
|---|---:|---:|
| Backend TypeScript (`npx tsc --noEmit`) | PASS | 0 |
| Root/frontend TypeScript (`npx tsc --noEmit`) | PASS | 0 |
| Targeted Vitest safety/API suites | 6 files, 48/48 tests passed | 0 |
| Full backend Vitest suite | 60 files, 761/761 tests passed | 0 |
| Next.js production build | PASS; 40 routes | 0 |
| Playwright Safe CI | 106 passed, 4 skipped, 0 failed | 0 |
| `git diff --check` | PASS | 0 |

Playwright reported intermittent non-failing Mongoose buffering/hydration log noise. The 4 skipped tests remain skipped; this report does not interpret them as passed.

The staging-hardening code commit is `e97bbaa...`. The separate GitHub Actions run for that code commit was queued/in progress at the latest live check; record its final result after completion. Subsequent status-document-only commits may advance the PR branch HEAD without changing the implementation code.

## 6. Render and MongoDB infrastructure evidence

### Render services (last account inspection)

| Environment | Service | URL | Service ID |
|---|---|---|---|
| Staging | `bakery-ecommerce-staging` | https://bakery-ecommerce-staging.onrender.com | `srv-dbhprv67bikc73f8m8n0` |
| Production | `bakery-ecommerce` | https://bakery-ecommerce-txuz.onrender.com | `srv-dbg6qauk1f9s73bh4u6g` |

At the last Render account inspection:
- Both services were connected to the repository and configured to deploy from `main`.
- Both showed the same last deployed commit, `6c916a51e1b513718e204fce4c74096495bf4986` (last deployment snapshot: 23 November 2026).
- Staging and production service identities were visible in the Render account. The live deployed revision must be rechecked before the next deployment.
- The staging health endpoint previously returned HTTP 200 with database connected.
- No Render deployment, environment-variable update or service-branch change has been performed for the new `e97bbaa...` commit.

**Important deployment implication:** The Render staging service was last observed following `main`, not the PR feature branch. Do not change the production service. The owner must choose/approve the isolated staging deployment path, verify the staging service configuration and deploy the reviewed backend revision to staging only.

### MongoDB database paths (owner-provided screenshots)

The database names were checked in the Render Environment settings without recording credentials or full connection strings:

| Render service | Database path |
|---|---|
| Staging | `bakery_staging` |
| Production | `test` |

This verifies different database names in the two configured URI paths. It does **not** by itself prove separate Atlas projects/clusters, database users/roles, network controls or complete runtime isolation. Those items remain in BLB-ENG-024. No database writes or Atlas configuration changes were performed.

### Prior live staging API observations

Read-only checks against the Render staging URL returned HTTP 200 for:
- `GET /api/products`
- `GET /api/products/slug/glazed-donut`
- `GET /api/products/6adee81a2d9598353eb3a567`

The sampled public product responses contained `stock`. The exact current backend revision must be verified and all three endpoints rechecked after the new backend is deployed. The blocker stays OPEN until the live responses omit `stock`, `cost`, `reorderLevel` and `leadTimeDays`.

A single earlier read-only request to the production-candidate Render API returned HTTP 500. This was not investigated further and is an **unconfirmed observation**, not a verified production incident or a resolved issue.

## 7. Vercel environment and backend routing

- The Vercel project is `bakery-ecommerce`.
- Preview and Production environment metadata showed `BACKEND_INTERNAL_URL` and `NEXT_PUBLIC_API_URL` variable entries. Their encrypted values were not inspected or disclosed.
- The project frontend rewrites `/api/*` requests to the configured backend URL.
- The current PR preview is READY, but the exact Preview backend destination (staging versus production) still needs to be verified by an authorized Vercel admin using the environment target settings. Do not paste or expose the variable values.
- After the staging backend is deployed, verify Vercel Preview points to that staging backend and repeat the public product API checks through the preview.

## 8. Release blockers and actions required

| ID | Blocker / action | Owner | Closure evidence |
|---|---|---|---|
| BLB-ENG-023 | Deploy the current reviewed backend to the isolated staging service and close the stale product-field exposure | Render admin + project owner | Deployed SHA and clean list/slug/ID responses |
| BLB-ENG-024 | Complete deployment-owner evidence: Render service config/SHA, Vercel backend target and Atlas project/cluster/user/network details | Render/Vercel/Atlas admins | Completed redacted evidence checklist |
| SAFE-01 | Apply `STAGING_SAFE_MODE=true` to staging only; keep `UAT_SAFE_MODE=false` for Atlas staging | Render admin + owner | Redacted setting-state evidence and successful safe startup |
| SAFE-02 | Verify staging Razorpay test credentials and safe provider configuration | Owner/provider admins | Sandbox-only payment/webhook evidence |
| UAT-01 | Verify email, OTP and notification behavior without sending real customer messages | Owner/test operator | Approved safe inbox/test strategy and evidence |
| UAT-02 | Verify Cloudinary upload/delete using approved non-production test assets | Owner/test operator | Test upload/delete evidence |
| UAT-03 | Verify Google OAuth origins/callbacks with an approved test client | Owner/Vercel admin | Successful test sign-in evidence |
| WA-01 | Meta business verification, legal/consent review and template approval | Business owner/Meta admin | Approved templates and explicit owner send authorization |
| UAT-04 | Execute BLB-05A 18 API checks and customer/admin UAT checklist on staging | QA/test operator + client | Results, screenshots, defect disposition and sign-off |
| OPS-01 | Confirm backup, isolated restore rehearsal, rollback procedure and monitoring | Owner/operations | Restore and rollback evidence; named operators |
| ACCEPT-01 | Client review, training, accepted limitations and written sign-off | Client/project owner | Written acceptance |

## 9. Staging safety configuration requirements

Before staging UAT:
1. Confirm staging Render service identity and current deployed SHA.
2. Confirm the staging URI database path is `bakery_staging`; production remains `test`.
3. Obtain the remaining Atlas isolation evidence (cluster/project, DB user/role, network/access controls).
4. Deploy the reviewed PR backend to staging only after the owner approves the deployment path.
5. Set `STAGING_SAFE_MODE=true` on staging only.
6. Keep `UAT_SAFE_MODE=false` for Atlas staging; that mode is intentionally local-only and rejects Atlas/SRV targets.
7. Confirm `STAGING_SAFE_MODE` and `UAT_SAFE_MODE` are not both enabled.
8. Verify that staging has Razorpay test credentials only, correct CORS origins and approved sandbox/test provider configuration.
9. Verify startup and `/health`, then check the public product API fields before creating test orders.

Do not enable staging safety mode on production. Do not change production environment variables or database configuration as part of staging work.

## 10. UAT and provider verification plan

Only use the isolated staging environment and synthetic/test accounts. No live customer orders, live payments or real customer notifications.

Required UAT areas:
- Storefront layout and responsive behavior.
- Product catalogue, product detail, search, filtering and availability.
- Customer registration, login, logout, password reset/change and Google OAuth.
- Guest checkout and registered checkout.
- Cart, order creation, order ownership and guest tracking.
- Razorpay test payment, failure, retry and webhook verification.
- Pay-at-store/COD flows where enabled.
- Custom cake request, admin review, proposal and customer response.
- Admin product management, image handling and inventory.
- Admin orders, customers, payments, settings and analytics.
- Email/OTP and notification safety.
- WhatsApp consent, template state and fail-closed behavior.
- Security checks for public product fields and unauthorized admin/customer access.

Complete the BLB-05A 18 API checks and the full `docs/client-handover/UAT_CHECKLIST.md`. Record evidence and defects; do not convert skipped or untested cases into passes.

## 11. Known limitations

- Live staging is not yet confirmed to run commit `e97bbaa...`; its earlier product responses exposed `stock`.
- The current PR Vercel Preview is READY, but backend target mapping is not yet verified.
- MongoDB database paths differ (`bakery_staging` vs `test`), but complete Atlas isolation evidence is pending.
- Razorpay sandbox, Brevo email, Cloudinary, Google OAuth and the complete customer/admin workflows still need live staging verification.
- WhatsApp Business templates remain disabled/fail-closed (`NOT_SUBMITTED`, `enabled: false`) until Meta/business/legal approval and explicit owner authorization.
- Backup/restore rehearsal, operational monitoring/ownership and client acceptance are pending.
- The earlier production-candidate API HTTP 500 was a single unconfirmed observation and requires owner/admin investigation if it persists.

## 12. Client handover documentation

The client handover package is under `docs/client-handover/`, including:
- Project overview and architecture.
- Customer and admin user guides.
- API and database documentation.
- Deployment and environment configuration.
- Integrations and security overview.
- Testing/QA report and UAT checklist.
- Backup/restore, rollback and troubleshooting.
- Maintenance/support, known limitations, release notes and client handover checklist.
- BLB-05A API/UAT/provider and owner decision materials.

Treat these documents as operational drafts until the live environment and UAT evidence are attached and reviewed.

## 13. Release decision and next sequence

**Current decision: NO-GO for client UAT and production.**

Next sequence:
1. Wait for GitHub Actions run `#46810753791` on `e97bbaa...` to complete; record all job conclusions.
2. Confirm the local checkout is synchronized with the pushed PR head before making further local edits.
3. Complete BLB-ENG-024 owner evidence and approve the staging-only deployment path.
4. Deploy `e97bbaa...` to the isolated Render staging service; configure and verify staging safety.
5. Recheck staging product list, slug and ID endpoints, then recheck through Vercel Preview.
6. Run staging smoke tests, BLB-05A 18 API checks, provider sandbox tests and customer/admin UAT.
7. Complete backup/restore, rollback, monitoring and client acceptance evidence.
8. Only then consider PR merge or production deployment, each with explicit owner approval.

**Production has not been deployed or approved. PR #4 remains OPEN · DRAFT · UNMERGED. No client acceptance or production readiness is claimed.**


## 14. Current GitHub CI rerun update (2026-12-02)

- PR #4 was pushed successfully to `fix/api-product-data-access`; initial code commit: `e97bbaa29e1e282d0b3770b063503ed9d28dfc31`.
- The initial workflow run [#46810753791](https://github.com/vishnukarthick2507/bakery-ecommerce/actions/runs/46810753791), attempt 1, was **CANCELLED**. Backend unit/integration tests and Playwright were interrupted by cancellation; they must not be treated as failed assertions or as passed. TypeScript typecheck and frontend production build completed successfully, and Vercel Preview Comments succeeded.
- A rerun of failed jobs was requested successfully. At the latest status check, run #46810753791 was **PENDING**, attempt 2. Wait for the rerun to complete and record per-job conclusions before treating current-head CI as green.
- The Vercel preview for implementation commit `e97bbaa...` was READY. A later documentation-only update to the project status file advanced the PR branch head; its preview deployment was queued at the latest inspection.
- Current PR status remains **OPEN · DRAFT · UNMERGED**, base `main`; no merge or Render deployment was performed.
