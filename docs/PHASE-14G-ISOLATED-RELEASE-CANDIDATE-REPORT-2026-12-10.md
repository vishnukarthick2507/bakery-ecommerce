# Phase 14G — Isolated Release Candidate Formation Report

**Date:** 2026-12-10  
**Decision:** **CANDIDATE — NOT ACCEPTED**  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`

## 1. Decision and scope

An isolated candidate worktree was formed at `C:\Users\Admin\.codex\worktrees\phase-14g\bakery-ecommerce`, based on the expected commit. The original repository was not reset, cleaned, stashed, switched, staged, committed, pushed, deployed, or otherwise edited for application work. This report is the only file added to the original repository by Phase 14G.

The candidate includes the existing retained customer, admin, authentication, order, payment, inventory, custom-cake, notification, upload, product, analytics, sitemap, test, browser-mock, configuration, and font changes. The two owner-designated hold-outs were confirmed present in the original repository and absent from the candidate. No customer data, production/staging database, Razorpay, Cloudinary, Brevo, WhatsApp, or Google OAuth service was contacted.

The candidate is **not accepted** because no commit is authorized, so it has no immutable candidate revision; frozen-lockfile installation was not run; the complete backend suite was not run because database connections are expressly prohibited; and proxy deployment configuration still needs operator validation. The successful local build and browser run do not establish staging or production readiness.

## 2. Original Git baseline and preservation

Before candidate work, read-only Git inspection showed:

- Branch: `fix/public-product-api-security-pr5-ci-remediation`
- HEAD: `b5d0008fccf04b852f178f8ebab405ba12b66edc`
- `git status --short`: 59 modified tracked entries, 79 untracked entries, 1 deleted tracked entry (`middleware.ts`), 0 staged; 139 total status entries.

This differs from the historical Phase 14F count of 138 entries by one. The fresh status was used as the baseline; no historical report was edited to reconcile the count.

After candidate work and after adding this report, the original repository status is expected and was rechecked as:

- 59 modified tracked entries.
- 80 untracked entries (the 79-entry baseline plus this report).
- 1 deleted tracked entry (`middleware.ts`).
- 0 staged entries.
- 140 total status entries.

The two hold-outs, named exactly as supplied by the owner — `e HEAD` and `ersAdminDocumentsbakery-ecommerce` — remain in the original repository and are absent from the candidate. The original source diffs and pre-existing untracked files were preserved. Phase 14G did not modify the original application files.

## 3. Candidate identity and source scope

- Location: `C:\Users\Admin\.codex\worktrees\phase-14g\bakery-ecommerce`
- Git state: detached at `b5d0008fccf04b852f178f8ebab405ba12b66edc`; no branch or commit was created.
- Candidate status after build/test output cleanup: 63 modified tracked entries, 1 deleted tracked entry (`middleware.ts`), 30 untracked status entries (33 untracked files, because directory status is collapsed), 0 staged; 94 status entries total.
- Snapshot fingerprint: `FC899A3B7E42F014BD20FACEAC9EA0047BBA1D348647AE3E9C8BD7BC6030259E`.
- Fingerprint method: SHA-256 over the UTF-8 bytes of sorted lines `relative-path|file-sha256` for 63 changed tracked files and 33 untracked files (96 files); deleted paths, `.git`, ignored build output, dependency directories, and test-result output are excluded. HEAD is recorded separately above.

The candidate was seeded from the existing base commit and retained the dirty implementation as a working copy. The 33 retained untracked source/test/configuration/asset files are:

- `.clinerules/01-bluebell-project-rules.md`
- `app/account/addresses/page.tsx`
- `backend/src/config/razorpayWebhookIndexReadiness.ts`
- `backend/src/models/RazorpayWebhookEvent.ts`
- `backend/src/services/otpEmailEnvelope.ts`
- `backend/src/sitemapData.ts`
- `backend/tests/analyticsDateRangeValidation.test.ts`
- `backend/tests/auth.otp.security.regression.test.ts`
- `backend/tests/db.connectDB.test.ts`
- `backend/tests/orderSecurityRegression.test.ts`
- `backend/tests/payment.logging.redaction.test.ts`
- `backend/tests/razorpayWebhookIndexReadiness.test.ts`
- `backend/tests/safeRedirect.test.ts`
- `backend/tests/sec043.recovery.audit.test.ts`
- `backend/tests/server.readiness.integration.test.ts`
- `backend/tests/server.readiness.test.ts`
- `backend/tests/sitemap.test.ts`
- `lib/cart-storage.ts`
- `lib/safe-redirect.d.mts`
- `lib/safe-redirect.mjs`
- `playwright.isolated.config.ts`
- `proxy.ts`
- `public/fonts/INTER-OFL.txt`
- `public/fonts/PLAYFAIR-DISPLAY-OFL.txt`
- `public/fonts/inter-latin.woff2`
- `public/fonts/playfair-display-latin.woff2`
- `tests/e2e/cart-login-sync.spec.ts`
- `tests/e2e/checkout-mocked-payment.spec.ts`
- `tests/e2e/customer-checkout-journey.spec.ts`
- `tests/e2e/customer-order-history.spec.ts`
- `tests/e2e/fixtures.ts`
- `tests/e2e/mock-api-server.mjs`
- `tests/e2e/no-external-network.cjs`

All untracked documentation/runbooks were left in the original repository and excluded from the copied dirty source scope. Tracked historical documents already present at the base commit remain in the candidate checkout; they are source documentation, not Next runtime routes or the Render backend deployment target. No historical evidence document was rewritten.

Candidate-only implementation and test changes made during this phase:

- Corrected visible encoding in `app/account/page.tsx`, `app/checkout/page.tsx`, `components/customer/auth-form.tsx`, and `components/custom-cake/custom-cake-form.tsx`; corrected the matching back-navigation text in `tests/e2e/checkout-delivery-address-validation.spec.ts`.
- Added Suspense boundaries around the shared `CustomerAuthForm` on `app/account/forgot-password/page.tsx`, `app/account/login/page.tsx`, and `app/account/register/page.tsx`.
- Changed the shared redirect helper to a real `lib/safe-redirect.mjs` module with `lib/safe-redirect.d.mts`, and aligned frontend/backend test imports. This resolved the production bundler’s failure to resolve an `.mjs` import against an `.mts` file and the backend NodeNext CommonJS classification error from `.ts`.
- Corrected `tests/e2e/bluebell.spec.ts` setup so session state is initialized before hydration and the intro key is cleared only on the first document of each test context. Existing assertions remain intact.
- Next.js tooling regenerated `next-env.d.ts` to reference `.next/dev/types/routes.d.ts` and `.next/dev/types/root-params.d.ts`. The generated file was not hand-authored.

No changes were made to the Phase 14A.7 sitemap implementation during this phase.

## 4. Owner decisions applied

- **Retain together:** all pre-existing changed customer/admin/auth/security/payment/order/inventory/custom-cake/notification/upload/product/analytics/sitemap source and test files, plus `proxy.ts`, isolated Playwright configuration, local mock server/network guard, and licensed fonts.
- **Preserve outside copied dirty scope:** untracked historical reports, audits, owner evidence templates, project-management records, and operator runbooks. They remain in the original repository. Tracked documentation at HEAD remains in the candidate source tree but is not part of the built runtime payload.
- **Hold outside candidate:** both owner-named hold-outs. Verified present in original and absent from candidate.
- **Generated output:** candidate `.next` output was used for local verification; Playwright’s `.last-run.json` was removed after verification. No generated test-result file remains in candidate Git status.

## 5. Proxy migration and route/security review

The installed package is Next.js 16.4.5. Its local official documentation was read at:

- `node_modules/next/dist/docs/01-app/01-getting-started/16-proxy.md`
- `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md`
- `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/use-search-params.md`

Next 16 names the convention `proxy.ts`; a named `proxy` export and root-level matcher are supported. The successful production build reported `ƒ Proxy (Middleware)`, confirming the framework discovered it. The matcher covers `/admin` and `/admin/:path*`, while `/admin/login` is intentionally public.

Code review found that the proxy requires the `admin-token` cookie, performs local JWT signature/identity checks when `JWT_SECRET` is available, and then calls backend `/api/auth/verify` for authoritative account/token-version verification. Backend API middleware separately verifies admin/customer identity and database-backed account state; customer tokens are rejected by admin middleware. Customer redirect handling uses `safeRedirectTarget`, which accepts local paths and rejects absolute/protocol-relative destinations. The browser suite passed the unsafe-backslash redirect and customer/admin UI isolation scenarios.

**Residual proxy risks:** the backend verification URL is composed from environment configuration and is not scheme/host allow-listed in `proxy.ts`; deployment must supply a trusted internal URL. On backend fetch failure for a prefetch request, the proxy allows the prefetch to continue; protected backend APIs remain the data authorization boundary, but server-rendered admin data and future route changes need explicit review. The browser isolation test uses mocked API behavior and does not verify a live backend session. No bypass or redirect loop was demonstrated locally; staging configuration and backend authorization still require operator/security review.

The build failure caused by `useSearchParams()` being rendered without Suspense on the three customer auth routes was reproduced and fixed according to the installed Next guide. No unrelated SEO behavior was changed.

## 6. High-risk implementation review and evidence limits

Static review covered customer registration/login/OTP and encryption envelope/key identifiers; address schema/routes and customer ownership; payment signature verification, capture amount/currency matching, webhook event ledger/idempotency, and order/payment state transitions; inventory reservation/release/expiry paths; outbox idempotency, leases, retries/dead-letter/reconciliation, and channel separation; upload signature/authentication/limits; public product projection; sitemap origin/routes; and database startup/readiness.

No production, staging, or local MongoDB connection was made. Consequently, MongoDB-backed controller tests, transaction/concurrency scenarios, index readiness integration tests, and full backend Vitest results are **not verified in Phase 14G**. Static code review is not evidence of transaction behavior under a real replica set. No live provider behavior was tested.

The local `node_modules` and `backend/node_modules` directories in the candidate are junctions to the already installed dependency trees; no dependencies were installed. The build used `--webpack` because Turbopack could not resolve Next through the dependency junction’s external path. Do not treat ignored candidate `.next` output as a release artifact: the build ran with process-local loopback mock API values for isolation.

## 7. Dependency, deployment, and generated-file reconciliation

- Root `package.json` pins `next` 16.4.5 and declares `pnpm@12.3.4`; root manifest dependency specifications were statically compared with the root importer in `pnpm-lock.yaml` and matched.
- `backend/package.json` specifications were statically compared with the backend importer in `pnpm-lock.yaml`; backend npm lock root dependencies were compared with `backend/package.json` and matched.
- `render.yaml` uses `cd backend && npm ci` and `cd backend && npx tsx src/server.ts`; its install process is consistent with `backend/package-lock.json`. Render does not pin the Node version, while CI uses Node 22; operator/toolchain alignment remains a release gate.
- The frozen pnpm installation check was not run. `pnpm` resolves through the installed Corepack shim and there is no local pnpm executable in the candidate dependency store. No Corepack invocation, download, install, or lockfile mutation was attempted.
- `next-env.d.ts` was regenerated by the installed Next tooling and successfully consumed by the final frontend typecheck. The candidate contains the generated `.next` type references but no committed build artifact.
- `AGENTS.md` and `.clinerules/01-bluebell-project-rules.md` agree on architecture, testing, preservation, secrets, and deployment constraints. The project rules add an explicit Next 16 guide requirement; no conflicting rule was found.

## 8. Verification results

All browser/API test services used the repository’s isolated loopback mock server and network guard. A temporary process-local `pnpm.cmd` adapter forwarded the configured `pnpm exec next dev` command to the existing Next CLI; it was removed after each run and did not invoke Corepack.

- **Frontend build:** `node node_modules/next/dist/bin/next build --webpack` with process-local `BACKEND_INTERNAL_URL` and `NEXT_PUBLIC_API_URL` set only to `http://127.0.0.1:5001`, and telemetry disabled — exit 0. Next compiled, ran TypeScript, generated all 41 static pages, and emitted `/robots.txt`, `/sitemap.xml`, and the Proxy route. Approximate elapsed command time: 27 seconds.
- **Frontend typecheck:** `node_modules/.bin/tsc --noEmit --incremental false` — exit 0 after final generated types and E2E fixture changes; approximately 12 seconds.
- **Backend typecheck:** `node_modules/.bin/tsc --noEmit` from `backend/` — exit 0; approximately 5.5 seconds.
- **Database-free backend unit tests:** `node_modules/.bin/vitest run tests/safeRedirect.test.ts tests/notificationOutboxEmailWhatsAppIndependence.unit.test.ts tests/emailSafetyLogging.unit.test.ts tests/analyticsDateRangeValidation.test.ts tests/sitemap.test.ts --no-cache --fsModuleCache=false --fsModuleCachePath ../../.candidate-cache/vitest` — 5 files passed, 23 tests passed, 0 failed, 0 skipped; exit 0; Vitest duration 31.54 seconds. These tests use local mocks and do not connect to MongoDB or providers.
- **Complete isolated Playwright suite:** `node node_modules/@playwright/test/cli.js test --config=playwright.isolated.config.ts` — 75 passed, 0 failed, 0 skipped; exit 0; 5.2 minutes. It ran on existing Chromium 1255. The suite’s selected tests include customer checkout, cart consistency/login merge, customer order history/ownership contract, delivery address validation, mocked payment, and admin/customer UI isolation.
- **Before fixture correction:** the first complete browser run had 73 passed and 2 failed (exit 1, 5.7 minutes). The homepage text test navigated before marking the intro as already shown; the session persistence test loaded the intro twice before attempting to skip its seven-second animation. The fixture now initializes session state before hydration, with a one-time reset, and all 75 pass. No app assertion was weakened.
- **Source encoding scan:** 288 TypeScript/JavaScript source files scanned without following dependency junctions; 0 UTF-8 decode errors and 0 targeted mojibake markers.
- **`git diff --check`:** exit 1 because existing candidate diffs in `app/account/page.tsx:181` and `app/checkout/page.tsx:1539` contain an added blank line at EOF; Git also reported line-ending conversion warnings. These unrelated formatting/line-ending changes were not normalized.
- **Not run:** complete backend Vitest suite and Mongo-backed auth/payment/outbox/upload/order/inventory/readiness suites, because the owner explicitly prohibited all MongoDB connections. Frozen pnpm lockfile validation, because no local pnpm executable is available without the Corepack network path. No live provider/sandbox checks were run. No test was skipped or modified to imply these gates passed.

## 9. Release blockers and next actions

P0 before acceptance:

1. Owner/operator must authorize an immutable candidate commit or equivalent signed revision. Phase 14G did not commit because commits are prohibited.
2. Obtain an approved local disposable MongoDB replica-set test environment or explicit authorization for isolated in-memory MongoDB tests; then run the full backend suite and payment/auth/OTP/outbox/upload/order/inventory/readiness regressions.
3. Validate staging backend verification URL, environment isolation, Node version, and admin route/API authorization with the infrastructure owner. Review the proxy prefetch fail-open behavior and URL allow-list policy.
4. Run frozen-lockfile dependency validation with approved, already available pnpm 12.3.4, then perform a clean dependency install only under separately authorized release-candidate procedures.
5. Resolve or formally accept the `git diff --check` blank-line findings and line-ending warnings without normalizing unrelated files.

P1 before release:

- Re-run checks on the immutable candidate revision after assembly: frontend/backend typechecks, frontend production build with approved non-secret configuration, complete backend regressions, and isolated browser regressions.
- Review the full coupled database/payment/concurrency behavior on a replica set. No production-readiness or Razorpay sandbox claim follows from this local run.
- Confirm deployment runtime pins Node consistently with CI, and rerun candidate integrity hashes after any approved change.
- Complete staging-only provider sandbox/UAT evidence and operational rollback/monitoring gates from the Phase 14D/14E runbooks; these were not executed.

## 10. Final status

Original worktree final status after this report: branch `fix/public-product-api-security-pr5-ci-remediation`, HEAD `b5d0008fccf04b852f178f8ebab405ba12b66edc`, 59 modified, 80 untracked, 1 deleted, 0 staged, 140 status entries. The only Phase 14G addition in the original worktree is this untracked report.

Candidate worktree status: detached at the same HEAD, 63 modified, 30 untracked status entries (33 untracked files), 1 deleted, 0 staged, 94 entries. It has no immutable revision. Candidate acceptance remains **CANDIDATE — NOT ACCEPTED**.
