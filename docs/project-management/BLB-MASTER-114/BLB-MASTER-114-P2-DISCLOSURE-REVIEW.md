# BLB-MASTER-114 — P2 Disclosure Review

**Date:** 2026-12-04  
**Mode:** Strictly READ-ONLY  
**PR:** #6 https://github.com/vishnukarthick2507/bakery-ecommerce/pull/6

## Sources

- `docs/project-management/BLB-ENG-058/BLB-ENG-058-EXECUTIVE-SUMMARY.md` (and related BLB-058 artifacts) — `C:\Users\Admin\Documents\bakery-ecommerce-blb027-next-remediation\...`
- `docs/project-management/BLB-ENG-059/BLB-ENG-059-EXECUTIVE-SUMMARY.md` (and analysis/recommendation) — same worktree
- PR #6 body refreshed via `gh pr view 6 --repo vishnukarthick2507/bakery-ecommerce --json body`

## Exact P2 issue (from BLB-058/059)

- **File:** `backend/tests/settings.test.ts`
- **Change:** In "rescheduling preserves requestedSlot and updates confirmedSlot" proposal-accept test, PR #6 adds `await Order.findByIdAndUpdate(order!._id.toHexString(), { userId: user._id });` before calling `POST /api/orders/:id/proposal/accept`.
- **Also:** `createOrderWithSlot` signature gained unused `userId?: mongoose.Types.ObjectId` (no 2-arg call sites).
- **Classification:** non-date test behavior/setup change bundled into fixture-remediation PR.

## Technical impact

| Aspect | Finding |
|---|---|
| Required by current controller? | NO. `acceptProposal` checks ownership only when `order.userId` is truthy (`if (order.userId && order.userId.toString() !== customerId) throw 404`). Guest/unlinked order passes. |
| Correctness/hardening | YES. Makes order ownership explicit; aligns with intended customer-owned proposal flow; safer if ownership enforcement tightens later. |
| Production impact | NONE. Test-only change. |
| CI impact | NONE adverse. Backend/TS/Playwright green. |
| Risk | LOW. Minor scope creep; unused param is dead code. |

## PR description disclosure status

**PRESENT / SUFFICIENT.**

PR #6 body currently includes:

> ### Additional test-correctness hardening
> 
> In `backend/tests/settings.test.ts`, the proposal-accept rescheduling test explicitly links the created order to the authenticated customer (`userId`) before calling `POST /api/orders/:id/proposal/accept`.
> 
> This is not required by the current controller behavior when `order.userId` is unset. It is included to make order ownership explicit and align the test with the intended customer-owned proposal flow.
> 
> The optional `userId` parameter added to `createOrderWithSlot` is currently unused and has no call sites passing a second argument. It does not affect runtime behavior.

This matches BLB-059's recommended disclosure substance (notes not required by current controller, explains why included, discloses unused param/no runtime effect).

## Decision

| Question | Answer |
|---|---|
| P2 accurately documented in BLB-058/059? | YES |
| PR description discloses P2? | YES |
| Disclosure sufficient? | YES (owner can still request wording tweak, but content is materially sufficient) |
| Merge blocker? | NO (test-only, disclosed, low risk, CI green) |
| PR description needs owner-approved clarification? | NO mandatory edit; optional only if owner wants stricter wording |

## Unresolved questions

- None material. Owner should acknowledge disclosure during review.