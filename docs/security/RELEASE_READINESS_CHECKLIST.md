# Release Readiness Checklist

**Project:** Bluebell Bakehouse  
**Branch/HEAD:** `fix/public-product-api-security-pr5-ci-remediation` / `b5d0008fccf04b852f178f8ebab405ba12b66edc`  
**Date:** 2026-12-05 (reconciled via BLB-PM-001)
**Scope:** Documentation/evidence checklist only. No staging/production actions executed.

## Status legend
- `[x]` Verified by local evidence in this audit/session
- `[~]` Partial / documented but not runtime-verified
- `[ ]` Not verified / blocked / not executed

## 1. Local development & code safety
- [x] Branch/HEAD/Git status recorded before audit.
- [x] Existing modified/untracked files preserved (no reset/clean/discard).
- [x] Full backend suite passed (793/793, 63 files, exit 0; 676.66s) before the single Mongoose option update; the affected customer-auth file then passed 27/27 and backend typecheck passed after the update.
- [x] Backend typecheck passing (`npm.cmd run typecheck` in `backend/`, exit 0; fresh current-checkout run).
- [x] Root TypeScript check passing (`npm.cmd run typecheck`, exit 0; fresh current-checkout run).
- [x] Frontend production build passing (`npm.cmd run build`, exit 0; 40 static pages; local font assets included).

## 2. Environment configuration (no secret values)
- [x] Env var *names* documented in `.env.example` / `backend/.env.example` / deploy config.
- [ ] Production/staging env values verified by owner (metadata only) — **BLOCKED**.
- [ ] Required secrets present in staging/prod dashboards confirmed by owner — **BLOCKED**.
- [ ] No secrets committed (requires dedicated secret scan/review) — **Not Verified**.

## 3. Database backup & recovery
- [ ] Backup procedure documented and owner-approved for target environment — **Not Verified**.
- [ ] Restore procedure documented and tested in non-prod drill — **Not Verified**.
- [ ] Pre-migration backup/rollback point confirmed for Razorpay webhook index change — **Blocked**.

## 4. Staging deployment & isolation
- [~] Render staging service name/ID/URL and configured branch independently verified via BLB-SEC-033; production resource comparison remains unverified.
- [~] Staging live deployment status/SHA independently verified via BLB-SEC-033; live SHA differs from local HEAD, and the current local candidate is not deployed.
- [x] Staging backend URL independently identified from Render service metadata; do not substitute the separately documented backend URL.
- [ ] Staging MongoDB database name and provider/project/cluster identity confirmed and compared with production — **Not verified** (`bakery_staging` is intended only).
- [~] `STAGING_SAFE_MODE=true` owner-confirmed; effective runtime value **not independently verified**.
- [~] `EMAIL_EXTERNAL_DELIVERY_BLOCKED=true` owner-confirmed; effective runtime value **not independently verified**.
- [ ] Staging credentials separate from production; Razorpay test mode confirmed — **Missing owner evidence**.
- [~] Vercel Preview deployment is independently recorded READY at SHA `02b14f8237bbc9eccafecbfb75c29f24b880428b`; API routing to staging (not production) remains **NOT VERIFIED**.
- [ ] Explicit owner approval for read-only staging DB inspection recorded — **Missing**.
- [ ] Explicit owner authorization for direct read-only HTTP verification of BLB-ENG-SEC-06 public endpoints (`GET /api/products`, `GET /api/products/slug/:slug`, `GET /api/products/:id`) after non-production staging target is positively identified - **Missing (BLB-SEC-030: no owner confirmation received)**.

## 5. Razorpay webhook/index readiness (critical)
- [x] Runbook exists: `docs/project-management/RAZORPAY_WEBHOOK_INDEX_RUNBOOK.md`.
- [x] App code fail-closed when unique `eventId` index not verified (local code/test evidence).
- [ ] Read-only staging DB inspection completed (db identity, index inventory, duplicate `eventId` check) — **Blocked**.
- [ ] No duplicate `eventId` records in staging — **Blocked**.
- [ ] Explicit owner approval to run `createIndex({eventId:1},{unique:true,name:"eventId_1"})` on staging — **Missing**.
- [ ] Staging unique index created/verified in actual DB metadata — **Not executed**.
- [ ] `/health` reports `razorpayWebhook.indexReady=true` in staging — **Not verified**.
- [ ] Signed Razorpay sandbox webhook processed once in staging — **Not verified**.
- [ ] Duplicate webhook replay shows no duplicate side effects — **Not verified**.
- [ ] Invalid webhook signature rejected; no side effects — **Not verified**.

## 6. Frontend/backend deployment order
- [~] Deployment workflow doc exists (`DEPLOYMENT_WORKFLOW.md`).
- [ ] Environment-specific deploy order and rollback owner confirmed — **Not verified**.
- [ ] Vercel/Render production env parity/required vars confirmed — **Blocked**.

## 7. Smoke tests & UAT
- [ ] Staging smoke test checklist executed with evidence — **Not executed**.
- [ ] Guest checkout UAT (no real payments) — **Not executed**.
- [ ] Admin auth/order management UAT — **Not executed**.
- [ ] Payment sandbox UAT — **Not executed**.
- [ ] Webhook sandbox + replay UAT — **Not executed**.

## 8. Rollback / monitoring / incident response
- [~] Rollback mentioned in docs/runbook context but not environment-specific — **Partial**.
- [ ] Monitoring/alerts for `/health` degraded/index-not-ready configured — **Not verified**.
- [ ] Incident response contacts/escalation path documented — **Not verified**.
- [ ] Log review procedure for webhook/payment failures documented — **Partial**.

## 9. Production release approval & handover
- [ ] Security audit findings reviewed by owner — **Pending**.
- [ ] Critical/high findings accepted/remediated with evidence — **Pending**.
- [ ] Staging verification evidence package completed — **Blocked**.
- [ ] Explicit production release approval recorded — **Missing**.
- [ ] Client handover/sign-off record — **Missing**.

## Release blockers (current)
1. **BLK-STAGE-001 (Critical):** Database isolation remains unverified: staging/production resource comparison, URI-to-resource mapping, environment-group/effective configuration, and credential inheritance are not evidenced. Staging service identity and live SHA are independently verified by BLB-SEC-033, but do not prove database isolation or current-candidate deployment.
2. **BLK-STAGE-002 (Critical):** No explicit owner approval for read-only staging DB inspection; no staging-only target identifier provided.
3. **BLK-RZP-001 (Critical):** Razorpay webhook unique index not verified in real staging/prod DB; migration not approved/executed.
4. **BLK-RZP-002 (High):** No real Razorpay sandbox webhook/replay/invalid-signature staging evidence.
5. **BLK-OPS-001 (High):** Backup/restore/rollback/monitoring procedures not verified for target environment.

---

## BLB-PM-001 current evidence reconciliation (2026-12-05)

- Root and backend TypeScript checks passed; the complete backend Vitest suite passed (63 files / 793 tests, no failures or skips); the focused eight-file regression run passed (109 tests).
- Frontend production build passed after the local Inter and Playfair Display font migration; 40 static pages were generated and both local assets were present in output.
- Owner-reported staging product checks passed for list/ID/slug field filtering and unauthenticated `includeInactive=true` rejection. Admin-authenticated inactive access remains unverified. Staging isolation and safety values are owner-confirmed, not independently verified, and the reported deployed SHA differs from local HEAD.
- Isolated Playwright runtime remains **BLOCKED**, not passed: static hardening/reviews are documented, but no existing outbound-denied runtime was established and no Playwright execution occurred.
- The Next.js middleware-to-proxy convention migration is locally verified by root TypeScript validation and production build; the migration did not receive browser runtime verification. Security, provider, operational, UAT, client-acceptance and production-release gates remain open.

Use the task-specific evidence in `docs/project-management/BLB-MASTER-100/BLB-MASTER-100-TEST-RESULTS.md`. Do not interpret local tests or owner-reported staging observations as production approval. The existing official score supports **0% verified production completion**. A separate development score is not calculated until each of the 57 BLB-ENG requirement rows has a directly mapped local verification; a separate release-acceptance score is not calculated until the 10 gate rows are reconciled against their complete acceptance evidence. Both proposed denominators use equal weighting and do not replace the official production metric.

---

## BLB-SEC-035 database-isolation evidence reconciliation (2026-12-05)

- **INDEPENDENTLY VERIFIED:** Render staging service `bakery-ecommerce-staging` (`srv-dbhprv67bikc73f8m8n0`), its staging URL and live deployment SHA `02b14f8237bbc9eccafecbfb75c29f24b880428b`; Render metadata lists the `MONGODB_URI` key name.
- **OWNER-CONFIRMED:** The staging service's `MONGODB_URI` targets a dedicated staging database. This does not independently identify its target or prove separation from production.
- **NOT VERIFIED:** Actual staging name; staging and production provider/project and cluster/resource identities; production database name; URI-to-resource mapping; linked Render environment groups/effective configuration; whether production database credentials are inherited.
- `bakery_staging` is an intended name only. The existing BLB-SEC-034 unchecked list in the staging-readiness document is explicitly **REQUEST ONLY**; no owner evidence has been received and placeholders are not findings.

**Exact remaining blocker:** Staging database isolation cannot be verified without resource comparison, URI-to-resource mapping evidence, and environment-group/credential-inheritance confirmation.

GATE 5 remains **NOT SATISFIED** and overall release remains **NOT READY / NO-GO**. No completion percentage is added or inferred.
