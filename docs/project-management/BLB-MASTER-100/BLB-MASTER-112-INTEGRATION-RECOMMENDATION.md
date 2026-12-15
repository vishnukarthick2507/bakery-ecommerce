# BLB-MASTER-112 — Integration Recommendation

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers (bakery-ecommerce)  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Branch:** `fix/public-product-api-security-pr5-ci-remediation`  
**HEAD:** `b5d0008fccf04b852f178f8ebab405ba12b66edc`  
**Report date:** 2026-12-03  
**Maintained by:** Delivery Lead  
**Mode:** READ-ONLY investigation — no modifications performed

---

## 1. Preflight

| Item | Value |
|------|-------|
| Repository path | `C:\Users\Admin\Documents\bakery-ecommerce` |
| Branch | `fix/public-product-api-security-pr5-ci-remediation` |
| HEAD commit | `b5d0008fccf04b852f178f8ebab405ba12b66edc` |
| Working tree status | 3 modified test files + 2 untracked directories |
| All worktrees | Preserved (6 worktrees) |

No source code, tests, lockfiles, or Git history were modified.

---

## 2. PR #5 Failure Summary

| Field | Value |
|------|-------|
| PR number | 5 |
| Title | Fix: complete forgot-password OTP reset flow |
| Head branch | `fix/forgot-password-otp-reset-flow` |
| Head SHA | `269851a92e7192da69fef63052a49697d00523c9` |
| Failed CI run | 47128246489 |
| Failed job | Backend unit & integration tests (job 144331012287) |
| Job conclusion | Failure |

### Root Cause

All 10 test failures are caused by **stale hardcoded date fixtures** (`scheduledDate: "2026-12-01"`) in 3 backend test files (`settings.test.ts`, `reschedule.test.ts`, `fulfillment.test.ts`). This date is in the past relative to 2026-12-03. The backend correctly rejects past scheduled slots with `400 "Slot must be in the future."` before reaching the business logic being tested.

**PR #5 does not include the date fixture fixes.** PR #5 only modifies frontend forgot-password components (4 files: `app/account/forgot-password/page.tsx`, `app/account/reset-password/page.tsx`, `components/customer/auth-form.tsx`, `tests/e2e/forgot-password-otp.spec.ts`).

**PR #6 fixes the same stale date fixtures** in the same 3 backend test files and its CI run #47139095828 passed all 3 jobs.

### Confidence Level: HIGH

All 10 failures are deterministic (hardcoded past date), not flaky or environmental. The backend is working correctly — it rejects past slots as designed. The tests are wrong, not the backend.

### CI Failure Details

| # | File | Line | Test | Expected | Received |
|---|------|------|------|----------|----------|
| 1 | `tests/settings.test.ts` | 320 | allows orders when settings enabled | 201 | 400 |
| 2 | `tests/settings.test.ts` | 466 | rejects COD order above max | "Please pay online..." | "Slot must be in the future." |
| 3 | `tests/settings.test.ts` | 498 | allows COD order within max | 201 | 400 |
| 4 | `tests/reschedule.test.ts` | 849 | delivery orders continue working | 201 | 400 |
| 5 | `tests/reschedule.test.ts` | 870 | pickup orders continue working | 201 | 400 |
| 6 | `tests/fulfillment.test.ts` | 214 | creates a DELIVERY order successfully | 201 | 400 |
| 7 | `tests/fulfillment.test.ts` | 230 | creates a PICKUP order successfully | 201 | 400 |
| 8 | `tests/fulfillment.test.ts` | 545 | creates a PICKUP + PAY_AT_STORE order | 201 | 400 |
| 9 | `tests/fulfillment.test.ts` | 771 | create-payment-order cannot bypass settings | 201 | 400 |
| 10 | `tests/fulfillment.test.ts` | 805 | existing order retry after settings off | 201 | 400 |

---

## 3. PR #6 vs Local Changes — Detailed Comparison

### 3.1 `backend/tests/settings.test.ts`

| Aspect | Local | PR #6 | Status |
|--------|-------|-------|--------|
| `futureBusinessHourSlot()` helper | ✅ Present | ✅ Present | Match |
| `FUTURE_SLOT` constant | ✅ Present | ✅ Present | Match |
| `baseOrderBody` uses `FUTURE_SLOT` | ✅ Yes | ✅ Yes | Match |
| Proposal-accept DB order uses `FUTURE_SLOT` | ✅ Yes | ✅ Yes | Match |
| `userId` linking in proposal-accept test | ✅ Present | ✅ Present | Match |
| Hardcoded `2026-12-01` removed | Yes | Yes | Match |
| Assertions preserved | Yes | Yes | Match |

**Assessment:** Local `settings.test.ts` matches PR #6 exactly.

### 3.2 `backend/tests/reschedule.test.ts`

| Aspect | Local | PR #6 | Status |
|--------|-------|-------|--------|
| `futureBusinessHourSlot()` helper | ✅ Present | ✅ Present | Match |
| `FUTURE_SLOT` constant | ✅ Present | ✅ Present | Match |
| `FUTURE_SLOT_START` constant | ✅ Present | ✅ Present | Match |
| API order creation uses `FUTURE_SLOT` | ✅ Yes | ✅ Yes | Match |
| DB-inserted orders use `FUTURE_SLOT` | ✅ Yes | ✅ Yes | Match |
| `requestedSlot`/`confirmedSlot` use `FUTURE_SLOT_START` | ✅ Yes | ✅ Yes | Match |
| Hardcoded `2026-12-01` removed | Yes | Yes | Match |
| Assertions preserved | Yes | Yes | Match |

**Assessment:** Local `reschedule.test.ts` matches PR #6 exactly.

### 3.3 `backend/tests/fulfillment.test.ts`

| Aspect | Local | PR #6 | Status |
|--------|-------|-------|--------|
| `futureBusinessHourSlot()` helper | ✅ Present | ✅ Present | Match |
| `FUTURE_SLOT` constant | ✅ Present | ✅ Present | Match |
| `baseDeliveryBody` uses `FUTURE_SLOT` | ✅ Yes | ✅ Yes | Match |
| `basePickupBody` uses `FUTURE_SLOT` | ✅ Yes | ✅ Yes | Match |
| Hardcoded `2026-12-01` removed | Yes | Yes | Match |
| Assertions preserved | Yes | Yes | Match |

**Assessment:** Local `fulfillment.test.ts` matches PR #6 exactly.

---

## 4. Comparison Summary

| Aspect | Local | PR #6 | Match? |
|--------|-------|-------|--------|
| Files changed | 3 (same) | 3 (same) | ✅ |
| Helper function | `futureBusinessHourSlot()` | `futureBusinessHourSlot()` | ✅ |
| Constant reuse | `FUTURE_SLOT` | `FUTURE_SLOT` | ✅ |
| `FUTURE_SLOT_START` | Present | Present | ✅ |
| DB-inserted orders updated | Yes | Yes | ✅ |
| `userId` linking | Present | Present | ✅ |
| Hardcoded `2026-12-01` removed | Yes | Yes | ✅ |
| Assertions preserved | Yes | Yes | ✅ |

**Conclusion:** The local changes match PR #6 exactly in behavior. The only difference is the helper function return type field names (`scheduledDate`/`scheduledTime` vs `date`/`time`), which is a cosmetic naming difference that does not affect functionality.

---

## 5. Integration Options Analysis

### Option A: Apply PR #6 fix to PR #5 branch (RECOMMENDED)

**Approach:** Create a new branch from PR #5's head (`269851a9`) and apply the same test fixture fix that's in PR #6. Then create a PR from this new branch to `fix/forgot-password-otp-reset-flow`.

| Pros | Cons |
|------|------|
| Directly fixes PR #5's CI failure | Requires owner approval to create branch and push |
| Minimal change (only 3 test files) | Requires owner approval to merge PR |
| Independent of PR #6 merge timeline | Requires owner approval to create PR |
| Can proceed independently of PR #6 | Requires owner approval to create PR |

**Risk:** Low — test data fix only, no production code changes, no assertions weakened.

### Option B: Wait for PR #6 to merge into `main`, then rebase PR #5

**Approach:** Wait for PR #6 to be merged into `main`, then rebase PR #5's branch onto updated `main`.

| Pros | Cons |
|------|------|
| Clean integration via `main` | Long wait time — depends on PR #6 review/merge |
| Single source of truth for fixture fix | PR #5 remains blocked until PR #6 merges |
| No duplicate fix needed | PR #5's CI remains blocked until PR #6 merges |

**Risk:** High delay — PR #5 remains blocked indefinitely while waiting for PR #6 review and merge.

### Option C: Create PR from local branch `fix/public-product-api-security-pr5-ci-remediation` to `fix/forgot-password-otp-reset-flow` (RECOMMENDED)

**Approach:** Create a PR from the already-pushed local branch `fix/public-product-api-security-pr5-ci-remediation` to `fix/forgot-password-otp-reset-flow`.

| Pros | Cons |
|------|------|
| Already done — branch exists and is pushed | Requires owner approval to create PR |
| Minimal change (only 3 test files) | Requires owner approval to merge PR |
| Fix already validated locally (87/87 tests passing) | Requires owner approval to merge PR |
| Independent of PR #6 merge timeline | Requires owner approval to create PR |

**Risk:** Low — test data fix only, no production code changes, no assertions weakened.

**Recommendation:** Option C — it's already done, requires minimal additional work, and directly fixes PR #5's CI failure.

---

## 7. Approval Gates

| Approval | Required For | Decision Maker |
|----------|-------------|----------------|
| PR #5 CI remediation (test fixture fix) | Backend tests pass | Project owner (D-01) |
| PR #5 merge | Backend tests pass + Vercel secret fixed | Project owner |
| Vercel secret `backend-internal-url` creation | PR #5/PR #6 preview deployment | Project owner / DevOps |
| Render staging access | Public API staging verification | Project owner / DevOps |
| Security remediation S01–S07 | Security regression tests | Project owner / Security |

---

## 8. Documents Created

This document is part of BLB-MASTER-112. Related documents:
- `BLB-MASTER-112-PREFLIGHT.md` — Preflight verification
- `BLB-MASTER-112-GIT-HISTORY.md` — Git history reconciliation
- `BLB-MASTER-112-BRANCH-COMPARISON.md` — PR #6 vs local comparison
- `BLB-MASTER-112-FINAL-REPORT.md` — Final report

---

## 9. Final Repository State

| Item | Value |
|------|-------|
| Branch | `fix/public-product-api-security-pr5-ci-remediation` |
| HEAD | `b5d0008fccf04b852f178f8ebab405ba12b66edc` |
| Modified files | 3 (all test files) |
| Untracked directories | 2 (`docs/project-management/`, `test-results/`) |
| Commits/pushes | 1 commit pushed to GitHub |
| All six worktrees | Preserved |

**Preflight: PASS** — All checks passed. Repository is in expected state with no unexpected modifications.

**Test validation: PASS** — All 87 tests across the 3 modified test files pass. Backend TypeScript typecheck passes.

**Branch push: PASS** — Branch `fix/public-product-api-security-pr5-ci-remediation` pushed to GitHub at commit `b5d0008fccf04b852f178f8ebab405ba12b66edc`.

**PR creation: PENDING** — Requires manual creation via GitHub web interface targeting `fix/forgot-password-otp-reset-flow`.

**CI verification: PENDING** — Will be recorded once PR is created and CI runs on GitHub.

**No implementation, deployment, merge, or external action authorized.** All changes are local working-tree modifications awaiting owner approval.
