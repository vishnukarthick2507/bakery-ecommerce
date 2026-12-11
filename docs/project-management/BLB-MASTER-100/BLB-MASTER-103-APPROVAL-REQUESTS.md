# BLB-MASTER-103 — Approval Request Drafts

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers (bakery-ecommerce)  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Branch:** `fix/public-product-api-security`  
**HEAD:** `3a94d876eebae3147510558d3b8ded32f32c4075`  
**Report date:** 2026-12-03  
**Maintained by:** Delivery Lead  
**Rule:** Drafts only. No messages sent. No one contacted. No implementation authorized.

---

## 1. Approval Request: Vercel Configuration Resolution (BLK-01)

### Decision requested
Explicit approval to create or resolve the Vercel secret `backend-internal-url` referenced by `vercel.json`, or to correct the `vercel.json` reference so the Vercel Preview deployment no longer fails.

### Why necessary
`vercel.json` maps `NEXT_PUBLIC_API_URL` → `@backend-internal-url`, but that secret does not exist. This is a known Vercel Preview deployment failure (GATE 5 blocker). Without resolution, frontend/backend environment compatibility cannot be verified and staging preview deployment cannot proceed.

### Exact scope
- Vercel project `bakery-ecommerce`
- Secret name: `backend-internal-url` (create or correct reference)
- File: `vercel.json` (reference correction only if approved)
- No secret values will be exposed, read, or printed in reports

### Expected impact
- Vercel preview builds and deploys without secret-reference error
- `NEXT_PUBLIC_API_URL` resolves correctly for frontend/backend env compatibility
- Enables BLK-04 (public API staging verification)

### Risks
- Incorrect secret value could cause frontend/backend connectivity failure in preview
- Changing `vercel.json` requires careful review to avoid breaking header/rewrite config

### What will NOT be changed
- Production Vercel environment variables unrelated to `backend-internal-url`
- Render configuration
- Source code
- Dependencies or lockfiles

### Evidence required after completion
- Sanitized Vercel deployment log showing successful build
- Confirmation (no secret values) that `NEXT_PUBLIC_API_URL` reference resolves

---

## 2. Approval Request: Render Staging Access and Provisioning (BLK-02)

### Decision requested
Explicit approval to obtain Render dashboard access and provision/verify staging backend service, staging database (`bakery_staging`), and staging environment configuration.

### Why necessary
No Render connector is available in tools. Deployed backend SHA, staging database identity, database isolation, and external side-effect blocking are all unverified. Without this, BLK-04 (public API verification), BLK-03 (safety controls), and BLK-10 (UAT) cannot proceed.

### Exact scope
- Render service `bakery-ecommerce-backend`
- Staging database name: `bakery_staging` (isolated from production)
- Environment: staging only, never production
- Secret values will NOT be exposed in reports

### Expected impact
- Actual deployed backend identity and SHA confirmed
- Staging database isolation from production verified
- Foundation for BLK-03 (safety controls) and BLK-04 (API verification)

### Risks
- None if staging is properly isolated from production
- Explicit rule: never point staging at production data

### What will NOT be changed
- Production Render service configuration
- Production database
- Production environment variables
- Source code

### Evidence required after completion
- Sanitized Render service identity (no credentials)
- Staging database name confirmation (no credentials)
- Isolation evidence (staging ≠ production)

---

## 3. Approval Request: Staging Safety Controls Verification (BLK-03)

### Decision requested
Staging access approval to verify that `STAGING_SAFE_MODE=true` and `EMAIL_EXTERNAL_DELIVERY_BLOCKED=true` are actually set and enforced at runtime, and that staging database = `bakery_staging`.

### Why necessary
Config names are documented in `.env.example`/`backend/.env.example` but not verified as set at runtime. Without verification, GATE 5 cannot be satisfied.

### Exact scope
- Staging environment variable inspection (names confirmed, values not exposed)
- Runtime confirmation that external email delivery is blocked
- Staging database name confirmation

### Expected impact
- GATE 5 staging safety controls satisfied
- Foundation for BLK-04 (API verification) and BLK-10 (UAT)

### Risks
- None (read-only verification of config values)

### What will NOT be changed
- Staging environment variable values
- Production configuration
- Source code

### Evidence required after completion
- Sanitized confirmation of staging config values (names confirmed, values not exposed)
- Runtime confirmation that external side effects are blocked

---

## 4. Approval Request: Public API Staging Verification (BLK-04)

### Decision requested
Staging deployment approval to deploy PR #4 source (`fix/api-product-data-access` head `02b14f8`) to isolated staging backend, point at `bakery_staging` database, and run HTTP checks confirming public endpoints omit internal product fields.

### Why necessary
Source-level fix (`PUBLIC_PRODUCT_FIELDS` projection) is correct and tested, but deployed Render origin still returns `stock` on public endpoints. Backend deployment identity/SHA unknown. GATE 3/GATE 5 blocker.

### Exact scope
- Deploy PR #4 source to isolated staging backend
- Staging database: `bakery_staging`
- HTTP checks:
  - `GET /api/products` — 200, omits `stock`, `cost`, `reorderLevel`, `leadTimeDays`
  - `GET /api/products/slug/:slug` — 200, omits internal fields
  - `GET /api/products/:id` — 200, omits internal fields
  - `GET /api/products?includeInactive=true` without admin — 401
  - `GET /api/products?includeInactive=true` with admin — 200, full fields
- Confirm 19 active + 2 inactive products preserved
- No migration rerun, no stock values initialized

### Expected impact
- GATE 3 (Security) public API sanitization verified at deployment level
- GATE 5 (Deployment) staging verification advanced

### Risks
- None (staging only, isolated from production; no production changes)

### What will NOT be changed
- Production database or environment
- Production Render service
- Catalogue migration (will NOT be rerun)
- Stock values (will NOT be initialized or invented)

### Evidence required after completion
- HTTP response evidence from staging (sanitized, internal field values not shown)
- Confirmation backend deployment SHA matches PR #4 source

---

## 5. Approval Request: Security Remediation S01–S07 (BLK-05, BLK-06)

### Decision requested
Explicit owner approval for individual security finding remediations:
- S05 (C1-C4): privacy transform, bounded dedupe, structured diagnostics, config docs
- S01–S04, S06, S07: per-finding code/behavior changes

### Why necessary
All seven security findings are confirmed from source inspection. GATE 3 (Security) cannot be satisfied without remediation or formal acceptance.

### Exact scope
- S05: `backend/src/services/emailService.ts`, `backend/src/controllers/authController.ts`, `.env.example`/`backend/.env.example` (docs, names only)
- S01: `backend/src/routes/authRoutes.ts`, `backend/src/controllers/authController.ts` (split admin/customer session introspection)
- S02: `backend/src/controllers/customerAuthController.ts` (remove OTP from non-production response)
- S03: `backend/src/routes/orderRoutes.ts`, `paymentRoutes.ts`, `customCakeRoutes.ts` (add rate limiting)
- S04: `backend/src/controllers/customerAuthController.ts` (normalize anti-enumeration responses)
- S06: `backend/src/controllers/whatsappWebhookController.ts` (correct outbound message status semantics)
- S07: `backend/src/routes/customCakeRoutes.ts` (add rate limiting to public endpoint)

### Expected impact
- GATE 3 (Security) findings resolved or formally accepted
- No weakening of authentication, authorization, rate limiting, or UAT safeguards
- No silent change to admin login response contract

### Risks
- Code changes could introduce regressions; mitigated by security regression tests
- S03 rate limiting may affect legitimate traffic; requires tuning

### What will NOT be changed
- Authentication/authorization core logic (except S01 route split)
- Customer-visible privacy behavior (except S04 message normalization)
- Business logic (except S06 message status semantics)
- Pre-existing dirty work (preserved per BLB-03U design)

### Evidence required after completion
- Per-finding remediation diffs (reviewable, no secrets)
- Security regression test results
- Confirmation no production behavior weakened

---

## 6. Approval Request: S05 Step 4C Implementation (BLK-05 subset)

### Decision requested
Explicit owner approval for S05 Step 4C implementation as designed in `BLB-03U-S05-REMEDIATION-DESIGN.md`.

### Why necessary
S05 design is complete but implementation is not approved. S05-C1 (privacy), C2 (dedupe), C3 (diagnostics), C4 (config docs) all await implementation approval.

### Exact scope
As defined in BLB-03U-S05-REMEDIATION-DESIGN.md Section 8:
- `backend/src/services/emailService.ts`
- `backend/src/controllers/authController.ts`
- `.env.example`/`backend/.env.example` (C4 documentation, names only)
- Tests (new/updated)

### Constraints (must hold)
- Process-local dedupe only (no Redis/DB/new infrastructure)
- No suppression of distinct successful logins
- Claim-before-delivery semantics
- Login unaffected by alert failure
- No sensitive data in diagnostics
- Pre-existing dirty work preserved

---

## 7. Approval Request: PR #5 Merge Decision (BLK-07)

### Decision requested
Owner explicit confirmation to merge PR #5 (`fix/forgot-password-otp-reset-flow`, head `269851a92e7192da69fef63052a49697d00523c9`) or explicit decision to close with rationale.

### Why necessary
PR #5 is open draft, contains forgot-password OTP reset flow fix (BLB-ENG-053 fresh evidence: 46/46 OTP tests, focused Playwright 46/46, TS PASS, build PASS). GATE 2 blocker.

### Exact scope
- PR #5 merge or close decision
- If merged: fresh backend TS + vitest + frontend TS + build re-verification

### Expected impact
- GATE 2 (Backend correctness) fully satisfied
- Forgot-password OTP reset flow integrated

### Risks
- PR #5 `mergeable_state: unstable` per GitHub API; may require rebase or conflict resolution
- No merge will occur without explicit owner confirmation

---

## 8. Approval Request: WhatsApp Legal/Meta/D-19 Approvals (BLK-08)

### Decision requested
Legal/compliance (W01) received; Meta business verification and WABA approval; template submission/approval; D-19 production GO.

### Why necessary
WhatsApp Business integration is blocked until all legal, compliance, and provider approvals obtained. GATE 4 blocker. BLK-11 (BLB-21 implementation) depends on this.

### Exact scope
- W01 legal compliance documentation
- Meta developer/business/WABA configuration
- Template submission and approval with IDs
- D-19 production GO record
- Approved origins/callbacks for Google OAuth (related provider config)

### Expected impact
- GATE 4 (Integrations) WhatsApp path unblocked
- BLK-11 (BLB-21) can proceed after approvals

### Risks
- External parties (legal, client, Meta) — timeline outside engineering control
- No real messages will be sent until all approvals obtained

### What will NOT be changed
- WhatsApp integration remains disabled/fail-closed until approvals
- No provider settings changed without approval

### Evidence required after completion
- Written legal/compliance approval (W01)
- Meta template approval IDs
- D-19 GO record

---

## 9. Approval Request: Provider Sandbox Verification (BLK-09)

### Decision requested
Provider sandbox/test credentials approval for Razorpay, Brevo, Cloudinary, Google OAuth verification in approved sandbox environments. No real operations.

### Why necessary
Provider integrations not verified in approved environments. GATE 4 blocker.

### Exact scope
- Razorpay: test-mode order creation, payment verification, webhook signature
- Brevo: email delivery suppression in staging (confirm no external delivery)
- Cloudinary: upload validation structure (no real customer data)
- Google OAuth: callback handling structure (no real credentials)

### Expected impact
- GATE 4 (Integrations) provider verification advanced
- No real payments, emails, uploads, or OAuth flows with production data

### Risks
- None (sandbox only; no real customer data or operations)

### What will NOT be changed
- Production provider configuration
- Real credentials (never exposed in reports)
- Real customer data

### Evidence required after completion
- Sandbox test evidence (sanitized)
- Confirmation no real operations performed

---

## 10. Approval Request: BLB-21 Implementation Authorization (BLK-11)

### Decision requested
Explicit BLB-21 implementation authorization (scope, safety controls, rollback) for WhatsApp outbox/registry implementation.

### Why necessary
BLB-21 controls outbox worker startup, template eligibility enforcement, whatsappService defense-in-depth. Currently NOT AUTHORIZED. Depends on BLK-08 approvals.

### Exact scope
- Outbox worker lifecycle (start/stop/retry/lease/recovery)
- Central template eligibility enforcement
- whatsappService defense-in-depth
- File list, risk assessment, tests, rollback plan

### Expected impact
- GATE 4 (Integrations) WhatsApp infrastructure advanced
- No unapproved template treated as externally approved

### Risks
- WhatsApp implementation could cause accidental sends; mitigated by fail-closed design and safety controls

### What will NOT be changed
- WhatsApp integration remains disabled/fail-closed until BLK-08 approvals
- No real messages sent
- No provider settings changed

### Evidence required after completion
- Implementation authorization record
- Safety control evidence
- Test results

---

## 11. Approval Request: Dependency Vulnerability Assessment (BLK-12)

### Decision requested
Separate explicit approval for dependency security assessment (`pnpm audit` review) and any resulting dependency/lockfile changes.

### Why necessary
Dependency vulnerabilities not scanned; BLB-ENG-042 C1/C2/C3 remediation held pending separate explicit approval. GATE 3 blocker.

### Exact scope
- `pnpm audit` review (read-only assessment)
- Safe remediation proposals (if vulnerabilities found)
- NO `npm audit fix --force`, NO broad dedup, NO unapproved lockfile changes

### Expected impact
- GATE 3 (Security) dependency vulnerability findings documented
- Safe remediation proposals prepared (if any)

### Risks
- None (read-only assessment unless changes approved)

### What will NOT be changed
- `pnpm-lock.yaml` (preserved unless separately approved)
- Dependency versions (unchanged unless separately approved)

---

## 12. Approval Request: Customer/Admin UAT Scheduling and Acceptance (BLK-10)

### Decision requested
Client/owner BLB-03M decision + AP-01–AP-10 approvals; synthetic accounts/credentials provisioning; approved DB-write/cleanup permissions; UAT execution authorization.

### Why necessary
Customer/admin UAT not executed; CUST-10–14 and ADM-01–ADM-13 blocked; AP-01–AP-10 all PENDING. GATE 8 blocker. No written acceptance recorded.

### Exact scope
- BLB-03M client/owner decision
- AP-01–AP-10 approvals (scope, restrictions, conditions)
- Synthetic test accounts/credentials
- Approved UAT environment: `127.0.0.1:27018/bluebell_whatsapp_uat`, `UAT_SAFE_MODE=true`
- DB-write/cleanup permissions
- Execute only explicitly authorized workflows

### Expected impact
- GATE 8 (Client UAT) satisfied
- Written client acceptance recorded
- Foundation for GATE 10 (Handover)

### Risks
- UAT requires client scheduling and synthetic data provisioning (outside engineering control)
- No real customer data, payments, or communications

### What will NOT be changed
- Production database
- Real customer accounts
- Real communications (email/WhatsApp suppressed in safe mode)

### Evidence required after completion
- UAT test results per workflow
- Defect register updates
- Written client acceptance/sign-off

---

## 13. Approval Authority Summary

| Approval request | Decision requested from | BLK ID | Gate |
|-----------------|------------------------|--------|------|
| Vercel config resolution | Project owner / DevOps | BLK-01 | GATE 5 |
| Render staging access | Project owner / DevOps | BLK-02 | GATE 5 |
| Staging safety controls | Project owner / DevOps | BLK-03 | GATE 5 |
| Public API staging verification | Project owner / Backend / DevOps | BLK-04 | GATE 3/GATE 5 |
| Security remediation S01–S07 | Project owner / Security | BLK-05, BLK-06 | GATE 3 |
| S05 Step 4C implementation | Project owner | BLK-05 | GATE 3 |
| PR #5 merge | Project owner | BLK-07 | GATE 2 |
| WhatsApp legal/Meta/D-19 | Legal / Client / Meta | BLK-08 | GATE 4 |
| Provider sandbox verification | Project owner / Providers | BLK-09 | GATE 4 |
| BLB-21 implementation auth | Project owner | BLK-11 | Multiple |
| Dependency vulnerability assessment | Project owner / Security | BLK-12 | GATE 3 |
| Customer/admin UAT | Client / Owner | BLK-10 | GATE 8 |

**All 12 approval requests require external action.** No implementation can proceed without the corresponding approval.
