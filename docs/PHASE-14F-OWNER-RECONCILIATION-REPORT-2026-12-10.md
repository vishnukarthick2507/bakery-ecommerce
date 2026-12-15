# Phase 14F — Owner Reconciliation and Release Candidate Formation

**Date:** 2026-12-10  
**Branch:** `fix/public-product-api-security-pr5-ci-remediation`  
**HEAD:** `b5d0008fccf04b852f178f8ebab405ba12b66edc`  
**Disposition:** Investigation only. No release candidate exists. No existing worktree file was changed by this phase; this report is the only new file.

## 1. Exact Git baseline

Read-only commands used: `git status --short`, `git status --short --untracked-files=all`, `git diff --name-status`, `git diff --cached --name-status`, `git diff --stat`, `git diff --numstat`, and `git diff --summary`.

| Status | Count | Evidence |
|---|---:|---|
| Modified tracked paths | 59 | `git status --short` and `git diff --name-status` |
| Untracked status entries | 78 | `git status --short`; some are directory entries because Git collapses untracked directories |
| Deleted tracked paths | 1 | `middleware.ts` |
| Staged paths | 0 | `git diff --cached --name-status` empty |
| Renames/copies | 0 | No rename/copy in `git diff --summary` or name-status |
| Total status entries | 138 | 59 + 78 + 1 |

The expanded `--untracked-files=all` view enumerates files nested under `.clinerules/`, `app/account/addresses/`, `docs/operations/`, `docs/owner-evidence/`, `docs/project-management/`, and `public/fonts/`. The baseline count above follows the ordinary status view, whose directory collapsing accounts for the discrepancy between status entries and physical files. `git diff --stat` reports 60 tracked file changes including deletion, with 6,314 insertions and 1,086 deletions. These are repository state facts, not attribution of authorship.

## 2. Per-path inventory and owner decision register

Recommendations are provisional owner decisions, not actions. `RETAIN` means preserve and include in review of the related feature group; it does not mean verified or release-ready. `INVESTIGATE` means do not include/exclude until the listed uncertainty is resolved. `DEFER` means documentation/evidence can be considered separately from application candidate content. No file is recommended `EXCLUDE`: the available evidence does not prove any existing path is disposable or unrelated.

### Customer application and checkout UI

For each listed modified source path: category is frontend TypeScript/TSX; dependencies are the related backend route/API contracts, shared auth/cart helpers and paired browser tests; excluding a path can break the customer journey or leave a test targeting old behavior. Evidence: tracked diff reviewed; API references and corresponding tests exist. Recommendation applies per path.

| Path | Status | Related feature / evidence | Recommendation |
|---|---|---|---|
| `app/account/orders/[orderNumber]/page.tsx` | M | Customer order detail/cancellation; calls order cancellation API; `backend/src/controllers/orderController.ts`, `backend/src/routes/orderRoutes.ts` | RETAIN |
| `app/account/page.tsx` | M | Account sign-out/cart event and saved-address entry; imports `lib/cart-storage.ts`, new address page | INVESTIGATE — diff contains mojibake in visible loading/redirect text and BOM change |
| `app/account/addresses/` | ?? directory | New saved-address UI; nested `page.tsx` uses `/api/auth/addresses`; depends on customer auth controller/routes and User address schema | RETAIN, verify UI/API contract and auth tests |
| `app/checkout/page.tsx` | M | Checkout validation, order/payment flow; connected to order/payment APIs and cart state; checkout E2E files | INVESTIGATE — extensive changes and mojibake visible strings |
| `components/cart/cart-provider.tsx` | M | Cart persistence and guest/customer synchronization; depends on `lib/cart-storage.ts`, customer auth and `tests/e2e/cart-login-sync.spec.ts` | RETAIN, verify merge semantics |
| `components/customer/auth-form.tsx` | M | Customer auth, OTP and safe `next` redirect; depends on safe redirect helper and auth endpoints | INVESTIGATE — diff includes mojibake and updated redirect links |
| `app/layout.tsx` | M | Root metadata/font/layout; depends on font assets/config | RETAIN, build verification required |
| `app/robots.ts` | M | SEO crawler policy; paired sitemap behavior | RETAIN |
| `app/sitemap.ts` | M | Public sitemap route; depends on `backend/src/sitemapData.ts` and sitemap tests | RETAIN |
| `backend/src/sitemapData.ts` | ?? file | Sitemap data helper, source category; `backend/tests/sitemap.test.ts` | RETAIN |

### Admin application

| Path | Status | Category, dependency, evidence and exclusion risk | Recommendation |
|---|---|---|---|
| `app/admin/customers/page.tsx` | M | Admin frontend source; changed customer listing/search/pagination/status controls; depends on `backend/src/controllers/adminCustomerController.ts`, admin auth/layout and admin tests. Exclusion risks UI/API mismatch. Tracked diff reviewed. | RETAIN; verify response contract and authorization in candidate tests |
| `backend/src/controllers/adminCustomerController.ts` | M | Backend source; customer admin listing/mutation behavior; paired with admin UI and `backend/tests/adminAuth.test.ts`. Diff is small relative to frontend. | RETAIN |
| `backend/tests/adminAuth.test.ts` | M | Test source for admin authorization/customer functionality; uses existing backend test app/fixtures. | RETAIN |

### Authentication, security, cart identity and database startup

| Path | Status | Category / dependencies / evidence / exclusion risk | Recommendation |
|---|---|---|---|
| `backend/src/controllers/customerAuthController.ts` | M | Backend authentication/OTP/address handlers; depends on User, PendingRegistration, OTP/outbox services, routes, Mongo transactions and auth tests. Large 446-line addition; exclusion breaks several customer features. | INVESTIGATE then retain as one reviewed auth group |
| `backend/src/middleware/auth.ts` | M | Backend auth/security source; consumed by protected routes; tests in auth/admin/order/upload groups. | RETAIN |
| `backend/src/middleware/rateLimit.ts` | M | Backend rate-limit middleware; route dependencies and upload/auth tests. | RETAIN |
| `backend/src/models/PendingRegistration.ts` | M | Auth persistence model; required by registration controller and customer auth tests. | RETAIN |
| `backend/src/models/User.ts` | M | Shared identity/address schema; customer/admin/cart behavior. Broad dependency surface. | INVESTIGATE then retain with schema migration/compatibility review |
| `backend/src/routes/authRoutes.ts` | M | Auth/address route registration; binds new controller handlers and auth middleware. | RETAIN |
| `backend/src/services/otpService.ts` | M | OTP delivery integration contract; paired with email service, outbox and OTP tests. Return contract changed. | RETAIN, verify all callers/mocks |
| `backend/src/services/otpEmailEnvelope.ts` | ?? file | New encrypted OTP email payload utility; required by notification outbox and security regressions; depends on encryption keyring configuration and legacy compatibility. | INVESTIGATE; cryptographic/key-rotation review required |
| `backend/src/server.ts` | M | Backend startup/readiness/outbox wiring; depends on DB helper, webhook-index readiness, workers and graceful shutdown. High integration risk. | INVESTIGATE then retain with startup/readiness tests |
| `backend/src/config/db.ts` | M | Database connection/degraded-mode behavior; server and UAT safety tests. Changed failure semantics; exclusion can prevent startup/readiness contract. | RETAIN, review fail-closed behavior |
| `backend/tests/authTestApp.ts` | M | Shared isolated test harness; dependency for auth/security tests. | RETAIN with dependent suites |
| `backend/tests/customerAuth.test.ts` | M | Customer auth/OTP/address regression coverage; DB fixtures and auth routes/models. Large test expansion. | RETAIN |
| `backend/tests/otp.test.ts` | M | OTP behavior tests; service return contract changed. | RETAIN |
| `backend/tests/uatSafeMode.test.ts` | M | Safety-mode test adjustments; validates side-effect blocking/DB behavior. | RETAIN |
| `backend/tests/securityRemediation.s01s02.test.ts` | M | Security tests/mocks updated for email result contract. | RETAIN; confirm behavior assertions were not weakened |
| `backend/tests/auth.otp.security.regression.test.ts` | ?? file | New OTP enumeration/envelope/rotation regression suite; depends on test DB and `otpEmailEnvelope.ts`. | RETAIN |
| `backend/tests/safeRedirect.test.ts` | ?? file | Safe redirect helper tests; depends on `lib/safe-redirect.mts` and customer auth UI. | RETAIN |
| `lib/safe-redirect.mts` | ?? file | Frontend redirect validation helper; `components/customer/auth-form.tsx` and unit test dependency. | RETAIN |
| `AGENTS.md` | M | Repository rules/configuration documentation; 56 added lines. `.clinerules/01-bluebell-project-rules.md` is also untracked and may duplicate it. | INVESTIGATE ownership, source-of-truth and duplication |
| `.clinerules/` | ?? directory | Contains `01-bluebell-project-rules.md`; agent configuration/documentation, not runtime source. | INVESTIGATE scope and owner; exclude from app bundle only if owner agrees |

### Order, payment, inventory and webhook readiness

These files form an inseparable high-risk group: payment controller + durable webhook ledger + unique index readiness + server startup + order routes/controllers + fixtures/tests. Excluding only one may invalidate the amount/currency invariant, event idempotency, health state or regression evidence. Local history reports prior payment verification, but all candidate tests must rerun on the assembled SHA.

| Path | Status | Category / feature evidence | Recommendation |
|---|---|---|---|
| `backend/src/controllers/paymentController.ts` | M | Payment/webhook backend source; 528-line diff; paired with payment suite and ledger/readiness model | INVESTIGATE full review, then retain intact |
| `backend/src/controllers/orderController.ts` | M | Order creation/cancellation/payment reconciliation and inventory transitions; paired with order/fulfillment/payment tests | INVESTIGATE full transaction review, then retain |
| `backend/src/routes/orderRoutes.ts` | M | Order route/auth/idempotency bindings for controller | RETAIN with controller |
| `backend/src/models/RazorpayWebhookEvent.ts` | ?? file | New durable webhook idempotency/processing ledger; payment controller and `sec043`/readiness tests | RETAIN with payment group |
| `backend/src/config/razorpayWebhookIndexReadiness.ts` | ?? file | New read-only required unique-index check; server health, model, payment flow and readiness tests | RETAIN with payment group |
| `backend/tests/payment.test.ts` | M | Payment/webhook regression fixture/assertions; 1,208 added diff lines; exercises signed event and state invariants | INVESTIGATE full test diff; retain paired with implementation |
| `backend/tests/fulfillment.test.ts` | M | Fulfillment/cancellation/inventory test source; order transaction dependency | RETAIN |
| `backend/tests/orderValidation.test.ts` | M | Order validation/regression test source; order controller and fixtures | RETAIN |
| `backend/tests/orderSecurityRegression.test.ts` | ?? file | New ownership/idempotency/order security cases; isolated database/auth fixture | RETAIN |
| `backend/tests/db.connectDB.test.ts` | ?? file | New unit tests for DB connection helper; Mongoose and safety-mode mocked; does not prove hosted database isolation | RETAIN |
| `backend/tests/razorpayWebhookIndexReadiness.test.ts` | ?? file | Readiness/index and server integration tests; mocks DB index metadata | RETAIN |
| `backend/tests/server.readiness.test.ts` | ?? file | Backend readiness/server startup tests; mocked connection and readiness dependencies | RETAIN |
| `backend/tests/server.readiness.integration.test.ts` | ?? file | Readiness integration regression using real readiness module with mocked Mongo connection/index collection | RETAIN |
| `backend/tests/sec043.recovery.audit.test.ts` | ?? file | Outbox/webhook failure-recovery regression; new ledger/outbox models and services | RETAIN |
| `docs/project-management/RAZORPAY_WEBHOOK_INDEX_RUNBOOK.md` | nested under ?? `docs/project-management/` | Operational index runbook; requires owner review before any index mutation | DEFER from application artifact; preserve as operator evidence |

### Product, analytics and sitemap API

| Path | Status | Category / dependencies / evidence | Recommendation |
|---|---|---|---|
| `backend/src/controllers/productController.ts` | M | Product API/security source; paired with `backend/tests/productController.test.ts`, frontend listing and sitemap helper | RETAIN |
| `backend/src/controllers/analyticsController.ts` | M | Admin analytics source; paired with analytics date-range regression test | RETAIN |
| `backend/tests/productController.test.ts` | M | Product visibility/serialization tests; source controller | RETAIN |
| `backend/tests/analyticsDateRangeValidation.test.ts` | ?? file | New custom date range validation suite; controller test app/fixture | RETAIN |
| `backend/tests/sitemap.test.ts` | ?? file | Public route/origin sitemap helper tests | RETAIN |

### Custom cake, media uploads and integrations

| Path | Status | Category / dependencies / evidence / exclusion risk | Recommendation |
|---|---|---|---|
| `backend/src/controllers/customCakeController.ts` | M | Custom cake backend; depends on upload/reference handling and notification outbox; paired with custom cake tests | RETAIN |
| `backend/src/routes/customCakeRoutes.ts` | M | Custom cake endpoint/middleware bindings; controller/upload dependencies | RETAIN |
| `backend/tests/customCake.test.ts` | M | Custom cake regression suite; DB and controller fixture | RETAIN |
| `backend/src/services/cloudinary.ts` | M | Media integration source; signature/upload and external-call behavior; paired with upload/custom-cake tests | INVESTIGATE security/redaction and provider contract, then retain |
| `backend/src/routes/customerUploadRoutes.ts` | M | Customer upload route and auth binding; Cloudinary service/tests | RETAIN |
| `backend/src/routes/uploadRoutes.ts` | M | Admin upload route/auth binding; Cloudinary service/tests | RETAIN |
| `backend/tests/customerUpload.test.ts` | M | Customer upload API test coverage | RETAIN |
| `backend/tests/upload.test.ts` | M | Admin upload signature/rate-limit regression | RETAIN |
| `backend/src/models/NotificationOutbox.ts` | M | Persistent email/WhatsApp job model; shared outbox service and tests | RETAIN with outbox service |
| `backend/src/services/notificationOutboxService.ts` | M | Large outbox/retry/lease/idempotency integration; email/WhatsApp and DB behavior | INVESTIGATE lifecycle/idempotency and side-effect safety, then retain |
| `backend/src/services/emailService.ts` | M | Email delivery/result contract and recipient behavior; callers/tests changed | INVESTIGATE provider-failure semantics, then retain |
| `backend/tests/notificationOutbox.test.ts` | M | Outbox persistence/retry/dead-letter regression suite | RETAIN |
| `backend/tests/notificationOutboxEmailWhatsAppIndependence.unit.test.ts` | M | Channel isolation/unit regression | RETAIN |
| `backend/tests/emailService.test.ts` | M | Email result behavior tests | RETAIN |
| `backend/tests/emailSafetyLogging.unit.test.ts` | M | Redacted logging regression | RETAIN |
| `backend/tests/payment.logging.redaction.test.ts` | ?? file | Payment logging redaction unit/integration suite | RETAIN |
| `tests/e2e/custom-cake-form-navigation.spec.ts` | M | Browser test moved to shared isolated fixture; custom cake UI behavior | INVESTIGATE — diff also contains mojibake arrow expectation |

### Cart and browser test infrastructure

| Path | Status | Category / dependencies / evidence | Recommendation |
|---|---|---|---|
| `lib/cart-storage.ts` | ?? file | Cart persistence sanitization/merge helpers; cart provider and cart E2E tests | RETAIN |
| `playwright.isolated.config.ts` | ?? file | Isolated Playwright config, mock API and network guard; selected E2E specs and local Next server | RETAIN; local execution previously blocked on pnpm/Chromium |
| `tests/e2e/fixtures.ts` | ?? file | Shared browser fixtures, API stubs, network isolation/assertions; all migrated E2E specs depend on it | RETAIN |
| `tests/e2e/mock-api-server.mjs` | ?? file | Loopback mock backend for isolated browser tests; config startup dependency | RETAIN |
| `tests/e2e/no-external-network.cjs` | ?? file | Node outbound network guard; isolated config injects it | RETAIN; review guard bypass surface |
| `tests/e2e/bluebell.spec.ts` | M | Existing browser suite changes; fixture integration and customer flows | RETAIN, rerun |
| `tests/e2e/cart-consistency.spec.ts` | M | Cart browser regression; cart storage/provider | RETAIN, rerun |
| `tests/e2e/checkout-delivery-address-validation.spec.ts` | M | Checkout validation tests; checkout component/mock API | INVESTIGATE mojibake regex updates; retain intended assertions |
| `tests/e2e/customer-admin-isolation.spec.ts` | M | Auth separation and network isolation; admin/customer routes | RETAIN |
| `tests/e2e/cart-login-sync.spec.ts` | ?? file | Guest-to-customer cart sync regression | RETAIN |
| `tests/e2e/checkout-mocked-payment.spec.ts` | ?? file | Mocked checkout payment/browser regression | RETAIN |
| `tests/e2e/customer-checkout-journey.spec.ts` | ?? file | Customer checkout browser flow | RETAIN |
| `tests/e2e/customer-order-history.spec.ts` | ?? file | Customer order history browser flow | RETAIN |

### Infrastructure, dependency state and generated files

| Path | Status | Category / evidence / exclusion risk | Recommendation |
|---|---|---|---|
| `package.json` | M | Root manifest; Next changed 16.3.3→16.4.5. CI uses pnpm. Exclusion without aligned lock can make install non-reproducible. | INVESTIGATE package/lock intent and compatibility |
| `pnpm-lock.yaml` | M | Root lock diff: 252 additions/279 deletions; transitive versions/resolutions changed. CI uses frozen pnpm lock. | INVESTIGATE as one pair with manifest; no install/audit this phase |
| `render.yaml` | M | Backend deployment config changes install command to `npm ci`; depends on backend package and `backend/package-lock.json`. | INVESTIGATE reason and environment impact; no hosted config proof |
| `next-env.d.ts` | M | Generated-style TypeScript file now references `.next/dev/types/...` instead of `.next/types/...`; local root typecheck passed previously, but clean CI/build portability unknown. | INVESTIGATE; regenerate/verify only on approved isolated candidate |
| `middleware.ts` | D | Tracked 106-line admin route protection deleted. Paired with untracked `proxy.ts` with substantially equivalent body. Excluding the proxy risks losing route gate; including without Next 16 config/build review risks unsupported convention. | INVESTIGATE as an inseparable move; owner approves and candidate build proves behavior |
| `proxy.ts` | ?? file | New route gate corresponding to deleted middleware; calls `/api/auth/verify`; relies on backend URL and JWT secret configuration. | INVESTIGATE paired with deletion and current Next guide/build |
| `vercel.json` | clean | Not a changed path. Static target config remains at HEAD; not evidence of hosted settings. | No decision |
| `backend/package.json`, `backend/package-lock.json` | clean | Not changed in this baseline; Render `npm ci` references backend lock. | No decision; verify exact CI/deploy model |

### Documentation, owner-evidence forms and project reports

The following are all untracked documentation paths (status `??`). Most are reports, plans, evidence requests or templates rather than runtime files. Dependencies are cross-references among phase reports, project-management records and source changes; excluding a report may lose audit provenance, while including all historic reports in a runtime candidate is unnecessary. Recommendation is **DEFER** from the application artifact but preserve and review for owner record-retention. For each path, category is documentation/report unless the filename identifies a template/runbook; evidence is path/name and contents must be owner-reviewed for consistency and sensitive material before publication.

**Top-level application/phase reports (DEFER):**

- `docs/ADMIN-APPLICATION-COMPLETION-REPORT-2026-12-10.md`
- `docs/MASTER-APPLICATION-COMPLETION-REPORT.md`
- `docs/MASTER-REQUIREMENTS-TO-COMPLETION-MATRIX.md`
- `docs/PHASE-13A-PRODUCTION-READINESS-GATE-ASSESSMENT.md`
- `docs/PHASE-13B-STAGING-ISOLATION-AND-OWNER-READINESS-PACKAGE.md`
- `docs/PHASE-13C-OWNER-EVIDENCE-REVIEW-AND-STAGING-ISOLATION-VERIFICATION.md`
- `docs/PHASE-13D-OWNER-AUTHORIZATION-AND-STAGING-TARGET-PREFLIGHT.md`
- `docs/PHASE-13E-INFRASTRUCTURE-EVIDENCE-COLLECTION-WORKSHEET.md`
- `docs/PHASE-13F-A-OWNER-EVIDENCE-REQUEST.md`
- `docs/PHASE-13F-INFRASTRUCTURE-EVIDENCE-GAP-CLOSURE.md`
- `docs/PHASE-13G-A-CONNECTED-ACCOUNT-INFRASTRUCTURE-EVIDENCE-REPORT.md`
- `docs/PHASE-13G-C-OWNER-EVIDENCE-COLLECTION-GUIDE.md`
- `docs/PHASE-13G-D-STAGING-SAFETY-SEMANTICS-AUDIT.md`
- `docs/PHASE-14A4-MASTER-PROJECT-COMPLETION-AUDIT.md`
- `docs/PHASE-14A4-PROGRESSIVE-COMPLETION-TRACKER.md`
- `docs/PHASE-14B-CUSTOM-CAKE-COMPLETION-REPORT-2026-12-10.md`
- `docs/PHASE-14C-CUSTOMER-APPLICATION-COMPLETION-REPORT-2026-12-10.md`
- `docs/PHASE-14D-RELEASE-READINESS-REPORT-2026-12-10.md`
- `docs/PHASE-14E-STAGING-EXECUTION-PREFLIGHT-2026-12-10.md`
- `docs/PROJECT-MASTER-FINALIZATION-TRACKER.md`

**Directory status entry `docs/operations/` (six runbooks; DEFER from app artifact, retain as operator docs):**

- `docs/operations/BACKUP-RESTORE.md`
- `docs/operations/DATABASE-ISOLATION.md`
- `docs/operations/DEPLOYMENT-ROLLBACK.md`
- `docs/operations/ENVIRONMENT-CONFIGURATION.md`
- `docs/operations/INCIDENT-RESPONSE.md`
- `docs/operations/STAGING-RELEASE-CHECKLIST.md`

**Directory status entry `docs/owner-evidence/` (templates; DEFER, retain as owner records):**

- `docs/owner-evidence/01-actual-database-names.md`
- `docs/owner-evidence/02-render-staging-atlas-mapping.md`
- `docs/owner-evidence/03-render-production-atlas-mapping.md`
- `docs/owner-evidence/04-database-role-scope-least-privilege.md`
- `docs/owner-evidence/05-atlas-network-access-0-0-0-0.md`
- `docs/owner-evidence/06-render-environment-groups.md`
- `docs/owner-evidence/07-staging-runtime-safety-settings.md`
- `docs/owner-evidence/08-vercel-production-mapping.md`
- `docs/owner-evidence/09-backup-restore-recovery-rollback.md`
- `docs/owner-evidence/10-read-only-staging-inspection-authorization.md`

**Directory status entry `docs/project-management/` (reports, trackers, plans and runbooks; DEFER from app artifact, preserve as records):**

- `docs/project-management/RAZORPAY_WEBHOOK_INDEX_RUNBOOK.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-100-FINAL-REPORT.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-100-HANDOVER.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-100-IMPLEMENTATION-LOG.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-100-INTEGRATION-STATUS.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-100-MASTER-TRACKER.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-100-OPEN-BLOCKERS.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-100-PREFLIGHT.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-100-SECURITY-REVIEW.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-100-STAGING-READINESS.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-100-TEST-RESULTS.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-103-APPROVAL-REQUESTS.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-103-BLOCKER-REGISTER.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-103-DEPENDENCY-MAP.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-103-EXECUTION-ROADMAP.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-103-FINAL-REPORT.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-104-CI-EVIDENCE.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-104-DEPLOYMENT-EVIDENCE.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-104-FINAL-REPORT.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-104-GITHUB-PR-REGISTER.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-104-RECONCILIATION-LOG.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-105-EXECUTION-AND-APPROVAL-PLAN.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-105-FINAL-REPORT.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-105-PR4-SECURITY-VERIFICATION-PLAN.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-105-PR5-FAILURE-ANALYSIS.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-105-PR6-LOCAL-DIFF-REVIEW.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-105-VERCEL-CONFIG-REVIEW.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-106-CORRECTED-DEPENDENCY-MAP.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-106-FINAL-REPORT.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-106-LOCAL-CHANGES-PRESERVATION.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-106-OWNER-DECISION-REGISTER.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-106-PR4-SECURITY-EVIDENCE.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-106-PR5-INDEPENDENT-VERIFICATION.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-106-PR6-INDEPENDENT-VERIFICATION.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-106-VERCEL-VARIABLE-DEPENDENCY-REVIEW.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-108-INDEPENDENT-CHANGE-REVIEW.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-108-TEST-VERIFICATION.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-109-FINAL-REPORT.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-110-FINAL-REPORT.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-110-ISOLATED-PR-PLAN.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-110-PR5-REMEDIATION-REVIEW.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-111-FINAL-REPORT.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-111-ISOLATED-DIFF-REVIEW.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-111-PREFLIGHT.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-111-PULL-REQUEST-AND-CI.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-111-TEST-RESULTS.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-112-BRANCH-COMPARISON.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-112-GIT-HISTORY.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-112-INTEGRATION-RECOMMENDATION.md`
- `docs/project-management/BLB-MASTER-100/BLB-MASTER-112-PREFLIGHT.md`
- `docs/project-management/BLB-MASTER-113/BLB-MASTER-113-DIFF-VERIFICATION.md`
- `docs/project-management/BLB-MASTER-113/BLB-MASTER-113-FINAL-REPORT.md`
- `docs/project-management/BLB-MASTER-113/BLB-MASTER-113-INTEGRATION-DECISION.md`
- `docs/project-management/BLB-MASTER-113/BLB-MASTER-113-PR-STATUS.md`
- `docs/project-management/BLB-MASTER-113/BLB-MASTER-113-PREFLIGHT.md`
- `docs/project-management/BLB-MASTER-114/BLB-MASTER-114-FINAL-DECISION.md`
- `docs/project-management/BLB-MASTER-114/BLB-MASTER-114-P2-DISCLOSURE-REVIEW.md`
- `docs/project-management/BLB-MASTER-114/BLB-MASTER-114-PR6-TECHNICAL-REVIEW.md`
- `docs/project-management/BLB-MASTER-114/BLB-MASTER-114-PREFLIGHT.md`
- `docs/project-management/BLB-MASTER-114/BLB-MASTER-114-VERCEL-BLOCKER-REVIEW.md`
- `docs/project-management/BLB-MASTER-115/BLB-MASTER-115-FINAL-DECISION.md`
- `docs/project-management/BLB-MASTER-115/BLB-MASTER-115-PREFLIGHT.md`
- `docs/project-management/BLB-MASTER-115/BLB-MASTER-115-REMEDIATION-WORKTREE-REVIEW.md`
- `docs/project-management/BLB-MASTER-115/BLB-MASTER-115-SECURITY-AND-ENV-ARCHITECTURE.md`
- `docs/project-management/BLB-MASTER-115/BLB-MASTER-115-VERCEL-CONFIG-AUDIT.md`
- `docs/project-management/BLB-MASTER-116/BLB-MASTER-116-APPLICATION-DEPENDENCY-REVIEW.md`
- `docs/project-management/BLB-MASTER-116/BLB-MASTER-116-DEPLOYMENT-EVIDENCE.md`
- `docs/project-management/BLB-MASTER-116/BLB-MASTER-116-FINAL-DECISION.md`
- `docs/project-management/BLB-MASTER-116/BLB-MASTER-116-PREFLIGHT.md`
- `docs/project-management/BLB-MASTER-116/BLB-MASTER-116-VERCEL-ENV-INVENTORY.md`
- `docs/project-management/BLB-MASTER-117/BLB-MASTER-117-ENVIRONMENT-OWNERSHIP-MATRIX.md`
- `docs/project-management/BLB-MASTER-117/BLB-MASTER-117-FINAL-DECISION.md`
- `docs/project-management/BLB-MASTER-117/BLB-MASTER-117-HOSTING-ARCHITECTURE.md`
- `docs/project-management/BLB-MASTER-117/BLB-MASTER-117-JWT-AUTHENTICATION-FLOW.md`
- `docs/project-management/BLB-MASTER-117/BLB-MASTER-117-PREFLIGHT.md`
- `docs/project-management/BLB-MASTER-118/BLB-MASTER-118-DATABASE-ISOLATION.md`
- `docs/project-management/BLB-MASTER-118/BLB-MASTER-118-ENVIRONMENT-PRESENCE-MATRIX.md`
- `docs/project-management/BLB-MASTER-118/BLB-MASTER-118-FINAL-DECISION.md`
- `docs/project-management/BLB-MASTER-118/BLB-MASTER-118-PREFLIGHT.md`
- `docs/project-management/BLB-MASTER-118/BLB-MASTER-118-RENDER-DEPLOYMENT-STATUS.md`
- `docs/project-management/BLB-MASTER-118/BLB-MASTER-118-VERCEL-PREVIEW-ROUTING.md`

**Directory status entry `docs/security/` is not present:** the listed security files below are individually reported as untracked `??` entries; category is security design/audit/remediation documentation, dependencies are related code/test reports, and recommendation for every listed path is DEFER from runtime candidate while retaining as review evidence.

- `docs/security/AUTH_008_REGISTRATION_TIMING_DESIGN.md`
- `docs/security/AUTH_OTP_SECURITY_AUDIT.md`
- `docs/security/AUTH_OTP_TEST_GAP_MATRIX.md`
- `docs/security/OPERATIONAL_GAPS.md`
- `docs/security/PHASE-10-DEPENDENCY-REMEDIATION-PLAN.md`
- `docs/security/PHASE-11A-P0-REMEDIATION-REPORT.md`
- `docs/security/PHASE-12A-P0-EVIDENCE-RECONCILIATION.md`
- `docs/security/PHASE-12B-DEPENDENCY-REMEDIATION-REPORT.md`
- `docs/security/PHASE-12C-P1-READ-ONLY-SECURITY-AND-RELEASE-AUDIT.md`
- `docs/security/PHASE-12C-P2-A2-MONGOOSE-MOCK-COMPATIBILITY-INVESTIGATION.md`
- `docs/security/PHASE-12C-P2-A3-MONGOOSE-MANIFEST-AND-MOCK-DEEP-INVESTIGATION.md`
- `docs/security/PHASE-12C-P2-A4-MONGOOSE-ADVISORY-AND-UPGRADE-IMPACT-INVESTIGATION.md`
- `docs/security/PHASE-12C-P2-A5-MONGOOSE-MOCK-COMPATIBILITY-HARDENING.md`
- `docs/security/PHASE-12C-P2-A6-MONGOOSE-9.12.2-CONTROLLED-UPGRADE-TRIAL.md`
- `docs/security/PHASE-12C-P2-A7-MONGOOSE-VITEST-MODULE-RESOLUTION-ROOT-CAUSE-INVESTIGATION.md`
- `docs/security/PHASE-12D-FRESH-DEPENDENCY-SECURITY-ASSESSMENT.md`
- `docs/security/PHASE-12E-TOOLING-HIGH-ADVISORY-REMEDIATION-PREFLIGHT.md`
- `docs/security/PHASE-12G-A-FIRST-RUN-VITEST-FORENSIC-INVESTIGATION.md`
- `docs/security/PHASE-12G-B-ISOLATED-PAYMENT-TEST-REPRODUCTION.md`
- `docs/security/PHASE-12G-C-DEPENDENCY-REMEDIATION-EVIDENCE-CONSOLIDATION.md`
- `docs/security/PHASE-12G-MAIN-REPOSITORY-E1-E2-REMEDIATION.md`
- `docs/security/RELEASE_READINESS_CHECKLIST.md`
- `docs/security/SECURITY_AUDIT.md`
- `docs/security/SECURITY_EVIDENCE_MATRIX.md`

### Unusual root-level entries — INVESTIGATE individually

| Path | Status | Type/evidence | Risk if excluded | Recommendation |
|---|---|---|---|---|
| `e HEAD` | ?? file | Extensionless UTF-8 text, 17,499 bytes / 340 lines, no Markdown heading or JSON opening detected; hash recorded during read-only inspection (not reproduced here). Content purpose was not safely established. | Could contain evidence or user work; no basis to discard. | INVESTIGATE owner/content, handle with secret-aware review |
| `ersAdminDocumentsbakery-ecommerce` | ?? file | Extensionless UTF-8 text, 4,430 bytes / 51 lines; path contains private-use Unicode U+F022; no Markdown heading or JSON opening detected. | Unknown content/provenance; path may be accidental but cannot infer. | INVESTIGATE owner/content; preserve |

### Remaining untracked source/config/browser paths

| Path | Status | Category / dependencies / recommendation |
|---|---|---|
| `public/fonts/` | ?? directory | Four nested font/license assets (`inter-latin.woff2`, `INTER-OFL.txt`, `playfair-display-latin.woff2`, `PLAYFAIR-DISPLAY-OFL.txt`); frontend layout/font declarations depend on fonts. RETAIN after license/asset review. |
| `proxy.ts` | ?? file | Next admin route protection counterpart to deleted `middleware.ts`; high-risk paired move; INVESTIGATE. |
| `lib/cart-storage.ts` | ?? file | Cart storage/merge helper consumed by cart provider and account/logout; RETAIN. |
| `lib/safe-redirect.mts` | ?? file | Safe redirect helper consumed by auth form/tests; RETAIN. |
| `playwright.isolated.config.ts` | ?? file | Isolated local browser config; depends on mock server/network guard/fixtures; RETAIN, execution blocked historically by local runner prereqs. |
| `backend/src/config/razorpayWebhookIndexReadiness.ts` | ?? file | Listed in payment group; RETAIN paired. |
| `backend/src/models/RazorpayWebhookEvent.ts` | ?? file | Listed in payment group; RETAIN paired. |
| `backend/src/services/otpEmailEnvelope.ts` | ?? file | Listed in auth/security group; INVESTIGATE crypto/config. |
| `backend/src/sitemapData.ts` | ?? file | Listed in SEO group; RETAIN paired with sitemap. |
| `app/account/addresses/page.tsx` | child of ?? `app/account/addresses/` | Listed in customer group; RETAIN paired with auth backend. |

## 3. Change groups and feature map

| Group | Included paths | Status/recommendation | Critical coupling |
|---|---|---|---|
| Customer application | Account, saved addresses, order detail, checkout, cart provider/storage, auth form/safe redirect, fonts/layout | Mostly RETAIN; encoding/address contract INVESTIGATE | Backend customer auth/order routes; E2E fixtures/specs; metadata/font config |
| Admin application | Admin customers page/controller/auth tests; admin route protection move | RETAIN/INVESTIGATE | `middleware.ts` deletion + `proxy.ts`; backend admin auth verification |
| Authentication/security | customer auth, auth/rate-limit middleware, User/PendingRegistration, OTP service/envelope, auth routes, DB/server startup, auth/OTP tests | RETAIN as coupled group; cryptography/startup INVESTIGATE | Outbox, Mongo transactions, env keyring, customer auth fixture |
| Product/inventory | product controller/tests; order/fulfillment/inventory controller/tests | RETAIN; transaction behavior INVESTIGATE | payment/order tests and DB replica-set fixture |
| Checkout/payment | checkout UI; payment/order controllers/routes; webhook ledger/index readiness; payment tests | RETAIN only as an inseparable reviewed bundle | server readiness, models/indexes, mock/provider tests |
| Orders/fulfillment | order UI/controller/routes and fulfillment/order validation/security suites | RETAIN | customer UI, payment transitions, stock reservation/release |
| Custom cake | custom cake controller/routes/tests and browser navigation test; upload support | RETAIN | Cloudinary service, outbox, shared E2E mocks |
| Analytics | analytics controller and date-range test | RETAIN | admin auth/test app |
| Integrations | cloudinary, email, outbox model/service, upload routes/tests, email/WhatsApp tests | RETAIN after secret redaction/provider contract review | customer/order/custom-cake events; side-effect controls |
| Infrastructure/deployment | root manifest/lock, Render config, next-env, proxy/middleware | INVESTIGATE | CI frozen lock, Render backend npm lock, Next version/runtime, generated type path |
| Tests/fixtures | backend suite changes/additions and E2E config/mock/guard/specs | RETAIN paired with exact code | isolated Mongo replica set, loopback mock and network guard |
| Documentation/reports | phase, security, owner evidence and project-management paths | DEFER from runtime artifact; preserve/reconcile as records | Cross-references to implemented state, phase metrics and decisions |
| Generated outputs | `next-env.d.ts` only identified | INVESTIGATE | `.next/dev/types` may be local generated state; clean build must establish reproducibility |
| Unrelated/unidentified | `e HEAD`; `ersAdminDocumentsbakery-ecommerce`; project rules duplication | INVESTIGATE; no EXCLUDE recommendation | Provenance/content and ownership unknown |

## 4. Dependency map and implementation review

### Source requiring paired tests

- `customerAuthController.ts`, `User.ts`, `PendingRegistration.ts`, `otpService.ts`, `otpEmailEnvelope.ts`, `authRoutes.ts` → `customerAuth.test.ts`, `otp.test.ts`, `auth.otp.security.regression.test.ts`, `adminAuth.test.ts`, `uatSafeMode.test.ts`; verify `authTestApp.ts` and DB fixture isolation.
- `paymentController.ts`, `orderController.ts`, `RazorpayWebhookEvent.ts`, `razorpayWebhookIndexReadiness.ts`, `server.ts`, `db.ts`, `orderRoutes.ts` → `payment.test.ts`, `fulfillment.test.ts`, `orderValidation.test.ts`, `orderSecurityRegression.test.ts`, `razorpayWebhookIndexReadiness.test.ts`, `sec043.recovery.audit.test.ts`, readiness suites. These jointly cover signature/amount/currency, idempotency, inventory and degraded readiness; rerun all on candidate.
- `productController.ts` → modified product suite; `analyticsController.ts` → new date range suite; `app/sitemap.ts` + `sitemapData.ts` → sitemap suite.
- `cloudinary.ts`, upload routes and custom cake routes/controllers → upload/customer-upload/custom-cake suites; inspect external-side-effect mocks and signature handling.
- `notificationOutboxService.ts`, `NotificationOutbox.ts`, email/OTP services → notification outbox, channel independence, email safety, OTP and recovery audit suites.
- `cart-storage.ts`, cart provider, auth/logout and checkout components → cart consistency/login sync and checkout journey specs.
- `proxy.ts`/middleware deletion → admin/customer isolation and direct route protection checks plus Next build on isolated candidate.

### Test/config/fixture coupling

`playwright.isolated.config.ts` launches `tests/e2e/mock-api-server.mjs` and Next at loopback addresses, loads `no-external-network.cjs`, and consumes `fixtures.ts`; migrated E2E specs must travel with all four. CI `playwright.ci.config.ts` is separate, so passing one config does not establish the other. Browser tests were previously blocked locally by Corepack/pnpm and Chromium prerequisites; no browser run is inferred here.

Backend tests use test helpers/in-memory replica-set setup where defined. `backend/tests/db.connectDB.test.ts` mocks Mongoose; readiness/index tests use mocks or in-memory fixtures. Confirm each suite's setup before running the complete suite on an approved candidate; no external service should be configured.

### Config and lock dependencies

- Root `package.json` and `pnpm-lock.yaml` must agree; CI uses pnpm with frozen lock. The package diff changes Next from 16.3.3 to 16.4.5 and the lockfile has broad transitive churn. No lock validation/install occurred in this phase.
- Render's modified `buildCommand` is `cd backend && npm ci`; this uses unchanged `backend/package.json` and `backend/package-lock.json`. Reconcile whether the root pnpm and backend npm graphs intentionally serve different deployment scopes.
- `next-env.d.ts` references dev-generated Next route types; clean build and typecheck in CI are required before candidate inclusion.
- Root and backend manifests/locks, E2E configurations, and the deleted/new route guard are not independent changes; assemble as coherent configuration sets.

### Documentation integrity

Many untracked documents are phase reports, historical PR/CI/security audits, trackers, client/owner request forms and worksheets. Their presence does not mean they are current or mutually consistent. Phase 14D and 14E are untracked reports created in the prior authorized phases; include them in project records only after owner approval, and do not treat self-reported historical evidence as current candidate verification. No report was found to authorize staging or claim this candidate's deployment. The large project-management corpus needs cross-reference/duplicate/conflicting-status review before it is presented as one canonical record. Content review for most of these documents was not exhaustive; their current evidence in this register is filename/status and the known Phase 14D/14E references, so owner records staff must review actual content before publication or archival. Specifically, Phase 14D reports 77 untracked at its initial snapshot, 79 at its final snapshot, but also says 167 in a P0 bullet; Phase 14E and this Phase 14F baseline report 78. These snapshots differ and one Phase 14D figure is internally inconsistent; use fresh Git evidence for current counts.

Searches confirmed that [the client handover quality audit](client-handover/BLB-05A/02-FRONTEND-AND-BACKEND-QUALITY-AUDIT.md) still describes protection implemented in `middleware.ts`, which is deleted in this worktree and replaced by untracked `proxy.ts`; this reference is stale or needs an explicit migration note. The Phase 14A.4 report also records the deletion as unresolved. No such report was rewritten during this reconciliation.

## 5. Risk register

| ID | Risk | Evidence | Candidate impact / owner action |
|---|---|---|---|
| R1 | Customer-visible mojibake | `rg -n 'Ã|â€|â†|â€¢|�' app components tests backend` finds corrupted punctuation in modified `app/account/page.tsx`, `app/checkout/page.tsx`, `components/customer/auth-form.tsx`, and E2E specs. A changed checkout test regex now expects `â† Back`. | High user-facing and test-integrity risk. Owner must determine intended UTF-8 text, correct implementation and assertions together, then rerun. Do not accept test passing solely because expected string matches corruption. |
| R2 | Admin guard migration unverified | `middleware.ts` deleted (106 lines); `proxy.ts` untracked contains substantially equivalent admin cookie/JWT/backend verification and matcher. | High access-control/build risk. Treat delete/add atomically; verify framework convention for pinned Next, redirects/prefetch, API target safety and admin tests. |
| R3 | Broad auth/payment/outbox changes | Large diffs (payment controller +481/-47; payment tests +1182/-26; auth controller +346/-100; outbox +463/-32) and new persistence/config. | High data/security risk. Review transaction boundaries, schema/index rollout, key rotation and event failure recovery. Never cherry-pick partial files. |
| R4 | Dependency manifest/lock portability | Root Next upgrade and lock churn; Render switches to backend npm ci; no dependency install/frozen validation in this task. | Candidate must prove lock reproducibility and Node/toolchain compatibility on exact SHA; do not assume installed local modules correspond to proposed lock. |
| R5 | Generated type file tied to local `.next/dev` | `next-env.d.ts` imports changed to `.next/dev/types/...`. | Clean CI/build may not have those paths or may rewrite file. Candidate isolation must build from clean generated state and avoid committing machine-only references unless framework requires it. |
| R6 | Untracked paths with unclear provenance | `e HEAD` and `ersAdminDocumentsbakery-ecommerce`, 17,499 and 4,430 bytes, plain UTF-8 but no recognized heading/JSON; names and origin unexplained. | Preserve; owner identifies origin/content and confirms whether they contain project evidence, accidental output or sensitive material before any decision. |
| R7 | Huge documentation corpus and metrics drift | Dozens of Phase 13/14/security/BLB-MASTER reports, templates and trackers all untracked; historical reports use changing status/count bases. | Risk of contradictory published claims. Assign canonical owner, dates, source and metric denominators; defer from application binary. |
| R8 | Test success evidence may not bind to final state | Prior local passing counts were gathered while worktree was dirty; no evidence here proves every current path and lockfile at a candidate SHA. | Rerun tests/build/security checks after candidate assembly and bind artifacts to SHA. |
| R9 | External side effects | Cloudinary, email/WhatsApp outbox and Razorpay changes are locally mockable but provider configuration/behavior is not verified. | Keep unit isolation; staging requires explicit owner approval, verified non-production credentials and synthetic recipients/data. |
| R10 | Source-of-truth rules duplicated | Modified root `AGENTS.md` and untracked `.clinerules/01-bluebell-project-rules.md`. | Establish owner-approved authoritative instructions; accidental duplication can produce conflicts. |

## 6. Owner decision register

These decisions are requested from the owner; none was performed.

| Group / paths | Recommendation | Owner decision required | Consequence if excluded or deferred |
|---|---|---|---|
| Customer journeys: account, addresses, checkout, cart/auth UI, related backend + E2E | RETAIN provisionally, after R1 correction/review | Confirm scope and product behavior | Missing frontend/API/test pieces can break checkout, account or cart merge |
| Admin customers and admin route guard | RETAIN admin page/controller; INVESTIGATE guard move | Confirm route protection implementation and Next 16 support | Omitted proxy/deleted middleware can expose or block admin routes |
| Auth/OTP/keyring/database startup | RETAIN as one bundle; security review required | Approve crypto/key lifecycle, schema compatibility and env contract | Partial selection can invalidate registration/reset or strand outbox payloads |
| Payment/order/inventory/webhook | RETAIN as one bundle; high-priority independent review | Approve model/index lifecycle, callback invariant and recovery semantics | Partial selection risks paid-state, duplicate effects, inventory or readiness defects |
| Product/analytics/sitemap | RETAIN with tests | Confirm public/private data contracts and static routes | Exclusion removes guards, report validation or SEO tests |
| Custom cake/uploads/integrations/outbox | RETAIN after provider contract and secret-side-effect review | Confirm feature scope and sandbox/mocks; no live provider call in candidate tests | Missing support may break uploads, notifications or retry guarantees |
| E2E config, mocks, network guard, all related specs | RETAIN as a unit | Choose isolated config for CI and require browser prerequisite | Partial selection can silently remove isolation or make specs non-runnable |
| Root package/lock and Render/backend install configs | INVESTIGATE then retain only coherent set | Approve toolchain and separate lock strategy | Mismatched manifest/lock/service install makes candidate unreproducible |
| `next-env.d.ts` and middleware/proxy pair | INVESTIGATE | Approve generated file handling and migration after clean build | Wrong generated path or unsupported entrypoint blocks build/protection |
| Documentation/report directories | DEFER from runtime; retain as records pending ownership | Choose canonical current report/tracker and publication scope | Omitting records loses provenance; publishing all risks contradictory/outdated claims |
| `.clinerules/`, `AGENTS.md` | INVESTIGATE | Establish single instructions source and intended audience | Exclusion can omit agreed agent rules; duplication can conflict |
| `e HEAD`, Unicode `ersAdminDocumentsbakery-ecommerce` | INVESTIGATE | Identify author, purpose, sensitivity and disposition | Any exclusion without review could lose user data |
| Fonts and licenses | RETAIN provisionally | Confirm source/license and intended visual use | Exclusion may break font loading or licensing attribution |

No path group has sufficient evidence for an `EXCLUDE` recommendation. The owner may exclude a path only after confirming provenance, dependency impact and preservation location.

## 7. Candidate formation plan

1. **Owner reconciliation:** resolve R1–R10; identify author/feature owner for every group; select required documentation records; classify every exact reported status entry above. Maintain the current worktree unchanged.
2. **Select base:** current HEAD is a possible code base because it matches the expected SHA, but suitability is **not established** until candidate scope is decided and the branch's ancestry/PR requirements are reviewed. Do not assume all dirty work belongs on this base.
3. **Prove dependency closure:** choose whole feature groups from the register. Payment, auth/OTP, notification outbox, E2E isolation and middleware/proxy are atomic selection sets unless code review proves a narrower boundary.
4. **Form candidate only under separate owner authorization:** use the repository-approved non-destructive process to produce an immutable revision in an isolated location; do not stage/commit/switch/create a worktree during this Phase 14F. Preserve this worktree and compare every candidate path against this inventory.
5. **Integrity review:** candidate source tree, manifest and lock hashes, build output and test results must be recorded against exact SHA. Scan for secrets and generated/local artifacts without publishing values.
6. **Rerun complete candidate gates** from §8; historical local results are planning evidence, not candidate acceptance.
7. **Owner decision:** only after review and approvals may the candidate be submitted to the Phase 14E staging authorization gates. No staging deployment is authorized here.

## 8. Required reruns after candidate assembly

These are requirements, not tests run in Phase 14F:

1. Frozen-lockfile dependency resolution for root pnpm and the Render backend `npm ci` path in isolated CI; verify package/lock consistency and Node 22 toolchain.
2. Frontend `tsc --noEmit` and backend `tsc --noEmit`.
3. Frontend production build from a clean candidate environment; verify `next-env.d.ts` generation and proxy/middleware route protection.
4. Complete backend Vitest suite, including auth/OTP, customer auth/address, payment/webhook, order/fulfillment/inventory, product/analytics/sitemap, outbox/email/WhatsApp, Cloudinary/upload, DB/readiness and recovery tests. Confirm no external database/provider targets and capture counts, skips, exit codes and durations.
5. Playwright isolated customer/admin suite with mock API, network guard, and required local browser; full suite on CI as configured. Browser tests must not target real services.
6. Security review of auth/redirect/authorization, payment callback amount/currency, webhook event/index idempotency, outbox encryption/retries, upload signatures and dependency advisories; record accepted findings.
7. Verify release notes, known issues, migration/index instructions, rollback/restore prerequisites, evidence links and owner signoffs.

### Measurable candidate acceptance

- **Source revision:** one immutable SHA and reviewed change list; no unexplained dirty inputs.
- **Source/test closure:** every included source change has its matching tests/fixtures/config; no required counterpart omitted.
- **Dependencies:** frozen install passes against committed lock(s); no package/lock drift; backend Render install path is reproducible.
- **Frontend/backend build and typechecks:** all four checks exit 0 on the same SHA; build produces the candidate artifact without unexplained worktree changes.
- **Regression:** all required suites pass; zero unexplained failures; skipped tests enumerated and approved, not hidden.
- **Security:** reviewers sign off critical invariants and document residual findings/waivers.
- **Release notes/known issues:** changes, migrations, operational risks and reversibility accurately listed.
- **Integrity:** candidate SHA, lock hashes, artifact identifiers and CI records match across evidence; no secrets in artifacts/reports.

## 9. Remaining blockers

- Worktree content ownership and release scope are unknown; a reproducible release candidate cannot be formed from this state without owner authorization.
- Visible encoding corruption, route guard migration, generated Next type imports, lockfile churn and two unexplained root files are unresolved.
- Candidate-specific complete tests/build/security review have not run.
- No owner signoff, staging isolation evidence, backup/restore drill, provider test authorization or deployment authorization is present in Phase 14F.
- Documentation status/metrics need canonicalization; reports are untracked and do not establish implementation state by themselves.

## 10. Final Git state and preservation

This report is the only file created in Phase 14F. No existing file was edited; no file was staged, moved, deleted, restored or otherwise altered. No tests, builds, external calls, database operations or provider requests were run.

At the captured baseline: branch `fix/public-product-api-security-pr5-ci-remediation`; HEAD `b5d0008fccf04b852f178f8ebab405ba12b66edc`; 59 modified tracked paths, 78 untracked status entries, one deleted tracked path (`middleware.ts`), zero staged paths; no renames; 138 entries total. After adding this report, the fresh ordinary `git status --short` is 59 modified, 79 untracked, one deleted, zero staged (139 entries total). Git collapses several nested untracked folders in the ordinary status view. Refresh status before any subsequent action. No release candidate exists.
