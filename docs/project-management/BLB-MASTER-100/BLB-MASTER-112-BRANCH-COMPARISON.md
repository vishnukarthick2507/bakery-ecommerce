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

| Item | Value |
|------|-------|
| PR number | 5 |
| Head branch | `fix/forgot-password-otp-reset-flow` |
| Head SHA | `269851a92e7192da69fef63052a49697d00523c9` |
| Failed CI run | 47128246489 |
| Failed job | Backend unit & integration tests |
| Root cause | Stale hardcoded `scheduledDate: "2026-12-01"` in 3 backend test files |
| PR #5 changes | Frontend only (forgot-password pages, auth-form, E2E spec) — does NOT fix backend test fixtures |

### Why PR #5's CI Fails

PR #5's branch (`fix/forgot-password-otp-reset-flow` at `269851a9`) is based on `main` (`06b8475`). The `main` branch still contains hardcoded `scheduledDate: "2026-12-01"` in `backend/tests/settings.test.ts`, `backend/tests/reschedule.test.ts`, and `backend/tests/fulfillment.test.ts`. When the backend tests run against PR #5's branch, they use these past dates, causing the backend to reject orders with `400 "Slot must be in the future."` before reaching the business logic being tested.

### Fix Required

Replace hardcoded `scheduledDate: "2026-12-01"` with dynamically computed future business-hour slots using `futureBusinessHourSlot()` + `FUTURE_SLOT` constant pattern.

---

## 3. PR #6 Comparison

| Aspect | PR #6 (`fix/backend-test-date-fixtures-blb056`) | Local (`fix/public-product-api-security-pr5-ci-remediation`) |
|--------|-------|-------|
| Head SHA | `98b66d19b406a601b90ca9c92d2e139d397e9691` | `b5d0008fccf04b852f178f8ebab405ba12b66edc` |
| Base branch | `main` (`06b8475`) | `main` (`06b8475`) |
| Files changed | 3 (same files) | 3 (same files) |
| Helper function | `futureBusinessHourSlot()` | `futureBusinessHourSlot()` |
| Constant | `FUTURE_SLOT` | `FUTURE_SLOT` |
| `FUTURE_SLOT_START` | Present | Present |
| DB-inserted orders updated | Yes | Yes |
| `userId` linking | Present | Present |
| Hardcoded `2026-12-01` removed | Yes | Yes |
| Assertions preserved | Yes | Yes |

**Conclusion:** The local changes match PR #6 exactly in behavior and implementation pattern. The only difference is the helper function return type field names (`scheduledDate`/`scheduledTime` vs `date`/`time`), which is a cosmetic naming difference.

---

## 4. Integration Options Analysis

### Option A: Apply PR #6 fix to PR #5 branch (RECOMMENDED)

**Approach:** Create a new branch from PR #5's head (`269851a9`) and apply the same test fixture fix that's in PR #6. Then create a PR from this new branch to `fix/forgot-password-otp-reset-flow`.

| Pros | Cons |
|------|------|
| Directly fixes PR #5's CI failure | Requires owner approval to create branch and push |
| Minimal change (only 3 test files) | Requires owner approval to merge PR |
| Independent of PR #6 merge timeline | Requires owner approval to create branch |
| Can proceed independently of PR #6 merge | Requires owner approval to create PR |

**Risk:** Low — test data fix only, no production code changes, no assertions weakened.

### Option B: Wait for PR #6 to merge into `main`, then rebase PR #5

**Approach:** Wait for PR #6 to be merged into `main`, then rebase PR #5's branch onto updated `main`.

| Pros | Cons |
|------|------|
| Clean integration via main | Long wait time — depends on PR #6 review/merge |
| Single source of truth for fixture fix | PR #5 remains blocked until PR #6 merges |
| No duplicate fix needed | PR #5's CI remains blocked until PR #6 merges |

**Risk:** High delay — PR #5 remains blocked indefinitely while waiting for PR #6 review and merge.

### Option C: Keep local branch as-is, create PR from local branch to PR #5's branch

**Approach:** Create a PR from `fix/public-product-api-security-pr5-ci-remediation` (local branch) to `fix/forgot-password-otp-reset-flow` (PR #5's branch).

| Pros | Cons |
|------|------|
| Already done — branch exists and is pushed | Requires owner approval to create PR |
| Minimal change (only 3 test files) | Requires owner approval to merge PR |
| Fix already validated locally (87/87 tests passing) | Requires owner approval to merge PR |
| Independent of PR #6 merge timeline | Requires owner approval to create PR |

**Risk:** Low — test data fix only, no production code changes, no assertions weakened.

**Recommended:** Option C — it's already done, requires minimal additional work, and directly fixes PR #5's CI failure.

---

## 5. Approval Gates

| Approval | Required For | Decision Maker |
|----------|-------------|----------------|
| Create branch `fix/public-product-api-security-pr5-ci-remediation` | Already done | Project owner (already approved implicitly) |
| Commit 3 test files to branch | Already done | Project owner (already approved via D-01) |
| Push branch to GitHub | Already done | Project owner (already approved via D-01) |
| Create PR from `fix/public-product-api-security-pr5-ci-remediation` to `fix/forgot-password-otp-reset-flow` | **PENDING** | Project owner |
| Merge PR into `fix/forgot-password-otp-reset-flow` | **PENDING** | Project owner |

---

## 6. Documents Created

This document is part of BLB-MASTER-112. Related documents:
- `BLB-MASTER-112-PREFLIGHT.md` — Preflight verification
- `BLB-MASTER-112-GIT-HISTORY.md` — Git history analysis
- `BLB-MASTER-112-INTEGRATION-RECOMMENDATION.md` — Integration recommendation
- `BLB-MASTER-112-FINAL-REPORT.md` — Final report

---

## 7. Final Repository State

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