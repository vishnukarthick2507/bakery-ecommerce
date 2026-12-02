# Bluebell Bakehouse — Testing and QA Report

**Workspace:** `C:\Users\Admin\Documents\bakery-ecommerce-pr4-minimal-release` (`fix/pr4-unknown-product-stock` @ `9268d65`)

## 1. Automated Verification Results
| Suite / Command | Exit Code | Scope & Counts | Notes |
|---|---|---|---|
| `pnpm -C backend run typecheck` | `0` | Backend TypeScript (`tsc --noEmit`) | Verified clean on committed HEAD `9268d65`. |
| `pnpm exec tsc --noEmit` | `0` | Root/Frontend TypeScript | Verified clean on committed HEAD `9268d65`. |
| `pnpm -C backend test` | `0` | **58 test files, 740/740 tests PASS** | Includes new `auditDefectsRegression.test.ts` (7 tests) & fixed `settings.test.ts` fixture; `0` skipped, `0` failed. |
| `pnpm run build` *(CI env vars)* | `0` | Next.js 16.3.3 Turbopack production build | Compiled in `12.3s`, TS `11.8s`, `40/40` static pages generated. |
| `pnpm run build` *(no backend URL)* | `1` | Build guard check | Expected failure at `next.config.mjs:9` when `BACKEND_INTERNAL_URL` and `NEXT_PUBLIC_API_URL` are unset. |
| `npx playwright test --config=playwright.safe-ci.config.ts` | `0` | **50/50 E2E tests PASS** (`1.5m`) | Covers cart consistency, checkout validation, custom cake navigation, and customer/admin route isolation across desktop & mobile Chromium. |
| `git diff --check` | `0` | Working tree/staged hygiene | No conflict markers or whitespace errors. |

## 2. Historical Test Failure Resolved During Pass
- `settings.test.ts` (`"rescheduling preserves requestedSlot and updates confirmedSlot"`) initially failed (`1` of `740`) after closing the guest-order reschedule IDOR because the test fixture created a second `Accept User` without linking `userId` on the order. Linking `userId: user._id` in the fixture resolved the failure without weakening security or assertions.

## 3. Pending Live Verification
- Live staging E2E against deployed Render + MongoDB Atlas + Razorpay/Brevo/Cloudinary/Google OAuth sandboxes (`BLB-05A` 18 checks) has **not** yet been executed and remains blocked pending staging environment provisioning.
