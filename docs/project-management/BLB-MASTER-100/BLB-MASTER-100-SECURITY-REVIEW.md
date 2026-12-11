# BLB-MASTER-100 — Security Review

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers (bakery-ecommerce)  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Report date:** 2026-12-03  
**Maintained by:** Security Engineer / Delivery Lead  
**Rule:** No secrets exposed. No production systems touched. No real payments or provider operations.

---

## Source of truth

Primary reference: `docs/security/BLB-03T-SECURITY-REVIEW.md` (BLB-03T, read-only, findings S01–S07).  
Historical S05 design snapshot: `docs/security/BLB-03U-S05-REMEDIATION-DESIGN.md` is missing. Its former “awaiting implementation approval” state is superseded by BLB-PM-001 below: C1-C3 are present locally and focused tests pass; provenance/formal acceptance and operational verification remain open.

---

## Controls observed (from BLB-03T)

| Control | Location | Status |
|---------|----------|--------|
| JWT secret min length (32 chars) | `backend/src/config/jwt.ts:1-7` | Present |
| Admin/customer auth checks (token type, existence/active state, token-version match) | `backend/src/middleware/auth.ts` | Present |
| Next.js admin route protection (token-shape/signature + backend `/api/auth/verify`) | `middleware.ts:35-99` | Present |
| CSRF protection (trusted Origin; exempts safe methods/no-auth-cookie/Razorpay webhook) | `backend/src/middleware/csrf.ts:41-95` | Present |
| Razorpay HMAC SHA256 timing-safe comparison (payment + webhook); webhook blocked in UAT | `backend/src/controllers/paymentController.ts:54-67,395-445,761-797` | Present |
| Order/payment integrity (Zod, server-side price/stock, idempotency, ownership) | `orderController.ts`, `paymentController.ts` | Present |
| OTP controls (HMAC-hashed OTP, timing-safe compare, max attempts, TTL, cooldown, rate limiting) | `otpService.ts`, `OtpSession.ts`, `OtpSendCooldown.ts`, `customerAuthController.ts`, `rateLimit.ts` | Present |
| WhatsApp safeguards (webhook signature, idempotent events, STOP/consent withdrawal, template fail-closed, UAT blocking) | `whatsappWebhookController.ts`, `whatsappConsentService.ts`, `notificationOutboxService.ts`, `whatsappService.ts`, `whatsappTemplateRegistry.ts` | Present |
| Public product API field projection (`PUBLIC_PRODUCT_FIELDS` excludes stock/cost/reorderLevel/leadTimeDays) | `productController.ts:69-70`, applied at lines 135-137, 202, 251 | SOURCE IMPLEMENTED |
| `includeInactive=true` requires `authenticateAdmin` | `productRoutes.ts:26-28` | SOURCE IMPLEMENTED |
| UAT safe mode (`UAT_SAFE_MODE`, `EMAIL_EXTERNAL_DELIVERY_BLOCKED`) blocks external side effects | `config/uatSafeMode.ts`, `.env.example` | CONFIGURED |

---

## Confirmed findings (S01–S07) — remediation required

| ID | Severity | Summary | Remediation approval required? |
|----|----------|---------|-------------------------------|
| S01 | Medium | Duplicate `/api/auth/me` route with mixed admin/customer delegation logic | Yes (code/API behavior change) |
| S02 | Medium | OTP value returned in non-production `sendOtp` API response when external delivery not UAT-suppressed | Yes (code/behavior + env-guard validation) |
| S03 | Medium | Rate limiting not applied to order creation, payment create/retry/verify, custom cake submission | Yes (may affect legitimate traffic) |
| S04 | Low | Inconsistent anti-enumeration/privacy responses in registration & profile update | Yes if user-facing messages change |
| S05 | Low | PII/operational detail exposure in admin login alerts & diagnostics | Yes (C1 privacy transform, C2 dedupe, C3 diagnostics, C4 docs) |
| S06 | Informational | WhatsApp TRACK flow records outbound "SENT" without provider dispatch | Yes (behavior/data-semantics change) |
| S07 | Low | Public custom-cake submission endpoint unauthenticated without dedicated rate limiting | Yes (operational and/or code changes) |

---

## Historical S05 remediation status (superseded by BLB-PM-001)

- **Historical status at the time of the original review:** DESIGN COMPLETE — AWAITING explicit owner approval before Step 4C implementation. This no longer describes the current workspace.
- **Files expected to change:** `backend/src/services/emailService.ts`, `backend/src/controllers/authController.ts`, `.env.example`/`backend/.env.example` (C4 docs, names only), plus tests.
- **Constraints honored:** process-local dedupe only (no Redis/DB); no suppression of distinct logins; claim-before-delivery; login unaffected by alert failure; no sensitive data in diagnostics; pre-existing dirty work preserved.

---

## Unverified concerns (require separate authorization/access)

| Concern | Status |
|---------|--------|
| Dependency vulnerabilities (no `pnpm audit` / advisory correlation performed locally) | UNVERIFIED |
| Production CORS/origin/cookie/proxy correctness | UNVERIFIED |
| Express/error-handling leakage in runtime | UNVERIFIED |
| Real-provider webhook/network behavior (Meta/Razorpay/Brevo/Google/Cloudinary) | UNVERIFIED (blocked in UAT) |
| Compensating infrastructure controls (WAF/CDN/gateway rate limits, bot protection) | UNVERIFIED |

---

## Public product API staging-only verification plan (BLK-04)

Source-level behavior confirmed correct via inspection and passing tests (`productController.test.ts`):
- `GET /api/products` — applies `PUBLIC_PRODUCT_FIELDS` projection, excludes `stock`, `cost`, `reorderLevel`, `leadTimeDays`; filters `{ active: true }` unless `includeInactive=true`
- `GET /api/products/slug/:slug` — applies `PUBLIC_PRODUCT_FIELDS`, filters `active: true`
- `GET /api/products/:id` — applies `PUBLIC_PRODUCT_FIELDS`, filters `active: true`
- `includeInactive=true` — requires `authenticateAdmin` middleware; returns 401 unauthenticated

**Deployed status:** Live Render origin behind Vercel preview still returns `stock` on all three public endpoints (per PR #4 body rechecks). Source fix (`PUBLIC_PRODUCT_FIELDS`) not verified as deployed. Backend deployment identity/SHA unknown.

**Staging-only verification plan (requires BLK-02/BLK-03 approval — Render access + staging provisioning):**
1. Deploy PR #4 source (`fix/api-product-data-access` head `02b14f8`) to isolated staging backend
2. Point staging at `bakery_staging` database (isolated from production)
3. Set `STAGING_SAFE_MODE=true`, `EMAIL_EXTERNAL_DELIVERY_BLOCKED=true`
4. Run HTTP checks against staging:
   - `GET /api/products` — 200, records omit `stock`, `cost`, `reorderLevel`, `leadTimeDays`
   - `GET /api/products/slug/<slug>` — 200, omits internal fields
   - `GET /api/products/<id>` — 200, omits internal fields
   - `GET /api/products?includeInactive=true` without admin — 401
   - `GET /api/products?includeInactive=true` with admin — 200, retains full fields
5. Confirm 19 active + 2 inactive products preserved (no migration rerun, no stock values initialized)
6. Record results; do not modify production or Render production settings

**Blocked by:** BLK-02 (Render access), BLK-03 (staging safety controls verification), BLK-04 (staging deployment approval). No production changes.

---

## Security release gate (GATE 3)

Release-blocking findings S01–S07 must be resolved or formally accepted through the appropriate approval process before GATE 3 can be satisfied. Currently **NOT SATISFIED**. The old statement that S05 is not implemented is superseded by the BLB-PM-001 reconciliation below; other findings and external verification remain open.

---

## BLB-PM-001 security evidence correction (2026-12-05)

- **S05 C1-C3:** Present in current workspace; fresh focused run of the two email/admin-alert suites passed 47 tests. A1 provisional owner acceptance was previously recorded; formal closure is not established. The historical design document remains missing and should be treated as a provenance gap, not as evidence that the code is absent.
- **BLB-SEC-019:** Payment metrics-recalculation log redaction is locally implemented and its focused regression passed 1 test; backend typecheck passed. Broader request-path error-object logging and deployed log-sink behavior remain open/unverified.
- **SEC-03:** Five endpoint limiter wiring is implemented; focused rate-limit tests passed 9 tests across 3 files. Process-local counters, IP-only keying, proxy topology dependency and deployed behavior remain limitations.
- **SEC-06:** Source sanitization/gating is implemented. Owner-reported staging checks found no restricted fields on list/ID/slug and an unauthenticated inactive-products request returned 401. Staging DB isolation/safe-mode values are owner-confirmed only; admin-authenticated inactive query is unverified; staging SHA differs from current local HEAD. Do not claim candidate deployment or production verification.
- **Gate:** GATE 3 remains NOT SATISFIED; this reconciliation changes evidence status only and does not declare all S01-S07 findings resolved or accepted.

## AUTH-007 recovery implementation reconciliation (2026-12-05)

Registered reset-email delivery now uses the existing durable notification outbox worker. The HTTP endpoint no longer waits on provider latency; the OTP is AES-256-GCM encrypted and recipient-bound while queued, then cleared from the outbox on successful delivery or terminal dead-letter. The local regression and full-suite evidence is in BLB-MASTER-100-TEST-RESULTS.md.

This mitigates the provider-dependent timing and reliability issue, but AUTH-007 is **PARTIAL**, not closed: existing/unknown account paths still do different database work, timing equivalence is not measured in a production-like environment, and no provider/deployment verification was performed. GATE 3 remains **NOT SATISFIED**.

## AUTH-007 request-path and key-rotation review (2026-12-05)

The previous statement above is superseded for the current local source: production reset requests now do the same cooldown and outbox work regardless of account existence. The worker performs the account lookup, creates a reset OTP session only for a registered user, and suppresses unknown-address delivery. Tests assert no account lookup occurs during the HTTP request and measure 20 alternating registered/unknown requests in the isolated test database (latest P50/P95: 16.54/21.42 ms vs 17.29/20.92 ms). These are local diagnostics only, not constant-time or deployed evidence.

The outbox envelope supports versioned AES-GCM key IDs and legacy v1 decryption. Rotation tests cover pending payloads across key rotation, missing key IDs, and legacy payloads. Keep old v2 keys until all referencing jobs reach a terminal state or are safely expired; keep the prior OTP_SECRET through legacy v1 job and dependent OTP-session expiry. Reset delivery exceptions are persisted as a generic message, retry payloads remain encrypted, and terminal payloads are cleared.

AUTH-007 remains **PARTIAL** pending production-like timing/security acceptance, deployed keyring and worker configuration evidence, operational dead-letter handling, and provider/deployment evidence. GATE 3 remains **NOT SATISFIED**.

The generic `/auth/otp/send` schema now rejects `PASSWORD_RESET`; the dedicated forgot-password flow is the only reset-email enqueue path. This narrows the generic-purpose surface and is covered by a regression test. It does not close AUTH-013: the supported generic purposes remain email-address based and rely on current rate limits.

AUTH-008 adjacent correction: registration no longer returns 503/502 or `uatSuppressed` only for unknown addresses; configuration/delivery/internal failures now use the generic response. Tests cover registered/unknown responses for these branches. Registration still hashes and calls email synchronously only for a new address, so a timing side channel remains. AUTH-008 is PARTIAL, not closed.

Final local evidence reconciliation (2026-12-05): the preceding timing sample is superseded by the final diagnostic (registered P50/P95 43.43/47.70ms; unknown P50/P95 42.71/64.41ms, 20 requests per group on MongoDB Memory Server). It is not a constant-time or deployed-system proof. Final focused authentication/recovery/outbox/OTP tests passed 122/122; backend typecheck passed; full suite passed 808/808 across 63 files, no skipped tests. AUTH-007 remains PARTIAL and GATE 3 remains NOT SATISFIED pending deployed key configuration, operational key retention/dead-letter evidence, production-like security acceptance and other open findings.
