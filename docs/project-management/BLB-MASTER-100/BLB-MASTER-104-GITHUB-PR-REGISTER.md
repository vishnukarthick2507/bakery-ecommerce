# BLB-MASTER-104 — GitHub PR Register

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers (bakery-ecommerce)  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**GitHub:** https://github.com/vishnukarthick2507/bakery-ecommerce  
**Report date:** 2026-12-03  
**Maintained by:** Delivery Lead  
**Source:** GitHub REST API (read-only) — current live metadata, not historical PR description claims

---

## 1. PR Register Summary

| PR | Title | State | Draft | Head Branch | Head SHA | Base Branch | Base SHA | Merged | Mergeable | Commits | Changed Files |
|----|-------|-------|-------|-------------|----------|-------------|----------|--------|-----------|---------|---------------|
| #4 | Security: restrict public product data and fix custom cake detail auth | open | true | false | `fix/api-product-data-access` | `02b14f8237bbc9eccafecbfb75c29f24b880428b` | `main` | `06b8475ba2be467c7fb5622f64b91fe2952d392f` | false | true | 63 | 94 |
| #5 | Fix: complete forgot-password OTP reset flow | open | true | false | `fix/forgot-password-otp-reset-flow` | `269851a92e7192da69fef63052a49697d00523c9` | `main` | `06b8475ba2be467c7fb5622f64b91fe2952d392f` | false | true | 1 | 4 |
| #6 | test: fix stale backend scheduling date fixtures | open | true | false | `fix/backend-test-date-fixtures-blb056` | `98b66d19b406a601b90ca9c92d2e139d397e9691` | `main` | `06b8475ba2be467c7fb5622f64b91fe2952d392f` | false | true | 1 | 3 |

**All three PRs are OPEN, DRAFT, NOT MERGED.** None have been merged.

---

## 2. PR #4 — Detailed Status

**URL:** https://github.com/vishnukarthick2507/bakery-ecommerce/pull/4

| Field | Value |
|-------|-------|
| Number | 4 |
| Title | Security: restrict public product data and fix custom cake detail auth |
| State | open |
| Draft | true |
| Merged | false |
| Mergeable | true (mergeable_state: clean) |
| Head branch | `fix/api-product-data-access` |
| Head SHA | `02b14f8237bbc9eccafecbfb75c29f24b880428b` |
| Base branch | `main` |
| Base SHA | `06b8475ba2be467c7fb5622f64b91fe2952d392f` |
| Created | 2026-11-26T17:26:36Z |
| Updated | 2026-12-02T04:37:37Z |
| Closed at | null |
| Merged at | null |
| Merge commit SHA | `0c6a77cc47f785b6414b154ef0cb720502f0d245` (null in data — not actually merged) |
| Comments | 2 |
| Review comments | 0 |
| Requested reviewers | none |
| Assignees | none |
| Labels | none |
| Milestone | none |

### Changed files (94 files)
Key categories:
- **Frontend app routes:** `app/account/change-password/page.tsx`, `app/admin/custom-cakes/page.tsx`, `app/admin/customers/page.tsx`, `app/admin/payments/page.tsx`, `app/admin/settings/page.tsx`, `app/cart/page.tsx`, `app/checkout/page.tsx`, `app/layout.tsx`, `app/robots.ts`, `app/track/page.tsx`
- **Backend controllers:** `adminCustomerController.ts`, `adminWhatsAppController.ts`, `customCakeController.ts`, `customerAuthController.ts`, `orderController.ts`, `paymentController.ts`, `productController.ts`, `settingsController.ts`
- **Backend routes:** `customCakeRoutes.ts`, `productRoutes.ts`
- **Backend services:** `notificationOutboxService.ts`, `proposalExpiry.ts`, `razorpay.ts`
- **Backend config:** `config/db.ts`, `config/emailDeliverySafety.ts`, `config/stagingSafety.ts`, `config/uatSafeMode.ts`, `server.ts`
- **Backend models:** `CustomCakeRequest.ts`
- **Backend lib:** `regex.ts`
- **Backend tests:** `auditDefectsRegression.test.ts`, `customCake.test.ts`, `emailDeliverySafety.test.ts`, `fulfillment.test.ts`, `notificationOutboxSafetyModes.unit.test.ts`, `productController.test.ts`, `proposalExpirySafetyModes.unit.test.ts`, `publicProductApi.test.ts`, `publicStockCompatibility.test.ts`, `reschedule.test.ts`, `settings.test.ts`, `stagingSafeMode.test.ts`, `uatSafeMode.test.ts`
- **Backend tsconfig:** `tsconfig.json`, `tsconfig.public-stock-compat.json`
- **Frontend components:** `components/cart/cart-line.tsx`, `components/cart/cart-provider.tsx`, `components/custom-cake/custom-cake-form.tsx`, `components/product/product-detail-client.tsx`
- **Frontend lib:** `lib/api/map-backend-product.ts`, `lib/types.ts`
- **CI:** `.github/workflows/ci.yml`
- **Deployment:** `vercel.json`
- **Backend env:** `backend/.env.example`
- **Docs:** `docs/client-handover/` (19 files), `docs/project-management/` (3 files)

### PR #4 Description Accuracy Assessment

The PR description body contains **historical claims** that do not match current GitHub metadata:

| Claim in Description | Current GitHub Reality | Status |
|---------------------|----------------------|--------|
| "Current PR head: `515a5ab751935df8a0448ee6c20e30f9decf445c`" | Current head: `02b14f8237bbc9eccafecbfb75c29f24b880428b` | **STALE** — description references an older head |
| "GitHub Actions run #45892503668: all 4 jobs successful" | Current CI run: #46811157353 (run 60), all 4 jobs successful | **HISTORICAL** — different run number |
| "Vercel preview deployment for the exact current head `515a5ab...`: READY" | Vercel status on current head `02b14f82`: **success** (deployment completed 2026-12-02T04:37:37Z) | **PARTIALLY CONFIRMED** — current Vercel status is success, but description references old head |
| "The current preview public `/api/products` endpoint ... still includes internal `stock` values" | Cannot be re-verified (no live HTTP access) | **UNVERIFIED** — historical claim from Nov 2026 |
| "Current PR head passed all four configured GitHub Actions jobs" | Confirmed: CI run #46811157353 — all 4 jobs (typecheck, frontend-production-build, backend-tests, playwright-e2e) **success** | **VERIFIED** |

---

## 3. PR #5 — Detailed Status

**URL:** https://github.com/vishnukarthick2507/bakery-ecommerce/pull/5

| Field | Value |
|-------|-------|
| Number | 5 |
| Title | Fix: complete forgot-password OTP reset flow |
| State | open |
| Draft | true |
| Merged | false |
| Mergeable | true (mergeable_state: **unstable**) |
| Head branch | `fix/forgot-password-otp-reset-flow` |
| Head SHA | `269851a92e7192da69fef63052a49697d00523c9` |
| Base branch | `main` |
| Base SHA | `06b8475ba2be467c7fb5622f64b91fe2952d392f` |
| Created | 2026-12-03T14:34:32Z |
| Updated | 2026-12-03T14:34:38Z |
| Closed at | null |
| Merged at | null |
| Merge commit SHA | null |
| Comments | 1 |
| Review comments | 0 |
| Requested reviewers | none |
| Assignees | none |
| Labels | none |
| Milestone | none |

### Changed files (4 files)
1. `app/account/forgot-password/page.tsx` — modified (1 addition, 2 deletions)
2. `app/account/reset-password/page.tsx` — modified (13 additions, 8 deletions)
3. `components/customer/auth-form.tsx` — modified (108 additions, 38 deletions)
4. `tests/e2e/forgot-password-otp.spec.ts` — added (392 additions, 0 deletions)

### PR #5 Description Accuracy Assessment

| Claim in Description | Current GitHub Reality | Status |
|---------------------|----------------------|--------|
| "Status: Prepared only — DO NOT CREATE until owner explicitly confirms commit + push + PR creation" | PR #5 **already exists** on GitHub (created 2026-12-03T14:34:32Z) | **INACCURATE** — PR was created despite description saying not to |
| CI results table claims all checks PASS | CI run #47128246489 conclusion: **failure** (backend-tests job failed) | **CONTRADICTED** by live CI evidence |
| mergeable_state: **unstable** | Confirmed by GitHub API | **VERIFIED** |

### PR #5 CI Run Details (#47128246489, run 61)

| Job | Conclusion | Started | Completed |
|-----|-----------|---------|-----------|
| TypeScript typecheck | success | 14:34:41 | 14:35:22 |
| Backend unit & integration tests | **failure** | 14:35:23 | 14:39:12 |
| Playwright end-to-end tests | success | 14:35:23 | 14:37:00 |
| Frontend production build | NOT RUN (3 jobs only — PR #5 branches from main without the CI config change from PR #4) | — | — |

**Run conclusion: failure** — The `Backend unit & integration tests` job failed. This is a **new finding** not mentioned in the PR description.

### PR #5 Vercel Status

| Context | State | Description | Created |
|---------|-------|-------------|---------|
| Vercel | **failure** | Deployment failed — Environment Variable "NEXT_PUBLIC_API_URL" references Secret "backend-internal-url", which does not exist. | 2026-12-03T14:33:59Z |

---

## 4. PR #6 — Detailed Status

**URL:** https://github.com/vishnukarthick2507/bakery-ecommerce/pull/6

| Field | Value |
|-------|-------|
| Number | 6 |
| Title | test: fix stale backend scheduling date fixtures |
| State | open |
| Draft | true |
| Merged | false |
| Mergeable | true (mergeable_state: **unstable**) |
| Head branch | `fix/backend-test-date-fixtures-blb056` |
| Head SHA | `98b66d19b406a601b90ca9c92d2e139d397e9691` |
| Base branch | `main` |
| Base SHA | `06b8475ba2be467c7fb5622f64b91fe2952d392f` |
| Created | 2026-12-03T15:29:04Z |
| Updated | 2026-12-03T16:10:22Z |
| Closed at | null |
| Merged at | null |
| Merge commit SHA | null |
| Comments | 1 |
| Review comments | 0 |
| Requested reviewers | none |
| Assignees | none |
| Labels | none |
| Milestone | none |

### Changed files (3 files)
1. `backend/tests/fulfillment.test.ts` — modified (33 additions, 18 deletions)
2. `backend/tests/reschedule.test.ts` — modified (37 additions, 19 deletions)
3. `backend/tests/settings.test.ts` — modified (24 additions, 26 deletions)

### PR #6 Description Accuracy Assessment

| Claim in Description | Current GitHub Reality | Status |
|---------------------|----------------------|--------|
| "Three backend test files used hardcoded scheduled-order dates and timestamps" | Confirmed — 3 files changed, all replacing hardcoded `scheduledDate: "2026-12-01"` | **VERIFIED** |
| "Full backend Vitest: 56 files, 721 passed, 0 failed" | CI run #47139095828 — backend-tests job **success**. Local run showed 57 files / 731 tests (includes local fixture fixes not in PR #6) | **PARTIALLY CONFIRMED** — CI passed, but file/test counts differ from local |
| "Affected tests: 3 files, 87 passed, 0 failed" | CI backend-tests job **success** | **CONFIRMED** (CI passed) |
| "No dependency or lockfile changes" | Changed files: only 3 test files, no `pnpm-lock.yaml` or `package.json` | **VERIFIED** |
| "pnpm-lock.yaml unchanged" | Confirmed — not in changed files list | **VERIFIED** |

### PR #6 CI Run Details (#47139095828, run 62)

| Job | Conclusion | Started | Completed |
|-----|-----------|---------|-----------|
| TypeScript typecheck | success | 15:29:12 | 15:29:42 |
| Backend unit & integration tests | success | 15:29:42 | 15:33:24 |
| Playwright end-to-end tests | success | 15:29:42 | 15:30:33 |
| Frontend production build | NOT RUN (3 jobs only) | — | — |

**Run conclusion: success** — All 3 jobs passed.

### PR #6 Vercel Status

| Context | State | Description | Created |
|---------|-------|-------------|---------|
| Vercel | **failure** | Deployment failed — Environment Variable "NEXT_PUBLIC_API_URL" references Secret "backend-internal-url", which does not exist. | 2026-12-03T15:28:26Z |

---

## 5. Local vs Remote Comparison

### Local working tree (uncommitted changes)
| File | Status |
|------|--------|
| `backend/tests/fulfillment.test.ts` | modified |
| `backend/tests/reschedule.test.ts` | modified |
| `backend/tests/settings.test.ts` | modified |

### PR #6 changed files (on GitHub)
| File | Status |
|------|--------|
| `backend/tests/fulfillment.test.ts` | modified |
| `backend/tests/reschedule.test.ts` | modified |
| `backend/tests/settings.test.ts` | modified |

### Comparison: Same 3 files, different implementations

| Aspect | Local (uncommitted) | PR #6 (committed to branch) |
|--------|--------------------|----------------------------|
| Helper function name | `futureOrderSlot()` | `futureBusinessHourSlot()` |
| Helper return type | `{ scheduledDate: string; scheduledTime: string }` | `{ date: string; time: string }` |
| Constant for reuse | None (spreads inline) | `FUTURE_SLOT = futureBusinessHourSlot()` |
| `FUTURE_SLOT_START` for requestedSlot/confirmedSlot | None | Present in `reschedule.test.ts` |
| `userId` linking in proposal-accept test | Not present | Present in `settings.test.ts` |
| Base approach | Same (replace hardcoded past dates with future slots) | Same |
| Assertions weakened | No | No |

**Conclusion:** The local changes fix the same stale-date problem as PR #6 but with a different implementation. PR #6 is more complete (includes `FUTURE_SLOT` constant, `FUTURE_SLOT_START`, and `userId` linking). The local changes are a subset/different approach. They are NOT identical to PR #6.

### Local branch vs PR head branches
- Local branch: `fix/public-product-api-security` @ `3a94d876eebae3147510558d3b8ded32f32c4075`
- PR #4 head branch: `fix/api-product-data-access` @ `02b14f8237bbc9eccafecbfb75c29f24b880428b`
- PR #5 head branch: `fix/forgot-password-otp-reset-flow` @ `269851a92e7192da69fef63052a49697d00523c9`
- PR #6 head branch: `fix/backend-test-date-fixtures-blb056` @ `98b66d19b406a601b90ca9c92d2e139d397e9691`

**Local branch is different from all PR head branches.** Local HEAD `3a94d87` is not the same as any PR head SHA.

---

## 6. Existing Worktrees (Preserved)

| Worktree | Branch | HEAD |
|----------|--------|------|
| `C:\Users\Admin\Documents\bakery-ecommerce` | `fix/public-product-api-security` | `3a94d87` |
| `C:\Users\Admin\.local/share/kilo/worktree-pool/bakery-ecommerce-2b673bc2033c/leaf-sauroposeidon` | detached | `06b8475` |
| `C:\Users\Admin\Documents\bakery-ecommerce-pr4-integration` | `integration/pr4-public-stock-compat` | `1582b91` |
| `C:\Users\Admin\Documents\bakery-ecommerce-vercel-fix` | `fix/vercel-remove-legacy-backend-internal-url` | `3aec670` |
| `C:\Users\Admin\Documents\bakery-ecommerce-whatsapp` | `main` | `06b8475` |
| `C:\Users\Admin\Documents\bakery-lockfile-fix` | `fix/lockfile-package-manager-doc` | `b20e0c9` |

All worktrees preserved. No changes made to any worktree.
