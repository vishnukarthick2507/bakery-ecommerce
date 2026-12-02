# Bluebell Bakehouse — Security Overview

> **Note:** This document summarizes verified code-level security controls and recent remediations. It is not a formal external security certification; live staging penetration/API verification (`BLB-05A` 18 checks) remains pending deployment.

## 1. Core Security Controls Implemented
- **Authentication & Session Isolation:** Separate `admin-token` and `customer-token` HTTP-only cookies, `tokenVersion` revocation on logout/password-change, and `active: true` enforcement on customer sessions and Google OAuth sign-in.
- **Public Product API Protection:** `PUBLIC_PRODUCT_FIELDS` allowlist (`name slug description price category images availability preparationTime`) is enforced at the backend API layer for public endpoints; responses are defensively sanitized to exclude internal fields (`stock`, `cost`, `reorderLevel`, `leadTimeDays`, supplier/internal inventory/admin-only). `includeInactive=true` requires `authenticateAdmin`.
- **Staging/UAT Safety Modes:** `UAT_SAFE_MODE` preserves strict local-only UAT DB validation and external-side-effect blocking. `STAGING_SAFE_MODE` supports dedicated Atlas staging DB `bakery_staging` only, rejects production/unsafe DB targets (including `test`), fail-closes real email/WhatsApp, requires Razorpay test credentials (`rzp_test_...`) and blocks live Razorpay credentials, and preserves production behavior when disabled. Invalid safety config fails startup.
- **Guest Order & IDOR Protection:** Guest tracking requires matching `orderNumber` + `phone`. Customer reschedule responses (`acceptProposal`, `declineProposal`, `requestAlternativeSlot`) require `order.userId` matching the authenticated customer (`404` on unowned/guest orders). Custom cake request reads/responses bind to owning `userId` (or verified phone for unlinked legacy requests).
- **CSRF & CORS:** `csrfProtection` checks `Origin` against `getTrustedOrigins()` whenever auth cookies are present on state-changing routes (exempting signed Razorpay/WhatsApp webhooks).
- **Input Validation & Injection/ReDoS Defense:** Zod schemas validate payloads, `mongoose.isValidObjectId(id)` returns `400` on malformed IDs across controllers, and `escapeRegex` (`backend/src/lib/regex.ts`) escapes `$regex` metacharacters across all 5 search controllers.
- **Rate Limiting, Secrets & PII Redaction:** `rateLimit.ts` protects auth/OTP/checkout/payment/custom-cake endpoints; `logger.ts` redacts PII/tokens; `helmet` sets security headers; Razorpay and WhatsApp webhooks verify signatures with `timingSafeEqual`.

## 2. Remediated Findings in Current Release (`b862320` / `9268d65`)
| Finding | Severity | Affected File | Fix & Verification |
|---|---|---|---|
| Guest order reschedule IDOR | High | `orderController.ts` | Require `order.userId === customerId`; verified in `auditDefectsRegression.test.ts` & `reschedule.test.ts`. |
| Deactivated user allowed via Google OAuth | Medium | `customerAuthController.ts` | Reject `!user.active` with `401` before linking/cookie; verified in `auditDefectsRegression.test.ts`. |
| Unescaped `$regex` search inputs | Medium | `product/order/customCake/adminCustomer/adminWhatsApp` controllers | Added `escapeRegex` helper; verified in `auditDefectsRegression.test.ts`. |
| `require("mongoose")` crash in ESM | High | `adminCustomerController.ts` | Replaced with ESM `import mongoose`; verified in `auditDefectsRegression.test.ts`. |
| Missing `isValidObjectId` 400 guards | Low-Med | `customCakeController.ts`, `adminWhatsAppController.ts` | Return `400` on invalid IDs; verified in `auditDefectsRegression.test.ts`. |
| Expired `PendingRegistration` TTL lag | Medium | `customerAuthController.ts` | Filter active `expiresAt > now` & delete expired records; verified in `auditDefectsRegression.test.ts`. |
| `/admin` & `/api/` exposed in `robots.ts` | Low | `app/robots.ts` | Added `disallow: ['/admin', '/api/']`. |
