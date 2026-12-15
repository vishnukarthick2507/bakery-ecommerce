# BLB-MASTER-111 — Test Results

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers (bakery-ecommerce)  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Branch:** `fix/public-product-api-security-pr5-ci-remediation`  
**HEAD:** `b5d0008fccf04b852f178f8ebab405ba12b66edc`  
**Report date:** 2026-12-03  
**Maintained by:** QA Engineer  
**Mode:** READ-ONLY verification — no modifications performed after branch creation

---

## 1. Preflight

| Item | Value |
|------|-------|
| Repository path | `C:\Users\Admin\Documents\bakery-ecommerce` |
| Branch | `fix/public-product-api-security-pr5-ci-remediation` |
| HEAD commit | `b5d0008fccf04b852f178f8ebab405ba12b66edc` |
| Working tree status | 3 modified test files + 2 untracked directories |
| All worktrees | Preserved (6 worktrees) |

No source code, tests, lockfiles, or Git history were modified after the isolated branch was created.

---

## 2. Test Execution

### Command

```
cd backend && npx vitest run tests/fulfillment.test.ts tests/reschedule.test.ts tests/settings.test.ts
```

### Working Directory

`C:\Users\Admin\Documents\bakery-ecommerce/backend`

### Results

| Metric | Value |
|--------|-------|
| Test files executed | 3 |
| Test files passed | 3 |
| Total tests | 87 |
| Tests passed | 87 |
| Tests failed | 0 |
| Tests skipped | 0 |
| Exit code | 0 |

### Per-File Results

| File | Tests | Passed | Failed |
|------|-------|--------|--------|
| `tests/settings.test.ts` | Included in 87 total | 87 total | 0 |
| `tests/reschedule.test.ts` | Included in 87 total | 87 total | 0 |
| `tests/fulfillment.test.ts` | Included in 87 total | 87 total | 0 |

---

## 3. Backend TypeScript Check

### Command

```
npx tsc --noEmit
```

### Working Directory

`C:\Users\Admin\Documents\bakery-ecommerce/backend`

### Result

| Metric | Value |
|--------|-------|
| Exit code | 0 |
| Status | PASS |

---

## 4. Documents Created (BLB-MASTER-111)

| Document | Location |
|----------|----------|
| `BLB-MASTER-111-PREFLIGHT.md` | `docs/project-management/BLB-MASTER-100/` |
| `BLB-MASTER-111-ISOLATED-DIFF-REVIEW.md` | `docs/project-management/BLB-MASTER-100/` |
| `BLB-MASTER-111-TEST-RESULTS.md` | `docs/project-management/BLB-MASTER-100/` |
| `BLB-MASTER-111-PULL-REQUEST-AND-CI.md` | `docs/project-management/BLB-MASTER-100/` |
| `BLB-MASTER-111-FINAL-REPORT.md` | `docs/project-management/BLB-MASTER-100/` |

---

## 5. Final Repository State

| Item | Value |
|------|-------|
| Branch | `fix/public-product-api-security-pr5-ci-remediation` |
| HEAD | `b5d0008` (test: fix stale backend scheduling fixtures for PR #5 CI) |
| Modified files | 3 (all test files) |
| Untracked directories | 2 (`docs/project-management/`, `test-results/`) |
| Commits/pushes | 1 commit pushed to GitHub |
| All six worktrees | Preserved |

**Preflight: PASS** — All checks passed. Repository is in expected state with no unexpected modifications.

**Test validation: PASS** — All 87 tests across the 3 modified test files pass. Backend TypeScript typecheck passes.

**Note:** This document records local test results only. GitHub CI results for the new branch will be recorded in `BLB-MASTER-111-PULL-REQUEST-AND-CI.md` once CI completes on GitHub.
