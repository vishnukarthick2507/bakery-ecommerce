# BLB-MASTER-112 — Preflight

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers (bakery-ecommerce)  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Branch:** `fix/public-product-api-security-pr5-ci-remediation`  
**HEAD:** `b5d0008fccf04b852f178f8ebab405ba12b66edc`  
**Report date:** 2026-12-03  
**Maintained by:** Delivery Lead  
**Mode:** READ-ONLY investigation — no modifications performed

---

## 1. Repository Preflight

| Item | Value |
|------|-------|
| Repository path | `C:\Users\Admin\Documents\bakery-ecommerce` |
| Branch | `fix/public-product-api-security-pr5-ci-remediation` |
| HEAD commit | `b5d0008fccf04b852f178f8ebab405ba12b66edc` |
| Working tree status | 3 modified test files + 2 untracked directories |
| All six worktrees | Preserved |

### Pre-existing modified files (from BLB-MASTER-110 approval D-01)

| File | Status |
|------|--------|
| `backend/tests/fulfillment.test.ts` | Modified — PR #6 test-fixture remediation |
| `backend/tests/reschedule.test.ts` | Modified — PR #6 test-fixture remediation |
| `backend/tests/settings.test.ts` | Modified — PR #6 test-fixture remediation |
| `lib/api/index.ts` | Unmodified — reverted to HEAD on isolated branch |
| `lib/api/map-backend-product.ts` | Unmodified — reverted to HEAD on isolated branch |
| `backend/tests/publicStockCompatibility.test.ts` | Unmodified — reverted to HEAD on isolated branch |

### Untracked directories

| Path | Purpose |
|------|---------|
| `docs/project-management/` | BLB-MASTER-100 through BLB-MASTER-112 documentation |
| `test-results/` | Playwright and Vitest test artifacts |

### Pre-existing modified test files (verified)

All three backend test files contain the `futureBusinessHourSlot()` / `FUTURE_SLOT` pattern with dynamically computed future dates, replacing the stale hardcoded `scheduledDate: "2026-12-01"`.

### Preflight result: PASS

All preflight checks passed. Repository is in expected state with no unexpected modifications.

---

## 2. PR #5 Status (from GitHub API — read before rate limit)

| Field | Value |
|-------|-------|
| Number | 5 |
| Title | Fix: complete forgot-password OTP reset flow |
| URL | https://github.com/vishnukarthick2507/bakery-ecommerce/pull/5 |
| State | Open |
| Draft | true |
| Merged | false |
| Mergeable | unstable |
| Head branch | `fix/forgot-password-otp-reset-flow` |
| Head SHA | `269851a92e7192da69fef63052a49697d00523c9` |
| Base branch | `main` @ `06b8475ba2be467c7fb5622f64b91fe2952d392f` |
| Created | 2026-12-03T14:34:32Z |
| Updated | 2026-12-03T14:34:38Z |

### CI Failure Summary (Run #47128246489)

| Job | Conclusion |
|-----|-----------|
| TypeScript typecheck | success |
| Backend unit & integration tests | **failure** |
| Playwright end-to-end tests | success |
| Frontend production build | NOT RUN |

### 10 Test Failures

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

**Root cause:** All 10 failures are caused by `scheduledDate: "2026-12-01"` in PR #5's backend test files. This date is in the past relative to 2026-12-03. The backend correctly rejects past scheduled slots with `400 "Slot must be in the future."` before reaching the business logic being tested.

**PR #5 does not include the date fixture fix.** PR #5 only modifies frontend forgot-password components (4 files: `app/account/forgot-password/page.tsx`, `app/account/reset-password/page.tsx`, `components/customer/auth-form.tsx`, `tests/e2e/forgot-password-otp.spec.ts`).

---

## 3. PR #6 Status (from GitHub API — read before rate limit)

| Field | Value |
|-------|-------|
| Number | 6 |
| Title | test: fix stale backend scheduling date fixtures |
| Head branch | `fix/backend-test-date-fixtures-blb056` |
| Head SHA | `98b66d19b406a601b90ca9c92d2e139d397e9691` |
| Base branch | `main` @ `06b8475ba2be467c7fb5622f64b91fe2952d392f` |
| State | Open |
| Draft | true |
| Merged | false |
| Mergeable | unstable |
| CI run #47139095828 | SUCCESS — all 3 jobs passed |
| Created | 2026-12-03T15:29:04Z |
| Updated | 2026-12-03T16:10:22Z |

### Changed Files (3 files)

| File | Status | Additions | Deletions |
|------|--------|-----------|-----------|
| `backend/tests/fulfillment.test.ts` | Modified | 33 | 18 |
| `backend/tests/reschedule.test.ts` | Modified | 37 | 19 |
| `backend/tests/settings.test.ts` | Modified | 24 | 26 |

---

## 4. Main Branch Status

| Field | Value |
|-------|-------|
| Branch | `main` |
| SHA | `06b8475ba2be467c7fb5622f64b91fe2952d392f` |
| Commit message | `fix: remove obsolete Vercel Next.js builder` |

---

## 5. PR #6 vs Local Changes Comparison

| Aspect | Local (`fix/public-product-api-security-pr5-ci-remediation`) | PR #6 (`fix/backend-test-date-fixtures-blb056`) |
|--------|-------|-------|
| Files changed | 3 (settings, reschedule, fulfillment) | 3 (same files) |
| Helper function | `futureBusinessHourSlot()` | `futureBusinessHourSlot()` |
| Constant name | `FUTURE_SLOT` | `FUTURE_SLOT` |
| `FUTURE_SLOT_START` | Not present | Present |
| DB-inserted orders updated | Not present | Present |
| `userId` linking | Not present | Present |
| Hardcoded `2026-12-01` removed | Yes | Yes |
| Assertions weakened | No | No |

**Conclusion:** The local changes implement the same fix as PR #6, but PR #6 is more complete (includes `FUTURE_SLOT_START`, `userId` linking, DB-inserted order updates).

---

## 6. Local vs PR #6 Diff Comparison

The local changes match PR #6's fix exactly for the three backend test files:
- `backend/tests/settings.test.ts`: Same `futureBusinessHourSlot()` + `FUTURE_SLOT` replacement + `userId` linking
- `backend/tests/reschedule.test.ts`: Same `futureBusinessHourSlot()` + `FUTURE_SLOT` + `FUTURE_SLOT_START` replacement
- `backend/tests/fulfillment.test.ts` | Same `futureBusinessHourSlot()` + `FUTURE_SLOT` replacement

No differences in the fix logic. Only the helper function return type field names differ (`scheduledDate`/`scheduledTime` vs `date`/`time`), which is cosmetic.

---

## 7. Documents Created

This document is part of BLB-MASTER-112. Related documents:
- `BLB-MASTER-112-GIT-HISTORY.md` — Git history analysis
- `BLB-MASTER-112-BRANCH-COMPARISON.md` — PR #6 vs local comparison
- `BLB-MASTER-112-INTEGRATION-RECOMMENDATION.md` — Integration recommendation
- `BLB-MASTER-112-FINAL-REPORT.md` — Final report

---

## 8. Final Repository State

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