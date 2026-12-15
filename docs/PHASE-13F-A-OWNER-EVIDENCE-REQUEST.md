# PHASE 13F-A — OWNER EVIDENCE REQUEST (Metadata Only)

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Date:** 2026-12-07  
**Phase:** 13F-A (documentation-only)  
**Status:** REQUEST ONLY — no DB/provider access authorized by this document

## Purpose

To close the remaining Phase 13 infrastructure evidence gaps (P0-01 isolation / P0-02 read-only inspection readiness) **without** connecting to databases or changing provider configuration, we need owner-provided **metadata-only** evidence for the same staging/production environment pair and the same verification window.

This request does **not** authorize database connections, production access, migrations, index creation, deployment, or provider-side changes.

## Current gate status (unchanged)

- **P0-01: BLOCKED — ISOLATION NOT VERIFIED.**
- **P0-02: BLOCKED — READ-ONLY INSPECTION NOT AUTHORIZED.**
- **Gate 3: NO-GO.**
- **Gate 5: NO-GO.**
- **Production readiness: NO-GO.**

## Evidence requested (metadata only)

Please provide the following, labeled by environment (staging / production) and with a capture date/time:

1. **Actual database names**
   - Actual staging database name.
   - Actual production database name.

2. **Render staging service → Atlas mapping (no secrets)**
   - Render service: `bakery-ecommerce-staging` (`srv-dbhprv67bikc73f8m8n0`) (confirm if current)
   - Atlas project/cluster used
   - Database name used
   - Database user name used (name only)

3. **Render production service → Atlas mapping (no secrets)**
   - Render service: `bakery-ecommerce` (`srv-dbg6qauk1f9s73bh4u6g`) (confirm if current)
   - Atlas project/cluster used
   - Database name used
   - Database user name used (name only)

4. **Database role scope (least-privilege evidence)**
   - Role scope for the staging service DB user.
   - Role scope for the production service DB user.
   - Confirm whether broad `readWriteAnyDatabase` on `admin` remains for either user.
   - If broad roles remain, provide an owner-approved remediation plan/timeline (metadata/plan only).

5. **Atlas network access (`0.0.0.0/0`)**
   - Owner-approved explanation or remediation plan for the `0.0.0.0/0` network allowlist entry (comment `for deploy`, as previously observed in connected-account metadata).
   - If retained temporarily, include risk owner and compensating control.

6. **Render environment groups (names/associations only)**
   - Environment-group names.
   - Which Render services are associated with each group.
   - Confirmation that staging and production do not share unintended env groups/credentials (metadata/attestation only).

7. **Staging runtime safety-state confirmation (state only, no values)**
   - `UAT_SAFE_MODE` (enabled/disabled)
   - `STAGING_SAFE_MODE` (enabled/disabled, if used)
   - `EMAIL_EXTERNAL_DELIVERY_BLOCKED` (enabled/disabled)
   - Razorpay mode (test/live) for staging
   - Webhook endpoint separation (staging vs production endpoint identity)
   - Brevo external-delivery protection/safeguard state
   - WhatsApp external-messaging protection/safeguard state

8. **Vercel production mapping (metadata only)**
   - Production deployment identity and deployment target (Preview/Production).
   - Production frontend URL/domain.
   - Frontend-to-backend API URL mapping for production (and staging/preview if used) as URL targets/names only.
   - Confirmation whether latest deployment `dpl_9cwgoKE3P6YxZKXFM2ZYMLgUju6p` (`fix/api-product-data-access`, commit `02b14f8...`, READY, target unresolved) is production, preview, or neither.

9. **Backup/restore readiness (metadata only)**
   - Backup policy.
   - Latest successful backup timestamp.
   - Restore procedure availability/location (no secrets).
   - Last restore drill (date/result) if any.
   - Recovery owner and rollback owner.

10. **If read-only staging inspection is later requested (separate authorization package)**
   - Exact staging target (provider/project/cluster/resource + DB name).
   - Named operator.
   - Read-only method.
   - Approved inspection window.
   - Stop conditions.
   - Backup confirmation.
   - Written owner authorization for read-only inspection only.

## Security instructions (required)

- **Do NOT send:** passwords, secrets, API keys, tokens, private keys, cookies, connection strings, or full environment-variable values.
- **Share only:** names, IDs, roles/scopes, status, timestamps, non-secret URLs, and redacted screenshots.
- **Redact** any sensitive information before sharing screenshots/exports.
- **Do not provide production access** as a substitute for staging evidence.
- If evidence is partial, label it clearly (VERIFIED / OWNER-ATTESTED / HISTORICAL / MISSING).

## How this evidence will be used

- Evidence will be reconciled in a documentation-only Phase 13C-style review.
- No DB/provider connection will be made unless separately and explicitly authorized after isolation is independently established.
- This request does not change gate decisions and does not start Phase 13G.