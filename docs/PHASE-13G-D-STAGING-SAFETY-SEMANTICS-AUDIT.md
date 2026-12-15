# PHASE 13G-D — STAGING SAFETY SEMANTICS AUDIT

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Phase:** 13G-D  
**Date:** 2026-12-07  
**Mode:** Strictly read-only source inspection (no `.env` values read, no DB/provider connections, no runtime requests, no file modifications during audit)

## Scope

Searched/inspected references to `STAGING_SAFE_MODE`, `UAT_SAFE_MODE`, `EMAIL_EXTERNAL_DELIVERY_BLOCKED` in `backend/src`, `backend/tests`, `.env.example`, and `backend/.env.example`.

## Findings (exact)

| Variable | Implementation status | Default | Meaning of true |
|---|---|---|---|
| `STAGING_SAFE_MODE` | Not implemented; no backend runtime reads found | N/A | No effect |
| `UAT_SAFE_MODE` | Implemented | false | Enables strict local UAT DB validation and broad external-side-effect blocking |
| `EMAIL_EXTERNAL_DELIVERY_BLOCKED` | Implemented | false | Suppresses external email delivery |

## Implementation details (source-evidenced)

### Accepted values / parsing
- `UAT_SAFE_MODE` (`backend/src/config/uatSafeMode.ts:24-39`): missing/undefined => `false`; `true`/`false` accepted case-insensitively with trimming; any other value throws `Invalid UAT_SAFE_MODE value. Use true or false.`
- `EMAIL_EXTERNAL_DELIVERY_BLOCKED` (`backend/src/config/emailDeliverySafety.ts:1-18`): missing/undefined => `false`; `true`/`false` accepted case-insensitively with trimming; any other value throws `Invalid EMAIL_EXTERNAL_DELIVERY_BLOCKED value. Use true or false.`

### Startup validation / fail-fast behavior
- `EMAIL_EXTERNAL_DELIVERY_BLOCKED` is validated on every startup regardless of mode (`backend/src/server.ts:150-159`); invalid value logs error and exits.
- `UAT_SAFE_MODE` is parsed/validated on startup (`backend/src/server.ts:161-173`); invalid value/config causes exit. When enabled, `assertUatSafeModeConfig()` enforces Mongo target (`backend/src/config/uatSafeMode.ts:166-172`, `:150-156`).
- In UAT mode, DB connection/validation failure is fail-fast (`backend/src/server.ts:188-213`), and startup catch exits when UAT is enabled (`backend/src/server.ts:301-304`).
- No cross-variable combination requirement found in code.

### `UAT_SAFE_MODE=true` semantics
- Enables strict local UAT DB target validation (`backend/src/config/uatSafeMode.ts:56-148`): requires `MONGODB_URI`; rejects `mongodb+srv`/Atlas, non-`mongodb://`, malformed URI, multi-host, remote hosts, missing host, port 27017, ports other than 27018, DB name other than `bluebell_whatsapp_uat`.
- Blocks external side effects (`backend/src/config/uatSafeMode.ts:174-182` and call sites):
  - Razorpay: `backend/src/services/razorpay.ts:18`; `backend/src/controllers/paymentController.ts:445,582,697,1043`
  - Google OAuth: `backend/src/services/googleAuth.ts:13,42`; `backend/src/controllers/customerAuthController.ts:380`
  - Cloudinary/uploads: `backend/src/services/cloudinary.ts:72,247`; `backend/src/controllers/uploadController.ts:36,94`
  - WhatsApp webhooks/outbound: `backend/src/controllers/whatsappWebhookController.ts:567,597`; `backend/src/services/whatsappService.ts:12,15`; `backend/src/services/notificationOutboxService.ts:378,505-519`
  - Proposal expiry email/notification suppression: `backend/src/services/proposalExpiry.ts:125-146`
  - Admin login alert suppression: `backend/src/services/emailService.ts:588-591`
- **Not suitable for cloud Atlas staging target** because UAT mode requires the specific local UAT MongoDB target (localhost:27018 / `bluebell_whatsapp_uat`).

### `EMAIL_EXTERNAL_DELIVERY_BLOCKED=true` semantics
- Suppresses external Brevo email delivery at central boundary (`backend/src/config/emailDeliverySafety.ts:11-18`; `backend/src/services/emailService.ts:85-104,603-608`).
- Outbox/proposal-expiry email paths also handle block/suppression (`backend/src/services/notificationOutboxService.ts:146,222,226,662-689`; `backend/src/services/proposalExpiry.ts:146-170`).
- Suppression is operational (not delivery success); tests cover non-delivery/no retry-consumption semantics where applicable.
- Does **not** independently block Razorpay or WhatsApp.

### `STAGING_SAFE_MODE` semantics
- No backend runtime reads found in `backend/src` or `backend/tests`; no env example entry found. **No effect**.

## Cloud staging recommendation (NOT applied / NOT verified runtime config)

- `UAT_SAFE_MODE=false` (cloud Atlas staging is not the local UAT Mongo target required by UAT mode)
- `EMAIL_EXTERNAL_DELIVERY_BLOCKED=true` (prevent real external email delivery)
- Do **not** add `STAGING_SAFE_MODE`; it is not implemented.

**Important:** These are recommendations only. They are **not** verified Render runtime values and must not be claimed as currently configured.

## Supporting test evidence (names/refs from audit)

- `backend/tests/uatSafeMode.test.ts` (20 refs): parse/default/invalid, rejects 27017/remote/Atlas and accepts only verified local UAT target; blocks Brevo/WhatsApp/outbox/proposal-expiry/Razorpay/webhooks/uploads/Google OAuth; inventory expiry remains DB-only on verified UAT data; normal mode unchanged when disabled/absent.
- `backend/tests/emailDeliverySafety.test.ts`: defaults false when missing; accepts true/false case-insensitively with trimming; treats env true as blocked; rejects invalid values.
- `backend/tests/notificationOutboxSafetyModes.unit.test.ts`: UAT+email block precedence, email-block suppression, WhatsApp unaffected by email block, unchanged when false, PII-safe suppression diagnostic.
- `backend/tests/proposalExpirySafetyModes.unit.test.ts`: UAT precedence, email-block suppression, no retry-count consumption / not marked delivered, PII-safe diagnostics.
- Additional references: `backend/tests/emailService.adminLoginAlert.test.ts`, `backend/tests/emailService.test.ts`, `backend/tests/emailSafetyLogging.unit.test.ts`, `backend/tests/auth.otp.security.regression.test.ts`.

## Safety boundary

- No `.env` values read. No DB/provider connections. No runtime requests. No Render settings changed. No application source/tests modified by this audit. No Phase 13H started.