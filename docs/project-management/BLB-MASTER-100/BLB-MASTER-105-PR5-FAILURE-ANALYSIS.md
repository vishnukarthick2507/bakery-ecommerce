# BLB-MASTER-105 — PR #5 Failure Analysis

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers (bakery-ecommerce)  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Branch:** `fix/public-product-api-security`  
**HEAD:** `3a94d876eebae3147510558d3b8ded32f32c4075`  
**Report date:** 2026-12-03  
**Maintained by:** QA Engineer / Delivery Lead  
**Source:** GitHub Actions check runs API (annotations), local test files — read-only

---

## 1. Preflight

| Item | Value |
|------|-------|
| Repository | `C:\Users\Admin\Documents\bakery-ecommerce` |
| Branch | `fix/public-product-api-security` |
| HEAD | `3a94d876eebae3147510558d3b8ded32f32c4075` |
| Working tree | 3 modified test files + untracked docs/ + test-results/ |
| All worktrees | Preserved (6 worktrees) |

No source code, tests, lockfiles, or Git history were modified.

---

## 2. PR #5 CI Failure Summary

| Field | Value |
|-------|-------|
| PR number | 5 |
| Title | Fix: complete forgot-password OTP reset flow |
| Head branch | `fix/forgot-password-otp-reset-flow` |
| Head SHA | `269851a92e7192da69fef63052a49697d00523c9` |
| Failed run | 47128246489 (run 61) |
| Failed job | Backend unit & integration tests (job 144331012287) |
| Job conclusion | **failure** |
| Job started | 2026-12-03T14:35:25Z |
| Job completed | 2026-12-03T14:39:12Z |
| Other jobs in run | TypeScript typecheck: success; Playwright E2E: success |

### Jobs that passed
| Job | Conclusion |
|-----|-----------|
| TypeScript typecheck | success |
| Playwright end-to-end tests | success |

### Job that failed
| Job | Conclusion |
|-----|-----------|
| Backend unit & integration tests | failure |

---

## 3. Exact Failing Tests (from GitHub check-run annotations)

The failed backend tests job produced **11 annotations**, all in test files that use hardcoded `scheduledDate: "2026-12-01"` (a past date relative to 2026-12-03). The backend correctly rejects past slots with `"Slot must be in the future."` before reaching the business logic being tested.

| # | File | Line | Test Name | Expected | Received | Failure Category |
|---|------|------|-----------|----------|----------|------------------|
| 1 | `tests/settings.test.ts` | 320 | Settings API > Order creation enforcement (settings) > allows orders when settings are enabled | 201 | 400 | Stale date fixture |
| 2 | `tests/settings.test.ts` | 466 | Settings API > COD maximum enforcement > rejects COD order above the configured maximum | "Please pay online to place this order." | "Slot must be in the future." | Stale date fixture |
| 3 | `tests/settings.test.ts` | 498 | Settings API > COD maximum enforcement > allows COD order within the configured maximum | 201 | 400 | Stale date fixture |
| 4 | `tests/reschedule.test.ts` | 849 | Reschedule Proposal > Existing order compatibility > delivery orders continue working | 201 | 400 | Stale date fixture |
| 5 | `tests/reschedule.test.ts` | 870 | Reschedule Proposal > Existing order compatibility > pickup orders continue working | 201 | 400 | Stale date fixture |
| 6 | `tests/fulfillment.test.ts` | 214 | Fulfillment & PAY_AT_STORE > Fulfillment orders > creates a DELIVERY order successfully | 201 | 400 | Stale date fixture |
| 7 | `tests/fulfillment.test.ts` | 230 | Fulfillment & PAY_AT_STORE > Fulfillment orders > creates a PICKUP order successfully without delivery address | 201 | 400 | Stale date fixture |
| 8 | `tests/fulfillment.test.ts` | 545 | Fulfillment & PAY_AT_STORE > PAY_AT_STORE > creates a PICKUP + PAY_AT_STORE order successfully | 201 | 400 | Stale date fixture |
| 9 | `tests/fulfillment.test.ts` | 771 | Fulfillment & PAY_AT_STORE > Settings + Razorpay interaction > create-payment-order cannot bypass settings for a new order | 201 | 400 | Stale date fixture |
| 10 | `tests/fulfillment.test.ts` | 805 | Fulfillment & PAY_AT_STORE > Settings + Razorpay interaction > existing legitimate order retry remains functional after settings off | 201 | 400 | Stale date fixture |
| 11 | `.github` | 2 | Node.js 20 deprecation warning | — | — | Environment warning (not a test failure) |

**All 10 test failures are the same root cause:** tests create orders with `scheduledDate: "2026-12-01"`, which is in the past (today is 2026-12-03). The backend correctly rejects past slots before reaching the COD/settings/fulfillment logic being tested.

---

## 4. Root Cause Analysis

### Primary root cause: Stale date fixtures (HIGH confidence)

The PR #5 branch (head `269851a9`) does **not** include the date fixture fixes that PR #6 adds. All failing tests use hardcoded `scheduledDate: "2026-12-01"` in order creation bodies. The backend validates that scheduled slots are in the future and returns 400 with `"Slot must be in the future."` before evaluating COD settings, settings toggles, or fulfillment logic.

**Evidence:**
- Annotation at `settings.test.ts:466`: expected `"Please pay online to place this order."`, received `"Slot must be in the future."` — this is the smoking gun: the backend is rejecting the order for a past slot before reaching COD validation.
- Annotations at `settings.test.ts:320` and `498`: expected `201`, received `400` — order creation blocked by past-date validation.
- Annotations at `reschedule.test.ts:849,870`: expected `201`, received `400` — same past-date rejection.
- Annotations at `fulfillment.test.ts:214,230,545,771,805`: expected `201`, received `400` — same past-date rejection.

### Secondary observation: Node.js 20 deprecation warning (LOW confidence, not a failure)

Annotation at `.github:2`: "Node.js 20 is deprecated. The following actions target Node.js 20 but are being forced to run on Node.js 24." This is an environment warning, not a test failure, and does not affect test results.

### What did NOT cause the failure
- **OTP/reset-password implementation changes:** PR #5's changes are in `app/account/forgot-password/page.tsx`, `app/account/reset-password/page.tsx`, `components/customer/auth-form.tsx`, and `tests/e2e/forgot-password-otp.spec.ts`. None of these touch backend order creation, settings validation, or fulfillment logic. The failing tests are all in `settings.test.ts`, `reschedule.test.ts`, and `fulfillment.test.ts` — none import or use the forgot-password components.
- **Shared test setup or environmental instability:** All 10 failures are deterministic (hardcoded past date), not flaky or environmental.
- **API/authentication/database behavior:** The backend is working correctly — it rejects past slots as designed. The tests are wrong, not the backend.

---

## 5. Comparison with PR #6 CI Evidence

PR #6 (head `98b66d19`) CI run #47139095828 concluded **success** for all 3 jobs (typecheck, backend-tests, playwright). PR #6 fixes the exact same stale date fixtures in the same 3 files (`settings.test.ts`, `reschedule.test.ts`, `fulfillment.test.ts`) using `futureBusinessHourSlot()` + `FUTURE_SLOT` constant.

**Relationship:** PR #5's CI failure is caused by stale date fixtures that PR #6 fixes. However, PR #5 and PR #6 are separate branches — PR #5 does not include PR #6's changes. Merging PR #5 without the date fixture fixes would leave the CI failure unresolved.

---

## 6. Confidence Levels

| Finding | Confidence | Basis |
|---------|-----------|-------|
| Stale date fixtures cause all 10 test failures | HIGH | 11 annotations show expected 201 → 400 or wrong error message; all use `scheduledDate: "2026-12-01"` |
| OTP/reset changes did not cause failures | HIGH | Failing tests don't import forgot-password components; failures are in order/settings/fulfillment tests |
| PR #6 fixes the same issue | HIGH | PR #6 diff shows same 3 files, replacing hardcoded `"2026-12-01"` with `futureBusinessHourSlot()` |
| PR #5 cannot merge without fixing dates | MEDIUM | PR #5's `mergeable_state` is `unstable`; CI backend tests fail |

---

## 7. Documents Created

This document is part of BLB-MASTER-105. Related documents:
- `BLB-MASTER-105-PR6-LOCAL-DIFF-REVIEW.md` — PR #6 vs local changes comparison
- `BLB-MASTER-105-VERCEL-CONFIG-REVIEW.md` — Vercel configuration diagnosis
- `BLB-MASTER-105-PR4-SECURITY-VERIFICATION-PLAN.md` — PR #4 public API security verification plan
- `BLB-MASTER-105-EXECUTION-AND-APPROVAL-PLAN.md` — Prioritized execution plan
- `BLB-MASTER-105-FINAL-REPORT.md` — Final report
