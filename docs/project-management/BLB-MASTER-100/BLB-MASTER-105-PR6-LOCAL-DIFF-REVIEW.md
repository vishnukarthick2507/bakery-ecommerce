# BLB-MASTER-105 — PR #6 vs Local Diff Review

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers (bakery-ecommerce)  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Branch:** `fix/public-product-api-security`  
**HEAD:** `3a94d876eebae3147510558d3b8ded32f32c4075`  
**Report date:** 2026-12-03  
**Maintained by:** Delivery Lead  
**Source:** GitHub API (PR #6 files), local working-tree diffs — read-only

---

## 1. Preflight

| Item | Value |
|------|-------|
| Repository | `C:\Users\Admin\Documents\bakery-ecommerce` |
| Branch | `fix/public-product-api-security` |
| HEAD | `3a94d876eebae3147510558d3b8ded32f32c4075` |
| Working tree | 3 modified test files + untracked docs/ + test-results/ |
| All worktrees | Preserved |

PR #6 head SHA: `98b66d19b406a601b90ca9c92d2e139d397e9691`
PR #6 changed files: `backend/tests/fulfillment.test.ts`, `backend/tests/reschedule.test.ts`, `backend/tests/settings.test.ts`

No source code, tests, lockfiles, or Git history were modified.

---

## 2. PR #6 Changed Files (from GitHub API)

| File | Additions | Deletions | Changes |
|------|-----------|-----------|---------|
| `backend/tests/fulfillment.test.ts` | 33 | 18 | 51 |
| `backend/tests/reschedule.test.ts` | 37 | 19 | 56 |
| `backend/tests/settings.test.ts` | 24 | 26 | 50 |
| **Total** | **94** | **63** | **157** |

### PR #6 Implementation Pattern (common to all 3 files)

PR #6 adds a shared `futureBusinessHourSlot()` function and `FUTURE_SLOT` constant at the top of each test file, then replaces hardcoded `scheduledDate: "2026-12-01"` / `scheduledTime: "10:00 AM - 12:00 PM"` with `...FUTURE_SLOT` or `scheduledDate: FUTURE_SLOT.date`, `scheduledTime: FUTURE_SLOT.time`.

**Helper function pattern:**
```typescript
function futureBusinessHourSlot(): { date: string; time: string } {
  const IST_OFFSET_MS = 5 * 60 * 60 * 1000 + 30 * 60 * 1000;
  const utcNow = new Date();
  const futureIstMs =
    utcNow.getTime() + IST_OFFSET_MS + 2 * 24 * 60 * 60 * 1000;
  const futureDate = new Date(futureIstMs);
  const y = futureDate.getUTCFullYear();
  const m = String(futureDate.getUTCMonth() + 1).padStart(2, "0");
  const d = String(futureDate.getUTCDate()).padStart(2, "0");
  return { date: `${y}-${m}-${d}`, time: "10:00 AM - 12:00 PM" };
}

const FUTURE_SLOT = futureBusinessHourSlot();
```

**Additional PR #6-specific additions:**
- In `reschedule.test.ts`: `FUTURE_SLOT_START` constant (`new Date(\`${FUTURE_SLOT.date}T04:30:00.000Z\``) — 10:00 AM IST = 04:30 UTC) used for `requestedSlot` and `confirmedSlot` in DB-inserted orders.
- In `settings.test.ts`: `userId` linking in proposal-accept test — `await Order.findByIdAndUpdate(order!._id.toHexString(), { userId: user._id })` before calling `POST /api/orders/:id/proposal/accept`.
- In `reschedule.test.ts`: DB-inserted orders use `requestedSlot: FUTURE_SLOT_START` and `confirmedSlot: FUTURE_SLOT_START` instead of hardcoded `new Date("2026-12-01T10:00:00Z")`.

---

## 3. Local Working-Tree Changes (uncommitted)

| File | Change Type |
|------|-------------|
| `backend/tests/fulfillment.test.ts` | modified |
| `backend/tests/reschedule.test.ts` | modified |
| `backend/tests/settings.test.ts` | modified |

### Local Implementation Pattern (common to all 3 files)

Local changes add a `futureOrderSlot()` function inline in each test file, then replace hardcoded `scheduledDate: "2026-12-01"` / `scheduledTime: "10:00 AM - 12:00 PM"` with `...futureOrderSlot()` in base order bodies.

**Helper function pattern:**
```typescript
function futureOrderSlot(): { scheduledDate: string; scheduledTime: string } {
  const IST_OFFSET_MS = 5 * 60 * 60 * 1000 + 30 * 60 * 1000;
  const utcNow = new Date();
  const futureIstMs =
    utcNow.getTime() + IST_OFFSET_MS + 2 * 24 * 60 * 60 * 1000;
  const futureDate = new Date(futureIstMs);
  const y = futureDate.getUTCFullYear();
  const m = String(futureDate.getUTCMonth() + 1).padStart(2, "0");
  const d = String(futureDate.getUTCDate()).padStart(2, "0");
  return {
    scheduledDate: `${y}-${m}-${d}`,
    scheduledTime: "10:00 AM - 12:00 PM",
  };
}
```

**Local changes do NOT include:**
- A reusable `FUTURE_SLOT` constant (uses inline `...futureOrderSlot()` spread)
- `FUTURE_SLOT_START` for `requestedSlot`/`confirmedSlot` in DB-inserted orders
- `userId` linking in proposal-accept test
- Updated DB-inserted orders with future dates (only API order-creation bodies)

---

## 4. Side-by-Side Comparison

| Aspect | Local (uncommitted) | PR #6 (committed) | Assessment |
|--------|--------------------|-------------------|------------|
| Files fixed | 3 (settings, reschedule, fulfillment) | 3 (same files) | MATCH |
| Helper name | `futureOrderSlot()` | `futureBusinessHourSlot()` | Different naming, same logic |
| Helper return type | `{ scheduledDate, scheduledTime }` | `{ date, time }` | Different shape, same data |
| Constant for reuse | None | `FUTURE_SLOT` | PR #6 more DRY |
| Future date offset | +2 days IST | +2 days IST | MATCH |
| Time slot | 10:00 AM - 12:00 PM | 10:00 AM - 12:00 PM | MATCH |
| `requestedSlot` in DB orders | Not updated | `FUTURE_SLOT_START` | PR #6 more complete |
| `confirmedSlot` in DB orders | Not updated | `FUTURE_SLOT_START` | PR #6 more complete |
| `userId` linking in proposal-accept | Not present | Present | PR #6 more complete |
| Assertions weakened | No | No | MATCH (both preserve assertions) |
| Test coverage scope | API order-creation bodies only | API bodies + DB-inserted orders | PR #6 more complete |

---

## 5. Which Implementation Is More Complete?

**PR #6 is more complete.** Reasons:

1. **Reusable constant:** PR #6 defines `FUTURE_SLOT` once and reuses it across all test bodies, reducing duplication and ensuring consistency. Local code inlines `...futureOrderSlot()` in each body.

2. **DB-inserted orders fixed:** PR #6 updates `requestedSlot` and `confirmedSlot` in DB-inserted orders (`reschedule.test.ts` lines 381-384, 423-426, 466-469) to use future dates. Local changes only fix API order-creation bodies, leaving DB-inserted orders with hardcoded past dates.

3. **`userId` linking:** PR #6 adds explicit `userId` linking in the proposal-accept test (`settings.test.ts`), making order ownership explicit. Local changes don't include this.

4. **Both preserve assertions:** Neither implementation weakens any test assertions.

**However, local changes are still valid and correct** for their scope — they fix the stale date problem in API order-creation bodies, which is what causes the PR #5 CI failures.

---

## 6. Regressions

| Implementation | Regressions Found |
|---------------|-------------------|
| Local | None — all assertions preserved, only date fixtures updated |
| PR #6 | None — all assertions preserved, only date fixtures updated |

Both implementations are safe and correct. Neither introduces regressions.

---

## 7. How to Preserve User's Local Changes

**Do NOT:**
- Reset, clean, stash, restore, or overwrite local changes
- Cherry-pick PR #6 over local changes
- Discard local work

**Options (require owner approval):**

| Option | Description | Pros | Cons |
|--------|-------------|------|------|
| A | Keep local changes as-is | Preserves user's work; fixes CI failures | Less DRY than PR #6; doesn't fix DB-inserted orders |
| B | Adopt PR #6 approach in local files | More complete; consistent with upstream | Replaces user's implementation; requires manual edit |
| C | Merge PR #6 branch into local branch | Brings PR #6 changes + local changes | Requires merge approval; may need conflict resolution |
| D | Keep local + adopt PR #6's `FUTURE_SLOT` pattern | Best of both | Requires manual edit |

**Recommendation:** Option C (merge PR #6) is cleanest if owner approves, since PR #6 is more complete and already CI-verified. Option A is acceptable if owner wants to preserve local implementation exactly.

---

## 8. Documents Created

This document is part of BLB-MASTER-105. Related documents:
- `BLB-MASTER-105-PR5-FAILURE-ANALYSIS.md` — PR #5 CI failure diagnosis
- `BLB-MASTER-105-VERCEL-CONFIG-REVIEW.md` — Vercel configuration diagnosis
- `BLB-MASTER-105-PR4-SECURITY-VERIFICATION-PLAN.md` — PR #4 public API security verification plan
- `BLB-MASTER-105-EXECUTION-AND-APPROVAL-PLAN.md` — Prioritized execution plan
- `BLB-MASTER-105-FINAL-REPORT.md` — Final report
