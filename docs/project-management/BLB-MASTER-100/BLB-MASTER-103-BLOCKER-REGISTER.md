# BLB-MASTER-103 — Blocker Register

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers (bakery-ecommerce)  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Branch:** `fix/public-product-api-security`  
**HEAD:** `3a94d876eebae3147510558d3b8ded32f32c4075`  
**Report date:** 2026-12-03  
**Maintained by:** Delivery Lead  
**Source evidence:** BLB-MASTER-100-OPEN-BLOCKERS.md, BLB-MASTER-100-FINAL-REPORT.md, BLB-MASTER-100-SECURITY-REVIEW.md, BLB-MASTER-100-STAGING-READINESS.md, BLB-MASTER-100-INTEGRATION-STATUS.md, BLB-MASTER-100-TEST-RESULTS.md

---

## 1. Blocker Register Summary

| ID | Blocker | Gate(s) impacted | Approval authority | Status |
|----|---------|------------------|--------------------|--------|
| BLK-01 | Vercel secret `backend-internal-url` missing | GATE 5 (Deployment) | Project owner / DevOps | OPEN |
| BLK-02 | Render access unavailable | GATE 5 (Deployment) | Project owner / DevOps | OPEN |
| BLK-03 | Staging safety controls unverified | GATE 5 (Deployment) | Project owner / DevOps | OPEN |
| BLK-04 | Public API deployed origin returns `stock` | GATE 3 / GATE 5 | Project owner / Backend / DevOps | OPEN |
| BLK-05 | S05 security remediation not implemented | GATE 3 (Security) | Project owner / Security | OPEN |
| BLK-06 | S01–S04, S06, S07 not remediated | GATE 3 (Security) | Project owner / Security | OPEN |
| BLK-07 | PR #5 (forgot-password OTP reset) not merged | GATE 2 (Backend correctness) | Project owner | OPEN |
| BLK-08 | WhatsApp legal/Meta/D-19 blockers | GATE 4 (Integrations) | Legal / Client / Meta | OPEN |
| BLK-09 | Provider integrations unverified | GATE 4 (Integrations) | Project owner / Providers | OPEN |
| BLK-10 | Customer/admin UAT incomplete | GATE 8 (Client UAT) | Client / Owner | OPEN |
| BLK-11 | BLB-21 implementation not authorized | Multiple gates | Project owner | OPEN |
| BLK-12 | Dependency vulnerabilities unscanned | GATE 3 (Security) | Project owner / Security | OPEN |

**Total open blockers:** 12  
**Approval-gated:** All 12 require some form of owner/client/legal/provider/infrastructure approval  
**Independently actionable:** None at release-gate level

---

## 2. Detailed Blocker Register

### BLK-01 — Missing Vercel `backend-internal-url` secret

| Field | Value |
|-------|-------|
| **Blocker** | `vercel.json` maps `NEXT_PUBLIC_API_URL` → Vercel Secret `@backend-internal-url`, which does not exist. Known Vercel Preview deployment failure. |
| **Current evidence** | `vercel.json` line 7: `"NEXT_PUBLIC_API_URL": "@backend-internal-url"`; PR #4 body documents live preview failing on secret resolution; `BLB-MASTER-100-STAGING-READINESS.md` and `BLB-MASTER-100-INTEGRATION-STATUS.md` |
| **Current status** | OPEN |
| **Severity** | High (release blocker) |
| **Gate impacted** | GATE 5 (Deployment) |
| **Exact action required** | Explicit approval to create/resolve Vercel secret `backend-internal-url` (or correct the vercel.json reference). No secret value exposed, read, or printed. |
| **Approval authority** | Project owner / DevOps (Vercel environment modification requires separate explicit approval) |
| **Required access/information** | Vercel project dashboard access; ability to create or reference a Vercel secret named `backend-internal-url` |
| **Dependencies** | None (standalone Vercel config issue) |
| **Acceptance criteria** | Vercel preview builds/deploys without secret-reference error; `NEXT_PUBLIC_API_URL` resolves correctly; frontend/backend env compatibility verified |
| **Evidence needed to close** | Vercel preview deployment log showing successful build with resolved `NEXT_PUBLIC_API_URL`; sanitized confirmation that secret reference resolves (no secret values) |
| **Safe to perform independently?** | NO — Vercel env/secret modification requires separate explicit approval |
| **Separate implementation approval required?** | YES |

### BLK-02 — Render access unavailable

| Field | Value |
|-------|-------|
| **Blocker** | No Render connector available in tools; deployed backend SHA, staging DB identity (`bakery_staging`), DB isolation, and external side-effect blocking all unverified. |
| **Current evidence** | `render.yaml` defines service `bakery-ecommerce-backend` (region oregon, branch `main`); README lists backend `https://bakery-ecommerce-txuz.onrender.com`; `BLB-MASTER-100-INTEGRATION-STATUS.md` and `BLB-MASTER-100-STAGING-READINESS.md` |
| **Current status** | OPEN |
| **Severity** | High (release blocker) |
| **Gate impacted** | GATE 5 (Deployment) |
| **Exact action required** | Obtain authorized Render access; verify actual deployed backend SHA; verify staging database identity (`bakery_staging`) and isolation from production; verify external side-effect blocking |
| **Approval authority** | Project owner / DevOps (Render access + staging provisioning approval) |
| **Required access/information** | Render dashboard access; staging service credentials; staging database credentials (never exposed in reports) |
| **Dependencies** | BLK-01 (Vercel config must resolve before frontend/backend env compatibility can be fully verified) |
| **Acceptance criteria** | Actual deployed backend identity confirmed; staging database = `bakery_staging`; database isolation from production verified; Razorpay test-mode configuration verified; staging-only environment confirmed |
| **Evidence needed to close** | Sanitized Render service identity and deployed SHA (no credentials); staging DB name confirmation; isolation evidence; no production data referenced |
| **Safe to perform independently?** | NO — Render access and staging provisioning require explicit approval |
| **Separate implementation approval required?** | YES |

### BLK-03 — Staging safety controls unverified

| Field | Value |
|-------|-------|
| **Blocker** | Staging safety controls (`STAGING_SAFE_MODE=true`, `EMAIL_EXTERNAL_DELIVERY_BLOCKED=true`, `bakery_staging` DB) config names documented but not verified as set. |
| **Current evidence** | `.env.example`/`backend/.env.example` document variable names; `BLB-MASTER-100-STAGING-READINESS.md` records them as NOT VERIFIED as set |
| **Current status** | OPEN |
| **Severity** | High (release blocker) |
| **Gate impacted** | GATE 5 (Deployment) |
| **Exact action required** | Staging access approval to verify config values are actually set; verify `STAGING_SAFE_MODE=true` and `EMAIL_EXTERNAL_DELIVERY_BLOCKED=true` are enforced at runtime; verify staging DB name is `bakery_staging` |
| **Approval authority** | Project owner / DevOps |
| **Required access/information** | Staging environment access; ability to inspect environment variable values (without exposing them in reports) |
| **Dependencies** | BLK-02 (Render access prerequisite) |
| **Acceptance criteria** | `STAGING_SAFE_MODE=true` confirmed set; `EMAIL_EXTERNAL_DELIVERY_BLOCKED=true` confirmed set; staging DB = `bakery_staging`; external email delivery blocked at runtime |
| **Evidence needed to close** | Sanitized confirmation of staging config values (names confirmed, values not exposed); runtime confirmation that external side effects are blocked |
| **Safe to perform independently?** | NO — Staging access requires explicit approval |
| **Separate implementation approval required?** | YES |

### BLK-04 — Public API deployment mismatch

| Field | Value |
|-------|-------|
| **Blocker** | Source-level fix (`PUBLIC_PRODUCT_FIELDS` projection) is correct and tested, but deployed Render origin still returns `stock` on public endpoints. Backend deployment identity/SHA unknown. |
| **Current evidence** | PR #4 body: live preview public `/api/products`, `/api/products/slug/glazed-donut`, `/api/products/6adee81a2d9598353eb3a567` all return `stock`; `BLB-MASTER-100-SECURITY-REVIEW.md` staging-only verification plan; `productController.test.ts` — all 7 security tests pass |
| **Current status** | OPEN |
| **Severity** | High (release blocker — security) |
| **Gate impacted** | GATE 3 (Security) / GATE 5 (Deployment) |
| **Exact action required** | Deploy PR #4 source to isolated staging backend; point at `bakery_staging` DB; run HTTP checks confirming public endpoints omit `stock`, `cost`, `reorderLevel`, `leadTimeDays`; confirm `includeInactive=true` requires admin auth |
| **Approval authority** | Project owner / Backend / DevOps (staging deployment approval) |
| **Required access/information** | Staging backend access; PR #4 source (`fix/api-product-data-access` head `02b14f8`); staging database `bakery_staging` |
| **Dependencies** | BLK-02 (Render access), BLK-03 (staging safety controls), BLK-01 (Vercel config for frontend) |
| **Acceptance criteria** | Public `/api/products`, `/api/products/slug/:slug`, `/api/products/:id` return 200 WITHOUT internal fields; unauthenticated `includeInactive=true` returns 401; admin `includeInactive=true` returns 200 with full fields; 19 active + 2 inactive products preserved |
| **Evidence needed to close** | HTTP response evidence from staging (sanitized, no internal field values shown); confirmation that backend deployment SHA matches PR #4 source |
| **Safe to perform independently?** | NO — Staging deployment requires explicit approval |
| **Separate implementation approval required?** | YES |

### BLK-05 — S05 security remediation not implemented

| Field | Value |
|-------|-------|
| **Blocker** | S05 remediation (C1 privacy transform, C2 dedupe, C3 diagnostics, C4 config docs) designed in `BLB-03U-S05-REMEDIATION-DESIGN.md` but Step 4C implementation not approved. |
| **Current evidence** | `BLB-MASTER-100-SECURITY-REVIEW.md` documents design complete, awaiting Step 4C approval; `BLB-03U-S05-REMEDIATION-DESIGN.md` contains full design |
| **Current status** | OPEN |
| **Severity** | Low (security) |
| **Gate impacted** | GATE 3 (Security) |
| **Exact action required** | Explicit owner approval for Step 4C implementation; implement privacy transforms (masked username, coarsened IP, coarse UA), bounded dedupe store, structured diagnostics, env documentation (names only) |
| **Approval authority** | Project owner / Security (Step 4C implementation approval) |
| **Required access/information** | Approved design document; access to `backend/src/services/emailService.ts`, `backend/src/controllers/authController.ts`, `.env.example`/`backend/.env.example` |
| **Dependencies** | None (standalone security remediation) |
| **Acceptance criteria** | C1-C4 acceptance criteria from `BLB-03U-S05-REMEDIATION-DESIGN.md` Section 11 met; no raw PII in alerts/diagnostics; dedupe bounded and concurrency-safe; login unaffected by alert failure |
| **Evidence needed to close** | Implementation diff (reviewable, no secrets); security regression test results; confirmation no raw username/IP/UA in diagnostics |
| **Safe to perform independently?** | NO — Explicit owner approval for Step 4C implementation required |
| **Separate implementation approval required?** | YES |

### BLK-06 — S01–S04, S06, S07 not remediated

| Field | Value |
|-------|-------|
| **Blocker** | Six security findings (S01 duplicate `/api/auth/me`, S02 OTP in non-production response, S03 missing rate limits, S04 anti-enumeration inconsistencies, S06 WhatsApp TRACK "SENT" without dispatch, S07 public custom-cake rate limiting) not remediated. |
| **Current evidence** | `BLB-MASTER-100-SECURITY-REVIEW.md` Section 2 documents all findings with severity and approval requirements; source: `BLB-03T-SECURITY-REVIEW.md` |
| **Current status** | OPEN |
| **Severity** | S01/S02/S03: Medium; S04/S07: Low; S06: Informational |
| **Gate impacted** | GATE 3 (Security) |
| **Exact action required** | Review individual remediation proposals; obtain approval per finding; implement approved changes; execute security regression tests |
| **Approval authority** | Project owner / Security (per-finding remediation approval) |
| **Required access/information** | Remediation proposals per finding; source file access for affected files |
| **Dependencies** | BLK-05 (S05 is prioritized P1; others follow) |
| **Acceptance criteria** | Each finding's acceptance criteria from `BLB-03T-SECURITY-REVIEW.md` Section 3 met; no regression in auth/authZ; no sensitive data exposed |
| **Evidence needed to close** | Per-finding remediation diffs; security regression test results; confirmation no production behavior weakened |
| **Safe to perform independently?** | NO — Code changes require owner approval per finding |
| **Separate implementation approval required?** | YES |

### BLK-07 — PR #5 (forgot-password OTP reset) not merged

| Field | Value |
|-------|-------|
| **Blocker** | PR #5 (open draft, `fix/forgot-password-otp-reset-flow`, head `269851a92e7192da69fef63052a49697d00523c9`) contains forgot-password OTP reset flow fix but is not merged. |
| **Current evidence** | GitHub API pull #5 verified open/draft; PR #5 body describes BLB-ENG-053 fresh evidence (46/46 OTP tests, focused Playwright 46/46, TS PASS, build PASS); `BLB-MASTER-100-OPEN-BLOCKERS.md` |
| **Current status** | OPEN |
| **Severity** | Medium (authentication) |
| **Gate impacted** | GATE 2 (Backend correctness) |
| **Exact action required** | Owner explicit confirmation to merge PR #5; PR must remain draft until owner confirms |
| **Approval authority** | Project owner |
| **Required access/information** | PR #5 diff review; merge authorization |
| **Dependencies** | None (standalone PR) |
| **Acceptance criteria** | PR #5 merged or explicitly closed with rationale; if merged, fresh backend TS + vitest + frontend TS + build re-verified |
| **Evidence needed to close** | GitHub merge record or explicit close decision; post-merge test evidence if merged |
| **Safe to perform independently?** | NO — PR merge requires explicit owner approval |
| **Separate implementation approval required?** | YES |

### BLK-08 — WhatsApp legal/Meta/D-19 blockers

| Field | Value |
|-------|-------|
| **Blocker** | WhatsApp Business integration blocked until W01 legal compliance received, Meta business verification, template approval, and D-19 production GO obtained. |
| **Current evidence** | `MASTER-PROJECT-COMPLETION-TRACKER.md`: W01 NOT RECEIVED; D-14 NOT RECEIVED; D-16–D-18 UNRESOLVED; Group 5 0/13 DEFER; D-19 NO-GO; `BLB-MASTER-100-INTEGRATION-STATUS.md`: WhatsApp fail-closed/disabled |
| **Current status** | OPEN |
| **Severity** | Critical (external blocker — cannot be resolved by engineering) |
| **Gate impacted** | GATE 4 (Integrations) |
| **Exact action required** | Legal/compliance (W01) received; Meta business verification and WABA approval; template submission/approval; D-19 production GO |
| **Approval authority** | Legal / Client / Meta (external parties) |
| **Required access/information** | Legal approval documentation; Meta developer/business/WABA configuration; template IDs; approved origins/callbacks |
| **Dependencies** | BLK-11 (BLB-21 WhatsApp implementation depends on these approvals) |
| **Acceptance criteria** | W01 legal compliance evidence received; Meta templates submitted and approved with IDs; D-19 GO recorded; no real messages sent until all approvals |
| **Evidence needed to close** | Written legal/compliance approval; Meta template approval IDs; D-19 GO record |
| **Safe to perform independently?** | NO — Requires legal/client/Meta provider actions |
| **Separate implementation approval required?** | YES |

### BLK-09 — Provider integrations unverified

| Field | Value |
|-------|-------|
| **Blocker** | Razorpay test-mode, Brevo, Cloudinary, Google OAuth not verified in approved environments. No real provider operations performed. |
| **Current evidence** | `BLB-MASTER-100-INTEGRATION-STATUS.md` integration readiness summary; `.env.example`/`backend/.env.example` document variable names only |
| **Current status** | OPEN |
| **Severity** | Medium (integrations) |
| **Gate impacted** | GATE 4 (Integrations) |
| **Exact action required** | Confirm test/sandbox account ownership; verify provider configuration without exposing secrets; execute approved sandbox checks; record integration evidence |
| **Approval authority** | Project owner / Providers (provider sandbox/test credentials approval — no real operations) |
| **Required access/information** | Sandbox credentials for Razorpay/Brevo/Cloudinary/Google (never exposed in reports); provider dashboard access |
| **Dependencies** | None (standalone per-provider verification) |
| **Acceptance criteria** | Razorpay test-mode order creation/verification/webhook signature verified in sandbox; Brevo email delivery blocked in staging (confirm suppression); Cloudinary upload validation structure confirmed; Google OAuth callback handling structure confirmed |
| **Evidence needed to close** | Sandbox test evidence (sanitized, no real credentials); confirmation no real customer data or payments processed |
| **Safe to perform independently?** | NO — Provider sandbox/test credentials require explicit approval |
| **Separate implementation approval required?** | YES |

### BLK-10 — Customer/admin UAT incomplete

| Field | Value |
|-------|-------|
| **Blocker** | Customer/admin UAT not executed; CUST-10–14 and ADM-01–ADM-13 blocked; AP-01–AP-10 all PENDING; no written acceptance. |
| **Current evidence** | `CLIENT_HANDOVER_STATUS.md` final customer UAT and handover checklist (all NOT TESTED); `BLB-MASTER-100-HANDOVER.md`; `BLB-03-UAT-RESULTS.md` (execution NOT STARTED) |
| **Current status** | OPEN |
| **Severity** | Critical (release blocker) |
| **Gate impacted** | GATE 8 (Client UAT) |
| **Exact action required** | Client/owner BLB-03M decision + AP-01–AP-10 approvals; pre-provisioned synthetic accounts/credentials; approved DB-write/cleanup permissions; execute only explicitly authorized workflows |
| **Approval authority** | Client / Owner |
| **Required access/information** | Synthetic test accounts/credentials; approved UAT environment (`127.0.0.1:27018/bluebell_whatsapp_uat`, `UAT_SAFE_MODE=true`); DB-write/cleanup permissions |
| **Dependencies** | BLK-02 (Render/staging access), BLK-03 (staging safety controls), BLK-05–BLK-07 (security/auth fixes that may affect UAT) |
| **Acceptance criteria** | Customer workflows CUST-01–14 tested with evidence; Admin workflows ADM-01–13 tested with evidence; AP-01–AP-10 all approved; written client acceptance recorded |
| **Evidence needed to close** | UAT test results per workflow; defect register updates; written client acceptance/sign-off |
| **Safe to perform independently?** | NO — Client/owner approvals and synthetic data provisioning required |
| **Separate implementation approval required?** | YES |

### BLK-11 — BLB-21 implementation not authorized

| Field | Value |
|-------|-------|
| **Blocker** | BLB-21 (WhatsApp outbox/registry implementation) NOT AUTHORIZED. Controls outbox worker startup, template eligibility enforcement, whatsappService defense-in-depth. |
| **Current evidence** | `MASTER-PROJECT-COMPLETION-TRACKER.md` milestone BLB-21 status: BLOCKED / NOT AUTHORIZED; `BLB-MASTER-100-OPEN-BLOCKERS.md` |
| **Current status** | OPEN |
| **Severity** | Medium (WhatsApp infrastructure) |
| **Gate impacted** | Multiple gates (GATE 4 Integrations, GATE 3 Security) |
| **Exact action required** | Explicit BLB-21 implementation authorization (scope, safety controls, rollback); file list; risk assessment; tests; rollback plan |
| **Approval authority** | Project owner |
| **Required access/information** | Approved scope document; safety control requirements; rollback procedure |
| **Dependencies** | BLK-08 (WhatsApp legal/Meta/D-19 approvals precede implementation) |
| **Acceptance criteria** | Outbox worker lifecycle verified; template eligibility enforced centrally; no unapproved template treated as externally approved; tests/evidence recorded |
| **Evidence needed to close** | Implementation authorization record; safety control evidence; test results |
| **Safe to perform independently?** | NO — Explicit owner authorization required |
| **Separate implementation approval required?** | YES |

### BLK-12 — Dependency vulnerabilities unscanned

| Field | Value |
|-------|-------|
| **Blocker** | Dependency vulnerabilities not scanned (`pnpm audit` / advisory correlation not performed locally); BLB-ENG-042 C1/C2/C3 remediation held pending separate explicit approval. |
| **Current evidence** | `BLB-MASTER-100-SECURITY-REVIEW.md` Section 6 (unverified concerns); `backend/package.json` and root `package.json` declare versions |
| **Current status** | OPEN |
| **Severity** | High (security) |
| **Gate impacted** | GATE 3 (Security) |
| **Exact action required** | Separate explicit approval for any dependency/lockfile version change; perform `pnpm audit` review; prepare safe remediation proposals (no `npm audit fix --force`, no broad dedup) |
| **Approval authority** | Project owner / Security (dependency change approval) |
| **Required access/information** | Lockfile access (`pnpm-lock.yaml` preserved); vulnerability database access; approved remediation scope |
| **Dependencies** | None (standalone security assessment) |
| **Acceptance criteria** | Vulnerability findings documented; safe remediation proposals prepared (if any); no unapproved lockfile/version changes |
| **Evidence needed to close** | `pnpm audit` output (sanitized); remediation proposals; confirmation lockfile unchanged unless separately approved |
| **Safe to perform independently?** | NO — Dependency/lockfile changes require separate explicit approval |
| **Separate implementation approval required?** | YES |

---

## 3. Gate Impact Summary

| Gate | Title | Status | Blockers |
|------|-------|--------|----------|
| GATE 1 | Functional completeness | PARTIAL | BLK-10 |
| GATE 2 | Backend correctness | TESTED | BLK-07 |
| GATE 3 | Security | NOT SATISFIED | BLK-04, BLK-05, BLK-06, BLK-12 |
| GATE 4 | Integrations | NOT SATISFIED | BLK-08, BLK-09, BLK-11 |
| GATE 5 | Deployment | NOT SATISFIED | BLK-01, BLK-02, BLK-03, BLK-04 |
| GATE 6 | QA | PARTIAL | BLK-06 (security regression) |
| GATE 7 | Operations | PARTIAL | — (procedural, no blocker ID) |
| GATE 8 | Client UAT | NOT SATISFIED | BLK-10 |
| GATE 9 | Release readiness | NOT SATISFIED | — (depends on all above) |
| GATE 10 | Handover | NOT SATISFIED | BLK-10 (client acceptance) |

---

## 4. Independently Actionable Work

The following work does NOT require separate approval and can proceed:

| Item | Description | Evidence |
|------|-------------|----------|
| Documentation consistency checks | Verify all BLB-MASTER-100/103 documents are consistent | N/A (documentation only) |
| Read-only source inspection | Re-inspect public product API, auth, routes for correctness | Already complete |
| Test coverage mapping | Map which tests cover which requirements | `BLB-MASTER-100-TEST-RESULTS.md` |
| Release checklist preparation | Draft release checklist for post-approval execution | N/A (documentation only) |
| UAT scenario preparation | Prepare UAT test scenarios for when AP-01–AP-10 approved | `BLB-MASTER-100-HANDOVER.md` |
| Handover documentation planning | Plan handover package contents | `BLB-MASTER-100-HANDOVER.md` |
| Read-only deployment configuration analysis | Analyze `vercel.json`, `render.yaml` without modifying | Already complete |

**No implementation work can proceed without approval.** All locally executable tests already pass:
- Backend TypeScript: PASS
- Frontend TypeScript: PASS
- Backend vitest: 57 files / 731 tests PASS
- Frontend build: PASS
- Playwright E2E: 1/1 PASS
