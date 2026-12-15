# BLB-MASTER-106 — PR #5 Independent Verification

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers (bakery-ecommerce)  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Branch:** `fix/public-product-api-security`  
**HEAD:** `3a94d876eebae3147510558d3b8ded32f32c4075`  
**Report date:** 2026-12-03  
**Maintained by:** QA Engineer / Delivery Lead  
**Source:** GitHub REST API (read-only) — live PR metadata, CI runs, check-run annotations

---

## 1. Preflight

| Item | Value |
|------|-------|
| Repository path | `C:\Users\Admin\Documents\bakery-ecommerce` |
| Branch | `fix/public-product-api-security` |
| HEAD commit | `3a94d876eebae3147510558d3b8ded32f32c4075` |
| Working tree status | 3 modified test files + untracked docs/ + test-results/ |
| All worktrees | Preserved (6 worktrees) |

No source code, tests, lockfiles, or Git history were modified.

---

## 2. PR #5 Metadata (from GitHub API)

| Field | Value |
|-------|-------|
| Number | 5 |
| Title | Fix: complete forgot-password OTP reset flow |
| URL | https://github.com/vishnukarthick2507/bakery-ecommerce/pull/5 |
| State | open |
| Draft | true |
| Merged | false |
| Mergeable | true (mergeable_state: **unstable**) |
| Head branch | `fix/forgot-password-otp-reset-flow` |
| Head SHA | `269851a92e7192da69fef63052a49697d00523c9` |
| Base branch | `main` @ `06b8475ba2be467c7fb5622f64b91fe2952d392f` |
| Created | 2026-12-03T14:34:32Z |
| Updated | 2026-12-03T14:34:38Z |
| Commits | 1 |
| Changed files | 4 |
| Comments | 1 |
| Review comments | 0 |
| Requested reviewers | none |
| Assignees | none |
| Labels | none |
| Milestone | none |

### Changed files (from GitHub API)

| File | Status | Additions | Deletions | Changes |
|------|--------|-----------|-----------|---------|
| `app/account/forgot-password/page.tsx` | modified | 1 | 2 | 3 |
| `app/account/reset-password/page.tsx` | modified | 13 | 8 | 21 |
| `components/customer/auth-form.tsx` | modified | 108 | 38 | 146 |
| `tests/e2e/forgot-password-otp.spec.ts` | added | 392 | 0 | 392 |

**Note:** PR #5 changes only frontend files (forgot-password pages, auth-form component, E2E spec). It does **not** modify any backend test files or backend source.

---

## 3. PR #5 CI Evidence (Run #47128246489, run 61)

| Field | Value |
|-------|-------|
| Run ID | 47128246489 |
| Run number | 61 |
| Workflow | CI — S.V. Sweets & Bakers |
| Path | `.github/workflows/ci.yml` |
| Event | pull_request |
| Status | completed |
| Conclusion | **failure** |
| Run started | 2026-12-03T14:34:37Z |
| Run completed | 2026-12-03T14:39:13Z |
| Actor | vishnukarthick2507 |

### Job-level results (3 jobs)

| Job | Conclusion | Started | Completed | Duration |
|-----|-----------|---------|-----------|----------|
| TypeScript typecheck | success | 14:34:41 | 14:35:22 | ~41s |
| Backend unit & integration tests | **failure** | 14:35:23 | 14:39:12 | ~3m49s |
| Playwright end-to-end tests | success | 14:35:23 | 14:37:00 | ~1m14s |

**Frontend production build: NOT RUN** — PR #5 branches from `main` (`06b8475`) which does not include the `frontend-production-build` CI job added in PR #4.

---

## 4. Failed Job Details (Job 144331012287)

| Field | Value |
|-------|-------|
| Job ID | 144331012287 |
| Name | Backend unit & integration tests |
| Conclusion | **failure** |
| Started | 2026-12-03T14:35:25Z |
| Completed | 2026-12-03T14:39:12Z |
| Duration | ~3 minutes 47 seconds |
| Failed step | Run backend tests (step 6) |

### Check-run annotations (11 total)

| # | File | Line | Annotation level | Title | Message |
|---|------|------|------------------|-------|---------|
| 1 | `.github` | 2 | warning | (none) | Node.js 20 is deprecated. The following actions target Node.js 20 but are being forced to run on Node.js 24: actions/checkout@v4, actions/setup-node@v4, pnpm/action-setup@v4. |
| 2 | `tests/settings.test.ts` | 320 | failure | Settings API > Order creation enforcement (settings) > allows orders when settings are enabled | expected 400 to be 201 — Received 400 |
| 3 | `tests/settings.test.ts` | 466 | failure | Settings API > COD maximum enforcement > rejects COD order above the configured maximum | expected "Please pay online to place this order." to be "Slot must be in the future." |
| 4 | `tests/settings.test.ts` | 498 | failure | Settings API > COD maximum enforcement > allows COD order within the configured maximum | expected 400 to be 201 — Received 400 |
| 5 | `tests/reschedule.test.ts` | 849 | failure | Reschedule Proposal > Existing order compatibility > delivery orders continue working | expected 400 to be 201 — Received 400 |
| 6 | `tests/reschedule.test.ts` | 870 | failure | Reschedule Proposal > Existing order compatibility > pickup orders continue working | expected 400 to be 201 — Received 400 |
| 7 | `tests/fulfillment.test.ts` | 214 | failure | Fulfillment & PAY_AT_STORE > Fulfillment orders > creates a DELIVERY order successfully | expected 400 to be 201 — Received 400 |
| 8 | `tests/fulfillment.test.ts` | 230 | failure | Fulfillment & PAY_AT_STORE > Fulfillment orders > creates a PICKUP order successfully without delivery address | expected 400 to be 201 — Received 400 |
| 9 | `tests/fulfillment.test.ts` | 545 | failure | Fulfillment & PAY_AT_STORE > PAY_AT_STORE > creates a PICKUP + PAY_AT_STORE order successfully | expected 400 to be 201 — Received 400 |
| 10 | `tests/fulfillment.test.ts` | 771 | failure | Fulfillment & PAY_AT_STORE > Settings + Razorpay interaction > create-payment-order cannot bypass settings for a new order | expected 400 to be 201 — Received 400 |
| 11 | `tests/fulfillment.test.ts` | 805 | failure | Fulfillment & PAY_AT_STORE > Settings + Razorpay interaction > existing legitimate order retry remains functional after settings off | expected 400 to be 201 — Received 400 |

---

## 5. Root Cause Analysis

### Primary root cause: Stale date fixtures (HIGH confidence)

All 10 test failures share the same root cause: tests create orders with `scheduledDate: "2026-12-01"`, which is a **past date** relative to the current date (2026-12-03). The backend correctly rejects past scheduled slots with HTTP 400 and message `"Slot must be in the future."` **before** reaching the business logic being tested (COD settings enforcement, fulfillment logic, settings toggles).

**Evidence from annotations:**

- `settings.test.ts:466`: Expected `"Please pay online to place this order."`, received `"Slot must be in the future."` — This is the smoking gun: the backend rejects the order for a past slot **before** reaching COD validation logic.
- `settings.test.ts:320` and `498`: Expected `201`, received `400` — Order creation blocked by past-date validation.
- `reschedule.test.ts:849` and `870`: Expected `201`, received `400` — Same past-date rejection.
- `fulfillment.test.ts:214`, `230`, `545`, `771`, `805`: Expected `201`, received `400` — Same past-date rejection.

### What did NOT cause the failure

| Potential cause | Assessment | Evidence |
|-----------------|-----------|----------|
| OTP/reset-password frontend changes | NOT the cause | Failing tests are in `settings.test.ts`, `reschedule.test.ts`, `fulfillment.test.ts` — none import or use forgot-password components |
| Backend authentication logic | NOT the cause | Auth middleware tests pass; failures are specifically order creation with past dates |
| Shared test setup instability | NOT the cause | All 10 failures are deterministic (hardcoded past date), not flaky |
| Database behavior | NOT the cause | Backend correctly rejects past slots as designed |

### Why PR #5 has this problem

PR #5 (head `269851a9`) only modifies frontend files for the forgot-password flow. It does **not** modify any backend test files. The PR #5 branch was created from `main` (`06b8475`), which still contains the hardcoded `scheduledDate: "2026-12-01"` in test files. Since that date is now in the past, all order-creation tests fail.

PR #6 (head `98b66d19`) fixes the exact same stale date fixtures in the same 3 files, and its CI run (#47139095828) passed all 3 jobs.

---

## 6. Documents Created

This document is part of BLB-MASTER-106. Related documents:
- `BLB-MASTER-106-PR6-INDEPENDENT-VERIFICATION.md` — PR #6 verification
- `BLB-MASTER-106-LOCAL-CHANGES-PRESERVATION.md` — Local vs PR #6 comparison
- `BLB-MASTER-106-VERCEL-VARIABLE-DEPENDENCY-REVIEW.md` — Vercel configuration analysis
- `BLB-MASTER-106-PR4-SECURITY-EVIDENCE.md` — PR #4 source vs deployed evidence
- `BLB-MASTER-106-CORRECTED-DEPENDENCY-MAP.md` — Corrected dependency map
- `BLB-MASTER-106-OWNER-DECISION-REGISTER.md` — Owner decision table
- `BLB-MASTER-106-FINAL-REPORT.md` — Final report
