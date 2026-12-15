# Phase 14H — Release Candidate Verification Completion

**Date:** 2026-12-10  
**Candidate:** `C:\Users\Admin\.codex\worktrees\phase-14g\bakery-ecommerce`  
**Base commit:** `b5d0008fccf04b852f178f8ebab405ba12b66edc`  
**Decision:** **CANDIDATE — VERIFICATION INCOMPLETE**

## 1. Summary

The Phase 14G candidate’s source fingerprint was unchanged at the start of this phase. Its previous verification was refreshed: frozen-lockfile validation passed offline, all 29 database-free backend test files passed (203 tests), the frontend production build passed and generated 41 pages, root and backend TypeScript checks passed, and the isolated Playwright suite passed all 75 tests.

The complete backend suite remains unrun. Thirty-nine test files contain MongoDB startup/connection setup; Phase 14H does not authorize starting even an isolated test database without explicit owner approval. No production, staging, shared, or local MongoDB connection was made. No provider was contacted and no dependency was installed.

No application source or test assertions were changed in Phase 14H. This report is the only new candidate file. The candidate remains unaccepted because the database-backed tests and an immutable candidate revision are outstanding, and the previously documented proxy configuration risks remain.

## 2. Candidate identity and change inventory

- Candidate directory: `C:\Users\Admin\.codex\worktrees\phase-14g\bakery-ecommerce`
- Git state before this report: detached at `b5d0008fccf04b852f178f8ebab405ba12b66edc`; 63 modified, 1 deleted (`middleware.ts`), 30 untracked status entries (33 files), 0 staged; 94 status entries.
- Candidate source fingerprint at Phase 14G and at the start of Phase 14H: `FC899A3B7E42F014BD20FACEAC9EA0047BBA1D348647AE3E9C8BD7BC6030259E` (96 file hashes; method and retained path inventory are in the Phase 14G report).
- All Phase 14G fixes are preserved, including encoding corrections, the redirect helper’s ESM/type declaration, auth-page Suspense boundaries, generated Next type references, and deterministic intro-test initialization.
- Phase 14H changed no application/test files. Frozen lock validation left the Git status and `pnpm-lock.yaml` unchanged. The current Playwright `.last-run.json` was removed after the run as generated output.
- Phase 14G’s full report was read at `C:\Users\Admin\Documents\bakery-ecommerce\docs\PHASE-14G-ISOLATED-RELEASE-CANDIDATE-REPORT-2026-12-10.md`. It records the original repository baseline, hold-outs, scope, security review, and source fingerprint. The original repository was not modified during Phase 14H.

## 3. Frozen-lockfile validation

Toolchain observed locally: Node `v22.23.3`, npm `10.9.9`, Corepack `0.36.0`, pnpm `12.3.4`, Vitest `5.0.5`, Next.js `16.4.5`, Playwright `1.65.0`, root TypeScript `5.7.3`, and backend TypeScript `7.0.2`.

The project manifest declares `packageManager: pnpm@12.3.4`. The exact pnpm version and native binary were already present in the local Corepack cache. The cached native binary reported `12.3.4`; Corepack’s downloader was not invoked.

Command from the candidate root:

```powershell
& 'C:\Users\Admin\AppData\Local\node\corepack\v1\pnpm\12.3.4\pnpm-native.exe' install --frozen-lockfile --lockfile-only --offline --ignore-scripts
```

Result: exit 0; pnpm reported both workspace projects in scope and that the lockfile passed supply-chain policy checks. The lockfile SHA-256 was identical before and after (`1231F3636F75539D5A0ABD7907401072E8C3EAB5F020F6B5CD0BC6BFF50C68DD`), and candidate Git status was unchanged. `--lockfile-only --offline --ignore-scripts` performed validation without installing dependencies or contacting a registry.

## 4. Backend test inventory and results

Backend Vitest configuration uses Node, one worker, serial file execution, 120-second hook timeout, and 30-second test timeout. Of 68 backend test files, 39 contain MongoDB setup/connection markers and were not run. The remaining 29 were inspected for database connections, provider calls, and mocks, then run one file per Vitest invocation. Provider-facing unit tests stub `fetch` or mock provider services; HTTP tests use in-process Supertest and mocked models/services.

Command pattern, run from `backend/` for each listed file:

```powershell
node_modules/.bin/vitest run <one tests/*.test.ts path> --no-cache --fsModuleCache=false --fsModuleCachePath ../../.candidate-cache/vitest
```

Every one of the 29 invocations exited 0: **29 files passed, 203 tests passed, 0 failed, 0 skipped**. Vitest version was `5.0.5`.

Per-file results:

- `adminModel.test.ts` — 2 passed
- `analyticsDateRangeValidation.test.ts` — 4 passed
- `customCakeNotificationValidation.test.ts` — 3 passed
- `customCakeRateLimit.s03.test.ts` — 2 passed
- `emailDeliverySafety.test.ts` — 4 passed
- `emailSafetyLogging.unit.test.ts` — 4 passed
- `emailService.adminLoginAlert.test.ts` — 22 passed
- `emailService.test.ts` — 25 passed
- `logger.test.ts` — 7 passed
- `notificationMapping.test.ts` — 25 passed
- `notificationOutboxEmailWhatsAppIndependence.unit.test.ts` — 6 passed
- `notificationOutboxReconciliation.unit.test.ts` — 6 passed
- `notificationOutboxSafetyModes.unit.test.ts` — 6 passed
- `notificationOutboxWorker.test.ts` — 3 passed
- `orderRateLimit.s03.test.ts` — 3 passed
- `paymentRateLimit.s03.test.ts` — 4 passed
- `proposalExpiryEmailBlocked.unit.test.ts` — 1 passed
- `proposalExpirySafetyModes.unit.test.ts` — 7 passed
- `publicStockCompatibility.test.ts` — 3 passed
- `requestId.test.ts` — 4 passed
- `safeRedirect.test.ts` — 6 passed
- `setup.test.ts` — 1 passed
- `sitemap.test.ts` — 3 passed
- `whatsappAdminRecipients.test.ts` — 3 passed
- `whatsappConsentRoutes.test.ts` — 4 passed
- `whatsappService.providerFailures.test.ts` — 5 passed
- `whatsappTemplateRegistry.test.ts` — 10 passed
- `whatsappWebhook.test.ts` — 15 passed
- `whatsappWebhookHttpIntegration.test.ts` — 15 passed

A first grouped invocation returned exit 1 with “No test files found”; Vitest did not discover the dynamically supplied Windows-path filters. A retry with slash-normalized filters also discovered none. Neither attempt ran tests. Running the same inspected files one at a time succeeded. A supplemental two-file run of safe redirect and sitemap tests also passed (9/9).

**Not run:** all 39 test files with MongoDB setup, including the payment/order/inventory/auth/outbox/upload/readiness integration suites and the complete backend suite. No database connection was started.

## 5. Fresh build, typechecks, and browser suite

- **Frontend production build:** `node node_modules/next/dist/bin/next build --webpack` with process-local API destinations set to the isolated loopback mock at `127.0.0.1:5001` and telemetry disabled — exit 0. Compilation and integrated TypeScript passed; all 41 pages were generated, including `/robots.txt`, `/sitemap.xml`, and the recognized Proxy route. Elapsed time was approximately 82 seconds. The build output is not a release artifact; it used mock-only local API configuration.
- **Root/frontend TypeScript:** `node_modules/.bin/tsc --noEmit --incremental false` — exit 0, TypeScript `5.7.3`.
- **Backend TypeScript:** `node_modules/.bin/tsc --noEmit` from `backend/` — exit 0, TypeScript `7.0.2`.
- **Isolated browser regressions:** `node node_modules/@playwright/test/cli.js test --config=playwright.isolated.config.ts` — **75 passed, 0 failed, 0 skipped**, exit 0, 8.2 minutes, Playwright `1.65.0`, installed Chromium 1255. Both mock servers were loopback-only; the browser fixture and Node network guard remained enabled. Coverage included cart persistence/merge, safe redirect, delivery validation, mocked payment and checkout, customer order history, admin/customer UI separation, and responsive pages.
- The browser tests exercised mock API contracts only. They do not establish backend/database behavior or live provider behavior.
- `git diff --check` — exit 1, still reporting added blank lines at EOF in pre-existing candidate diffs `app/account/page.tsx:181` and `app/checkout/page.tsx:1539`, plus line-ending conversion warnings. These unrelated changes were not normalized.

## 6. Security and regression review

The current candidate was checked against the Phase 14G code review and test inventory:

- **Authentication and route protection:** proxy migration remains supported by Next 16.4.5 documentation and was recognized by the production build. `/admin` and nested admin pages are matched; `/admin/login` remains public. Backend API authorization remains a separate control. Browser isolation tests pass using mocked sessions; real backend authentication was not exercised.
- **Public product exposure and redirects:** public stock compatibility and safe redirect unit tests passed. Database-backed product projection/security tests were not run.
- **Payment, orders, and inventory:** capture amount/currency validation, webhook signature/event-ledger flow, order transitions, and reservation/release paths were reviewed statically. Payment and inventory integration tests were not run because they connect to MongoDB. No live Razorpay request was made.
- **Custom cake and uploads:** validation/rate-limit unit tests and browser form navigation passed. Mongo-backed upload tests and Cloudinary behavior were not exercised; no Cloudinary call was made.
- **Notifications/email:** database-free outbox channel independence, reconciliation/safety mode, email safety, template, and provider-failure mock tests passed. No real email or WhatsApp message was sent.
- **Customer auth Suspense/build:** all three customer auth routes build and prerender successfully under Next 16.

Known proxy concerns remain from Phase 14G: the backend verification URL comes from environment configuration without scheme/host allow-listing, and prefetch failures are allowed through at the page proxy layer. Backend API authorization remains authoritative, but the URL policy and prefetch behavior need security-owner review before acceptance. No new critical defect was demonstrated in Phase 14H.

## 7. Remaining blockers and owner approval

1. **Isolated database approval:** explicit owner approval is required before starting any MongoDB process/connection. The proposed scope is only ephemeral `MongoMemoryServer`/`MongoMemoryReplSet` instances on loopback for the repository’s automated test fixtures, using the already cached local MongoDB binary. No shared, staging, production, or customer-data URI would be used. After approval, the backend command is `node_modules/.bin/vitest run` from `backend/`, with process-local `MONGOMS_SYSTEM_BINARY` and `MONGOMS_VERSION` pointing to the cached binary/version. This would run the complete backend suite; no such command has been run in Phase 14H.
2. **Immutable revision:** no commit or signed candidate revision exists because commits remain prohibited. Owner must authorize the candidate’s immutable revision formation after reviewing the report.
3. **Proxy security:** infrastructure/security owner must approve the backend URL trust policy and prefetch failure behavior.
4. **Whitespace and line endings:** resolve or explicitly accept the `git diff --check` findings without broad formatting normalization.
5. **External validation:** Razorpay, Cloudinary, email, WhatsApp, Google OAuth sandbox checks and staging/UAT remain unperformed and need their respective environment owners and separately authorized test credentials/configuration.

No production readiness, staging approval, deployment readiness, or live provider verification is claimed.

## 8. Final candidate state

After this report is added, the candidate is expected to remain detached at `b5d0008fccf04b852f178f8ebab405ba12b66edc` with 63 modified tracked entries, 1 deleted tracked entry, 31 untracked status entries (the prior 30 plus this report), 0 staged entries, and 95 total status entries. The 33 retained untracked source files and all pre-existing changes remain intact. No Phase 14H application/test changes were made.

**Decision: CANDIDATE — VERIFICATION INCOMPLETE.** Next action requiring owner input: authorize the isolated ephemeral MongoDB test connection; separately review and authorize immutable candidate formation after the database-backed suite is complete.
