# BLB-MASTER-114 — PR #6 Technical Review

**Date:** 2026-12-04  
**Mode:** Strictly READ-ONLY  
**PR:** https://github.com/vishnukarthick2507/bakery-ecommerce/pull/6

## PR state (refreshed)

| Field | Value |
|---|---|
| State | OPEN |
| Draft | true |
| Base | `main` |
| Head | `fix/backend-test-date-fixtures-blb056` |
| Head SHA | `98b66d19b406a601b90ca9c92d2e139d397e9691` (unchanged) |
| Base commit reference | based on `main` `06b8475ba2be467c7fb5622f64b91fe2952d392f` (confirmed by BLB-056/PR history; PR6 head's only commit is `98b66d19` "test: use future slots in backend scheduling fixtures" and diff is against main fixture lines) |
| Mergeable | MERGEABLE |
| Merge state | UNSTABLE (Vercel status context failure) |
| Reviews / review decision | none / empty |
| Comments | 1 Vercel bot comment (env secret missing) |
| Commits | 1 (`98b66d19...`) |
| Changed files | 3 (exactly the 3 backend test files) |

### CI status (latest refreshed)

| Check | Status | Conclusion |
|---|---|---|
| TypeScript typecheck | COMPLETED | SUCCESS |
| Backend unit & integration tests | COMPLETED | SUCCESS (56 files / 721 passed / 0 failed per prior BLB-057/GH evidence) |
| Playwright end-to-end tests | COMPLETED | SUCCESS |
| Vercel status context | — | FAILURE (`https://vercel.com/docs/environment-variables`, no deployment evidence) |

## Diff review (complete)

### 1. Why old fixtures failed after 2026-12-01
- Old fixtures hardcoded `scheduledDate: "2026-12-01"` / `scheduledTime: "10:00 AM - 12:00 PM"` and ISO timestamps like `2026-12-01T10:00:00Z`.
- Backend slot validation (`validateSlot`/`parseCheckoutSlot` in `backend/src/services/slotValidation.ts`) rejects past slots (`slotTime <= now`). After Dec 1 2026 passed, these became past/invalid.
- CI failure evidence (PR #5 run 47128246489): 12 failed / 709 passed in same 3 files. PR #6 run 47139095828: 0 failed.

### 2. `futureBusinessHourSlot()` logic
- Uses explicit IST offset (`+05:30`) added to `Date.now()`/`utcNow`.
- Adds +2 days in IST-shifted milliseconds.
- Reads UTC year/month/day from shifted date to produce IST calendar date string.
- Returns fixed time `10:00 AM - 12:00 PM`.

### 3. Timezone determinism
- **Deterministic by design for timezone:** no machine-local timezone APIs; uses UTC getters after fixed IST offset. Consistent with backend's IST validation model.
- **Time source:** `new Date()` at module load. This is wall-clock dependent but safe because +2 days buffer keeps slot future.

### 4. `FUTURE_SLOT` / `FUTURE_SLOT_START` consistency
- `reschedule.test.ts`: `FUTURE_SLOT_START = new Date(\`${FUTURE_SLOT.date}T04:30:00.000Z\`)` = 10:00 IST, matching `FUTURE_SLOT.time` start. Used for `requestedSlot/confirmedSlot`; `scheduledDate` uses `FUTURE_SLOT.date`. Consistent.
- `fulfillment.test.ts` / `settings.test.ts`: use `FUTURE_SLOT.date/time` consistently.

### 5. Midnight/timezone boundary behavior
- +2 days buffer means boundary risk is low (would require test run to straddle date boundary in a way that makes slot past; slot is 2 days ahead).
- Not a fixed calendar date; rolls forward daily. Passes "date-resilient" check, not merely Dec 2026.
- Minor theoretical caveat (P3, previously noted): module-load constant could age in extremely long-lived process; not realistic for CI/Vitest run.

### 6. DB-inserted orders
- Updated. Fulfillment DB-created orders use `FUTURE_SLOT`. Reschedule DB orders use `FUTURE_SLOT`/`FUTURE_SLOT_START`. Settings DB orders use `FUTURE_SLOT`. Confirmed by diff.

### 7. Cleanup/isolation
- No cleanup logic changed. Existing `beforeEach`/`afterAll` patterns unchanged. No shared mutable state introduced beyond module constant (read-only).

### 8. `userId` linkage in settings test
- Added: `await Order.findByIdAndUpdate(order!._id.toHexString(), { userId: user._id });` before proposal accept.
- **Not required by current controller behavior** (controller allows accept when `order.userId` is falsy). **Legitimate test-correctness hardening** (explicit ownership). See BLB-059.
- P2 disclosure now present in PR #6 body.

### 9. Unused/misleading helper parameter
- `createOrderWithSlot` gained `userId?: mongoose.Types.ObjectId` but no 2-arg calls exist. Unused/dead parameter (minor). Disclosed in PR body.

### 10. Hidden coupling/flakiness
- No new ordering dependency observed.
- `futureBusinessHourTime()` remains in `reschedule.test.ts` (unused by changed lines) — harmless dead code, not introduced by this PR.
- Duplicate helper across 3 files (P3) — maintenance smell only.

## Technical assessment

| Area | Assessment |
|---|---|
| Fix correctness | GOOD — addresses exact stale-date root cause |
| Date resilience | GOOD — rolling +2-day IST slot; not hardcoded to Dec 2026 |
| Timezone correctness | GOOD — explicit IST offset, matches backend validation |
| Scope discipline | ACCEPTABLE WITH DISCLOSURE — includes small non-date test hardening in settings (P2, disclosed) |
| Test quality risk | LOW — no weakened assertions; one unused param |
| Production impact | NONE (tests only) |

## Unresolved questions

- Vercel failure root cause remains Vercel-side unverified beyond config evidence (BLB-061).
- No owner review/approval recorded.