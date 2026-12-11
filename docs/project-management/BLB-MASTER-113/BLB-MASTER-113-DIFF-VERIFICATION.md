# BLB-MASTER-113 — Diff Verification

**Date:** 2026-12-04  
**Mode:** Read-only comparison

## Compared artifacts

| Artifact | Ref/Path |
|---|---|
| PR #6 diff | `origin/fix/backend-test-date-fixtures-blb056` (HEAD `98b66d19`) vs `main` (`06b8475`) |
| Local remediation commit | `b5d0008` on `fix/public-product-api-security-pr5-ci-remediation` (local repo) |
| Local remediation parent (unrelated) | `3a94d87` |
| PR #6 worktree | `C:\Users\Admin\Documents\bakery-ecommerce-blb056` (HEAD 98b66d19) |

## File-scope comparison

| Check | PR #6 | Local b5d0008 | Match |
|---|---|---|---|
| Files changed | 3 test files only | same 3 test files only | YES (scope) |
| `backend/tests/fulfillment.test.ts` | modified | modified | YES |
| `backend/tests/reschedule.test.ts` | modified | modified | YES |
| `backend/tests/settings.test.ts` | modified | modified | YES |

## Exact diff comparison (PR #6 vs local b5d0008)

Command: `git diff --stat origin/fix/backend-test-date-fixtures-blb056..HEAD -- <3 files>`

| File | Result |
|---|---|
| `backend/tests/fulfillment.test.ts` | **DIFFERS** (13+/13-; function ordering only — `createTestOrderViaAPI` moved above `futureBusinessHourSlot()` in local b5d0008; PR #6 has helper after constant/use site block) |
| `backend/tests/reschedule.test.ts` | IDENTICAL |
| `backend/tests/settings.test.ts` | IDENTICAL |

**Conclusion:** Not byte-identical. Semantically equivalent for the fixture fix. PR #6 is the version with green GitHub CI evidence.

## Contradictory-claim resolution

| Claim | Evidence | Verdict |
|---|---|---|
| "Uses FUTURE_SLOT / futureBusinessHourSlot()" | Both PR #6 and b5d0008 add `futureBusinessHourSlot()` and `const FUTURE_SLOT = futureBusinessHourSlot()` in all 3 files | TRUE for both |
| "Uses FUTURE_SLOT_START" | `reschedule.test.ts` in both adds `const FUTURE_SLOT_START = new Date(\`${FUTURE_SLOT.date}T04:30:00.000Z\`)` and uses it for `requestedSlot/confirmedSlot` | TRUE for both |
| "Database-inserted orders updated" | Both update DB fixtures (`Order.create`/inline objects) to use `FUTURE_SLOT.date/time` and `FUTURE_SLOT_START` | TRUE for both |
| "userId linking added in settings test" | Both include `Order.findByIdAndUpdate(order!._id.toHexString(), { userId: user._id })` in proposal-accept test and add unused `userId?` param to `createOrderWithSlot` | TRUE for both (P2 scope note already documented in BLB-058/059) |
| "Local remediation differs from PR #6" | Only `fulfillment.test.ts` ordering differs; reschedule/settings identical | PARTIALLY TRUE (minor non-semantic diff) |

## Unrelated local-branch changes (critical)

`git log --oneline origin/main..HEAD` on local remediation branch:

| Commit | Message | Scope | Assessment |
|---|---|---|---|
| `b5d0008` | `test: fix stale backend scheduling fixtures for PR #5 CI` | 3 backend test files only | Duplicate of PR #6 fix (minor ordering diff) |
| `3a94d87` | `fix: secure public product API and stock compatibility` | 13 files incl. production/frontend/backend source (`productController.ts`, `productRoutes.ts`, cart/product components, types, tsconfig, vitest config, tests) | **UNRELATED PRODUCTION-CODE CHANGE** — not PR #5 CI fixture scope; overlaps public-product API/stock-compat work |

**Risk:** Any use of the local remediation branch as a PR/source for PR #5 or main would risk bringing `3a94d87` production changes along. This is unsafe.