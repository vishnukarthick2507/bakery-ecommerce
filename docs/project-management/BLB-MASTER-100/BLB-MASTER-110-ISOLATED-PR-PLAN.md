# BLB-MASTER-110 — Isolated PR Plan

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers (bakery-ecommerce)  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Branch:** `fix/public-product-api-security`  
**HEAD:** `3a94d876eebae3147510558d3b8ded32f32c4075`  
**Report date:** 2026-12-03  
**Maintained by:** Delivery Lead  
**Mode:** PLAN ONLY — no modifications performed

---

## 1. Preflight

| Item | Value |
|------|-------|
| Repository path | `C:\Users\Admin\Documents\bakery-ecommerce` |
| Branch | `fix/public-product-api-security` |
| HEAD commit | `3a94d876eebae3147510558d3b8ded32f32c4075` |
| Working tree status | 6 modified files + 2 untracked directories |
| All worktrees | Preserved (6 worktrees) |

No source code, tests, lockfiles, or Git history were modified.

---

## 2. Files to Transfer to PR #5 Branch

The CI remediation fix applies to exactly 3 backend test files. These are the only files that need to be transferred to PR #5's branch:

| File | Change Type | Reason |
|------|-------------|--------|
| `backend/tests/settings.test.ts` | Modified | Replaces hardcoded past `scheduledDate` with `FUTURE_SLOT` constant; adds `userId` linking in proposal-accept test |
| `backend/tests/reschedule.test.ts` | Modified | Replaces hardcoded past dates with `FUTURE_SLOT`; adds `FUTURE_SLOT_START` for `requestedSlot`/`confirmedSlot` |
| `backend/tests/fulfillment.test.ts` | Modified | Replaces hardcoded past dates in `baseDeliveryBody`/`basePickupBody` |

### Files NOT to Transfer

| File | Reason for Exclusion |
|------|---------------------|
| `lib/api/index.ts` | Frontend Product API integration — unrelated to PR #5 CI failure |
| `lib/api/map-backend-product.ts` | Frontend Product API integration — unrelated to PR #5 CI failure |
| `backend/tests/publicStockCompatibility.test.ts` | Frontend Product API integration test — unrelated to PR #5 CI failure |
| `docs/project-management/` | Documentation — unrelated to CI remediation |
| `test-results/` | Test artifacts — unrelated to CI remediation |

---

## 3. Proposed Branch Plan

### Proposed Branch Name

`fix/public-product-api-security-pr5-ci-remediation`

### Base Branch

`main` (same as PR #5's base)

### Exact Files to Transfer

| File | Source Location |
|------|-----------------|
| `backend/tests/settings.test.ts` | Local working tree (already modified) |
| `backend/tests/reschedule.test.ts` | Local working tree (already modified) |
| `backend/tests/fulfillment.test.ts` | Local working tree (already modified) |

### Proposed Commands

```bash
# 1. Create isolated branch from PR #5's base (main)
cd /path/to/bakery-ecommerce
git checkout -b fix/public-product-api-security-pr5-ci-remediation main

# 2. Copy the three modified test files from current working tree
cp backend/tests/settings.test.ts backend/tests/settings.test.ts
cp backend/tests/reschedule.test.ts backend/tests/reschedule.test.ts
cp backend/tests/fulfillment.test.ts backend/tests/fulfillment.test.ts
```

**Note:** Since the working tree already has the changes applied, the simplest approach is to create the branch from the current working tree state but only keep the 3 test file changes:

```bash
# Create new branch from current HEAD
git checkout -b fix/public-product-api-security-pr5-ci-remediation

# Stash unrelated changes temporarily, then restore only the 3 test files
git stash push -- backend/tests/settings.test.ts backend/tests/reschedule.test.ts backend/tests/fulfillment.test.ts
# (Unstash brings back only the 3 test file changes)
git stash pop
```

Actually, a simpler approach given the current state:

```bash
# Create new branch from current HEAD (which already has the 3 test file changes)
git checkout -b fix/public-product-api-security-pr5-ci-remediation

# Unstage and reset the 3 non-test files to HEAD
git restore --source=HEAD -- lib/api/index.ts lib/api/map-backend-product.ts
```

This keeps the 3 test file changes on the new branch while reverting the frontend API changes on the new branch.

### PR Title

`Fix: fix stale backend scheduling date fixtures for PR #5 CI`

### Proposed PR Description

```
Fix: complete forgot-password OTP reset flow - fix backend test fixtures

Fixes backend CI failures on PR #5 by replacing hardcoded past-date
fixtures (scheduledDate: "2026-12-01") with dynamically computed future
business-hour slots. The hardcoded date is in the past relative to the
current date, causing the backend to reject order creation with
"Slot must be in the future." before reaching the business logic under
test.

Changes:
- backend/tests/settings.test.ts: Replace hardcoded dates with futureBusinessHourSlot()
- backend/tests/reschedule.test.ts: Replace hardcoded dates with futureBusinessHourSlot() + FUTURE_SLOT_START
- backend/tests/fulfillment.test.ts: Replace hardcoded dates with futureBusinessHourSlot()

No production code changes. No lockfile changes. No new dependencies.
```

---

## 4. Conflict Risks

| Risk | Assessment | Mitigation |
|------|-----------|------------|
| PR #5 branch has diverged from `main` | Low — PR #5's head is `269851a9` which is one commit ahead of `main` (`06b8475`), and that commit only touches frontend files | The 3 backend test files are identical between `main` and PR #5's head, so no conflict |
| PR #5 already has changes to backend tests | Low — PR #5 does not modify any backend test files (only frontend files) | No conflict |
| The fix overlaps with PR #6 | Low — PR #6 fixes the same files but on its own branch (`fix/backend-test-date-fixtures-blb056`) | No conflict since PR #6 is a separate branch |

---

## 5. Validation Commands

| Command | Purpose | Expected Result |
|---------|---------|-----------------|
| `cd backend && npx vitest run tests/fulfillment.test.ts tests/reschedule.test.ts tests/settings.test.ts` | Verify all 3 affected test files pass | 87/87 passed, exit 0 |
| `cd backend && npx tsc --noEmit` | Verify backend TypeScript | Exit code 0 |
| `cd backend && npx vitest run` | Verify full backend suite | All tests pass (previously 731/731) |

---

## 6. Approval Gate

**STOP.** This document is a plan only. No branches, commits, pushes, or PR creations have been performed. Explicit owner approval is required before:

1. Creating the `fix/public-product-api-security-pr5-ci-remediation` branch
2. Committing the 3 test file changes to that branch
3. Pushing the branch to GitHub
4. Creating a pull request from that branch to `fix/forgot-password-otp-reset-flow`

**No action has been taken beyond documentation.** Awaiting explicit owner approval.