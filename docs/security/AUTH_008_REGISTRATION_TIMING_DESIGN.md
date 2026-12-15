# AUTH-008 Registration Timing / Account-Enumeration Design

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Branch (verified):** `fix/public-product-api-security-pr5-ci-remediation`  
**HEAD (verified):** `b5d0008fccf04b852f178f8ebab405ba12b66edc`  
**Worktree (verified):** dirty, 51 changed/untracked entries preserved (design-only task; no source changes)  
**Date:** 2026-12-05  
**Status:** DESIGN ONLY — no implementation, no migration, no DB/provider/staging/production operations.

## 1. Objective

Design a safe path to close or materially reduce AUTH-008 registration risks:
- account enumeration via response/status/body differences;
- timing side channels from account-dependent work;
- synchronous provider/network operations on the registration request path;
- account-dependent DB side effects that can be observed indirectly.

This document does **not** claim constant-time behavior.

## 2. Current behavior (inspected)

### Entry points
- Route: `POST /api/auth/register` (`backend/src/routes/authRoutes.ts`) with `customerRegisterLimiter`.
- Controller: `registerCustomer` (`backend/src/controllers/customerAuthController.ts`).
- Models/services: `User`, `PendingRegistration`, `OtpSession`/`createOtpSession` (`otpService`), `sendOtpEmail`/`isBrevoConfigured` (`emailService`), UAT-safe suppression (`uatSafeMode`).

### Validation
- Zod schema validates name/email/phone/password.
- Invalid payload => `400 { message: "Invalid request", errors }` (distinct from valid-request generic path).

### Current valid-request flow (in order)

| Case | DB reads/writes | Hashing | OTP/session | Email/provider | Response |
|---|---|---:|---:|---:|---|
| Existing active user (same email) | `User.findOne({email})` | Yes (dummy bcrypt cost 12, mitigation) | No | No | 200 generic |
| Existing active user (same phone) or existing pending (same phone) | user email lookup + `User.findOne({phone})` + `PendingRegistration.findOne({phone})` | Yes (dummy) | No | No | 200 generic |
| Existing pending (same email) | above lookups + `PendingRegistration.findOne({email})` | Yes (dummy) | No | No | 200 generic |
| New registration (UAT suppressed) | lookups + `PendingRegistration.deleteOne({email})` + `PendingRegistration.create(...)` | Yes (real hash for stored pending) | `createOtpSession` | No external send; UAT suppression log | 200 generic |
| New registration (Brevo not configured) | lookups + delete/create pending | Yes (real) | No | config check only | 200 generic; pending deleted |
| New registration (email send fails) | lookups + delete/create pending | Yes (real) | No | `sendOtpEmail` awaited | 200 generic; pending deleted |
| New registration (email send succeeds) | lookups + delete/create pending + OTP session create | Yes (real) | Yes | `sendOtpEmail` awaited | 200 generic |
| Controller catch | depends where thrown | depends | depends | depends | 200 generic |

### Current response contract
- Generic message: `"If an account does not already exist for this email, a verification code has been sent. Please check your email."`
- Current code returns generic 200 for all inspected non-400 registration outcomes (including config/delivery failure and catch). UAT suppression marker is not returned.

### Current data model constraints
- `PendingRegistration.email` is unique, lowercase, trimmed, indexed.
- `PendingRegistration.phone` is required but not unique.
- TTL index auto-deletes after `expiresAt` (10 minutes).
- OTP sessions are stored separately (`OtpSession`) with purpose `REGISTER`, 10 min expiry, max attempts, consumed flag; new session creation invalidates prior unconsumed sessions for same identifier.

## 3. Threat analysis

### Confirmed/likely risks
1. **Account-enumeration timing side channel (AUTH-008, partial):** existing/pending/conflict branches do fewer writes and never perform email send; new-registration path performs delete/create pending, OTP session create, and synchronous email provider call. Dummy bcrypt reduces one difference but does not equalize DB/network/provider behavior.
2. **Synchronous network dependency:** `sendOtpEmail` is awaited on new registrations; provider latency/failure changes request timing and availability.
3. **DB side-effect oracle (indirect):** new registration creates/rotates pending + OTP session; conflicting/existing paths do not. Not directly exposed by API, but observable via DB or operational side effects.
4. **CPU cost / abuse:** bcrypt cost 12 on every valid request (including dummy hashes) increases CPU load; `customerRegisterLimiter` is in-memory and IP-only (`rateLimit.ts`), so distributed abuse or NAT concentration remain concerns.
5. **Race conditions:** concurrent new registrations for same email can race on `PendingRegistration` unique email / delete+create; same-phone conflicts use non-unique pending phone lookup+create (TOCTOU window).
6. **Error handling / state leakage:** current catch returns generic 200 (good for enumeration) but can hide operational failures; cleanup on send/config failure deletes pending registration, so legitimate user may need to retry.
7. **Registration semantics:** existing pending same-email returns generic without resend/state mutation (no takeover), which is safe but can strand a user until expiry.

### Not claimed
- No constant-time behavior.
- No proof of indistinguishability under production network/DB/load conditions.
- No claim that rate limiting prevents distributed abuse.

## 4. Architecture options

### Option A — Current synchronous flow + timing mitigation (status quo)
**Description:** Keep request-path account checks, bcrypt, pending create, synchronous email send; keep generic responses and dummy hash.

- Security: Low/medium. Reduces obvious response leaks; timing/enumeration side channel remains.
- Reliability: Low/medium. Provider/config failures affect new-registration completion; request waits on email.
- OTP correctness: Good for current flow.
- Duplicate/pending handling: Existing behavior preserved but has TOCTOU/race edges.
- Expiry: Existing TTL works.
- Race conditions: Present.
- Retries/dead-letter: None for registration email.
- Abuse resistance: Limited (CPU + sync provider).
- Operational complexity: Low.
- Compatibility: Highest.

### Option B — Asynchronous registration via persistent outbox/worker
**Description:** Request path performs constant-shape validation + cooldown/claim + enqueue of encrypted registration job; worker performs account/pending/phone checks, pending creation/update, OTP creation, and email send.

- Security: Better. Removes synchronous provider timing from request path; enables uniform request work.
- Reliability: Better for request latency; delivery becomes retryable/dead-letterable.
- OTP correctness: Must be carefully designed (session creation moves to worker; resend semantics change).
- Duplicate-registration handling: Needs idempotency key and DB uniqueness strategy.
- Pending expiration: Keep TTL; worker must respect expiry/claim freshness.
- Race conditions: Can be reduced with unique keys/atomic claim transitions.
- Retries/dead-letter: Reuses outbox patterns.
- Abuse resistance: Better if request path is cheap/rate-limited and job deduped; still needs limits.
- Operational complexity: Medium/high.
- Compatibility: Requires careful semantic mapping.

### Option C — Constant-work request path with deferred account-dependent processing (hybrid, recommended)
**Description:** Request always does same visible steps (parse, rate-limit, fixed hash cost, claim/cooldown, enqueue or no-op tokenized job) and always returns generic 200; worker decides real action.

- Security: Best practical target. Minimizes observable branching.
- Reliability: Similar to B if queued.
- OTP correctness: Depends on strict worker rules.
- Duplicate/pending handling: Must be explicit; can preserve "no resend for existing pending email" by worker state machine.
- Expiry/races: Manageable with atomic DB operations.
- Retries/dead-letter: Yes.
- Abuse resistance: Better than A; still exposed to CPU if hashing remains in request.
- Operational complexity: Highest.
- Compatibility: Medium risk (behavior around pending resend/phone conflicts must match).

## 5. Recommended design (Option C implemented via outbox pattern)

### Recommendation
Adopt **Option C (constant-work hybrid)** using the existing notification outbox/worker model, but only after approval. This is the only option that meaningfully addresses AUTH-008 timing/network side channels while preserving generic responses.

### Request lifecycle (proposed)
1. **Validate input** (Zod). Invalid => 400 (unchanged).
2. **Apply existing register rate limit** (IP) + add registration-specific cooldown/claim keyed by normalized email (and optionally IP/email composite) using existing OTP cooldown primitives or a dedicated registration claim table.
3. **Perform fixed request-path crypto cost** once (bcrypt hash of supplied password) for all valid requests; store only in encrypted/transient job payload, never plaintext. (Cost is constant per request but still CPU-expensive; see abuse controls.)
4. **Enqueue outbox job** with deterministic idempotency key (e.g. `registration-request:{email}:{claimId}`) containing encrypted payload (`email`, `name`, `normalizedPhone`, `passwordHash`, purpose/version).
5. **Commit cooldown/claim on enqueue success/duplicate**; release on enqueue failure.
6. **Return generic 200** for all post-validation outcomes (including duplicate/failure), same body.

No account/pending/phone existence lookup in request path.

### Worker lifecycle (proposed)
1. Claim job (existing outbox lease/claim semantics).
2. Decrypt payload; validate version/purpose.
3. Atomically evaluate account state:
   - if active user exists for email => mark job SENT/NOOP (no email, no OTP session) and clear payload.
   - if pending same email exists and still valid => NOOP (preserve no-resend/no-takeover) and clear payload.
   - if phone conflict exists in User or PendingRegistration => NOOP and clear payload.
   - else create pending registration (handle unique-key race) + create OTP session + send registration OTP email.
4. On provider accepted/sent => mark SENT and clear payload.
5. On transient failure => retry with backoff (no payload leak in logs). On permanent/dead-letter => clear payload.

### State transitions
- Request: `received -> claim acquired -> job enqueued -> generic response`.
- Job: `PENDING -> PROCESSING -> SENT|RETRYING|DEAD_LETTER|SKIPPED` (existing outbox states).
- Registration: `none -> pending(created) -> verified account created` (existing verify/complete flow remains owner of account creation).

### Database operations / atomicity
- Keep `PendingRegistration.email` unique.
- Add/consider unique phone constraint or atomic reservation only with migration review (schema change risk). Without schema change, worker must handle race by catching duplicate/conflict and converting to NOOP.
- Use atomic upsert/update patterns where possible to avoid TOCTOU.
- Do not create OTP session before a sendable registration state is confirmed.

### Idempotency
- Request idempotency: claimId + cooldown record prevents rapid repeats.
- Job idempotency: outbox `idempotencyKey` unique.
- Worker idempotency: re-processing must be safe if pending/session/email already created; use deterministic keys and "already exists => NOOP/SENT" handling.

### OTP lifecycle
- Preserve OTP 10-minute TTL, max attempts, HMAC hashing, cooldown semantics.
- For new pending registrations only, worker creates REGISTER OTP session after pending is durable.
- Existing pending same-email remains no-resend/no-takeover (preserve current semantics) unless product/security approves resend.

### Error handling
- Request path: generic 200 after validation+enqueue path; 429 only for cooldown/rate limit (must be applied uniformly to avoid enumeration; see below).
- Worker path: generic logs, no email/OTP/secret values; dead-letter clears encrypted payload.
- No account-existence detail in any response.

### Rate limits / abuse controls
- Keep `customerRegisterLimiter`.
- Add per-email registration cooldown claim (uniform for all valid emails) to avoid repeated expensive jobs.
- Consider global/concurrency budget for bcrypt/queueing.
- Consider moving bcrypt to worker or using a cheaper uniform request-path proof only if security model allows (tradeoff documented before change).

### Recovery / rollback
- Rollback: disable new queue path behind flag, revert to prior controller behavior; keep worker able to drain existing jobs.
- Recovery: replay/dead-letter inspection for registration outbox jobs; never resend without idempotency check.

## 6. Regression test plan

### Unit
- Schema/validation unchanged.
- Cooldown claim commit/release semantics (claimId scoped).
- Registration payload encryption/decrypt (if added) and payload cleanup on SENT/DEAD_LETTER.
- Worker decision matrix: existing user, existing pending email, phone conflict, new registration, expired pending, duplicate job.

### Integration (local)
- Same generic response/body for existing email, unknown email, existing phone, pending email, config missing, provider failure, UAT suppression.
- Cooldown/429 behavior uniform for known/unknown emails (if cooldown applied uniformly).
- New registration: pending created, OTP session created, email sent (mocked), verify+complete works.
- Existing pending same-email: no resend/state mutation takeover.
- Duplicate/concurrent requests: one effective pending/job; no duplicate account; unique-key races handled.
- Outbox enqueue failure: generic response; cooldown not incorrectly committed.
- Worker retry/dead-letter: payload cleared; no sensitive logs.

### Timing diagnostics (local only)
- Measure relative response distributions for known/unknown/conflict cases (P50/P95/P99) as diagnostic only.
- Do not label as constant-time proof.

### Staging (approval-gated)
- Realistic latency with real provider sandbox and DB.
- Confirm no account-existence leak in response/status/body/timing distribution beyond documented limits.
- Confirm monitoring/alerts for queue lag, dead-letter, provider failures.

## 7. Migration and rollout

### Schema changes
- Preferred no schema change initially. Possible future: unique/normalized phone constraints or registration job model refinements; requires migration review.
- If adding encrypted registration payload to outbox, reuse existing outbox params/envelope patterns; no secret logging.

### Backward compatibility
- Preserve `POST /api/auth/register` request/response contract.
- Preserve pending-registration + OTP verify/complete semantics.
- Preserve no-resend/no-takeover for existing pending email unless explicitly approved.

### Existing pending registrations / OTP sessions
- Existing pending records remain valid until TTL.
- Existing OTP sessions remain valid until expiry/consumption.
- Worker must not invalidate legitimate in-flight pending/OTP flows.

### Outbox worker rollout
- Deploy worker with registration job handler disabled/flagged off first if needed.
- Enable in staging, monitor queue depth/failures/dead letters.
- Then controlled production rollout after approval.

### Monitoring / alerting
- Metrics: enqueue success/failure, queue lag, processing latency, retries, dead letters, registration completion rate, cooldown 429 rate.
- Alerts: dead-letter growth, worker stalled, decrypt/config errors.

### Rollback
- Feature flag off request-path enqueueing.
- Drain or safely dead-letter pending registration jobs after review.
- Keep verify/complete endpoints functional for already-issued OTPs/pending registrations.

## 8. Remaining risks (after recommended design)
- No constant-time guarantee.
- CPU exhaustion remains if bcrypt stays on request path.
- IP-only rate limiting can be bypassed/distributed.
- Phone-conflict handling may still require schema/atomicity hardening.
- Worker/deploy/config failures can delay OTP delivery (availability risk) though not enumeration via response body.
- Provider-side logs/metrics outside app control.

## 9. Status
- **AUTH-008:** remains **PARTIAL** (Option C + F1-F8 implemented locally/uncommitted; not staging/production accepted; residual risks remain).
- **GATE 3:** remains **NOT SATISFIED**.
- **GATE 5:** remains **NOT SATISFIED / NO-GO**.

## 10. Implementation approval gate
Do not implement this design without explicit approval. Before coding: confirm accepted semantics for existing-pending resend, phone-conflict handling, cooldown uniformity, and whether bcrypt remains request-path or moves to worker.

## 11. Approved implementation status (local, 2026-12-05)

Owner-approved decisions applied in local code (no commit/push/deploy/migration/DB/provider operations):
- Existing pending-registration behavior preserved: **no resend, takeover, or replacement** for existing pending email (worker NOOP).
- No phone-uniqueness migration in initial implementation; phone conflicts/concurrent races handled safely in worker (lookup + duplicate-key race treated as NOOP).
- Registration cooldown applied consistently for all valid requests (request path) before enqueue.
- Password hashing moved to worker; registration payload encrypted at rest/in transit via outbox envelope (`otpEmailEnvelope` v3/v1reg, OTP_SECRET/keyring-derived key). Plaintext password is not stored in outbox and is not logged.
- Existing registration API request and generic HTTP 200 response contract preserved; invalid-schema 400 unchanged.
- REGISTER OTP session created only after worker confirms eligibility and delivery path succeeds (or UAT/external-email-blocked safe path creates session without external send).
- Pending-registration expiry / OTP expiry / verification / account-completion behavior preserved.
- Existing notification outbox/worker infrastructure reused (`REGISTRATION_OTP`).

Code touched (local/uncommitted): `backend/src/controllers/customerAuthController.ts`, `backend/src/services/notificationOutboxService.ts`, `backend/src/services/otpEmailEnvelope.ts`, focused tests in `backend/tests/customerAuth.test.ts` and `backend/tests/otp.test.ts`.

Evidence (local): focused regression PASS (3 files / 95 tests / 0 failed, `VITEST_EXIT:0`); full backend suite PASS on original shell `sh_2475c80e8002PEJLQDDHS4ojNJ` (63 files / 813 tests / 0 failed / 0 skipped, Vitest v5.0.5, 606.28s, `VITEST_EXIT:0`); backend/root `tsc --noEmit` PASS; `git diff --check` PASS (LF/CRLF warnings only). No staging/production/provider/DB evidence. **AUTH-008 remains PARTIAL / GATE 3 remains NOT SATISFIED** until implementation + regressions are independently verified and residual timing/risk is accepted with evidence. No constant-time claim.

### F1 follow-up (implemented locally, 2026-12-05)
- **Finding:** `registerCustomer` acquired REGISTER cooldown claim before normalize/encrypt; encrypt/normalize exception could leak claim (generic 200 returned, no release, no job) — cooldown lockout window.
- **Fix (minimal):** in `backend/src/controllers/customerAuthController.ts` release acquired claim (claimId-scoped, best-effort) on unexpected post-claim exception when not committed/not already released; enqueue-failure path still releases; commit-success path not released.
- **Regression evidence:** `cd backend && npx vitest run tests/customerAuth.test.ts tests/otp.test.ts` => 2 files / 82 passed / 0 failed / `VITEST_EXIT:0`. Added tests prove encrypt-failure returns generic 200, no outbox job, claim released, subsequent request not blocked; other email's active claim not deleted (scope); successful enqueue still commits cooldown (429 on immediate resend).

### F2 follow-up (implemented locally, 2026-12-05)
- **Finding:** worker crash after `PendingRegistration` creation but before OTP session persistence/send left orphan pending; retry saw existing pending and NOOPed (no resend/takeover policy) => customer blocked until pending expiry.
- **Design (minimal, policy-preserving):** added optional `PendingRegistration.sourceIdempotencyKey` (set to outbox job idempotency key on create). On retry:
  - existing pending with **different/missing** source key => NOOP (unrelated/older pending; no takeover).
  - existing pending with **same** source key + **active unconsumed OTP session exists** => NOOP mark SENT (no regenerate/resend; covers crash after session/create/send before markSent).
  - existing pending with **same** source key + **no active OTP session** and **not expired** => first-time OTP issuance/send for same workflow only (F2 orphan recovery). This is not takeover of an unrelated pending; it is completion of the same workflow that never issued an OTP.
  - expired same-workflow pending => NOOP (not revived).
- **Limitations (honest):** provider-accepted but worker-crash-before-markSent remains an unavoidable ambiguity without provider idempotency; send-success/session-create failure can duplicate email on retry (F4). No MongoDB transaction used.
- **Regression evidence:** `cd backend && npx vitest run tests/customerAuth.test.ts tests/otp.test.ts tests/auth.otp.security.regression.test.ts tests/notificationOutbox.test.ts` => 4 files / 132 passed / 0 failed / `VITEST_EXIT:0`.

### F3 follow-up (implemented locally, 2026-12-05)
- **Finding:** email path ignored `markSent` result; provider-accepted email could be followed by false SENT logging / unsafe state.
- **Fix (minimal):** check `markSent` boolean and catch throw; on persistence failure attempt `RECONCILIATION_REQUIRED` hold (worker-owned) and return without reporting SENT or retrying. If hold cannot be persisted due to stale ownership, do not overwrite newer worker state; log and return (remaining ambiguity: lease recovery may requeue later).
- **Regression evidence:** `cd backend && npx vitest run tests/notificationOutbox.test.ts tests/customerAuth.test.ts tests/otp.test.ts tests/auth.otp.security.regression.test.ts` => 4 files / 134 passed / 0 failed / `VITEST_EXIT:0`.

### F4 follow-up (implemented locally, 2026-12-05)
- **Finding:** provider could accept email but OTP session create failed; handler deleted pending and threw, causing retry to generate a different OTP and resend (unusable first OTP / confusing emails).
- **Fix (minimal):** controller generates OTP and stores it in encrypted registration payload (same OTP for workflow). Worker persists OTP session before external send; does not delete pending/session on send failure; retries reuse same OTP. `deliveryAttemptedAt` marker set before provider call: if provider returns not-accepted, marker cleared so retry can safely resend same OTP; if session exists and marker already set on retry, worker creates RECONCILIATION_REQUIRED hold (no blind resend; ambiguous outcome).
- **Remaining ambiguity:** provider throws after attempt marker / accepted-then-crash-before-markSent can lead to reconciliation hold (no blind resend) rather than automatic retry; exactly-once delivery not guaranteed.
- **Regression evidence:** focused suite PASS 4 files / 134 tests / 0 failed / `VITEST_EXIT:0`.

### F5 follow-up (implemented locally, 2026-12-05)
- **Finding:** `enqueueNotification` did findOne-then-create; concurrent same-idempotency create could throw E11000 and be reported as not-enqueued/not-duplicate, causing controller to release cooldown.
- **Fix (minimal):** on E11000 where keyPattern/keyValue identifies `idempotencyKey`, re-read existing row and return `{enqueued:false, duplicate:true}`. Unrelated DB errors remain failures.
- **Controller impact:** registration controller already commits cooldown on duplicate (`queued.duplicate===true`) and only releases on non-enqueued non-duplicate; so duplicate E11000 race no longer releases cooldown.
- **Regression evidence:** `enqueueNotification`/F5 targeted tests + focused suite PASS 4 files / 137 tests / 0 failed / `VITEST_EXIT:0`.

### F6 follow-up (implemented locally, 2026-12-05)
- **Finding:** `checkOtpCooldown` (OtpSession recency) was redundant/ineffective for async registration (worker creates OTP session later); atomic `claimOtpSendCooldown` is authoritative.
- **Fix (minimal):** removed only the registration-path `checkOtpCooldown` pre-check in `customerAuthController.ts`; kept it for `sendOtp` and `forgotPassword` (existing flows unchanged).
- **Regression evidence:** focused auth/OTP regressions PASS 3 files / 100 tests / 0 failed / `VITEST_EXIT:0`.

### F7 follow-up (implemented locally, 2026-12-05)
- **Finding:** encrypted registration/reset payload remained in outbox params on RECONCILIATION_REQUIRED (terminal) though already cleared on SENT/DEAD_LETTER.
- **Fix (minimal):** `markReconciliationRequired` supports ownership-guarded payload clearing; registration/reset reconciliation paths clear params. RETRYING retains payload (required for retry/decrypt).
- **Regression evidence:** focused suite PASS 4 files / 137 tests / 0 failed / `VITEST_EXIT:0`.

### F8 follow-up (implemented locally, 2026-12-05)
- **Finding:** decrypted payload fields were type-checked but not fully shape-validated against registration constraints before DB/provider actions.
- **Fix (minimal):** worker validates decrypted registration payload shape (name length, phone format, password policy, email format, OTP format) before any DB/provider action; invalid payload => job failure path, no pending/session/send.
- **Non-atomic windows (documented):** pending/session/outbox transitions remain non-transactional (Mongo transaction not assumed). Existing ownership/idempotency/recovery guards remain.
- **Regression evidence:** focused suite PASS 4 files / 138 tests / 0 failed / `VITEST_EXIT:0`.

### Consolidated evidence reconciliation (2026-12-05, local, docs-only)

- **Scope/status:** AUTH-008 Option C and F1-F8 are implemented locally on the working tree (uncommitted). Not staging-accepted, not production-accepted. AUTH-008 remains **PARTIAL**. GATE 3 remains **NOT SATISFIED**. GATE 5 remains **NOT SATISFIED / NO-GO**.
- **Latest reported local evidence (executed earlier; not freshly rerun during this documentation task):** `backend`: `npx vitest run tests/notificationOutbox.test.ts` => PASS **46 passed, 0 failed** (`VITEST_EXIT:0`). `backend`: `npx vitest run tests/customerAuth.test.ts tests/otp.test.ts tests/auth.otp.security.regression.test.ts tests/securityRemediation.s01s02.test.ts` => PASS **4 files, 108 passed, 0 failed** (`VITEST_EXIT:0`). `backend && npx tsc --noEmit` => PASS (`BACKEND_TSC_EXIT:0`). Root `npx tsc --noEmit` => PASS (`ROOT_TSC_EXIT:0`). `git diff --check` => PASS (`GIT_DIFF_CHECK_EXIT:0`, LF/CRLF warnings only).
- **Historical/stale evidence:** full backend suite **63 files / 813 passed / 0 failed / VITEST_EXIT:0** (Vitest v5.0.5) is historical and **stale** relative to later F4 timeout/ambiguity hardening and test changes; do not treat as current evidence for the latest worktree state.
- **F4 ambiguity clarification (local code):** `sendOtpEmail` now returns a typed `EmailDeliveryResult` (`ok/suppressed/not_configured/provider_rejected/ambiguous`). Brevo timeout/transport/abort exceptions are classified as **ambiguous** (not definite rejection). For registration OTP (`REGISTRATION_OTP`), the worker treats ambiguous outcomes as reconciliation-required: it does **not** clear `deliveryAttemptedAt`, does **not** blindly retry/resend, and records reconciliation hold (ownership-guarded) for manual/operator reconciliation. Explicit provider rejection remains retryable using the same OTP (marker cleared on definite non-acceptance path). This is not an exactly-once delivery guarantee.
- **Password-reset residual risk (out of registration-F4 scope):** password-reset email delivery still uses `sendOtpEmail` but the outbox PASSWORD_RESET_OTP path does not apply the registration-specific ambiguous-delivery reconciliation marker/hold logic; ambiguous provider outcomes may be treated as failed/retry by that path. Separate review/fix required.
- **F1-F8 verdict/proof-gap summary (consolidated review):** F1 PARTIAL (cooldown claim release implemented; crash/concurrency/distributed limiter gaps). F2 PARTIAL (same-workflow orphan recovery by `sourceIdempotencyKey`; non-atomic windows/legacy rows). F3 PARTIAL (markSent failure/throw => reconciliation hold, no false SENT; hold-persistence failure can leave lease-recovery loop/manual reconciliation). F4 PARTIAL (session-before-send, same OTP reuse, deliveryAttemptedAt marker, ambiguous timeout/reset => reconciliation/no resend; real-provider/staging evidence missing). F5 PASS (local/scoped; E11000 idempotency race handled; DB unique index assumed). F6 PARTIAL (redundant registration recency check removed; proof indirect). F7 PARTIAL (payload cleared on terminal reconciliation/SENT/dead-letter paths; RETRYING retains payload). F8 PARTIAL (worker-side decrypted payload shape validation added; limited case coverage; F8 test is present in `describe("AUTH-008 F8 registration payload validation")` in `backend/tests/notificationOutbox.test.ts`).
- **Still unresolved / required before closure:** no constant-time/timing proof; failure-injection, concurrency, and worker crash/recovery evidence incomplete; staging DB isolation/index/TTL verification missing; Brevo sandbox/provider accept/reject/timeout/5xx behavior unverified; staging end-to-end registration/OTP/UAT and log-redaction checks missing; written client sign-off missing.
- **Evidence boundary:** code-inspection and local test evidence only. No owner-confirmed staging/provider claim is treated as independently verified by this reconciliation. No DB/provider/staging/production operations performed.

### SEC-037 / SEC-038 index requirements & infrastructure evidence reconciliation (2026-12-06, docs-only)

**Application-declared AUTH-008 index requirements (local model definitions; not Atlas/runtime-verified):**

| Collection | Key | Required option | Declaration note |
|---|---|---|---|
| `notificationoutboxes` | `{ idempotencyKey: 1 }` | `unique: true` | Declared in `backend/src/models/NotificationOutbox.ts` (`idempotencyKey` field has `unique: true, index: true`); schema name not explicitly set. |
| `otpsendcooldowns` | `{ expiresAt: 1 }` | `expireAfterSeconds: 0` | Declared in `backend/src/models/OtpSendCooldown.ts` (`index: { expires: 0 }`); schema name not explicitly set. |
| `otpsessions` | `{ expiresAt: 1 }` | `expireAfterSeconds: 0` | Declared in `backend/src/models/OtpSession.ts` (`index: { expires: 0 }`); schema name not explicitly set. |
| `pendingregistrations` | `{ email: 1 }` | `unique: true` | Declared in `backend/src/models/PendingRegistration.ts` (`email` field has `unique: true, index: true`); schema name not explicitly set. |
| `pendingregistrations` | `{ expiresAt: 1 }` | `expireAfterSeconds: 0` | Declared in `backend/src/models/PendingRegistration.ts` (`index: { expires: 0 }`); schema name not explicitly set. |

- Index names such as `idempotencyKey_1`, `expiresAt_1`, and `email_1` are **expected Mongoose-generated names** (inference from key pattern), not explicitly named in schemas. Actual deployed names/options remain unverified.
- Earlier observed live index names/key patterns (Atlas, prior observation) do **not** independently establish `unique` or `expireAfterSeconds` options.
- **SEC-037 (2026-12-06, read-only):** BLOCKED for independent live verification in this environment (no authorized Atlas metadata/API capability exposing index options; no secret-safe Render mapping capability). No DB connections, no DB reads/writes, no index creation/modification.

**Infrastructure verification (separate classifications):**
- **Previously observed (not re-verified in SEC-037):** Render staging service identity and env-var names were observed via connected metadata in an earlier session; Atlas databases `bakery_staging` and `test` and collection/index names/key patterns were previously observed.
- **Independently verified (local, SEC-037/038):** app uses `MONGODB_URI` only (`backend/src/config/db.ts`) with no `dbName` override and no alternate URI fallback in code; index requirements above are declared in local model definitions.
- **Owner-confirmed (not independently verified):** staging DB dedication/safe-mode claims where previously reported.
- **Unverified:** actual `MONGODB_URI` target; whether Render staging connects to `bakery_staging`; DB/cluster/project/account isolation; actual live unique/TTL index options.
- **Blocked:** secret-safe Render URI-to-database mapping proof; Atlas index-option metadata retrieval in this environment.

**Release gate (unchanged):** AUTH-008 = **PARTIAL**. GATE 3 = **NOT SATISFIED**. GATE 5 = **NOT SATISFIED**. Release verdict = **NO-GO**.

**Outstanding evidence (required):** (1) actual Atlas index unique/TTL options; (2) secret-safe Render staging URI-to-database mapping; (3) production/staging database and infrastructure isolation evidence; (4) AUTH-008 timing analysis; (5) failure-injection/concurrency/worker crash-recovery tests; (6) staging E2E and provider sandbox verification; (7) log-redaction evidence and written client sign-off.
