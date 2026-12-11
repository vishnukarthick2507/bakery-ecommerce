# Owner Evidence 07 — Staging Runtime Safety Settings

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers  
**Phase:** 13G owner evidence (documentation-only review input)  
**Request reference:** `docs/PHASE-13F-A-OWNER-EVIDENCE-REQUEST.md` (Item 7)  
**Status:** TEMPLATE — NOT OWNER EVIDENCE (contains CONNECTED-ACCOUNT METADATA + owner-supplied screenshot metadata + source-code semantics evidence; owner/runtime confirmation still required)

## Provenance / safety
- This template is preparation only. It contains **no owner-supplied evidence** until completed by the owner.
- CONNECTED-ACCOUNT METADATA may be recorded here only with explicit provenance and must **not** be relabeled as owner-supplied evidence.
- Do **not** include passwords, API keys, tokens, cookies, private keys, connection strings, or full environment-variable values.
- Report **state only** (enabled/disabled/test/live/separated/not configured) where possible. **Variable names are not runtime verification.**

## Evidence source
- Evidence source (dashboard/export/screenshot/attestation): Owner-supplied screenshot (shared in ChatGPT conversation on 2026-12-07). Screenshot filename: OWNER INPUT REQUIRED.
- Connected-account metadata source (if used): CONNECTED-ACCOUNT METADATA retrieved by ChatGPT through the user's connected provider accounts on 2026-12-07 (read-only).
- Source-code implementation evidence: Phase 13G-D read-only source audit (2026-12-07), recorded in `docs/PHASE-13G-D-STAGING-SAFETY-SEMANTICS-AUDIT.md`.
- Provider/account context (name/ID only): Render connected account (workspace ID `tea-d664c49r0fns73chfl7g`) — CONNECTED-ACCOUNT METADATA (2026-12-07).
- Evidence captured by (name/role): OWNER INPUT REQUIRED
- Capture date/time (include timezone): 2026-12-07 (owner-supplied screenshot shared in chat; exact dashboard capture timezone not provided)

## Service/resource identity
- Staging Render service name/ID: `bakery-ecommerce-staging` / `srv-dbhprv67bikc73f8m8n0` (Owner-supplied screenshot / CONNECTED-ACCOUNT METADATA, 2026-12-07)
- Staging frontend/Vercel context (if applicable): OWNER INPUT REQUIRED
- Staging backend URL (non-secret): `https://bakery-ecommerce-staging.onrender.com` (Owner-supplied screenshot / CONNECTED-ACCOUNT METADATA, 2026-12-07)

## Owner-supplied screenshot evidence (Render, 2026-12-07) — NOT runtime verification

| Observed item | Value (names/metadata only) | Provenance / limitation |
|---|---|---|
| Staging env var names visible | `STAGING_SAFE_MODE`, `UAT_SAFE_MODE`, `EMAIL_EXTERNAL_DELIVERY_BLOCKED`, `MONGODB_URI`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN`, `BREVO_SMTP_USER`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `CLOUDINARY_CLOUD_NAME`, `CORS_ORIGIN`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `JWT_SECRET`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, `BACKEND_INTERNAL_URL` | Owner-supplied screenshot (2026-12-07). **Names only; all displayed values masked.** No values recorded/inferred. Names do **not** prove runtime values/behavior. |
| Staging service identity/settings visible | `bakery-ecommerce-staging` (`srv-dbhprv67bikc73f8m8n0`), Web Service, Live, Oregon (US West), `https://bakery-ecommerce-staging.onrender.com`, repo `vishnukarthick2507/bakery-ecommerce`, branch `fix/api-product-data-access`, visible commit `02b14f8`, root dir `backend`, build command `npm install`, auto-deploy Off | Owner-supplied screenshot (2026-12-07). Dashboard metadata only. |
| PR previews / health check | Not established by these screenshots | Owner-supplied screenshot limitation. |

## Connected-account metadata (Render, 2026-12-07) — NOT owner-supplied / NOT runtime verification
| Observed item | Value (names/metadata only) | Provenance / limitation |
|---|---|---|
| Staging env var names listed | `STAGING_SAFE_MODE`, `UAT_SAFE_MODE`, `EMAIL_EXTERNAL_DELIVERY_BLOCKED`, `MONGODB_URI` | CONNECTED-ACCOUNT METADATA. **Names only; values NOT retrieved.** Presence of names does **not** prove enabled state or runtime behavior. |
| Production env var names listed (comparison) | `MONGODB_URI` was listed | CONNECTED-ACCOUNT METADATA. The three staging safety variable names were not shown in the production listing; this is **not** proof of production absence or runtime config. |
| Staging service metadata | auto-deploy Off, PR previews Off, health check Not configured, public network access Everywhere | CONNECTED-ACCOUNT METADATA. Dashboard metadata only. |

## Source-code implementation evidence (Phase 13G-D, 2026-12-07) — NOT Render runtime verification

| Variable | Implementation status | Accepted values | Default | Meaning of `true` | Source refs (audit) | Test evidence (audit) |
|---|---|---|---|---|---|---|
| `STAGING_SAFE_MODE` | Not implemented; no backend runtime reads found | N/A (not implemented) | N/A | No effect | No code/test references found in `backend/src`, `backend/tests`, `.env.example`, `backend/.env.example` | None found |
| `UAT_SAFE_MODE` | Implemented | Case-insensitive `true`/`false` (trimmed); invalid throws | `false` when absent | Enables strict local UAT DB validation and broad external-side-effect blocking | `backend/src/config/uatSafeMode.ts:24-39,56-172,174-182`; `backend/src/server.ts:161-173,188-213,301-304,194`; blocks: `backend/src/services/razorpay.ts:18`; `backend/src/controllers/paymentController.ts:445,582,697,1043`; `backend/src/services/googleAuth.ts:13,42`; `backend/src/controllers/customerAuthController.ts:380`; `backend/src/services/cloudinary.ts:72,247`; `backend/src/controllers/uploadController.ts:36,94`; `backend/src/controllers/whatsappWebhookController.ts:567,597`; `backend/src/services/notificationOutboxService.ts:378,505-519`; `backend/src/services/proposalExpiry.ts:125-146`; `backend/src/services/emailService.ts:588-591` | `backend/tests/uatSafeMode.test.ts` (parse/default/invalid/target validation; blocks Brevo/WhatsApp/outbox/proposal-expiry/Razorpay/webhooks/uploads/Google OAuth; DB-only inventory expiry; normal mode unchanged). `backend/tests/notificationOutboxSafetyModes.unit.test.ts`, `backend/tests/proposalExpirySafetyModes.unit.test.ts` |
| `EMAIL_EXTERNAL_DELIVERY_BLOCKED` | Implemented | Case-insensitive `true`/`false` (trimmed); invalid throws | `false` when absent | Suppresses external email delivery (Brevo/provider boundary); operational suppression, not delivery success | `backend/src/config/emailDeliverySafety.ts:1-18`; `backend/src/server.ts:150-159`; `backend/src/services/emailService.ts:85-104,603-608`; `backend/src/services/notificationOutboxService.ts:146,222,226,662-689`; `backend/src/services/proposalExpiry.ts:146-170` | `backend/tests/emailDeliverySafety.test.ts`; `backend/tests/notificationOutboxSafetyModes.unit.test.ts`; `backend/tests/proposalExpirySafetyModes.unit.test.ts`; refs in `backend/tests/emailService.adminLoginAlert.test.ts`, `emailService.test.ts`, `emailSafetyLogging.unit.test.ts` |

**Source-audit notes (factual):** `UAT_SAFE_MODE=true` requires verified local UAT MongoDB target (mongodb:// localhost/127.0.0.1/::1, port 27018, DB `bluebell_whatsapp_uat`; rejects Atlas/SRV/remote/multi-host/27017) and can fail startup when invalid/mismatched. `EMAIL_EXTERNAL_DELIVERY_BLOCKED=true` suppresses email delivery but does not independently block Razorpay or WhatsApp. No cross-variable combination requirement found. `STAGING_SAFE_MODE` has no effect.

## Recommended configuration (NOT applied / NOT verified in Render)

| Setting | Recommended value (cloud staging) | Why (source-based) | Current verified Render runtime value |
|---|---|---|---|
| `UAT_SAFE_MODE` | `false` | UAT mode enforces local-only UAT DB target; unsuitable for cloud Atlas staging. | OWNER INPUT REQUIRED |
| `EMAIL_EXTERNAL_DELIVERY_BLOCKED` | `true` | Blocks external email delivery at provider boundary. | OWNER INPUT REQUIRED |
| `STAGING_SAFE_MODE` | Do not add (not implemented) | No backend runtime effect found. | OWNER INPUT REQUIRED |

**Important:** Recommendations above are **not applied** and **not verified** as current Render runtime configuration. Do not claim they are configured.

## Findings (owner input required — actual runtime state/values NOT verified)
| Control | Staging state (no values) | Evidence reference | Notes / limitation |
|---|---|---|---|
| `UAT_SAFE_MODE` | OWNER INPUT REQUIRED | OWNER INPUT REQUIRED | Name observed in owner-supplied screenshot + connected-account metadata; source semantics known; **actual Render value/state unverified**. |
| `STAGING_SAFE_MODE` (if used) | OWNER INPUT REQUIRED | OWNER INPUT REQUIRED | Name observed in owner-supplied screenshot + connected-account metadata; **no implementation effect found**; actual Render value unverified. |
| `EMAIL_EXTERNAL_DELIVERY_BLOCKED` | OWNER INPUT REQUIRED | OWNER INPUT REQUIRED | Name observed in owner-supplied screenshot + connected-account metadata; source semantics known; **actual Render value/state unverified**. |
| Razorpay mode (test/live) | OWNER INPUT REQUIRED | OWNER INPUT REQUIRED | Razorpay key/secret/verify-token names observed; values/states unverified. |
| Razorpay webhook endpoint separation (staging vs production) | OWNER INPUT REQUIRED | OWNER INPUT REQUIRED | No evidence. |
| Brevo external-delivery protection/safeguard | OWNER INPUT REQUIRED | OWNER INPUT REQUIRED | `BREVO_SMTP_USER` name observed; config/state unverified. |
| WhatsApp external-messaging protection/safeguard | OWNER INPUT REQUIRED | OWNER INPUT REQUIRED | WhatsApp names observed; config/state unverified. |
| Other staging side-effect protections (if any) | OWNER INPUT REQUIRED | OWNER INPUT REQUIRED | OWNER INPUT REQUIRED |

## Screenshot references
- Screenshot/file name(s): OWNER INPUT REQUIRED (owner-supplied in chat; filename not recorded)
- What each screenshot shows: Render staging service identity/settings and environment-variable names (values masked).
- Redaction confirmation (secrets/connection strings/values removed): All displayed values were masked in supplied screenshots; no values recorded, inferred, retrieved, or exposed.

## Outstanding questions / gaps
- Actual Render runtime safety-setting values/states (enabled/disabled/test/live): OWNER INPUT REQUIRED
- Razorpay staging/production separation and webhook separation: OWNER INPUT REQUIRED
- Brevo/WhatsApp staging protections: OWNER INPUT REQUIRED
- Production frontend/backend mapping: OWNER INPUT REQUIRED

## Reviewer classification (leave blank for Phase 13G review)
- Status (VERIFIED / PARTIALLY VERIFIED / MISSING / CONFLICTING / NOT APPLICABLE): OWNER INPUT REQUIRED (reviewer)
- Reviewer note: OWNER INPUT REQUIRED (reviewer)
