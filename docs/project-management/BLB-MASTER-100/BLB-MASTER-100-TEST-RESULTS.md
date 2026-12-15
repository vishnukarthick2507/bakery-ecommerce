# BLB-MASTER-100 — Test Results

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers (bakery-ecommerce)  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Report date:** 2026-12-03  
**Maintained by:** QA Engineer / Delivery Lead  
**Rule:** Historical results are NOT described as fresh validation. Only results executed in this session are claimed as fresh.

---

## Fresh validation executed in this session (2026-12-03)

| # | Test command | Working dir | Result | Exit code | Evidence | Scope |
|---|--------------|-------------|--------|-----------|----------|-------|
| 1 | `npx tsc --noEmit` | `backend/` | PASS | 0 | `BACKEND_TSC_EXIT=0` | Backend TypeScript validation |
| 2 | `npx tsc --noEmit` | root (frontend) | PASS | 0 | `FRONTEND_TSC_EXIT=0` | Frontend TypeScript validation |
| 3 | `npx vitest run` | `backend/` | **PASS — full suite** | 0 | `FULL_VITEST_EXIT=0` | Backend unit & integration tests — full suite: **57 files / 731 tests passed** |
| 3a | `npx vitest run tests/settings.test.ts` | `backend/` | PASS — 22/22 | 0 | Fixed hardcoded past `scheduledDate` in baseOrderBody | Test-data fixture fix |
| 3b | `npx vitest run tests/reschedule.test.ts` | `backend/` | PASS — 42/42 | 0 | Fixed hardcoded past `scheduledDate` in API order bodies | Test-data fixture fix |
| 3c | `npx vitest run tests/fulfillment.test.ts` | `backend/` | PASS — 23/23 | 0 | Fixed hardcoded past `scheduledDate` in base bodies | Test-data fixture fix |
| 4 | `pnpm build` (`next build`) | root | PASS | 0 | `FRONTEND_BUILD_EXIT=0` | Frontend production build validation |
| 5 | `npx playwright test --config=playwright.ci.config.ts` | root | PASS — 1 passed / 1 | 0 | `PLAYWRIGHT_EXIT=0` | Playwright E2E — `custom-cake-form-navigation.spec.ts` PASSES after killing stale dev-server process (PID 13780) on port 3000. Root cause: stale Node.js process from prior run was occupying port 3000; Playwright's `reuseExistingServer: true` connected to it instead of starting the Next.js dev server, causing all routes (including `/custom-cake`) to return 404. No test modified or weakened. |
| 6 | Security regression tests | — | NOT STARTED | — | — | S01-S07 regression |
| 7 | API contract validation (public product fields via HTTP) | — | NOT STARTED (deployment verification pending) | — | — | Public `/api/products` omits stock/cost/reorderLevel/leadTimeDays |
| 8 | Mobile/responsive checks | — | NOT STARTED | — | — | Desktop/tablet/mobile |

---

## Historical results (NOT fresh validation — do not cite as current)

| Source | Claim | Status |
|--------|-------|--------|
| PR #6 GitHub Actions | Backend 56 files / 721 tests passed; TypeScript passed; Playwright E2E passed; `pnpm-lock.yaml` unchanged | Historical |
| PR #5 BLB-053 | Backend OTP Vitest 46/46 passed; Focused Playwright 46/46 passed; Frontend TS PASS; Frontend production build PASS | Historical |
| Previous safe-CI | Playwright suite 50/50 passed | Historical |
| BLB-03J | Full backend `vitest run` 39 files / 579 tests, 0 failed | Historical |
| BLB-03G.1 | Frontend `pnpm typecheck` PASS exit 0; `pnpm build` PASS exit 0 (40/40 pages); routes `/`, `/products`, `/products/classic-chocolate-cake`, `/cart`, `/checkout` HTTP 200 | Historical (generated-artifact recovery) |

---

## Outstanding / blocked test work

| Test | Blocker | Required to proceed |
|------|---------|---------------------|
| Broader security regression tests | Broader S01-S07 coverage and deployed checks remain incomplete; focused S05, SEC-019 and SEC-03 suites passed as documented below. | Remaining approved security scope and external verification |
| API contract validation (HTTP) | Staging backend deployed from PR #4 source; Render access | Staging deployment approval |
| Mobile/responsive | Playwright device emulation | E2E infrastructure |

---

## Completion gate mapping

| Gate | Test dependency | Status |
|------|----------------|--------|
| GATE 2 — Backend correctness | Backend TS + `vitest run` | TS PASS; vitest 731/731 PASS |
| GATE 3 — Security | Security regression + S05 | Local S05/SEC-019/SEC-03 evidence exists; broader findings, deployment and acceptance remain open |
| GATE 6 — QA | Frontend build + Playwright + API contract | Frontend build PASS; historical ordinary Playwright PASS (1/1); current isolated Playwright BLOCKED before runtime; API checks owner-reported partial |

---

## BLB-PM-001 current-checkout evidence reconciliation (2026-12-05)

This section supersedes older current-state totals above where noted. Historical entries remain for provenance.

| Scope | Exact command / evidence | Result | Classification |
|---|---|---|---|
| Root TypeScript | `npm.cmd run typecheck` (repository root) | PASS, exit 0 | Fresh current-checkout local validation |
| Backend TypeScript | `npm.cmd run typecheck` (`backend/`) | PASS, exit 0 | Fresh current-checkout local validation |
| Full backend Vitest | `npx vitest run` (`backend/`) | 63 files; 793 passed, 0 failed, 0 skipped; exit 0 | Fresh current-checkout local suite; duration not recorded here |
| Focused regression set | `npx vitest run tests/productController.test.ts tests/customCake.test.ts tests/payment.logging.redaction.test.ts tests/emailService.adminLoginAlert.test.ts tests/emailService.test.ts tests/orderRateLimit.s03.test.ts tests/paymentRateLimit.s03.test.ts tests/customCakeRateLimit.s03.test.ts` (`backend/`) | 8 files; 109 passed; 0 failed; exit 0 | Fresh current-checkout local run |
| Frontend production build | `npm.cmd run build` (repository root) | PASS, exit 0; 40 static pages generated; local Inter and Playfair Display assets included in build output | Fresh current-checkout local build; duration not recorded here |
| Isolated Playwright | No runtime command executed. Static reviews BLB-PLAYWRIGHT-ISOLATION-001–006; no outbound-denied OS runtime evidenced. | BLOCKED before runtime; no test counts | Do not claim runtime pass |
| Staging public product API | Owner-reported checks: list/ID/slug HTTP 200 without restricted fields; unauthenticated `includeInactive=true` HTTP 401; ordinary listing showed no explicitly inactive products. | PARTIAL, owner-reported; admin-authenticated inactive query not verified | Deployed staging SHA `02b14f8237bbc9eccafecbfb75c29f24b880428b` differs from local HEAD `b5d0008fccf04b852f178f8ebab405ba12b66edc`; DB isolation and safety values are owner-confirmed, not independently verified |

Focused task evidence: S05 email/admin-alert tests = 2 files / 47 passed; BLB-SEC-019 payment log-redaction test = 1 file / 1 passed; SEC-03 order/payment/custom-cake rate-limit tests = 3 files / 9 passed (22.18s). The combined eight-file focused regression run above reports 109 passed; these are distinct runs and must not be added together as unique tests.

The root `test:ci` script runs backend Vitest and then the default Playwright suite; it was not used for the isolated Playwright task. No build, backend suite, Playwright, database, staging, production or provider action is implied beyond the evidence explicitly identified above.

---

## BLB-PM follow-on local validation (2026-12-05)

| Scope | Exact command / working directory | Result | Duration / warnings |
|---|---|---|---|
| Full backend Vitest | `npm.cmd test` (`backend/`) | PASS, 63 files; 793 passed, 0 failed, 0 skipped; exit 0 | 676.66s; Mongoose deprecation warning: `new` option for `findOneAndUpdate()` / `findOneAndReplace()`; use `returnDocument: 'after'`. |
| Root TypeScript | `npm.cmd run typecheck` (repository root) | PASS, exit 0 | No warnings reported. |
| Backend TypeScript | `npm.cmd run typecheck` (`backend/`) | PASS, exit 0 | No warnings reported. |

No Playwright, build, external provider, database service, staging or production command was run in this follow-on validation. The backend tests use MongoDB Memory Server and mocked/stubbed provider paths; this result is local test evidence only and does not verify deployed behavior.

---

## Latest full backend regression (2026-12-05, local session, after AUTH-007/AUTH-008 follow-up changes)

| Scope | Exact command / working directory | Result | Exit code | Duration / notes |
|---|---|---|---:|---|
| Full backend Vitest | `cd backend && npx vitest run; echo "VITEST_EXIT:$LASTEXITCODE"` (`backend/`, background shell `sh_24736de2c0012syerUPHL9FaKW`) | PASS, 63 test files passed; 811 tests passed; 0 failed; 0 skipped | 0 | 422.59s (tests 80%, import 19%). Vitest v5.0.5. |
| Backend TypeScript | `cd backend && npx tsc --noEmit; echo "TSC_EXIT:$LASTEXITCODE"` (`backend/`) | PASS | 0 | No output. |
| Root TypeScript | `npx tsc --noEmit; echo "TSC_EXIT:$LASTEXITCODE"` (repository root) | PASS | 0 | No output. |
| Diff check | `git diff --check; echo "GIT_DIFF_CHECK_EXIT:$LASTEXITCODE"` (repository root) | PASS | 0 | LF/CRLF warnings only. |

Notes:
- Historical entries above are preserved and not replaced.
- This run is local test evidence only (MongoDB Memory Server/mocked provider paths). No staging/production/provider/DB write/external-email operations.
- Focused pre-run checks in same session: `tests/customerAuth.test.ts tests/otp.test.ts tests/auth.otp.security.regression.test.ts` = 3 files / 93 passed / exit 0 (after adding 3 focused AUTH-007 regression tests).
- Does not mark AUTH-007, AUTH-008, AUTH-013, GATE 3, or GATE 5 complete.

---

## Mongoose deprecation follow-up (2026-12-05)

The full-suite warning was traced to the customer profile update in `backend/src/controllers/customerAuthController.ts`. The existing profile regression asserts that the response contains the updated document and verifies persisted profile values.

| Validation | Command / working directory | Result |
|---|---|---|
| Baseline behavior | `node_modules\\.bin\\vitest.cmd run tests/customerAuth.test.ts` (`backend/`) | 1 file / 27 passed; exit 0; reproduced the Mongoose `new` option warning. |
| Updated behavior | `node_modules\\.bin\\vitest.cmd run tests/customerAuth.test.ts` (`backend/`) | 1 file / 27 passed; exit 0; no Mongoose deprecation warning. |
| Backend TypeScript | `npm.cmd run typecheck` (`backend/`) | PASS, exit 0. |

The update uses Mongoose's `returnDocument: "after"` option while preserving the selected profile fields. The complete backend suite was not rerun because it passed immediately before this one-line change; only the affected regression file and backend typecheck were rerun.

## BLB master-completion follow-on verification (2026-12-05)

| Scope | Exact command / working directory | Result | Duration / warnings |
|---|---|---|---|
| Root TypeScript | `npm.cmd run typecheck` (repository root) | PASS, exit 0 | No errors reported. |
| Backend TypeScript after Mongoose option update | `npm.cmd run typecheck` (`backend/`) | PASS, exit 0 | No errors reported. |
| Frontend production build | `npm.cmd run build` (repository root) | PASS, exit 0; 40 static pages generated; both local WOFF2 font assets included | No Google Fonts network fetch; deprecated middleware warning absent after proxy migration. |
| Proxy migration static comparison | Read-only source comparison of `proxy.ts` against tracked `middleware.ts` plus exactly the approved handler/comment rename | PASS | Existing matcher and routing logic retained. |
| Render Blueprint syntax/config | Local YAML parse of `render.yaml` | PASS; backend build command resolves to `cd backend && npm ci`, matching existing `backend/package-lock.json` | No live Render configuration changed. |
| Diff whitespace validation | `git diff --check` (repository root) | PASS, exit 0 | Git emitted existing LF-to-CRLF working-copy warnings; no whitespace errors. |
| Dependency audit | `pnpm.cmd audit --json` (root); `npm.cmd audit --json` (`backend/`) | NOT VERIFIED; both exited 1 | Corepack registry DNS and npm audit endpoint DNS resolution failed (`ENOTFOUND`); no dependencies installed or changed. |

The complete backend suite evidence above predates the narrow Mongoose option change; only the affected customer-auth regression (27/27) and backend typecheck were rerun after it. No Playwright or service startup was performed. Dependency vulnerability status remains unknown.

## AUTH-007 asynchronous recovery follow-up (2026-12-05)

| Scope | Exact command / working directory | Result | Duration |
|---|---|---|---|
| Focused recovery/auth and adjacent security suite | `node_modules\\.bin\\vitest.cmd run tests/auth.otp.security.regression.test.ts tests/otp.test.ts tests/customerAuth.test.ts tests/securityRemediation.s01s02.test.ts tests/customCakeAbuseProtection.s07.test.ts tests/orderRateLimit.s03.test.ts tests/paymentRateLimit.s03.test.ts tests/customCakeRateLimit.s03.test.ts tests/whatsappWebhookOutboxCorrelation.test.ts tests/notificationOutbox.test.ts` (`backend/`) | 10 files / 154 passed, 0 failed, exit 0 | 58.95s |
| OTP/outbox regressions after payload-cleanup change | `node_modules\\.bin\\vitest.cmd run tests/auth.otp.security.regression.test.ts tests/notificationOutbox.test.ts` (`backend/`) | 2 files / 38 passed, 0 failed, exit 0 | 19.46s |
| Backend TypeScript after final source/test changes | `npm.cmd run typecheck` (`backend/`) | PASS, exit 0 | 8.05s |
| Final full backend suite | `npm.cmd test -- --reporter=verbose` (`backend/`) | 63 files / 797 passed, 0 failed, 0 skipped, exit 0 | 314.71s |

The full suite passed after the current async forgot-password delivery and encrypted-payload cleanup changes. It uses MongoDB Memory Server/in-memory test databases and test mocks; no real email/provider operation was performed. Earlier development attempts exposed a syntax error and two obsolete assertions that expected synchronous email delivery; both were corrected before the final focused and full-suite passes.

The registry DNS probe was denied by the local environment, so dependency audit was not retried. Dependency vulnerability status remains NOT VERIFIED.

## AUTH-007 request-path and key-rotation verification (2026-12-05)

| Scope | Exact command / working directory | Result | Duration / notes |
|---|---|---|---|
| Focused recovery, outbox and adjacent OTP regressions | `node_modules\.bin\vitest.cmd run tests/auth.otp.security.regression.test.ts tests/otp.test.ts tests/notificationOutbox.test.ts` (`backend/`) | 3 files / 93 passed, 0 failed, exit 0 | 24.58s |
| Paired timing diagnostic | `node_modules\.bin\vitest.cmd run tests/auth.otp.security.regression.test.ts --testNamePattern="measures paired production request latency" --reporter=verbose` (`backend/`) | 1 passed, 14 skipped by name filter, exit 0 | 5.92s; registered/unknown P50 16.54/17.29 ms, P95 21.42/20.92 ms |
| Backend TypeScript | `npm.cmd run typecheck` (`backend/`) | PASS, exit 0 after decoder correction | No errors reported |
| Full backend suite | `npm.cmd test -- --reporter=verbose` (`backend/`) | PASS, 63 files / 804 passed, 0 failed, 0 skipped; exit 0 | 520.58s |

The latest paired latency diagnostic uses MongoDB Memory Server and alternates 20 requests per group. It reported P50/P95 of 16.54/21.42 ms registered and 17.29/20.92 ms unknown. These are local diagnostic measurements only; no constant-time or deployed timing claim is made. The full backend suite passed after all production source changes, including the generic OTP purpose restriction. Two additional test-only cases for actual queued-job rotation and missing-key dead-letter cleanup were added afterward and passed in the current 93-test focused run; the full suite was not rerun for those test-only additions.

### AUTH-007 final verification reconciliation (2026-12-05)

The counts and timing values in the preceding AUTH-007 table are superseded by this final run after the additional AUTH-008 response-parity regression cases were added. The older entries are retained as test history.

| Scope | Exact command / working directory | Result | Duration / notes |
|---|---|---|---|
| Focused auth, recovery, outbox and OTP regressions | `node_modules\\.bin\\vitest.cmd run tests/customerAuth.test.ts tests/auth.otp.security.regression.test.ts tests/otp.test.ts tests/notificationOutbox.test.ts` (`backend/`) | PASS, 4 files / 122 passed, 0 failed; exit 0 | 41.28s |
| Backend TypeScript | `npm.cmd run typecheck` (`backend/`) | PASS, exit 0 | 7.243s |
| Full backend suite | `npm.cmd test -- --reporter=verbose` (`backend/`) | PASS, 63 files / 808 passed, 0 failed, 0 skipped; exit 0 | 478.41s |
| Paired timing diagnostic | `node_modules\\.bin\\vitest.cmd run tests/auth.otp.security.regression.test.ts --testNamePattern="measures paired production request latency" --reporter=verbose` (`backend/`) | PASS, 1 test; 14 skipped by name filter; exit 0 | 5.92s; registered P50/P95 43.43/47.70ms; unknown P50/P95 42.71/64.41ms |

The timing diagnostic is an in-memory test-environment observation from alternating 20-request groups. It does not prove constant-time behavior or characterize a deployed database/runtime. All email behavior was mocked; no real provider or database was contacted. The final full suite includes the key-rotation, unavailable-key, retry/dead-letter cleanup, and registration response-parity regressions.

## AUTH-008 registration outbox (Option C) implementation verification (2026-12-05, local)

Implementation scope (owner-approved Option C): request path now validates + applies uniform REGISTER cooldown claim + encrypts registration payload + enqueues `REGISTRATION_OTP` outbox job + returns generic 200. No request-path account/pending lookups, no request-path password hashing, no request-path OTP creation/send. Worker decrypts payload, enforces eligibility (existing user / existing pending email / phone conflict / duplicate race => NOOP, clear payload), hashes password in worker, creates pending+OTP only for eligible new registration, handles external-email-blocked by creating session without send, retries safely, clears payload on sent/dead-letter.

| Scope | Exact command / working directory | Result | Notes |
|---|---|---|---|
| Focused auth/OTP regressions (includes AUTH-008 worker/request-path cases) | `npx vitest run tests/customerAuth.test.ts tests/otp.test.ts tests/auth.otp.security.regression.test.ts` (`backend/`) | PASS, 3 files / 95 passed, 0 failed; exit 0 (`VITEST_EXIT:0`) | Local. MongoDB Memory Server/mocks. Covers generic response, uniform cooldown, no request-path sync send side effect, worker NOOP for existing user/pending/phone conflict, UAT/email-blocked worker session creation without external send, payload cleanup on sent paths. |
| Backend TypeScript | `npx tsc --noEmit` (`backend/`) | PASS, exit 0 (`TSC_EXIT:0`) | After source edits. |
| Root TypeScript | `npx tsc --noEmit` (repo root) | PASS, exit 0 (`TSC_EXIT:0`) | No frontend source change. |
| Diff whitespace/sanity | `git diff --check` (repo root) | PASS, exit 0 (`GIT_DIFF_CHECK_EXIT:0`) | LF/CRLF warnings only (pre-existing). |
| Full backend suite (original background shell `sh_2475c80e8002PEJLQDDHS4ojNJ`) | `cd "C:\Users\Admin\Documents\bakery-ecommerce\backend"; npx vitest run; echo "VITEST_EXIT:$LASTEXITCODE"` (`backend/`) | PASS, 63 test files passed / 813 tests passed / 0 failed / 0 skipped; `VITEST_EXIT:0` | Vitest v5.0.5. Duration 606.28s. Local MongoDB Memory Server/mocked provider paths per tests; no staging/production/provider/DB proof. |

Evidence boundary: local tests only; no staging/production/provider/DB proof. No constant-time proof. AUTH-008 remains PARTIAL; GATE 3 / GATE 5 remain NOT SATISFIED.

## AUTH-008 F1 cooldown-claim leak fix verification (2026-12-05, local)

Scope: AUTH-008 F1 only (no F2/F3/F4 changes). `registerCustomer` now releases an acquired REGISTER cooldown claim (claimId-scoped) on unexpected post-claim exceptions before successful enqueue/commit (e.g., encrypt/normalize failure), while preserving generic 200 and not releasing after successful enqueue+commit.

| Scope | Exact command / working directory | Result | Notes |
|---|---|---|---|
| Focused customerAuth + OTP regressions | `npx vitest run tests/customerAuth.test.ts tests/otp.test.ts` (`backend/`) | PASS, 2 files / 82 passed, 0 failed; exit 0 (`VITEST_EXIT:0`) | Includes F1 regressions: encryption failure returns generic 200, no outbox job created, claim released, subsequent request not blocked; claim release scoped (other email's claim unaffected); successful enqueue still commits cooldown (next request 429). |
| Backend TypeScript | `npx tsc --noEmit` (`backend/`) | PASS, exit 0 (`TSC_EXIT:0`) |  |
| Root TypeScript | `npx tsc --noEmit` (repo root) | PASS, exit 0 (`TSC_EXIT:0`) |  |
| Diff whitespace/sanity | `git diff --check` (repo root) | PASS, exit 0 (`GIT_DIFF_CHECK_EXIT:0`) | LF/CRLF warnings only (pre-existing). |

Evidence boundary: local only. Full backend suite not rerun (prior evidence 63 files / 813 passed / 0 failed / `VITEST_EXIT:0` remains the latest full-suite record). AUTH-008 remains PARTIAL; F2-F8 remain open; GATE 3 / GATE 5 remain NOT SATISFIED.

## AUTH-008 F2 crash-safe recovery verification (2026-12-05, local)

Scope: AUTH-008 F2 only (no F3-F8 changes). Added `sourceIdempotencyKey` (optional) to `PendingRegistration` to bind a pending record to the outbox job that created it. Worker recovery: if pending exists with same sourceIdempotencyKey and active OTP session exists => NOOP mark SENT (no regenerate/resend). If same-workflow pending exists but no active OTP session (orphan crash window) => first-time OTP issuance/send for same workflow only. Unrelated/older pending (missing/different key) => NOOP (no takeover). Expired same-workflow pending not revived.

| Scope | Exact command / working directory | Result | Notes |
|---|---|---|---|
| Focused registration/outbox/OTP regressions | `npx vitest run tests/customerAuth.test.ts tests/otp.test.ts tests/auth.otp.security.regression.test.ts tests/notificationOutbox.test.ts` (`backend/`) | PASS, 4 files / 132 passed, 0 failed; exit 0 (`VITEST_EXIT:0`) | Includes F2: orphan same-workflow pending (no OTP session) recovers with first-time OTP issuance; unrelated pending not taken over; same-workflow with existing OTP session not resent; expired same-workflow pending not revived. Existing F1 regressions remain passing. |
| Backend TypeScript | `npx tsc --noEmit` (`backend/`) | PASS, exit 0 (`TSC_EXIT:0`) |  |
| Root TypeScript | `npx tsc --noEmit` (repo root) | PASS, exit 0 (`TSC_EXIT:0`) |  |
| Diff whitespace/sanity | `git diff --check` (repo root) | PASS, exit 0 (`GIT_DIFF_CHECK_EXIT:0`) | LF/CRLF warnings only (pre-existing). |

Evidence boundary: local only. Full backend suite not rerun. Prior full-suite evidence remains 63 files / 813 passed / 0 failed / `VITEST_EXIT:0`. Remaining ambiguity: provider-accepted-but-worker-crash-before-markSent cannot be proven exactly-once without provider idempotency; F3/F4 remain open. AUTH-008 remains PARTIAL; GATE 3 / GATE 5 NOT SATISFIED.

## AUTH-008 F3 email completion safety verification (2026-12-05, local)

Scope: AUTH-008 F3 only. Email success path now checks markSent result and handles thrown markSent errors. On provider-accepted-but-SENT-persistence-failure it attempts RECONCILIATION_REQUIRED hold (same worker/lease ownership) and does not log/report SENT; does not mark FAILED/retry itself. If hold cannot be persisted (e.g. stale worker lost ownership), it logs and returns without overwriting newer worker state.

| Scope | Exact command / working directory | Result | Notes |
|---|---|---|---|
| Focused outbox/registration/OTP regressions | npx vitest run tests/notificationOutbox.test.ts tests/customerAuth.test.ts tests/otp.test.ts tests/auth.otp.security.regression.test.ts (backend/) | PASS, 4 files / 134 passed, 0 failed; exit 0 (VITEST_EXIT:0) | Includes F3: stale-worker markSent failure does not overwrite newer worker state / no false SENT; markSent throw with owned lease persists RECONCILIATION_REQUIRED hold. F1/F2 regressions remain passing. |
| Backend TypeScript | npx tsc --noEmit (backend/) | PASS, exit 0 (TSC_EXIT:0) | |
| Root TypeScript | npx tsc --noEmit (repo root) | PASS, exit 0 (TSC_EXIT:0) | |
| Diff whitespace/sanity | git diff --check (repo root) | PASS, exit 0 (GIT_DIFF_CHECK_EXIT:0) | LF/CRLF warnings only (pre-existing). |

Evidence boundary: local only. Full backend suite not rerun. Prior full-suite evidence remains 63 files / 813 passed / 0 failed / VITEST_EXIT:0. Remaining ambiguity: if stale worker cannot persist reconciliation hold, job may remain PROCESSING until lease recovery and could be retried (possible duplicate send) - not auto-resent by F3 path itself. F4-F8 remain open. AUTH-008 PARTIAL; GATE 3 / GATE 5 NOT SATISFIED.

## AUTH-008 F4 same-workflow OTP reuse / session-before-send verification (2026-12-05, local)

Scope: AUTH-008 F4 only. Registration OTP generated in controller and stored in encrypted payload (same OTP for workflow). Worker persists OTP session before external send; does not delete pending/session on send failure; reuses same OTP on retry. deliveryAttemptedAt marker guards ambiguous re-send (provider accepted/crash ambiguity => reconciliation hold on retry when session exists+attempt marker set); provider-not-accepted clears marker for safe same-OTP retry.

| Scope | Exact command / working directory | Result | Notes |
|---|---|---|---|
| Focused outbox/registration/OTP regressions | npx vitest run tests/customerAuth.test.ts tests/otp.test.ts tests/auth.otp.security.regression.test.ts tests/notificationOutbox.test.ts (backend/) | PASS, 4 files / 134 passed, 0 failed; exit 0 (VITEST_EXIT:0) | Updated F2/F4 regressions: failed provider delivery preserves pending+session for same-OTP retry (no pending deletion); same-workflow session-exists/no-attempt-marker recovers delivery with same OTP; F3 stale-worker ownership test aligned with pre-send ownership guard. |
| Backend TypeScript | npx tsc --noEmit (backend/) | PASS, exit 0 (TSC_EXIT:0) | |
| Root TypeScript | npx tsc --noEmit (repo root) | PASS, exit 0 (TSC_EXIT:0) | |
| Diff whitespace/sanity | git diff --check (repo root) | PASS, exit 0 (GIT_DIFF_CHECK_EXIT:0) | LF/CRLF warnings only (pre-existing). |

Evidence boundary: local only. Full backend suite not rerun. Prior full-suite evidence remains 63 files / 813 passed / 0 failed / VITEST_EXIT:0. Remaining ambiguity: provider-throw/accepted-crash after attempt marker can produce reconciliation hold (no blind resend) but also blocks automatic retry; exactly-once delivery not guaranteed. F5-F8 remain open. AUTH-008 PARTIAL; GATE 3 / GATE 5 NOT SATISFIED.
## AUTH-008 F5 duplicate-safe outbox enqueue verification (2026-12-05, local)

Scope: AUTH-008 F5 only. enqueueNotification now treats Mongo E11000 duplicate-key conflicts on idempotencyKey as duplicate (returns enqueued:false, duplicate:true) after confirming existing idempotency row; unrelated E11000/other errors remain failures.

| Scope | Exact command / working directory | Result | Notes |
|---|---|---|---|
| Focused outbox enqueue regressions | npx vitest run tests/notificationOutbox.test.ts -t "enqueueNotification|F5" (backend/) | PASS, 1 file / 8 passed, 29 skipped; exit 0 (VITEST_EXIT:0) | Covers concurrent same-idempotency enqueue, E11000 idempotency race treated as duplicate, unrelated E11000 not treated as duplicate. |
| Focused outbox/registration/OTP regressions | npx vitest run tests/notificationOutbox.test.ts tests/customerAuth.test.ts tests/otp.test.ts tests/auth.otp.security.regression.test.ts (backend/) | PASS, 4 files / 137 passed, 0 failed; exit 0 (VITEST_EXIT:0) | No regression in existing F1-F4/Auth-OTP behavior. |
| Backend TypeScript | npx tsc --noEmit (backend/) | PASS, exit 0 (TSC_EXIT:0) | |
| Diff whitespace/sanity | git diff --check (repo root) | PASS, exit 0 (GIT_DIFF_CHECK_EXIT:0) | LF/CRLF warnings only (pre-existing). |

Evidence boundary: local only. Full backend suite not rerun. Prior full-suite evidence remains 63 files / 813 passed / 0 failed / VITEST_EXIT:0. AUTH-008 PARTIAL; GATE 3 / GATE 5 NOT SATISFIED.
## AUTH-008 F6 ineffective OTP-session cooldown check (registration) verification (2026-12-05, local)

Scope: AUTH-008 F6 only. Removed redundant checkOtpCooldown (OTP-session recency) pre-check from async registration path; atomic claimOtpSendCooldown remains authoritative. checkOtpCooldown remains in use for sendOtp and forgotPassword flows (unchanged).

| Scope | Exact command / working directory | Result | Notes |
|---|---|---|---|
| Focused auth/OTP regressions | npx vitest run tests/customerAuth.test.ts tests/otp.test.ts tests/auth.otp.security.regression.test.ts (backend/) | PASS, 3 files / 100 passed, 0 failed; exit 0 (VITEST_EXIT:0) | Registration uniform cooldown still enforced by atomic claim (existing F1/F4/F2 tests). Other OTP flows unchanged. |
| Backend TypeScript | npx tsc --noEmit (backend/) | PASS, exit 0 (TSC_EXIT:0) | |
| Diff whitespace/sanity | git diff --check (repo root) | PASS, exit 0 (GIT_DIFF_CHECK_EXIT:0) | LF/CRLF warnings only (pre-existing). |

Evidence boundary: local only. AUTH-008 PARTIAL; GATE 3 / GATE 5 NOT SATISFIED.
## AUTH-008 F7 encrypted registration payload retention verification (2026-12-05, local)

Scope: AUTH-008 F7 only. Cleared encrypted registration/reset payload (params) on terminal RECONCILIATION_REQUIRED transitions (ownership-guarded), matching existing SENT/DEAD_LETTER clearing. RETRYING still retains payload for decryption/retry.

| Scope | Exact command / working directory | Result | Notes |
|---|---|---|---|
| Focused outbox/registration/OTP regressions | npx vitest run tests/notificationOutbox.test.ts tests/customerAuth.test.ts tests/otp.test.ts tests/auth.otp.security.regression.test.ts (backend/) | PASS, 4 files / 137 passed, 0 failed; exit 0 (VITEST_EXIT:0) | Reconciliation-hold test asserts params cleared on terminal reconciliation. |
| Backend TypeScript | npx tsc --noEmit (backend/) | PASS, exit 0 (TSC_EXIT:0) | |
| Diff whitespace/sanity | git diff --check (repo root) | PASS, exit 0 (GIT_DIFF_CHECK_EXIT:0) | LF/CRLF warnings only (pre-existing). |

Evidence boundary: local only. Payload still retained during RETRYING window (required for retry). AUTH-008 PARTIAL; GATE 3 / GATE 5 NOT SATISFIED.
## AUTH-008 F8 decrypted payload validation / state-transition hardening verification (2026-12-05, local)

Scope: AUTH-008 F8 only. Added worker-side shape validation for decrypted registration payload (name/phone/password/OTP/email format) before any DB/provider action. No transaction redesign.

| Scope | Exact command / working directory | Result | Notes |
|---|---|---|---|
| Focused F8 test | npx vitest run tests/notificationOutbox.test.ts -t "F8" (backend/) | PASS, 1 file / 1 passed, 37 skipped; exit 0 (VITEST_EXIT:0) | Invalid decrypted payload (bad phone) => no send, no PendingRegistration, no OtpSession. |
| Focused outbox/registration/OTP regressions | npx vitest run tests/customerAuth.test.ts tests/otp.test.ts tests/auth.otp.security.regression.test.ts tests/notificationOutbox.test.ts (backend/) | PASS, 4 files / 138 passed, 0 failed; exit 0 (VITEST_EXIT:0) | No F1-F7 regression observed. |
| Backend TypeScript | npx tsc --noEmit (backend/) | PASS, exit 0 (TSC_EXIT:0) | |
| Diff whitespace/sanity | git diff --check (repo root) | PASS, exit 0 (GIT_DIFF_CHECK_EXIT:0) | LF/CRLF warnings only (pre-existing). |

Evidence boundary: local only. State transitions remain non-atomic (no Mongo transaction). AUTH-008 PARTIAL; GATE 3 / GATE 5 NOT SATISFIED.

## AUTH-008 consolidated evidence reconciliation (2026-12-05, local, docs-only)

Scope: documentation reconciliation only (no code/test edits, no DB/provider/staging/production operations). Consolidates latest review against local uncommitted AUTH-008 Option C + F1-F8 implementation.

| Scope | Exact command / working directory | Result | Notes |
|---|---|---|---|
| Notification outbox regressions (reported earlier; not freshly rerun during this docs task) | `npx vitest run tests/notificationOutbox.test.ts` (`backend/`) | PASS, **46 passed, 0 failed**; exit 0 (`VITEST_EXIT:0`) | Local. Includes F3/F4/F5/F7/F8 coverage present in current worktree; F8 test is in `describe("AUTH-008 F8 registration payload validation")` (`backend/tests/notificationOutbox.test.ts`). |
| Related auth/OTP/security regressions (reported earlier; not freshly rerun during this docs task) | `npx vitest run tests/customerAuth.test.ts tests/otp.test.ts tests/auth.otp.security.regression.test.ts tests/securityRemediation.s01s02.test.ts` (`backend/`) | PASS, **4 files, 108 passed, 0 failed**; exit 0 (`VITEST_EXIT:0`) | Local. |
| Backend TypeScript (reported earlier; not freshly rerun during this docs task) | `npx tsc --noEmit` (`backend/`) | PASS, exit 0 (`BACKEND_TSC_EXIT:0`) |  |
| Root TypeScript (reported earlier; not freshly rerun during this docs task) | `npx tsc --noEmit` (repo root) | PASS, exit 0 (`ROOT_TSC_EXIT:0`) |  |
| Diff whitespace/sanity (reported earlier; not freshly rerun during this docs task) | `git diff --check` (repo root) | PASS, exit 0 (`GIT_DIFF_CHECK_EXIT:0`) | LF/CRLF warnings only. |

Historical/stale (not current for latest worktree): full backend suite **63 files / 813 passed / 0 failed / VITEST_EXIT:0** (Vitest v5.0.5) was recorded earlier and is stale relative to later F4 timeout/ambiguity hardening and test changes.

F1-F8 consolidated review (code inspection + local tests): F1 PARTIAL; F2 PARTIAL; F3 PARTIAL; F4 PARTIAL; F5 PASS (local/scoped, DB unique index assumed); F6 PARTIAL; F7 PARTIAL; F8 PARTIAL. Proof gaps remain (failure injection, concurrency/races, worker crash/lease recovery, real provider behavior, staging DB/index verification).

F4 ambiguity clarification (local code): `sendOtpEmail` returns typed `EmailDeliveryResult`. Brevo timeout/transport/abort exceptions are classified as **ambiguous** for registration OTP delivery. REGISTRATION_OTP worker must not clear `deliveryAttemptedAt` and must not blindly retry/resend after ambiguous outcome; it records reconciliation hold (ownership-guarded). Explicit provider rejection remains retryable using the same OTP. No exactly-once delivery guarantee.

Residual risk (outside registration-F4 scope): PASSWORD_RESET_OTP outbox path does not apply registration-specific ambiguous-delivery reconciliation marker/hold logic; ambiguous provider outcomes may be treated as failed/retry there.

Evidence boundary: local code-inspection/test evidence only. No constant-time guarantee or timing proof. No staging DB isolation/index evidence, no provider sandbox acceptance/rejection/timeout evidence, no crash/recovery drills, no UAT, no written client sign-off. Owner-confirmed claims are not treated as independently verified. **AUTH-008 remains PARTIAL. GATE 3 remains NOT SATISFIED. GATE 5 remains NOT SATISFIED / NO-GO.**

## SEC-037 / SEC-038 index & infrastructure evidence reconciliation (2026-12-06, docs-only)

| Scope | Command / action | Result | Notes |
|---|---|---|---|
| SEC-037 read-only verification attempt | Local preflight + code/doc inspection + MCP resource listing (`tools.opencode.list_mcp_resources()` => no resources) | **BLOCKED** for live Atlas index options / Render mapping | No authorized Atlas metadata/API capability exposing `unique`/`expireAfterSeconds`; no secret-safe Render mapping capability. No DB connections/reads/writes; no index creation/modification; no provider/env/deploy actions. |
| SEC-038 documentation reconciliation | Edited only 4 authorized docs | PASS (docs updated) | No code/tests modified. |

Application-declared AUTH-008 index requirements (local models, not runtime-verified): `notificationoutboxes {idempotencyKey:1}` unique=true; `otpsendcooldowns {expiresAt:1}` expireAfterSeconds=0; `otpsessions {expiresAt:1}` expireAfterSeconds=0; `pendingregistrations {email:1}` unique=true; `pendingregistrations {expiresAt:1}` expireAfterSeconds=0. Index names `idempotencyKey_1`/`expiresAt_1`/`email_1` are expected Mongoose-generated names, not explicitly named in schema.

Infrastructure evidence remains unverified/blocked as recorded (actual Atlas options, Render URI->DB mapping, DB/cluster/project/account isolation). **AUTH-008 remains PARTIAL. GATE 3 remains NOT SATISFIED. GATE 5 remains NOT SATISFIED. Release verdict remains NO-GO.**


---

## SEC-041 post-SEC-040 full regression & workspace integrity audit (2026-12-06, local)

- **Workspace / Branch / HEAD:** `C:\Users\Admin\Documents\bakery-ecommerce` | `fix/public-product-api-security-pr5-ci-remediation` | `b5d0008fccf04b852f178f8ebab405ba12b66edc`
- **Git status count (before/after):** `58` -> `58` (only this pre-existing untracked test-results doc updated).

| Scope | Exact command | Exit code | Result |
|---|---|---|---|
| Backend TypeScript | `pnpm -C backend run typecheck` (`tsc --noEmit`) | `0` | PASS |
| Root TypeScript | `pnpm exec tsc --noEmit` | `0` | PASS |
| Frontend Production Build | `pnpm run build` (CI env vars, `next build`) | `0` | PASS (`1m 39s`, `40/40` static pages) |
| Diff hygiene | `git diff --check` | `0` | PASS (LF/CRLF warnings only) |
| Full Backend Vitest *(sandboxed)* | `pnpm -C backend test` (`BypassSandbox: false`) | `1` | `35 failed | 28 passed (63)` / `7 failed | 206 passed (213)`; 33 DB-backed suites failed in setup (`0 test`) inside restricted sandbox + 7 `sendOtpEmail` return-shape assertion failures |
| Full Backend Vitest *(full env)* | `pnpm -C backend test` (`BypassSandbox: true`) | `1` | **60/63 files passed, 3 failed; 834/842 tests passed, 8 failed, 0 skipped** (`500.29s`). All security suites (`customerAuth`, `otp`, `notificationOutbox`, `auth.otp.security.regression`, `payment`, `productController`, `securityRemediation.s01s02`) passed; all 8 failures are unit assertions expecting boolean from `sendOtpEmail` instead of `{ ok, reason }` (`emailService.test.ts`: 6, `emailSafetyLogging.unit.test.ts`: 1, `uatSafeMode.test.ts`: 1). |

**Gate & Verdict Impact:** SEC-040 `PASSWORD_RESET_OTP` hardening is verified in source and `notificationOutbox.test.ts` / `auth.otp.security.regression.test.ts`, **but** full backend suite exits `1` due to 8 stale boolean assertions on `sendOtpEmail`. **AUTH-008 remains PARTIAL; GATE 3 / GATE 5 remain NOT SATISFIED; Release verdict remains NO-GO.**

---

## SEC-042 email delivery result contract test remediation (2026-12-06, local)

- **Root cause:** `sendOtpEmail` (`backend/src/services/emailService.ts`) returns typed `EmailDeliveryResult` (`{ ok: true }` or `{ ok: false, reason: "suppressed" | "not_configured" | "provider_rejected" | "ambiguous" }`), while 8 legacy assertions in 3 test files still asserted boolean `true`/`false`. All production callers (`customerAuthController.ts:750`, `notificationOutboxService.ts:775,983`) already inspect `.ok` / `.reason` properly.
- **Files updated:** `backend/tests/emailService.test.ts` (6 assertions), `backend/tests/emailSafetyLogging.unit.test.ts` (1 assertion), `backend/tests/uatSafeMode.test.ts` (1 assertion). SEC-041 failure history preserved above.

| Scope | Exact command | Exit code | Duration | Result |
|---|---|---|---|---|
| 3 targeted test files | `pnpm -C backend exec vitest run tests/emailService.test.ts tests/emailSafetyLogging.unit.test.ts tests/uatSafeMode.test.ts` (`BypassSandbox: true`) | `0` | `4.56s` | **3/3 files passed, 39/39 tests passed** (`0` failed, `0` skipped) |
| Full Backend Vitest Suite | `pnpm -C backend test` (`vitest run`, `BypassSandbox: true`) | `0` | `354.01s` | **63/63 files passed, 842/842 tests passed** (`0` failed, `0` skipped) |
| Backend TypeScript | `pnpm -C backend run typecheck` (`tsc --noEmit`) | `0` | — | **PASS** |
| Root TypeScript | `pnpm exec tsc --noEmit` | `0` | — | **PASS** |
| Diff hygiene | `git diff --check` | `0` | — | **PASS** (LF/CRLF warnings only) |

**Gate & Verdict Impact:** **AUTH-008 remains PARTIAL; GATE 3 remains NOT SATISFIED; GATE 5 remains NOT SATISFIED; Release verdict remains NO-GO.**
