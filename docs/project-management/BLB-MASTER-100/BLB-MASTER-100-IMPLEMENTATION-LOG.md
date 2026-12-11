# BLB-MASTER-100 — Implementation Log

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers (bakery-ecommerce)  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Log started:** 2026-12-03  
**Maintained by:** Principal Software Architect / Delivery Lead  
**Rule:** Records every engineering action taken, with timestamps. No production changes, deployments, PR merges, pushes, provider changes, real payments, or database mutations.

---

## Session: 2026-12-03 (Phase 0 — Preflight)

| Time | Action | Detail | Evidence |
|------|--------|--------|----------|
| 2026-12-03 | Identified working directory problem | Harness CWD `C:\Users\Admin` is NOT a git repo. Project repo located at `C:\Users\Admin\Documents\bakery-ecommerce`. | `pwd`, `git rev-parse HEAD` |
| 2026-12-03 | Repository identity | Branch `fix/public-product-api-security`; HEAD `3a94d876eebae3147510558d3b8ded32f32c4075` (`fix: secure public product API and stock compatibility`); working tree CLEAN; remote `origin https://github.com/vishnukarthick2507/bakery-ecommerce.git`. | `git branch --show-current`, `git rev-parse HEAD`, `git status --short`, `git remote -v` |
| 2026-12-03 | Git worktrees | 6 worktrees identified (main repo + pr4-integration + vercel-fix + whatsapp + lockfile-fix + detached kilo pool). All preserved. | `git worktree list` |
| 2026-12-03 | Open PRs reconciled via GitHub API | PR #4 (open/draft, `fix/api-product-data-access`), PR #5 (open/draft, `fix/forgot-password-otp-reset-flow`), PR #6 (open/draft, `fix/backend-test-date-fixtures-blb056`, head `98b66d19`). None merged. | GitHub API `/repos/vishnukarthick2507/bakery-ecommerce/pulls/{4,5,6}` |
| 2026-12-03 | Project-management evidence located | MASTER-PROJECT-COMPLETION-STATUS/TRACKER, CLIENT_HANDOVER_STATUS, BLB-03S release readiness, BLB-03T security review, S05 remediation design, UAT docs, defect register, decision register (BLB-20), infra reconciliation (BLB-22). | `docs/` directory listing + file reads |
| 2026-12-03 | CI & deployment config identified | `.github/workflows/ci.yml` (typecheck/backend-tests/playwright-e2e, pnpm frozen-lockfile); `vercel.json` (`NEXT_PUBLIC_API_URL` references nonexistent secret `backend-internal-url` = known Vercel failure); `render.yaml` (backend `bakery-ecommerce-backend`, branch main). | File reads |
| 2026-12-03 | MCP config identified | `C:\Users\Admin\.opencode\mcp_config.json` (github read-only, mongodb launcher, playwright). GitHub API directly accessible via webfetch. | File read |
| 2026-12-03 | Preflight report written | `docs/project-management/BLB-MASTER-100/BLB-MASTER-100-PREFLIGHT.md` | File written |
| 2026-12-03 | Master tracker written | `docs/project-management/BLB-MASTER-100/BLB-MASTER-100-MASTER-TRACKER.md` | File written |

---

## Session: 2026-12-03 (Phase 2 — Validation baseline)

| Time | Action | Detail | Evidence |
|------|--------|--------|----------|
| 2026-12-03 | Confirmed dependencies installed | Root `node_modules`, `backend/node_modules`, `pnpm-lock.yaml`, `package-lock.json` all present. | `Test-Path` |
| 2026-12-03 | Backend TypeScript validation | `npx tsc --noEmit` in `backend/` → exit 0 (PASS) | `BACKEND_TSC_EXIT=0` |
| 2026-12-03 | Frontend TypeScript validation | `npx tsc --noEmit` in root → exit 0 (PASS) | `FRONTEND_TSC_EXIT=0` |
| 2026-12-03 | Backend test suite | `npx vitest run` in `backend/` — 719 passed / 12 failed, exit 1. Failures in `tests/settings.test.ts`, `tests/reschedule.test.ts`, `tests/fulfillment.test.ts`: COD/reschedule/fulfillment tests used hardcoded past `scheduledDate: "2026-12-01"` (past relative to 2026-12-03), causing "Slot must be in the future." before the intended validation. | shell job (completed) |
| 2026-12-03 | Test fixture fix (test data only) | Fixed `backend/tests/settings.test.ts`: replaced hardcoded past `scheduledDate: "2026-12-01"` in `baseOrderBody` with dynamically computed future business-hour slot via new `futureOrderSlot()` helper (same pattern as existing `futureBusinessHourSlot()`). No production code changed. No assertions weakened. | `settings.test.ts` edited |
| 2026-12-03 | Test fixture fix (test data only) | Fixed `backend/tests/reschedule.test.ts`: added `futureOrderSlot()` helper; replaced hardcoded past `scheduledDate: "2026-12-01"` in two API order-creation bodies ("delivery orders continue working", "pickup orders continue working"). DB-inserted past-date orders left unchanged (legitimate pre-existing orders). | `reschedule.test.ts` edited |
| 2026-12-03 | Test fixture fix (test data only) | Fixed `backend/tests/fulfillment.test.ts`: added `futureOrderSlot()` helper; replaced hardcoded past `scheduledDate: "2026-12-01"` in `baseDeliveryBody` and `basePickupBody` (used in API order creation). DB-inserted past-date orders left unchanged. | `fulfillment.test.ts` edited |
| 2026-12-03 | Backend TypeScript after fixes | `npx tsc --noEmit` → exit 0 PASS | `BACKEND_TSC_EXIT=0` |
| 2026-12-03 | Settings test after fix | `npx vitest run tests/settings.test.ts` → 22/22 passed, exit 0 | `SETTINGS_TEST_EXIT=0` |
| 2026-12-03 | Reschedule test after fix | `npx vitest run tests/reschedule.test.ts` → 42/42 passed, exit 0 | `RESCHEDULE_EXIT=0` |
| 2026-12-03 | Fulfillment test after fix | `npx vitest run tests/fulfillment.test.ts` → 23/23 passed, exit 0 | `FULFILLMENT_EXIT=0` |
| 2026-12-03 | Frontend production build | `pnpm build` (`next build`) → exit 0 PASS — all pages compiled, static generation completed | `FRONTEND_BUILD_EXIT=0` |
| 2026-12-03 | Full backend test suite | `npx vitest run` in `backend/` — **PASS: 57 files / 731 tests, exit 0** after all 3 fixture fixes. No production code changed; no assertions weakened. | `FULL_VITEST_EXIT=0` |
| 2026-12-03 | Playwright E2E (CI safe suite) | `npx playwright test --config=playwright.ci.config.ts` — FAIL: `custom-cake-form-navigation.spec.ts` "Your details" heading not visible (5000ms timeout). Root cause investigation revealed a stale Node.js process (PID 13780) occupying port 3000 from a prior run; Playwright's `reuseExistingServer: true` connected to it instead of starting the Next.js dev server, causing all routes (including `/custom-cake`) to return 404. Killing PID 13780 freed port 3000. Re-ran: PASS — 1 passed / 1, exit 0. No test modified or weakened. | `PLAYWRIGHT_EXIT=0` |

---

## Source inspection findings (no changes made)

- **Public product API (PR #4 source):** `backend/src/controllers/productController.ts` defines `PUBLIC_PRODUCT_FIELDS = "name slug description price category images availability preparationTime"` (excludes `stock`, `cost`, `reorderLevel`, `leadTimeDays`). Applied to `getProducts`, `getProductBySlug`, `getProductById`. `includeInactive !== "true"` filters `{ active: true }`; `includeInactive === "true"` is gated by `authenticateAdmin` middleware in `productRoutes.ts`. Admin create/update/delete routes require `authenticateAdmin`. **Source is IMPLEMENTED and correct.**
- **Deployed API mismatch:** Live Render origin behind Vercel preview still returns `stock` on public product endpoints (per PR #4 body rechecks). Source fix not verified as deployed — **open release blocker** (GATE 3/GATE 5).
- **Auth middleware:** `authenticateAdmin` verifies JWT, admin existence, token-version match; httpOnly `admin-token` cookie with Bearer fallback. `authenticateCustomer`/`optionalCustomerAuth` for customer JWT (httpOnly `customer-token`). Customer/admin role separation present.
- **Security findings S01-S07** documented in `BLB-03T-SECURITY-REVIEW.md`; S05-C1/C2/C3 remediation designed in `BLB-03U-S05-REMEDIATION-DESIGN.md` (DESIGN COMPLETE, awaiting Step 4C implementation approval).
- **WhatsApp:** fail-closed/disabled; W01 not received; D-19 NO-GO; no messages sent.

---

---

## Read-only investigation findings (Steps 4-6, 2026-12-03)

### Step 4 — Security review (S01-S07)

All findings confirmed from `BLB-03T-SECURITY-REVIEW.md`; no source modified.

| ID | Severity | Category | Approval required |
|----|----------|----------|-------------------|
| S01 | Medium | Source-level code change (duplicate /api/auth/me route) | Owner |
| S02 | Medium | Source-level code change (OTP in non-production response) | Owner |
| S03 | Medium | Source-level code change (rate limiting on order/payment/custom-cake) | Owner (may affect traffic) |
| S04 | Low | Source-level code change (anti-enumeration responses) | Owner (if user-facing messages change) |
| S05 | Low | Source-level code change (PII in admin login alerts; Step 4C design complete) | Owner (Step 4C implementation) |
| S06 | Informational | Source-level code change (WhatsApp TRACK "SENT" without dispatch) | Owner |
| S07 | Low | Source-level code change (public custom-cake rate limiting) | Owner |

Categorization:
- Independently actionable source-level issues: NONE (all require code changes + owner approval)
- Requiring owner approval: S01, S02, S03, S04, S05, S06, S07
- Requiring client/legal/provider approval: S05-C4 (config docs), S06 (WhatsApp legal/Meta/D-19)
- Requiring staging runtime verification: S01-S07 (all)

S05 Step 4C NOT implemented (awaits explicit owner approval). No authentication, customer-visible privacy behavior, rate limits, or business logic changed.

### Step 5 — Public product API blocker (BLK-04)

Source confirmed correct:
- `PUBLIC_PRODUCT_FIELDS = "name slug description price category images availability preparationTime"` excludes stock, cost, reorderLevel, leadTimeDays
- Applied to GET /api/products, /api/products/slug/:slug, /api/products/:id
- `includeInactive=true` requires `authenticateAdmin`; inactive products filtered for public
- `productController.test.ts` — all 7 security tests pass (part of 731/731)

Deployed status: Live Render origin still returns `stock` on public endpoints — deployment mismatch, not source defect. Cannot verify deployed behavior without staging access.

Staging-only verification plan prepared (requires BLK-02/BLK-03/BLK-04 approval). No production changes.

### Step 6 — Vercel/Render read-only investigation

Vercel:
- `vercel.json` maps `NEXT_PUBLIC_API_URL` → `@backend-internal-url` secret that does not exist (BLK-01)
- Separate worktree `bakery-ecommerce-vercel-fix` (branch `fix/vercel-remove-legacy-backend-internal-url`, HEAD `3aec670`) contains prior fix attempt (removed `env` section + obsolete `builds`) — NOT applied to current tree
- Cannot modify vercel.json without explicit approval
- Deployed commit SHA unverified (no Vercel connector)

Render:
- Service `bakery-ecommerce-backend`, region oregon, branch `main` — identity from `render.yaml`
- Deployed SHA unverified; staging DB `bakery_staging` unverified; safety controls unverified as set
- No Render connector available

No deployment configuration changes made or authorized.

## Next planned actions

1. Await owner approvals for S01-S07 remediation, S05 Step 4C, Vercel secret, Render access
2. Continue addressing independently actionable items; record blockers requiring owner/client/legal/provider approval
