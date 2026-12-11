# BLB-MASTER-113 — PR Status

**Date:** 2026-12-04  
**Source:** `gh pr view` (read-only) for `vishnukarthick2507/bakery-ecommerce`

## PR #5 — `fix/forgot-password-otp-reset-flow` -> `main`

| Field | Value |
|---|---|
| URL | https://github.com/vishnukarthick2507/bakery-ecommerce/pull/5 |
| State | OPEN |
| Draft | true |
| Base | `main` |
| Head SHA | `269851a92e7192da69fef63052a49697d00523c9` |
| Merge state | `UNSTABLE` |
| Review decision | empty / no review |
| Reviews | none |
| Files (4) | `app/account/forgot-password/page.tsx`, `app/account/reset-password/page.tsx`, `components/customer/auth-form.tsx`, `tests/e2e/forgot-password-otp.spec.ts` |

### PR #5 checks (run 47128246489, head 269851a)

| Check | Conclusion | Notes |
|---|---|---|
| TypeScript typecheck | SUCCESS | — |
| Backend unit & integration tests | **FAILURE** | 56 files, 53 passed, 3 failed; 721 tests, 709 passed, 12 failed |
| Playwright end-to-end tests | SUCCESS | — |
| Vercel status context | FAILURE | docs URL / unverified env-secret issue (separate BLB-061) |

### PR #5 failing tests (verified from job log)

12 failures in 3 files (stale-date fixtures): `backend/tests/fulfillment.test.ts` (5), `backend/tests/reschedule.test.ts` (2), `backend/tests/settings.test.ts` (5). Same root cause as BLB-ENG-056.

## PR #6 — `fix/backend-test-date-fixtures-blb056` -> `main`

| Field | Value |
|---|---|
| URL | https://github.com/vishnukarthick2507/bakery-ecommerce/pull/6 |
| State | OPEN |
| Draft | true |
| Base | `main` |
| Head SHA | `98b66d19b406a601b90ca9c92d2e139d397e9691` |
| Merge state | `UNSTABLE` |
| Review decision | empty / no review |
| Reviews | none |
| Files (3) | `backend/tests/fulfillment.test.ts`, `backend/tests/reschedule.test.ts`, `backend/tests/settings.test.ts` |

### PR #6 checks (run 47139095828, head 98b66d19)

| Check | Conclusion | Notes |
|---|---|---|
| TypeScript typecheck | SUCCESS | — |
| Backend unit & integration tests | SUCCESS | 56 files passed, 721 tests passed, 0 failed (per BLB-057 evidence / GH job) |
| Playwright end-to-end tests | SUCCESS | — |
| Vercel status context | FAILURE | docs URL / unverified env-secret issue (separate BLB-061) |

## Status summary

- PR #6 has all three GitHub Actions CI jobs **SUCCESS**. Vercel context is a separate unverified failure.
- PR #5 has 2/3 Actions jobs SUCCESS but **backend tests FAILURE** due stale fixture dates in tests not modified by PR #5.
- Both PRs are DRAFT, UNSTABLE, unreviewed, and target `main`.
- PR #5 and PR #6 touch disjoint file sets.
