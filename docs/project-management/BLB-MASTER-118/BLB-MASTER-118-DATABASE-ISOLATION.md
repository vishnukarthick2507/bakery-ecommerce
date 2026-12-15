# BLB-MASTER-118 — Database Isolation

**Date:** 2026-12-04  
**Mode:** STRICTLY READ-ONLY  
**Priority:** HIGHEST

## Question

Do Production (`bakery-ecommerce`) and Staging (`bakery-ecommerce-staging`) use separate MongoDB databases, and is staging safe from production data mutation?

## Evidence

| Evidence | Finding | Status |
|---|---|---|
| Two Render services exist (user inventory) | Separate services, names, URLs, IDs reported | PARTIALLY VERIFIED |
| `render.yaml` (repo) | Declares single backend service with `MONGODB_URI` `sync:false`; no staging service | VERIFIED |
| Backend DB code (`backend/src/config/db.ts`) | Uses `process.env.MONGODB_URI`; no hardcoded DB name | VERIFIED |
| Staging-branch safety code (`origin/fix/api-product-data-access:backend/src/config/stagingSafety.ts`) | `STAGING_SAFE_MODE` requires `MONGODB_URI` DB name `bakery_staging`; rejects `test/production/prod`; allows `mongodb+srv` but enforces DB name | VERIFIED (code exists on staging branch) |
| Staging-branch DB connect behavior | `db.ts` on staging branch enforces staging/UAT safe mode checks (per prior BLB evidence / branch code) | PARTIALLY VERIFIED |
| Actual Render staging `MONGODB_URI` value/db name | Not inspected (forbidden to expose) | UNKNOWN |
| Actual Render production `MONGODB_URI` value/db name | Not inspected | UNKNOWN |
| Whether staging env has `STAGING_SAFE_MODE=true` | Not inspected | UNKNOWN |
| Actual DB records/collections comparison | Not performed (forbidden) | NOT APPLICABLE |

## Assessment

- **Separate Render services do NOT prove separate databases.** Both could point to same `MONGODB_URI`.
- Code on staging branch supports a guard (`STAGING_SAFE_MODE` => requires DB name `bakery_staging`), which is a strong safety control **if enabled and correctly configured**.
- But runtime env configuration on Render staging is unknown, so we cannot confirm guard is active.
- We cannot confirm staging and production DB names/URIs are different without safe metadata/value access.

## Final isolation verdict

**UNVERIFIED — NOT SAFE TO CLAIM ISOLATION.**

Staging **must not** be declared safe for UAT until owner confirms (without exposing values in chat): staging Render service has `STAGING_SAFE_MODE=true`, `MONGODB_URI` points to dedicated `bakery_staging` (or explicitly approved non-prod DB), and production uses a different DB. Also confirm no production payment/email/WhatsApp side effects.