# AUTH / OTP / Password Recovery Security Audit

**Project:** Bluebell Bakehouse  
**Workspace:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Branch/HEAD:** `fix/public-product-api-security-pr5-ci-remediation` / `b5d0008fccf04b852f178f8ebab405ba12b66edc`  
**Date:** 2026-12-04  
**Scope:** Local code/test inspection only. No DB, no staging/production, no provider calls, no secret values exposed.

## Files inspected

- `backend/src/controllers/authController.ts`
- `backend/src/controllers/customerAuthController.ts`
- `backend/src/middleware/auth.ts`
- `backend/src/routes/authRoutes.ts`
- `backend/src/middleware/rateLimit.ts`
- `backend/src/services/otpService.ts`
- `backend/src/models/User.ts`
- `backend/src/models/Admin.ts`
- `backend/src/models/OtpSession.ts`
- `backend/src/models/OtpSendCooldown.ts`
- `backend/src/models/CustomerOtpProof.ts`
- `backend/src/models/PendingRegistration.ts`
- Existing tests (presence/names): `backend/tests/auth.test.ts`, `backend/tests/auth.me.test.ts`, `backend/tests/customerAuth.test.ts`, `backend/tests/otp.security.test.ts`, `backend/tests/otpExpiry.test.ts`, `backend/tests/registration.test.ts`, `backend/tests/passwordReset.test.ts`

## Executive summary

The inspected auth/OTP implementation shows several good controls: bcrypt password hashing (`cost 12`) for customer registration/reset/change paths, HMAC-SHA256 OTP hashing with per-session salt and server `OTP_SECRET` (min length enforced), random OTP generation with rejection sampling, OTP TTL (10 min), max attempts (3) with atomic verification/consumption, resend cooldown claims, password reset proof as single-use JWT+jti record, and tokenVersion invalidation on password reset/change. Rate limiters exist on login/register/OTP/forgot/reset/change-password endpoints.

Key unresolved risks/gaps: possible forgot-password account-enumeration side channel (existing account gets cooldown/429 path; non-existing returns immediate generic 200), no evidence of admin password provisioning/hashing lifecycle, no account lockout beyond rate limits for password login, OTP send endpoint can create/send OTP sessions for arbitrary emails/purposes (abuse surface, though rate-limited), `/api/auth/otp/verify` handles PASSWORD_RESET in a way that issues a registration-proof cookie instead of reset proof (flow confusion / consumed OTP without reset token), and test coverage was not fully executed/reviewed for all abuse cases in this audit pass.

## Findings

| ID | Severity | Evidence (file:line) | Confirmed behavior | Security impact | Missing protection/test | Recommended remediation | Verification required | Status |
|---|---|---|---|---|---|---|---|---|
| AUTH-001 | High | `customerAuthController.ts:302,627,1125` | Customer password hashes use `bcrypt.hash(..., 12)` for register/reset/change. | Reasonable baseline hashing for stored customer passwords. | No proof of password history/reuse policy; no runtime KDF parameter review beyond code. | Keep bcrypt cost reviewed; consider stronger adaptive policy if needed. | Unit/integration tests + config review. | Partial |
| AUTH-002 | Medium | `authController.ts:93-99`; `models/Admin.ts:9-14` | Admin login compares bcrypt hash (`bcrypt.compare`) against stored admin `password` (select false). | Admin password verification appears hash-based. | Admin password creation/rotation/seeding/provisioning not inspected; no evidence of complexity/rotation policy. | Document/administer secure admin credential provisioning and rotation. | Code/process review. | Partial |
| AUTH-003 | High | `otpService.ts:23-28,30-49,51-58` | `OTP_SECRET` required (`>=16 chars`). OTP generated via `crypto.randomBytes` with rejection sampling (6 digits). Hash uses HMAC-SHA256 keyed by server secret + per-session salt. | Good OTP randomness and avoids plain OTP storage. | No test evidence reviewed here for secret-missing startup behavior in all envs; secret management runtime unverified. | Ensure OTP_SECRET set/rotated in envs; add tests for missing/weak secret failure. | Tests + env metadata confirmation. | Partial |
| AUTH-004 | High | `otpService.ts:101-131`; `models/OtpSession.ts:14-43` | OTP session stores `otpHash` + `otpSalt`, `attempts`, `consumed`, `expiresAt` (TTL index). Existing unconsumed sessions for identifier are invalidated on create. | Limits replay/reuse window; no plaintext OTP stored. | Identifier is normalized email; purpose-specific session invalidation invalidates all unconsumed for identifier (cross-purpose side effect). | Confirm intended cross-purpose invalidation; document behavior. | Tests for cross-purpose OTP flows. | Partial |
| AUTH-005 | High | `otpService.ts:133-190` | `verifyOtp` requires unconsumed non-expired session; max 3 attempts; wrong attempt increments atomically and consumes at limit; correct OTP atomically claims consumption (`findOneAndUpdate consumed:false`). | Protects against brute force within session and concurrent reuse. | No per-account/IP long lockout beyond rate limiter/session attempt cap; new session can be requested later. | Consider escalating lockout/backoff after repeated session failures. | Abuse tests. | Partial |
| AUTH-006 | Medium | `otpService.ts:69-99,89-97`; `routes/authRoutes.ts:184-186` | Cooldown claim uses atomic DB claim (`OtpSendCooldown`) with 60s expiry; send/forgot return 429 with retryAfter. | Reduces resend spam. | Cooldown key is identifier+purpose only (no IP component in claim key) — distributed abuse possible across IPs if same email targeted. | Consider IP+identifier throttling defense-in-depth. | Load/abuse tests. | Partial |
| AUTH-007 | Critical | `customerAuthController.ts:934-965,1001` | `forgotPassword` returns generic 200 when user does not exist, but for existing user it proceeds to cooldown/OTP claim and may return 429 ("Please wait...") when cooldown active. | **Account enumeration side channel**: attacker can infer likely registered email by observing 200-no-cooldown vs 429-cooldown behavior over repeated requests. | No test found proving non-enumerability under cooldown/rate-limit conditions. | Make forgot-password response/timing/cooldown behavior indistinguishable for existing/non-existing accounts (e.g., always run cooldown path against identifier without user-existence branching observable to client). | Add enumeration tests for forgot/reset flows. | Not Verified (weakness indicated) |
| AUTH-008 | Medium | `customerAuthController.ts:263-296,878-883,1009` | Registration and login OTP paths use generic messages to reduce enumeration; forgot-password uses generic message in many cases. | Partial enumeration resistance. | Inconsistencies remain (AUTH-007). Registration also has different 503/502 on delivery/config failure in some branches (`329-342`) which can leak system state (not account existence). | Normalize public responses where safe; keep operational logs internal. | Tests for response parity. | Partial |
| AUTH-009 | High | `customerAuthController.ts:1103-1149`; `models/User.ts:31-44` | Reset requires valid signed reset JWT cookie (`otp-reset-token`) + unexpired single-use `CustomerOtpProof` (`findOneAndDelete`), then hashes new password and increments `tokenVersion`. | Reset token is single-use (proof consumed) and sessions invalidated on success. | If proof consumption succeeds but DB update fails unexpectedly, proof is already consumed (user must restart) — availability issue, not token reuse. Also no explicit invalidation of other outstanding reset proofs for same email. | Consider transactional/outbox-like flow or invalidate all reset proofs on successful reset. | Failure-path tests. | Partial |
| AUTH-010 | High | `customerAuthController.ts:586-641` | Change password requires current password, rejects same-password reuse, bcrypt-hashes new password, updates hash and increments tokenVersion. | Authenticated password change invalidates existing sessions. | No check for recent auth/re-auth beyond valid JWT cookie; no email notification evidence. | Consider re-auth/notification for sensitive change. | Tests. | Partial |
| AUTH-011 | High | `middleware/auth.ts:32-145`; `customerAuthController.ts:96-103,885-890,862-866`; `authController.ts:106-116,346-363` | JWT tokens include tokenVersion and middleware rejects mismatched tokenVersion; logout clears cookie client-side. | Server-side invalidation works after tokenVersion increment. | JWT expiry/rotation policy not fully reviewed; secret strength/runtime config unknown. | Verify JWT TTL/secret policy and logout semantics across clients. | Config/code review. | Partial |
| AUTH-012 | Medium | `routes/authRoutes.ts:140-195`; `middleware/rateLimit.ts:14-175` | Rate limiters applied to admin login, customer login/register, OTP send/verify, forgot/reset, change-password. `trust proxy` set in server. | Baseline brute-force mitigation exists. | Limits are IP/email-key based; distributed attacks and credential stuffing may still succeed within limits. OTP verify limiter 10/15min per email+IP plus OTP attempts 3/session. | Tune limits/monitor; consider global/device/account protections. | Abuse simulation. | Partial |
| AUTH-013 | High | `customerAuthController.ts:690-808` | `/auth/otp/send` accepts purpose and sends OTP to any parsed email; in prod/non-dev requires configured delivery and does not return OTP. In test/dev returns OTP. | Supports multiple flows; avoids OTP leakage in prod branch. | Endpoint can generate OTP sessions/cooldowns for arbitrary emails (spam/abuse/cost) though rate-limited. Dev/test OTP response behavior depends on NODE_ENV correctness. | Restrict purposes by endpoint/context where possible; monitor abuse. | Tests for env gating. | Partial |
| AUTH-014 | High | `customerAuthController.ts:821-910,1013-1050` | Password reset has dedicated `verifyResetOtp` that issues reset-proof cookie. Generic `verifyOtp` also accepts `PASSWORD_RESET`; on valid PASSWORD_RESET OTP it falls into "other purposes" branch and issues `otp-registration-token` (registration proof), not reset proof. | Flow inconsistency: valid reset OTP can be consumed via wrong endpoint creating wrong proof type and not completing reset. | Confusing/fragile API surface; potential DoS on reset flow (consume OTP) and proof-type misuse. | Reject PASSWORD_RESET on generic verify endpoint or route to reset-proof issuance consistently. | Regression tests for both endpoints. | Not Verified (design weakness indicated) |
| AUTH-015 | Medium | `models/User.ts:21-44`, `models/Admin.ts:9-20`, `models/CustomerOtpProof.ts:11-27` | Password hashes/tokenVersion fields are `select:false` where noted; OTP proof/OTP session store hashes not plaintext. | Reduces accidental data exposure. | CustomerOtpProof field named `phone` stores email identifier (legacy naming) — maintainability risk. | Rename/migrate field carefully in future (with migration plan). | Schema/migration review. | Partial |
| AUTH-016 | Low | `customerAuthController.ts` multiple handlers | Error messages generally generic; logs use `console.error` without logging OTP/password/token values in inspected code. | Limited leakage in inspected paths. | No structured redaction audit across all auth logs. | Centralize logger/redaction. | Log review. | Partial |

## Controls verified (evidence-based)

- Bcrypt password hashing cost 12 on customer register/reset/change (`customerAuthController.ts:302,627,1125`).
- Admin password compared with bcrypt (`authController.ts:93`).
- OTP secret required, min length 16 (`otpService.ts:23-28`).
- OTP random generation uses rejection sampling (`otpService.ts:30-39`).
- OTP hash stored as HMAC-SHA256(secret+salt) (`otpService.ts:51-58`); OTP session stores hash/salt only (`OtpSession.ts`).
- OTP TTL 10 minutes + TTL indexes (`otpService.ts:4-8`, `OtpSession.ts:39-44`).
- OTP attempts capped at 3 with atomic increment/consume (`otpService.ts:9,145-189`).
- Resend cooldown 60s with atomic claim/commit/release (`otpService.ts:10,69-99`; `customerAuthController.ts:664-686,706-731,941-965`).
- Reset proof single-use via `findOneAndDelete` (`customerAuthController.ts:242-248`, used at 1115/1209/1231).
- Password reset/change increments `tokenVersion` (`customerAuthController.ts:631,655,1131`); auth middleware checks tokenVersion (`middleware/auth.ts:72-85,126-140`).
- Auth/OTP/forgot/reset/change rate limiters configured (`routes/authRoutes.ts`, `middleware/rateLimit.ts`).

## High/Critical unresolved items

- **AUTH-007 (Critical, weakness indicated):** forgot-password enumeration side channel via user-exists branching before cooldown/429.
- **AUTH-014 (High, design weakness indicated):** generic OTP verify endpoint can consume PASSWORD_RESET OTP and issue registration-proof cookie instead of reset-proof.
- **AUTH-008/012/013:** remaining abuse/enumeration hardening gaps.

## Validation performed

- Local read-only source inspection of listed files.
- No tests executed in this audit pass (tests were executed in earlier session work, not re-run here).
- No production code modified.

## Status

Audit completed (documentation-only). No staging/production readiness claim.
---

## Current-workspace finding reconciliation (2026-12-05)

This follow-up supersedes the pre-remediation status for AUTH-007 and AUTH-014 above; the earlier audit remains as provenance.

| Finding | Updated evidence | Current status |
|---|---|---|
| AUTH-007 forgot-password response/cooldown parity | `customerAuthController.ts` claims the cooldown before user lookup and commits a cooldown for unknown emails. `backend/tests/auth.otp.security.regression.test.ts` checks identical first status/body and equivalent second-request cooldown behavior for existing and missing emails. | **PARTIAL.** The prior status/cooldown enumeration path is locally remediated and regression-covered. A response-time side channel remains because a registered-account request can await external email delivery while a missing-account request returns without that call. Do not claim complete anti-enumeration until delivery is decoupled from the response path or equivalent timing behavior is safely demonstrated. |
| AUTH-014 generic OTP verification for password reset | Generic `verifyOtp` rejects `PASSWORD_RESET` with `RESET_VERIFICATION_REQUIRED` before consuming an OTP; the dedicated reset endpoint continues to issue reset proof. The same regression file verifies non-consumption, dedicated verification and successful reset flow. | **LOCALLY VERIFIED.** Full backend suite (63 files / 793 tests) passed with this implementation; no staging or provider behavior is inferred. |

The full suite evidence predates the separate one-line Mongoose profile-update option change; that change's affected test and backend typecheck passed afterward. No real email was sent by the regression tests; email delivery is mocked.

## BLB-SEC-035 AUTH-007 recovery-parity follow-up (2026-12-05)

The earlier direct-provider call made registered-account requests wait for Brevo while unknown-account requests returned after local work. This created a provider-latency timing side channel and made the request outcome depend on email availability.

The current production forgot-password path now persists the OTP session and cooldown, then stores a recipient-bound AES-256-GCM encrypted OTP payload in the existing durable notification outbox. The request returns the same generic response without awaiting email delivery. The existing worker sends the reset email and retries failures; provider failure no longer changes the HTTP result. Plaintext OTP is absent from outbox parameters, and the encrypted payload is cleared on SENT or terminal DEAD_LETTER. The worker decrypts with a key derived from OTP_SECRET; changing that secret while jobs are pending can make those jobs undecryptable.

Local tests cover response/body parity for existing and unknown accounts, cooldown and endpoint rate-limit parity, successful mocked delivery, mocked failure/retry behavior, lack of synchronous provider wait, ciphertext/recipient binding, and payload cleanup. AUTH-014 remains separately regression-tested.

**Status: AUTH-007 PARTIAL, not closed.** Provider-dependent timing is removed from the request path, but registered and unknown account branches still perform different database work. Constant-time response behavior has not been demonstrated under production-like latency, and no real provider operation or deployed verification was performed. Recovery delivery is more resilient through durable retries, but an exhausted job can still dead-letter; users receive the generic response either way.

No external email, database, or provider was contacted by these tests.

## AUTH-007 request-path and encryption-key follow-up (2026-12-05)

The production request path now avoids account-dependent reads and writes: every valid address uses the same cooldown read/claim/commit sequence, generates an OTP, encrypts it, and enqueues a `PASSWORD_RESET_OTP` job. Account lookup and OTP-session creation happen in the worker. The worker sends only when the account exists; it marks unknown-address work SENT and clears the encrypted payload without sending email. Thus the earlier request-path timing difference from an account lookup, session write, and provider wait is removed by execution-path design.

A paired local MongoDB Memory Server diagnostic ran 20 registered and 20 unknown requests in alternating order. The latest isolated diagnostic reported P50/P95 of 16.54/21.42 ms (registered) and 17.29/20.92 ms (unknown). This is a local test measurement only; it neither proves constant-time behavior nor predicts a deployed database/runtime. The regression also asserts that no account lookup occurs in the HTTP request path and that only registered addresses result in mocked delivery.

Reset-email encryption now writes versioned `v2.<key-id>` AES-256-GCM envelopes when the keyring is configured and can still decrypt existing `v1` envelopes derived from `OTP_SECRET`. Rotation tests cover old pending v2 jobs while a new key is active, new jobs under the active key, unavailable key IDs, and legacy v1 compatibility. Operational rotation requires all worker instances to share the complete overlapping keyring; retain old key IDs until all corresponding pending/retrying/processing jobs are terminal or safely expired. Keep the old `OTP_SECRET` until legacy v1 outbox jobs drain and all OTP sessions that depend on it expire. Never log key material or envelope plaintext. A missing old key fails closed, retries generically, and eventually dead-letters with the payload cleared.

Operational configuration contract: `OTP_EMAIL_ENCRYPTION_KEYS` is a JSON object mapping key IDs to base64url-encoded 32-byte keys; `OTP_EMAIL_ENCRYPTION_ACTIVE_KEY_ID` selects the key used for new envelopes. Deploy the same complete key map to every API/worker instance before selecting a new active ID. For rotation, add the new key while retaining old IDs, then switch the active ID; remove an old ID only after pending, retrying, and processing jobs using it are terminal or safely expired. If the keyring is absent, new envelopes remain legacy v1 and use `OTP_SECRET`; do not rotate that secret while v1 jobs remain or while OTP sessions hashed with it are still valid. These are operational requirements only; no environment values were inspected or changed in this task.

Worker reset-email exceptions are reduced to a fixed generic error before persistence/logging; provider exception text, recipient, and OTP are not written as the reset job's `lastError`. Payload is cleared on SENT and terminal DEAD_LETTER and retained encrypted during retry.

**Status: AUTH-007 PARTIAL.** Local execution-path and in-memory timing evidence supports removal of account-dependent work from the production HTTP path. It is not a production-like timing proof; cluster latency, deployed configuration/key distribution, operational dead-letter monitoring, and security acceptance remain unverified. GATE 3 remains open.

Adjacent finding: the generic `/auth/otp/send` purpose allowlist no longer accepts `PASSWORD_RESET`; recovery OTPs must use the dedicated forgot-password flow. The dedicated reset verifier and generic verifier rejection remain regression-covered. AUTH-013 remains PARTIAL because the generic send endpoint still permits its intended login/register/auth/guest purposes for supplied email addresses and depends on current email/IP rate limits; distributed-abuse monitoring and policy acceptance are not established.

## AUTH-008 registration response reconciliation (2026-12-05)

Registration now returns the existing generic 200 response when email configuration is absent, delivery is rejected, or the handler catches an internal failure. The UAT suppression marker was removed from the public registration response because the early existing-account branch did not include it. Regression coverage compares registered and unknown-account responses for configuration failure, provider rejection, and UAT suppression.

**Status: AUTH-008 PARTIAL.** A new address still performs password hashing and may synchronously call the email provider while an existing-account address returns before those operations. No arbitrary sleep was added, and local timing parity is not claimed. A dedicated asynchronous registration design would be required to remove that remaining timing side channel; this response-only correction does not close AUTH-008.

## Final local evidence reconciliation (2026-12-05)

The earlier 16.54/21.42ms and 17.29/20.92ms timing figures above were an earlier diagnostic run and are superseded. The final diagnostic reported registered P50/P95 43.43/47.70ms and unknown P50/P95 42.71/64.41ms over alternating groups of 20 requests on MongoDB Memory Server. This remains diagnostic only and is not evidence of constant-time behavior or deployed latency.

Final local validation: focused authentication/recovery/outbox/OTP tests passed 122/122 across 4 files; backend typecheck passed; the full backend suite passed 808/808 across 63 files with zero skipped. Exact commands and durations are recorded in `BLB-MASTER-100-TEST-RESULTS.md`. AUTH-007, AUTH-008, AUTH-013 and GATE 3 remain PARTIAL/OPEN as stated above; no provider or deployed behavior was tested.

## SEC-040 PASSWORD_RESET_OTP ambiguous delivery hardening (2026-12-06, local)

**Original defect (SEC-039):** `PASSWORD_RESET_OTP` outbox delivery treated `EmailDeliveryResult.reason === "ambiguous"` (timeout/transport/abort after provider invocation) as ordinary non-delivery and called `markFailed()`, allowing automatic retry/resend. It also had no `deliveryAttemptedAt` marker and recreated OTP sessions on each attempt (cross-purpose invalidation side effect).

**Implemented safeguards (minimal, local):**
- `backend/src/services/notificationOutboxService.ts` (`PASSWORD_RESET_OTP` branch): distinguishes `ambiguous` vs definite non-acceptance. Ambiguous outcomes never call `markFailed()`, never mark SENT, never clear `deliveryAttemptedAt`, and persist ownership-guarded reconciliation hold (`PASSWORD_RESET_EMAIL_DELIVERY_OUTCOME_AMBIGUOUS`, payload cleared only with reconciliation persistence). If reconciliation persistence fails, job remains PROCESSING for lease recovery; reclaimed worker sees marker+active session and reconciles (no blind resend).
- Delivery-attempt marker (`deliveryAttemptedAt`) set before provider invocation (ownership-guarded update). Reclaimed worker with existing active PASSWORD_RESET session + marker => reconciliation (no resend). Crash after session creation before marker is treated as safe same-OTP resend path (same as registration F4); crash after marker is treated as ambiguous and reconciled.
- Definite non-acceptance only (`provider_rejected`, `suppressed`, `not_configured`) clears marker and allows safe retry path through normal failed/retry handling; same encrypted OTP reused from payload (no new OTP generated). Unknown non-ok classifications fail safe as ambiguous (reconciliation, no retry).
- `backend/src/services/otpService.ts` (`createOtpSession`): invalidation is purpose-scoped (`identifier + purpose + consumed:false`) to avoid cross-purpose OTP session invalidation during password-reset retries/creation. Existing verification/expiry/max-attempt/single-use logic unchanged.
- External-email-delivery-blocked/UAT suppression paths remain handled by existing worker gates; defensive same-purpose handling retained in PASSWORD_RESET branch.

**Remaining uncertainty / manual reconciliation:** no exactly-once email delivery guarantee. Ambiguous provider outcomes require manual/operator reconciliation. If marker was recorded but provider was never invoked (crash window), recovery reconciles rather than resending (safe against duplicate, may require manual follow-up). Reconciliation persistence failure can leave job PROCESSING until lease recovery.

**Tests (local, executed this session):** `backend`: `npx vitest run tests/notificationOutbox.test.ts` => PASS **56 passed / 0 failed** (`VITEST_EXIT:0`, 6.30s). `backend`: `npx vitest run tests/otp.test.ts tests/auth.otp.security.regression.test.ts tests/customerAuth.test.ts tests/securityRemediation.s01s02.test.ts` => PASS **4 files / 108 passed / 0 failed** (`VITEST_EXIT:0`, 49.99s). `backend && npx tsc --noEmit` => PASS (`BACKEND_TSC_EXIT:0`). Root `npx tsc --noEmit` => PASS (`ROOT_TSC_EXIT:0`). `git diff --check` => PASS (`GIT_DIFF_CHECK_EXIT:0`, LF/CRLF warnings only).

**Purpose-scoped session handling:** implemented (`createOtpSession` now invalidates only same identifier+purpose unconsumed sessions). No model/index migration.

**Status/gates:** AUTH-008 remains **PARTIAL** (registration scope; this is adjacent hardening). GATE 3 remains **NOT SATISFIED**. GATE 5 remains **NOT SATISFIED**. Release **NO-GO**. No staging/provider/DB isolation evidence.
