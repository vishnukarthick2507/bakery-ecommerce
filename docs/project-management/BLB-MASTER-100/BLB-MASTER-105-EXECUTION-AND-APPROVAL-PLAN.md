# BLB-MASTER-105 — Execution and Approval Plan

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers (bakery-ecommerce)  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Branch:** `fix/public-product-api-security`  
**HEAD:** `3a94d876eebae3147510558d3b8ded32f32c4075`  
**Report date:** 2026-12-03  
**Maintained by:** Delivery Lead  
**Source:** BLB-MASTER-100 through BLB-MASTER-104 documents, GitHub API evidence — read-only

---

## 1. Preflight

| Item | Value |
|------|-------|
| Repository | `C:\Users\Admin\Documents\bakery-ecommerce` |
| Branch | `fix/public-product-api-security` |
| HEAD | `3a94d876eebae3147510558d3b8ded32f32c4075` |
| Working tree | 3 modified test files + untracked docs/ + test-results/ |
| All worktrees | Preserved (6 worktrees) |

This document is an approval plan only. No implementation, deployment, merge, or external action is authorized.

---

## 2. Execution Plan Items

### Item 1 — PR #5 CI Remediation

| Field | Value |
|-------|-------|
| Blocker ID | BLK-07 (PR #5 not merged) + CI backend test failure |
| Gate impacted | GATE 2 (Backend correctness) |
| Problem | PR #5 CI run #47128246489: backend unit & integration tests **failed** — 10 test failures due to stale hardcoded `scheduledDate: "2026-12-01"` in `settings.test.ts`, `reschedule.test.ts`, `fulfillment.test.ts` |
| Root cause | PR #5 does not include the date fixture fixes from PR #6. All failing tests create orders with a past date (`2026-12-01`), causing the backend to reject with "Slot must be in the future." before reaching the intended business logic |
| Fix required | Replace hardcoded past dates with dynamically computed future business-hour slots (same pattern as PR #6) |
| Files affected | `backend/tests/settings.test.ts`, `backend/tests/reschedule.test.ts`, `backend/tests/fulfillment.test.ts` |
| Local changes exist? | **Yes** — same 3 files modified in local working tree (different implementation: `futureOrderSlot()` inline vs PR #6's `futureBusinessHourSlot()` + `FUTURE_SLOT` constant) |
| Approval required | Owner approval to implement test fixture fix (no production code change) |
| Dependencies | None (standalone test fix) |
| Risks | Low — test data fix only, no assertions weakened, no production code changed |
| Validation | `npx vitest run tests/settings.test.ts tests/reschedule.test.ts tests/fulfillment.test.ts` — all must pass |
| Completion criteria | All 3 test files pass; backend `vitest run` full suite passes |
| Independently actionable? | **YES** — test data fix only, no production code, no lockfile changes |

---

### Item 2 — PR #6 Test-Fixture Integration Decision

| Field | Value |
|-------|-------|
| Blocker ID | Related to BLK-07 (PR #5 CI failure) |
| Gate impacted | GATE 2 (Backend correctness) |
| Problem | PR #6 (head `98b66d19`) fixes the same stale date fixtures but is a separate branch. Local changes fix the same problem with a different implementation. Decision needed: merge PR #6, adopt local changes, or both |
| PR #6 changed files | `backend/tests/fulfillment.test.ts`, `backend/tests/reschedule.test.ts`, `backend/tests/settings.test.ts` |
| PR #6 CI result | **success** — all 3 jobs passed (typecheck, backend-tests, playwright) |
| Local changes CI result | **success** — local vitest run 731/731 tests passed |
| Implementation comparison | PR #6 is more complete (reusable `FUTURE_SLOT` constant, `FUTURE_SLOT_START` for DB orders, `userId` linking in proposal-accept test). Local changes fix API order-creation bodies only |
| Approval required | Owner decision: merge PR #6, adopt local changes, or hybrid |
| Dependencies | BLK-07 (PR #5 merge) — PR #6 fixes the CI failure blocking PR #5 |
| Risks | Low — test data fix only, both implementations pass CI |
| Validation | `npx vitest run` full suite after integration |
| Completion criteria | Backend CI passes on merged/integrated code |
| Independently actionable? | **NO** — requires owner decision on which implementation to use |

---

### Item 3 — Vercel Configuration Remediation

| Field | Value |
|-------|-------|
| Blocker ID | BLK-01 (Vercel secret `backend-internal-url` missing) |
| Gate impacted | GATE 5 (Deployment) |
| Problem | `vercel.json` maps `NEXT_PUBLIC_API_URL` → `@backend-internal-url`, but that secret does not exist. PR #5 and PR #6 Vercel deployments both fail. PR #4's deployment succeeded (was deployed before secret was removed or secret existed then) |
| Current `vercel.json` `env` section | `NEXT_PUBLIC_API_URL: "@backend-internal-url"`, `BACKEND_INTERNAL_URL: "@backend-internal-url"`, `NEXT_PUBLIC_SITE_URL: "@next-public-site-url"`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID: "@next-public-google-client-id"`, `JWT_SECRET: "@jwt-secret"` |
| Fix worktree | `bakery-ecommerce-vercel-fix` (@ `3aec670`) removes entire `env` section — but this is overly aggressive (removes `JWT_SECRET` needed for admin auth) |
| Fix required | Create the missing Vercel secret `backend-internal-url` with correct backend URL value |
| Files affected | `vercel.json` (no code change needed if secret is created) |
| Approval required | Owner/DevOps approval to create Vercel secret |
| Dependencies | None (standalone secret creation) |
| Risks | Low — creating a secret doesn't change code; but the secret value must be correct |
| Validation | Vercel deployment succeeds for PR #5 and PR #6 |
| Completion criteria | Vercel status shows success for both PRs |
| Independently actionable? | **NO** — Vercel secret creation requires explicit approval |

---

### Item 4 — PR #4 Public API Security Verification

| Field | Value |
|-------|-------|
| Blocker ID | BLK-04 (Public API deployed origin returns `stock`) |
| Gate impacted | GATE 3 (Security) / GATE 5 (Deployment) |
| Problem | Source code (`PUBLIC_PRODUCT_FIELDS` projection) correctly excludes `stock`, `cost`, `reorderLevel`, `leadTimeDays`, but deployed Render origin still returns `stock`. Backend deployment identity/SHA unknown |
| Source verification | ✅ Complete — source inspection and `productController.test.ts` (7 tests) all pass |
| Deployed verification | ❌ Not possible without staging access |
| Files affected | `backend/src/controllers/productController.ts`, `backend/src/routes/productRoutes.ts` (source — already correct) |
| Approval required | Staging deployment approval (Render access) |
| Dependencies | BLK-02 (Render access), BLK-03 (staging safety controls) |
| Risks | None — staging only, isolated from production |
| Validation | HTTP GET `/api/products`, `/api/products/slug/:slug`, `/api/products/:id` — all must omit internal fields; `includeInactive=true` without admin → 401 |
| Completion criteria | All 6 HTTP checks pass against staging backend deployed from PR #4 source |
| Independently actionable? | **NO** — requires Render access and staging deployment approval |

---

### Item 5 — Render Staging Access and Isolation Verification

| Field | Value |
|-------|-------|
| Blocker ID | BLK-02, BLK-03 |
| Gate impacted | GATE 5 (Deployment) |
| Problem | No Render connector available. Deployed backend SHA, staging database identity (`bakery_staging`), database isolation, external side-effect blocking all unverified |
| Required access | Render dashboard access, staging service credentials |
| Files affected | None (infrastructure access only) |
| Approval required | Owner/DevOps approval for Render access |
| Dependencies | BLK-01 (Vercel secret) should be resolved first for frontend/backend compatibility |
| Risks | None — read-only access to staging; never point staging at production |
| Validation | Confirm deployed backend SHA, confirm staging DB = `bakery_staging`, confirm isolation from production, confirm `STAGING_SAFE_MODE=true` and `EMAIL_EXTERNAL_DELIVERY_BLOCKED=true` at runtime |
| Completion criteria | Staging backend identity verified; staging DB isolated; safety controls verified |
| Independently actionable? | **NO** — Render access requires explicit approval |

---

### Item 6 — Security Remediation S01–S07

| Field | Value |
|-------|-------|
| Blocker ID | BLK-05, BLK-06 |
| Gate impacted | GATE 3 (Security) |
| Problem | 7 security findings documented in BLB-03T security review, none remediated |
| Findings | S01 (duplicate `/api/auth/me` route), S02 (OTP in non-production response), S03 (missing rate limits), S04 (anti-enumeration inconsistencies), S05 (PII in admin login alerts), S06 (WhatsApp TRACK "SENT" without dispatch), S07 (public custom-cake rate limiting) |
| S05 design status | DESIGN COMPLETE — awaiting Step 4C implementation approval |
| S05 files | `backend/src/services/emailService.ts`, `backend/src/controllers/authController.ts`, `.env.example`/`backend/.env.example` (docs, names only) |
| Approval required | Owner approval per finding; explicit Step 4C implementation authorization for S05 |
| Dependencies | None (standalone code changes) |
| Risks | Medium — code changes could introduce regressions; mitigated by security regression tests |
| Validation | Security regression tests pass; no production behavior weakened |
| Completion criteria | All S01-S07 acceptance criteria met (from BLB-03T security review) |
| Independently actionable? | **NO** — code changes require owner approval |

---

### Item 7 — Provider Sandbox Verification

| Field | Value |
|-------|-------|
| Blocker ID | BLK-09 |
| Gate impacted | GATE 4 (Integrations) |
| Problem | Razorpay test-mode, Brevo, Cloudinary, Google OAuth not verified in approved environments |
| Providers | Razorpay (payments), Brevo (email), Cloudinary (media), Google OAuth (social login) |
| Required access | Sandbox/test credentials (never exposed in reports) |
| Approval required | Owner/Provider approval for sandbox credentials |
| Dependencies | None (standalone per-provider) |
| Risks | None — sandbox only, no real customer data or operations |
| Validation | Razorpay test-mode order creation/verification/webhook; Brevo email delivery blocked in staging; Cloudinary upload validation; Google OAuth callback handling |
| Completion criteria | All provider integrations verified in approved sandbox environments |
| Independently actionable? | **NO** — provider sandbox credentials require explicit approval |

---

### Item 8 — Customer/Admin UAT

| Field | Value |
|-------|-------|
| Blocker ID | BLK-10 |
| Gate impacted | GATE 8 (Client UAT) |
| Problem | Customer/admin UAT not executed; CUST-10–14 and ADM-01–ADM-13 blocked; AP-01–AP-10 all PENDING |
| Required access | Client/owner BLB-03M decision, AP-01–AP-10 approvals, synthetic accounts/credentials, approved DB-write/cleanup permissions, UAT environment (`127.0.0.1:27018/bluebell_whatsapp_uat`, `UAT_SAFE_MODE=true`) |
| Approval required | Client/owner BLB-03M decision + AP-01–AP-10 approvals |
| Dependencies | BLK-02 (Render/staging access), BLK-03 (staging safety), BLK-05 (security remediation), BLK-06 (security remediation), BLK-07 (PR #5 merge) |
| Risks | None — UAT safe mode suppresses external side effects; no real customer data |
| Validation | UAT test results per workflow; defect register updates; written client acceptance |
| Completion criteria | Customer workflows CUST-01–14 tested; admin workflows ADM-01–13 tested; AP-01–AP-10 all approved; written client acceptance recorded |
| Independently actionable? | **NO** — client/owner approvals and synthetic data provisioning required |

---

## 3. Prioritization (P0/P1/P2)

| Priority | Items | Rationale |
|----------|-------|-----------|
| **P0** | Item 1 (PR #5 CI fix), Item 3 (Vercel secret), Item 5 (Render access), Item 6 (Security S01-S07) | Foundation — gates all downstream verification |
| **P1** | Item 2 (PR #6 integration), Item 4 (PR #4 API verification), Item 7 (Provider sandbox), Item 8 (Customer/admin UAT) | Dependent on P0 items |
| **P2** | Documentation finalization, release candidate preparation, rollback plan | Final release preparation |

---

## 4. Dependencies Summary

```
P0: Item 1 (PR #5 CI fix) ──┐
                            ├→ Item 2 (PR #6 integration) ──┐
P0: Item 3 (Vercel secret) ──┤                              ├→ Item 8 (Customer/admin UAT)
P0: Item 5 (Render access) ──┴→ Item 4 (PR #4 API verify) ──┤
P0: Item 6 (Security S01-S07) ──────────────────────────────┘
P1: Item 7 (Provider sandbox) ─────────────────────────────┘
```

---

## 5. Strict Safety Restrictions

The following actions are **NOT authorized** by this plan:

- No source-code modifications (except test fixture fixes with owner approval)
- No package or lockfile modifications
- No commits, pushes, rebases, cherry-picks, or merges
- No PR description edits, comments, or status changes
- No Vercel or Render configuration changes (except creating the `backend-internal-url` secret with owner approval)
- No secret creation or modification (except creating `backend-internal-url` with owner approval)
- No production or staging database operations
- No provider API calls, payment transactions, email sending, or WhatsApp messages
- No UAT execution (without client/owner approval)
- Preserve all six existing worktrees and every dirty/untracked file
- Never expose secrets or environment-variable values

---

## 6. Next Recommended Action

**Obtain explicit owner approval for:**
1. PR #5 CI remediation (test fixture fix in `settings.test.ts`, `reschedule.test.ts`, `fulfillment.test.ts`)
2. Vercel secret `backend-internal-url` creation
3. Render staging access
4. Security remediation S01–S07 implementation
5. PR #5 merge decision (after CI failure resolved)

**Wait for these approvals before implementing any fix.**
