# AUTH / OTP / Password Recovery Test Gap Matrix

**Project:** Bluebell Bakehouse  
**Branch/HEAD:** `fix/public-product-api-security-pr5-ci-remediation` / `b5d0008fccf04b852f178f8ebab405ba12b66edc`  
**Date:** 2026-12-04  
**Method:** Local static inspection of test files (`backend/tests/adminAuth.test.ts`, `backend/tests/customerAuth.test.ts`, `backend/tests/otp.test.ts`) and auth implementation. Tests were **not re-executed** in this audit pass.

## Existing coverage observed (by test name / file)

| Area | Evidence (test file) | Observed coverage |
|---|---|---|
| Admin auth/session | `backend/tests/adminAuth.test.ts` | Invalid login, unknown admin, wrong password, valid login, alert failure behavior, logout cookie clear, tokenVersion in JWT, stale/legacy/missing tokenVersion cases, logout invalidation, nonexistent admin, stale token on verify/me/admin/me, customer token rejected on admin API, Brevo diagnostics auth/config checks. |
| Customer auth/profile | `backend/tests/customerAuth.test.ts` | Register/login happy paths, duplicate email/phone generic responses, pending registration generic response, wrong password, unregistered email, `/me` behavior, cookie flags, logout invalidation, profile auth/duplicate-phone generic conflict. |
| OTP/password reset/register | `backend/tests/otp.test.ts` | OTP generation/hash properties, create/verify/consume, wrong OTP increments attempts, expired OTP rejected, concurrent verify single success, purpose scoping, OTP send dev/prod behavior, missing/failed email delivery handling, proof cookie flags, registration/login OTP flows, registration completion, proof reuse/concurrency, cooldown 429, rate-limit by email/IP, some forgot-password generic responses/cooldown, reset proof missing-user generic 401, invalid reset proof generic and successful reset behavior. |

## Gap matrix

| ID | Severity | Scenario | Current evidence | Gap / risk | Recommended test | Status |
|---|---|---|---|---|---|---|
| TG-001 | Critical | Forgot-password does not reveal account existence when cooldown/rate-limit applies (existing vs non-existing email) | `otp.test.ts` covers generic responses for unknown/missing config/delivery failure and cooldown 429 (`otp.test.ts:916,928,968,1009`), but not an explicit existing-vs-non-existing comparison under same cooldown window | Implementation may return 429 only for existing user path (see AUTH-007) enabling enumeration | Add test: request forgot-password for existing email until cooldown; request for non-existing email in same conditions; assert same status/body/timing class (or same externally observable behavior) | Not Verified |
| TG-002 | High | `/api/auth/otp/verify` with `purpose=PASSWORD_RESET` should not consume reset OTP into wrong proof type | No test observed for this endpoint/purpose combination | AUTH-014 design weakness; could break reset flow or confuse proof handling | Add test: send forgot-password OTP, verify via `/api/auth/otp/verify` with PASSWORD_RESET, then assert reset-password cannot succeed with registration proof cookie / endpoint rejects purpose | Not Verified |
| TG-003 | High | Reset token reuse after successful password reset | `otp.test.ts` covers invalid reset proof generic and normal reset success (`1067`) but not replay of same reset token/cookie after success | Reuse would allow repeated reset/session invalidation or replay bugs | Add test: complete reset once, replay same reset cookie/token, expect 401 generic invalid/expired | Not Verified |
| TG-004 | High | Reset proof cannot be used for different email/purpose | Partial model/controller evidence (`consumeResetProof` matches jti+email) | Token substitution risk if checks regress | Add test: obtain reset proof for email A, attempt use with manipulated context/email mismatch, expect reject | Not Verified |
| TG-005 | High | Excessive OTP verify attempts across sessions / new session issuance | Session attempts max 3 tested (`otp.test.ts:739`); cooldown/rate limit tests exist | Attackers may request new OTP sessions repeatedly | Add test: repeated send+fail cycles for same identifier; assert rate-limit/cooldown/escalation behavior as intended | Partial |
| TG-006 | High | OTP resend abuse across IPs / distributed requests | Rate limit key includes email+IP (`rateLimit.ts`); cooldown is identifier+purpose | Distributed abuse may bypass per-IP controls | Add integration/security test simulating multiple IPs same email and same IP multiple emails; document expected limits | Not Verified |
| TG-007 | High | Password reset invalidates previous customer sessions (end-to-end) | Change-password invalidation tested indirectly via tokenVersion behavior in admin tests pattern? No explicit customer reset session invalidation test observed | Stale customer JWT may remain valid after reset if regression | Add test: login, capture cookie/JWT, reset password, old session `/me` or auth action fails | Not Verified |
| TG-008 | Medium | Change-password invalidates previous customer sessions | CustomerAuth has change-password route but no test observed in inspected files | Stale sessions after credential change | Add test: login, change password, old token rejected, new login works | Not Verified |
| TG-009 | Medium | Forgot-password for existing email with delivery success/failure in production-like config | Some generic response cases covered (`928,968`) | Realistic provider-failure paths may leak state/timing | Add tests for Brevo configured+send success (generic 200, session/cooldown created) and thrown errors | Partial |
| TG-010 | Medium | OTP send purpose restrictions / abuse | OTP send tested for generic flows; purpose-specific restrictions not observed | Arbitrary purpose creation/spam | Add tests for unsupported/abused purpose values and intended allowed contexts | Not Verified |
| TG-011 | Medium | Admin password hashing/provisioning lifecycle | Admin login tests seed bcrypt hash directly (`adminAuth.test.ts` uses `bcrypt.hash`) | No coverage for admin creation/rotation/bootstrap | Add tests/process checks for admin credential management path if exists | Not Verified |
| TG-012 | Medium | Login brute-force lockout/rate limit behavior (customer/admin) | Rate limit middleware exists; no explicit tests observed | Limits may regress | Add tests for admin/customer login 429 after threshold | Not Verified |
| TG-013 | Medium | Registration completion token replay | Concurrency/duplicate cases partly covered (`otp.test.ts:512,677,711`) | Single-use proof replay after success/failure not explicit | Add test: reuse registration token after successful completion and after consumed proof | Partial |
| TG-014 | Low | Error/log redaction for auth flows | No log-content assertions observed | Secrets/PII could leak into logs in future | Add tests with logger spy asserting no OTP/password/token/raw secret in logs | Not Verified |
| TG-015 | High | Password schema/validation consistency across register/reset/change | Schema present in code; no explicit boundary tests observed | Weak passwords or inconsistent rules may be accepted | Add tests for min/max/complexity/confirm mismatch/common edge cases | Partial |

## Summary

- **Observed existing coverage:** good baseline for admin tokenVersion/session invalidation, customer login/register basics, OTP generation/hash/expiry/attempts/cooldown, and some forgot/reset generic behaviors.
- **Main gaps:** account-enumeration under cooldown (forgot-password), PASSWORD_RESET misuse via generic verify endpoint, reset-token replay, session invalidation after reset/change-password, resend/distributed abuse, and auth rate-limit regression tests.
- **No tests were modified or executed during this audit.** Findings are based on static inspection of test names/code paths.
## BLB auth recovery regression update (2026-12-05)

The prior TG-001 and TG-009 rows are superseded by current evidence: existing/unknown addresses now receive the same generic response and cooldown/rate-limit behavior; registered reset-email delivery is queued durably and no longer awaited by the HTTP request. Focused regression coverage includes mocked delivery success/failure, retry state, ciphertext recipient binding, and rate-limit parity. AUTH-007 remains **PARTIAL** because database-work timing has not been normalized or measured in a production-like deployment. No provider call was made.
## AUTH-007 follow-up evidence (2026-12-05)

This addendum supersedes the earlier AUTH-007 test-gap statuses above; their historical notes are retained.

- The production forgot-password endpoint performs the same cooldown and outbox persistence for registered and unknown addresses without querying `User` or creating `OtpSession` in the request path. The existing generic response/status and cooldown/rate-limit tests remain.
- The worker performs the account lookup, creates a reset OTP session and sends only for a registered account. Unknown-address jobs are terminally cleared without email. Tests verify request path, response parity, mocked successful delivery, retry, and dead-letter handling.
- `auth.otp.security.regression.test.ts` measures 20 alternating requests per group using the isolated MongoDB Memory Server. Latest isolated diagnostic: P50/P95 registered 16.54/21.42 ms; unknown 17.29/20.92 ms. This is diagnostic local evidence, not a constant-time guarantee or deployed-system measurement.
- Versioned-key tests verify pre-rotation and post-rotation jobs, successful decryption, unavailable key ID failure, and legacy v1 compatibility. Reset payload cleanup and generic worker error persistence are covered.

AUTH-007 remains **PARTIAL** pending deployed configuration/key-distribution evidence, production-like timing assessment, and formal security acceptance. Do not mark TG-001/TG-009 as proof of constant timing or real-provider behavior.

Final verification reconciliation (2026-12-05): the timing values in the preceding addendum were from an earlier run. The latest diagnostic measured registered P50/P95 43.43/47.70ms and unknown P50/P95 42.71/64.41ms (20 alternating requests per group, MongoDB Memory Server). This is not a constant-time guarantee. The final focused auth/recovery/outbox/OTP run passed 122/122; the complete backend suite passed 808/808 across 63 files; backend typecheck passed. Exact command and duration evidence is in `BLB-MASTER-100-TEST-RESULTS.md`.
