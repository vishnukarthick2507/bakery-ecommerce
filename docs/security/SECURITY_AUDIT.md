# Security Audit (Repository Evidence-Based)

**Project:** Bluebell Bakehouse  
**Workspace:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Branch:** `fix/public-product-api-security-pr5-ci-remediation`  
**HEAD:** `b5d0008fccf04b852f178f8ebab405ba12b66edc`  
**Audit date:** 2026-12-04  
**Audit scope:** Local repository inspection only (code, tests, docs, config shape). No DB connections, no staging/production access, no external provider calls, no secrets inspected.

## Executive summary

The codebase contains meaningful security controls in several critical areas (admin/customer JWT verification with tokenVersion checks, CSRF origin checks for cookie-authenticated state-changing requests, Razorpay webhook signature verification before ledger processing, webhook event ledger/idempotency logic, fail-closed webhook index readiness guard, and public product field sanitization). Local backend tests are currently passing (781 tests, 61 files, exit 0 in this session), including focused Razorpay/webhook/readiness suites.

However, **release security is not verified**. The highest-risk gaps are environmental/operational: staging DB isolation and real DB unique-index state are unverified/blocked, external provider staging safety is unverified, and several sensitive areas (OTP/reset flows, uploads, WhatsApp signature/idempotency details, OAuth, full endpoint authz/rate-limit coverage) were not fully evidence-audited in this pass. Documentation claims must not be treated as runtime proof.

## Audit method and constraints

- Inspected: `AGENTS.md`, `backend/src/server.ts`, `backend/src/config/db.ts`, `backend/src/config/uatSafeMode.ts`, `backend/src/config/emailDeliverySafety.ts`, `backend/src/config/razorpayWebhookIndexReadiness.ts`, `backend/src/controllers/paymentController.ts`, `backend/src/controllers/productController.ts`, `backend/src/middleware/auth.ts`, `backend/src/middleware/csrf.ts`, `backend/src/routes/paymentRoutes.ts`, `backend/src/models/RazorpayWebhookEvent.ts`, deployment/runbook/docs (`render.yaml`, `vercel.json`, `DEPLOYMENT_WORKFLOW.md`, `README.md`, `docs/project-management/RAZORPAY_WEBHOOK_INDEX_RUNBOOK.md`, `docs/project-management/BLB-MASTER-118/BLB-MASTER-118-FINAL-DECISION.md`, existing `docs/security/*`).
- Executed local tests/typecheck during this session (see validation section in final report / evidence matrix context): targeted and full backend suites passed locally.
- Not performed: staging/production inspection, DB index inspection/migration, provider/webhook live tests, secret/config value inspection.

## Findings (by area)

### 1) Authentication & authorization
- **Evidence:** `backend/src/middleware/auth.ts` verifies JWT via `getJwtSecret()`, supports cookie-first auth for admin/customer (`admin-token`, `customer-token`), checks admin/customer existence and `tokenVersion`; rejects invalid/mismatched account type. `optionalCustomerAuth` supports guest checkout.
- **Assessment:** **Partial**. Core middleware checks exist. Full route coverage, role boundaries, token issuance cookie flags, logout/rotation behavior, and production secret management are not fully verified.
- **Risk:** High.

### 2) Password hashing / account recovery / OTP
- **Evidence:** auth/OTP models/controllers/tests exist in codebase (not fully reviewed line-by-line in this pass).
- **Assessment:** **Not Verified** for security properties (hashing parameters, reset token/OTP entropy, TTL, attempt limits, storage protection, enumeration/rate limits).
- **Risk:** High.

### 3) Razorpay payment verification & webhook security
- **Evidence:** `backend/src/controllers/paymentController.ts` verifies webhook HMAC signature using raw body and `x-razorpay-signature` (`verifySignature`, invalid => 400) before readiness/index claim/ledger work. `backend/src/config/razorpayWebhookIndexReadiness.ts` enforces read-only exact unique `{eventId:1}` index verification, fail-closed 503 `RAZORPAY_WEBHOOK_INDEX_NOT_READY`. `backend/src/models/RazorpayWebhookEvent.ts` stores unique `eventId` ledger. `server.ts` wires startup/reconnect verification and `/health` readiness. Local tests: `tests/payment.test.ts` (41), `tests/razorpayWebhookIndexReadiness.test.ts` (14), `tests/server.readiness*.test.ts` (10) passed.
- **Assessment:** **Partial (strong local code/test evidence)**. Real staging/production DB index existence and real Razorpay sandbox delivery remain unverified.
- **Risk:** Critical until staging/prod index verification is completed.

### 4) Public API data exposure
- **Evidence:** `backend/src/controllers/productController.ts` defines `PUBLIC_PRODUCT_FIELDS = "name slug description price category images availability preparationTime"` and uses it for public list/detail/similar flows; search input sanitized. `backend/tests/productController.test.ts` exists/passed in suite.
- **Assessment:** **Partial**. Good evidence for product endpoints reviewed; complete public-surface audit still needed.
- **Risk:** Critical if regression occurs; currently partially verified.

### 5) Input validation / request limits / abuse prevention
- **Evidence:** Zod schemas in product controller; payment routes apply rate limiters (`backend/src/routes/paymentRoutes.ts`, `middleware/rateLimit.ts`). `server.ts` uses `express.json()` and trust proxy.
- **Assessment:** **Partial**. No evidence in this pass of global JSON/body size policy, all-route rate-limit coverage, or upload size/type enforcement.
- **Risk:** High.

### 6) CSRF/CORS/headers/cookies
- **Evidence:** `helmet()` enabled; CORS uses trusted origin normalization/allowlist; CSRF middleware (`backend/src/middleware/csrf.ts`) blocks cookie-authenticated state-changing requests with missing/untrusted Origin; webhook path exempt (signature-authenticated).
- **Assessment:** **Partial**. Cookie issuance flags and CSP/runtime deployment behavior not verified.
- **Risk:** High.

### 7) Logging / error handling / secrets
- **Evidence:** logger used; readiness refresh logs error name only (`server.ts` reconnect handler); runbook and AGENTS prohibit secret exposure. No secret values printed by this audit.
- **Assessment:** **Partial**. No exhaustive log/PII scan performed.
- **Risk:** Medium.

### 8) DB/index/deployment safety
- **Evidence:** shared DB connect (`backend/src/config/db.ts`), UAT-safe mode Mongo target guard (`backend/src/config/uatSafeMode.ts`), email delivery safety guard (`backend/src/config/emailDeliverySafety.ts`), Render/Vercel config files, deployment workflow docs, BLB-118 decision.
- **Assessment:** **Blocked/Partial**. Real env values, staging DB isolation, and webhook index state are unknown.
- **Risk:** Critical.

### 9) Uploads / WhatsApp / Cloudinary / OAuth
- **Evidence:** modules/routes exist; WhatsApp webhook raw route mounted in server. Detailed security review not completed in this pass.
- **Assessment:** **Not Verified**.
- **Risk:** High/Medium depending on exposure.

## Contradictions / caution notes
- `docs/project-management/BLB-MASTER-118/BLB-MASTER-118-FINAL-DECISION.md` records staging service existence as reported/partially verified but DB isolation/routing/env as unknown. This contradicts any assumption that staging is safe for UAT by default.
- `render.yaml` in repo defines one backend service (main/production-like) and does not prove a separate staging DB/service configuration.
- `.env.example` files contain placeholder-like values/names; they are not runtime proof and must not be treated as deployed configuration.

## Release-readiness conclusion
**Not release-ready (staging or production) based on evidence available.** Critical blockers remain for staging isolation confirmation, DB index verification/migration approval, and real webhook/provider verification. See `RELEASE_READINESS_CHECKLIST.md` and `OPERATIONAL_GAPS.md`.
## BLB master-completion security reconciliation (2026-12-05)

This follow-up supersedes the older aggregate test count above, while preserving the dated 2026-12-04 audit observations as historical scope notes.

- Current-workspace full backend Vitest evidence: 63 files / 793 tests passed, 0 failed, 0 skipped, exit 0 (676.66s). The suite used the repository test configuration and local MongoDB Memory Server where database integration tests were required; provider-facing behavior was mocked/stubbed. This is local evidence, not staging or production verification. After a separate one-line Mongoose option update, `customerAuth.test.ts` passed 27/27 and backend TypeScript passed; the full suite was not rerun after that edit.
- **AUTH-014:** locally remediated and regression-tested. Generic OTP verification rejects `PASSWORD_RESET` without consuming that code; the dedicated reset verification flow remains available.
- **AUTH-007:** cooldown/response parity was regression-tested, but remains **PARTIAL** because known-account processing can await email delivery while unknown-account processing does not. Timing equivalence is not proven.
- **S05 and payment log redaction:** current source and focused regression evidence are recorded in the master tracker/test results. Formal security closure, provenance and deployed logging/retention evidence remain open.
- **Staging/database and providers:** no database was connected and no provider action was performed. Staging DB identity, mapping, inherited credentials, webhook index state, and provider-side behavior remain unverified.
- **Dependency vulnerabilities:** audit status is **NOT VERIFIED**; local audit commands failed on registry DNS resolution. No package installation or version changes occurred.
- **Network isolation:** static Playwright guards do not provide OS-level egress denial. No safe outbound-denied runtime was found and Playwright was not run.

This addendum does not close the security release gate. GATE 3 remains **NOT SATISFIED**, and overall release remains **NOT READY / NO-GO**.

## AUTH-007 delivery-parity implementation update (2026-12-05)

The previous AUTH-007 note in this audit described account-dependent provider wait as the remaining timing issue. That issue is now addressed locally: production reset emails are sent by the existing durable outbox worker, not awaited by the forgot-password request. The outbox stores a recipient-bound authenticated ciphertext instead of plaintext OTP; the payload is removed on successful delivery or terminal dead-letter. Existing/unknown response, cooldown, and rate-limit parity, mocked provider success/failure retry, encryption binding and payload cleanup have regression coverage; the final full backend suite passed 63 files / 797 tests, with backend typecheck passing.

AUTH-007 remains **PARTIAL** because database operation timing differs between registered and unknown addresses and has not been measured/normalized in a production-like environment. No provider or deployed verification was performed. GATE 3 remains open.

## Final AUTH-007 and adjacent auth evidence reconciliation (2026-12-05)

The AUTH-007 statements above describing different request-path database operations are superseded by the current local implementation review: production forgot-password requests perform the same cooldown/outbox persistence without a `User` lookup or OTP-session write; account lookup and session creation happen in the worker. The earlier 797-test count is also historical. Final local evidence is 808/808 tests across 63 backend files, backend typecheck PASS, and focused auth/recovery/outbox/OTP regressions 122/122 across 4 files. See `BLB-MASTER-100-TEST-RESULTS.md` for exact commands and durations.

The latest paired in-memory timing diagnostic reported registered P50/P95 43.43/47.70ms and unknown P50/P95 42.71/64.41ms for alternating 20-request groups. This does not prove constant-time behavior or deployed latency. AUTH-007 remains **PARTIAL** pending deployed key configuration, key-retention/dead-letter operations, production-like assessment and security acceptance. AUTH-008 remains PARTIAL due new-account-only hashing/provider work; AUTH-013 remains PARTIAL for supported non-reset purposes, abuse monitoring and acceptance. GATE 3 remains NOT SATISFIED; release remains NO-GO.
