# BLB-MASTER-100 — Staging Readiness

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers (bakery-ecommerce)  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Report date:** 2026-12-05 (BLB-SEC-033 reconciliation)  
**Maintained by:** DevOps Engineer / Delivery Lead  
**Rule:** Never point staging at Production data. Never deploy to Production. No Vercel/Render env, secret, project, or deployment configuration modified without separate explicit approval. No secret values printed.

---

## Staging configuration names (config names only — not permission to change values)

| Control | Intended value | Status |
|---------|----------------|--------|
| Staging database (`MONGODB_URI`) | `bakery_staging` intended | INDEPENDENTLY VERIFIED: variable name listed; OWNER-CONFIRMED: dedicated staging target; NOT VERIFIED: actual target/name/isolation |
| `STAGING_SAFE_MODE` | `true` intended | INDEPENDENTLY VERIFIED: key name listed; OWNER-CONFIRMED: true; NOT VERIFIED: effective runtime value |
| `EMAIL_EXTERNAL_DELIVERY_BLOCKED` | `true` intended | INDEPENDENTLY VERIFIED: key name listed; OWNER-CONFIRMED: true; NOT VERIFIED: effective runtime value |
| `UAT_SAFE_MODE` | Safe-mode control | INDEPENDENTLY VERIFIED: key name listed; NOT VERIFIED: value/runtime behavior |
| `NODE_ENV` | Runtime mode | INDEPENDENTLY VERIFIED: key name listed; NOT VERIFIED: value/runtime behavior |
| Razorpay | test-mode (staging only) | NOT VERIFIED |

---

## Vercel (frontend) — prior failure rechecked; routing remains unverified

- Local `vercel.json` still maps `NEXT_PUBLIC_API_URL` and `BACKEND_INTERNAL_URL` to the legacy `@backend-internal-url` alias.
- Current read-only Vercel metadata shows `BACKEND_INTERNAL_URL` and `NEXT_PUBLIC_API_URL` key names and a READY Preview deployment for branch `fix/api-product-data-access`, SHA `02b14f8237bbc9eccafecbfb75c29f24b880428b`. Values were not decrypted and no deployment URL was fetched.
- The prior statement that Preview is failing because the alias is absent is superseded for that READY Preview deployment. The alias's effective value and Preview/Production API destinations remain **NOT VERIFIED**.
- Latest listed Production deployment is READY on `main`, SHA `fefd62f92f64c1d88a2fd1fcc97f9c723e1e5e61`; it is not this local candidate.
- **Historical separate-worktree review:** an earlier attempt in `bakery-ecommerce-vercel-fix` removed the env section and obsolete `builds` config. That is not applied here; current branch/HEAD are `fix/public-product-api-security-pr5-ci-remediation` / `b5d0008fccf04b852f178f8ebab405ba12b66edc`.
- No Vercel project/environment configuration or deployment was changed. Keep the mapping check open until the intended targets are evidenced without exposing values.

---

## Render staging service identity — independently verified metadata

- Service name: `bakery-ecommerce-staging`.
- Service ID: `srv-dbhprv67bikc73f8m8n0`.
- Service URL: `https://bakery-ecommerce-staging.onrender.com`.
- Configured branch: `fix/api-product-data-access`.
- Latest deployment: status `live`, SHA `02b14f8237bbc9eccafecbfb75c29f24b880428b` (Render metadata, read-only).
- Auto-deploy: disabled (`autoDeploy=no`).
- Local `render.yaml` describes a separate `bakery-ecommerce-backend` service and is not evidence for this staging service's runtime environment.
- **Database target/isolation: NOT VERIFIED.** Render listed the `MONGODB_URI` key name only; the value was not accessed. Owner confirms a dedicated staging target but no independent resource linkage is available in this audit.
- **Effective safe-mode values: NOT VERIFIED.** Render listed environment key names; it did not expose values. `STAGING_SAFE_MODE=true` and `EMAIL_EXTERNAL_DELIVERY_BLOCKED=true` remain OWNER-CONFIRMED only.
- Auto-deploy/config changes/deployments were not performed.

---

## Staging safety verification (GATE 5)

| Requirement | Evidence | Status |
|-------------|----------|--------|
| Actual deployed backend identity | Render metadata: `bakery-ecommerce-staging`, `srv-dbhprv67bikc73f8m8n0`, URL above, branch `fix/api-product-data-access` | INDEPENDENTLY VERIFIED |
| Actual deployed frontend identity | `bakery-ecommerce-topaz.vercel.app` | IDENTIFIED |
| Exact deployed commit SHA | Render metadata: live SHA `02b14f8237bbc9eccafecbfb75c29f24b880428b` | INDEPENDENTLY VERIFIED; differs from local HEAD |
| Staging database identity (intended name: `bakery_staging`) | Owner confirms a dedicated staging database, but has not confirmed its exact name/resource; Render listed the `MONGODB_URI` key only | OWNER-CONFIRMED dedication; NOT VERIFIED exact name, target or isolation |
| Database isolation (staging ≠ production) | No redacted project/cluster/database identity evidence | NOT VERIFIED |
| `STAGING_SAFE_MODE` / `EMAIL_EXTERNAL_DELIVERY_BLOCKED` | Key names independently listed; values owner-confirmed true only | OWNER-CONFIRMED; effective runtime values NOT VERIFIED |
| `UAT_SAFE_MODE` / `NODE_ENV` | Key names independently listed; values not inspected or owner-confirmed | NOT VERIFIED |
| Auto-deploy | Render service metadata: `autoDeploy=no` | INDEPENDENTLY VERIFIED (disabled) |
| Razorpay test-mode configuration | — | NOT VERIFIED |
| Staging-only environment configuration | — | NOT VERIFIED |

---

## Blockers

| Blocker | Detail | Required to unblock |
|---------|--------|---------------------|
| Vercel API URL mapping / legacy alias | Preview build is READY, but effective value and destination are unknown | Provide redacted name/target evidence or an authorized owner attestation; do not expose values |
| Staging DB isolation and effective runtime settings | Service identity/SHA verified; DB target, isolation and actual safe-mode values remain unverified | Owner-provided redacted DB resource linkage and trusted runtime/config evidence; no URI or credential disclosure |

---

## Staging release gate (GATE 5)

Backend staging service identity, branch, latest live SHA and auto-deploy setting are **INDEPENDENTLY VERIFIED**. Database isolation and effective environment settings are not. Frontend identity/SHA and remaining deployment gates are also incomplete. GATE 5 remains **NOT SATISFIED**.

---

## BLB-SEC-024 / C1 staging-readiness checklist (2026-12-05, preparation only)

**Authorized:** C1 checklist preparation only. No staging/DB/provider/deploy actions performed. No secrets recorded.

### 1. Completed locally
- [x] S05 C1-C3 code present in current workspace; fresh focused verification passed (2026-12-05): 2 files / 47 tests, exit 0 (A1 provisional acceptance recorded).
- [x] BLB-SEC-019 local remediation applied to two confirmed paymentController logging paths; regression 1 file / 1 test passed; backend `tsc --noEmit` exit 0 (B1, 2026-12-05).
- [x] Razorpay webhook index-readiness fail-closed code/tests present locally (historical); runbook exists: `docs/project-management/RAZORPAY_WEBHOOK_INDEX_RUNBOOK.md` (NOT executed).
- [x] Master tracker reconciliation addendum recorded (BLB-SEC-017–023).

### 2. Awaiting owner/access approval
- [x] Render staging service name/ID, URL, configured branch and deployed SHA independently verified through read-only Render metadata (BLB-SEC-033); deployed SHA differs from current local HEAD.
- [x] Staging backend base URL independently identified from Render service metadata; do not substitute the separately documented backend URL.
- [ ] Owner-confirmed Vercel Preview project/target and routing to staging backend (not production).
- [ ] Explicit owner approval for read-only staging DB inspection + staging-only target identifier.
- [~] Owner-reported read-only checks for BLB-ENG-SEC-06 endpoints are available (BLB-PM-001 addendum below); staging identity is independently verified. The authorization record is not in this workspace and admin-authenticated inactive-product access remains unverified.
- [ ] Owner approval for any index creation/migration (only after read-only inspection evidence).
- [ ] Owner decision on PR #5 / PR #6 disposition and Vercel secret/config remediation path.

### 3. Awaiting external verification (after approval/access)
- [~] Deployed backend branch/SHA independently verified; its SHA differs from current local HEAD. Deployed frontend SHA/preview target remain unverified.
- [ ] Dedicated staging MongoDB confirmed isolated from production.
- [ ] `STAGING_SAFE_MODE=true` and `EMAIL_EXTERNAL_DELIVERY_BLOCKED=true` confirmed on staging.
- [ ] Staging credentials distinct from production; Razorpay test mode confirmed.
- [ ] Vercel Preview routes to staging backend only.
- [ ] Razorpay webhook unique `eventId` index read-only inspection completed on approved staging DB (duplicate check + index metadata).
- [ ] After approval: unique index created/verified; `/health` shows `razorpayWebhook.indexReady=true`.
- [ ] Razorpay sandbox webhook tests: valid signature, duplicate replay, invalid signature (no real payments).
- [ ] Cloudinary sandbox verification + account-side restrictions confirmed (H-001).
- [ ] Brevo sandbox/domain verification (no real customer emails).
- [ ] Google OAuth staging callback/origin verification.
- [ ] WhatsApp remains blocked pending W01 legal/Meta/D-19 approvals.

### 4. Production release blockers
- [ ] Staging isolation/DB index verification incomplete (BLK-02/03/04/STAGING-001..004).
- [ ] Vercel secret/config blocker unresolved (BLK-01).
- [ ] S05 reconciliation not formally closed (A1 provisional only; design-doc gap; no prod log-sink verification).
- [ ] Broader SEC-07 logging hardening still open (BLB-SEC-019 local fix only).
- [ ] Provider sandbox verifications incomplete (Razorpay/Cloudinary/Brevo/Google/WhatsApp).
- [ ] Backup/restore/rollback/monitoring evidence missing.
- [ ] Customer/admin UAT and written client sign-off missing.
- [ ] Production deployment approval missing.

---

## BLB-PM-001 owner-reported staging API observations (2026-12-05)

The project owner reported read-only checks against an identified staging service:

- Public product listing: HTTP 200, 19 products, no restricted fields observed.
- Product-by-ID and product-by-slug: HTTP 200, no restricted fields observed.
- Unauthenticated `includeInactive=true`: HTTP 401.
- Ordinary listing: no explicitly inactive products observed.
- Admin-authenticated `includeInactive=true`: not verified.
- Reported deployed staging SHA: `02b14f8237bbc9eccafecbfb75c29f24b880428b`; current local HEAD: `b5d0008fccf04b852f178f8ebab405ba12b66edc`.
- Staging database isolation and safety settings: owner-confirmed, not independently verified.

**Historical classification at BLB-PM-001:** OWNER-REPORTED PARTIAL STAGING API EVIDENCE. The statement that service identity was not independently established is superseded by BLB-SEC-033 below. The staging SHA remains different from local HEAD; the earlier stock-exposure report for a different deployed origin remains a separate unresolved observation.

---

## BLB-SEC-033 Render identity and isolation evidence (2026-12-05)

**Source:** Connected Render metadata tools, read-only. The service and deployment facts are **INDEPENDENTLY VERIFIED**; no app URL, database, environment value, or provider operation was accessed.

| Item | Status | Evidence |
|---|---|---|
| Service identity | INDEPENDENTLY VERIFIED | `bakery-ecommerce-staging`; ID `srv-dbhprv67bikc73f8m8n0`; URL `https://bakery-ecommerce-staging.onrender.com`; configured branch `fix/api-product-data-access`. |
| Current live deployment | INDEPENDENTLY VERIFIED | `live`, SHA `02b14f8237bbc9eccafecbfb75c29f24b880428b`. |
| Auto-deploy | INDEPENDENTLY VERIFIED | Disabled (`autoDeploy=no`). |
| Local candidate comparison | INDEPENDENTLY VERIFIED | Local branch `fix/public-product-api-security-pr5-ci-remediation`, HEAD `b5d0008fccf04b852f178f8ebab405ba12b66edc`; different from staging. Staging cannot validate this dirty working tree. Future validation needs approved candidate integration and explicit deployment; none was performed. |
| Database target/isolation | OWNER-CONFIRMED / NOT VERIFIED | Owner says the database URI targets a dedicated staging database. Render lists the `MONGODB_URI` key name, but not its value; no database identity or separation from production is independently established. |
| `STAGING_SAFE_MODE`, `EMAIL_EXTERNAL_DELIVERY_BLOCKED` | OWNER-CONFIRMED / NOT VERIFIED | Owner confirms both true; Render independently lists the key names only. Effective values/runtime behavior are not proven. |
| `UAT_SAFE_MODE`, `NODE_ENV` | NOT VERIFIED | Render lists the key names; values/runtime behavior unknown. |
| Admin-authenticated inactive-product query | NOT VERIFIED | No existing evidence proves an authenticated admin request returned the intended result; no authentication attempt was made. |

**Database evidence needed:** Provide a redacted owner attestation and platform metadata showing distinct staging and production project/cluster/resource IDs and database names, the staging service's `MONGODB_URI` binding to the staging resource, and confirmation that no production credential is inherited through an environment group. Omit URI, host credentials, passwords, tokens, and unrelated values. The metadata variable listing excludes linked environment groups, and Render service metadata returned no explicit group mapping, so inherited settings remain unknown.

Variable-name presence does not establish the configured value, the effective value after environment-group inheritance, or runtime behavior. The DB isolation, correct safe-mode settings, and risk of production-data access remain **NOT VERIFIED**. GATE 5 remains **NOT SATISFIED**.

This addendum supersedes the earlier BLB-PM-001 staging identity gap: service identity and live deployment SHA are now independently verified; database isolation and effective settings remain open.

---

## BLB-SEC-034 owner evidence checklist — database isolation (2026-12-05)

**Status: REQUEST ONLY — no owner evidence received.** The unchecked items below are a request for future owner evidence, not completed findings or proof. No evidence template with placeholder values is being represented as completed.

**Purpose:** Close the evidence gap for whether Render staging service `bakery-ecommerce-staging` (`srv-dbhprv67bikc73f8m8n0`) uses a dedicated non-production MongoDB resource and cannot inherit production database access. This checklist requests metadata and attestations only. It does not authorize environment changes, service operations, or database access.

### Requested evidence

- [ ] **Staging resource identity — OWNER-PROVIDED:** provider/project and cluster/resource name or ID for the database intended for staging.
- [ ] **Staging database name — OWNER-PROVIDED:** database name only; do not provide a connection URI.
- [ ] **Production comparison identity — OWNER-PROVIDED:** provider/project and cluster/resource name or ID plus database name for production, solely to establish that the resources are distinct.
- [ ] **Service-to-resource mapping — OWNER ATTESTATION:** confirm that the `MONGODB_URI` configured for the Render staging service resolves to the listed staging resource and database. Do not reveal or copy the URI or credentials.
- [ ] **No inherited production access — OWNER ATTESTATION:** inspect the staging service's linked environment groups and other configuration sources; confirm that none supplies a production MongoDB credential or overrides the staging database binding. Provide group/configuration names only, with values hidden.

### Safe evidence format

Provide a short dated owner statement plus redacted screenshots or exported metadata from the database provider and Render dashboard. The evidence may show provider/project/cluster/resource identifiers, database names, the Render service identity, environment-group names, and the variable name `MONGODB_URI`. Fully obscure connection strings, usernames, passwords, access tokens, API keys, unrelated environment-variable values, and personal/account details. Do not paste a URI with only part of its credentials masked; omit the entire URI value.

### Evidence classification and gate

- An owner statement that the URI points to staging is **OWNER-CONFIRMED**, not independent proof of the URI target.
- Redacted provider metadata can independently establish that the named staging and production resources differ. It does not by itself prove which resource the Render secret references.
- Render's variable-name listing verifies key-name presence only and excludes linked environment-group values. It does not establish the URI target, effective configuration, or runtime behavior.
- If the owner cannot provide a safe mapping attestation, record the mapping as **NOT VERIFIED**. If required access or evidence is unavailable, mark closure **BLOCKED** rather than inferring isolation.
- Keep the database-isolation and production-data separation gates **OPEN / NOT VERIFIED** until the distinct resource identities, staging database name, service mapping, and no-production-inheritance attestation are all recorded and reviewed. No database connection is required or authorized by this checklist.

---

## BLB-SEC-035 final evidence reconciliation (2026-12-05)

| Evidence | Classification | Reconciled status |
|---|---|---|
| Render staging service name, ID and URL | INDEPENDENTLY VERIFIED (BLB-SEC-033) | `bakery-ecommerce-staging`; `srv-dbhprv67bikc73f8m8n0`; `https://bakery-ecommerce-staging.onrender.com`. |
| Live deployment SHA | INDEPENDENTLY VERIFIED (BLB-SEC-033) | `02b14f8237bbc9eccafecbfb75c29f24b880428b`; differs from local HEAD. |
| `MONGODB_URI` key name | INDEPENDENTLY VERIFIED (BLB-SEC-033) | Render metadata lists the key name only; no value was accessed. |
| URI targets a dedicated staging database | OWNER-CONFIRMED | This does not establish the target resource or separation from production. |
| Actual staging database name and staging/production resource identities | NOT VERIFIED | `bakery_staging` is intended only and must not be recorded as the actual name. |
| URI-to-resource mapping | NOT VERIFIED | No redacted mapping evidence or owner confirmation supplied. |
| Linked environment groups/effective settings and production credential inheritance | NOT VERIFIED | No configuration evidence or owner confirmation supplied. |

**Exact remaining blocker:** Staging database isolation cannot be verified without resource comparison, URI-to-resource mapping evidence, and environment-group/credential-inheritance confirmation.

GATE 5 remains **NOT SATISFIED** and overall release remains **NOT READY / NO-GO**. No completion percentage is added or inferred.

---

## BLB master-completion deployment-metadata recheck (2026-12-05)

Read-only Render and Vercel metadata was inspected; no deployment URL or database was accessed, no secret values were decrypted, and no service/environment setting was changed.

| Environment | Independently verified metadata | Still unknown |
|---|---|---|
| Render staging `bakery-ecommerce-staging` / `srv-dbhprv67bikc73f8m8n0` | Live SHA `02b14f8237bbc9eccafecbfb75c29f24b880428b`; branch `fix/api-product-data-access`; auto-deploy disabled; root directory `backend`; configured build/start commands `npm install` / `npm start`. Key-name list includes `MONGODB_URI`, `STAGING_SAFE_MODE`, `UAT_SAFE_MODE`, and `EMAIL_EXTERNAL_DELIVERY_BLOCKED`. | URI target/database name, production separation, environment-group inheritance, and effective values/behavior. |
| Render production `bakery-ecommerce` / `srv-dbg6qauk1f9s73bh4u6g` | Branch `main`; auto-deploy enabled; latest deployment record live at SHA `6c916a51e1b513718e204fce4c74096495bf4986`; key-name list includes `MONGODB_URI`. | Database resource identity, effective configuration, and live application behavior. No database was accessed. |
| Vercel `bakery-ecommerce` | READY Preview record on branch `fix/api-product-data-access`, SHA `02b14f8237bbc9eccafecbfb75c29f24b880428b`; latest listed Production record READY on `main`, SHA `fefd62f92f64c1d88a2fd1fcc97f9c723e1e5e61`. | Effective backend URLs and routing destination. No deployment URLs were fetched; the current dirty local candidate is not represented by these records. |

The staging service's manual configuration differs from the local `render.yaml`; the latter describes `bakery-ecommerce-backend`, not the staging service. Its backend build command was corrected locally to `cd backend && npm ci` because `backend/` has a matching `package-lock.json` and no pnpm lockfile. This does not change either live service.

The Vercel Preview deployment's READY state supersedes the older claim that the current Preview build is failing because of a missing legacy alias. The local `vercel.json` still contains legacy aliases; no target/value conclusion is made. BLK-01 remains open for safe destination verification. Database isolation and GATE 5 remain **NOT SATISFIED**.

---

## SEC-037 / SEC-038 AUTH-008 index & DB isolation evidence reconciliation (2026-12-06, docs-only)

**Task:** SEC-037 read-only verification attempt + SEC-038 documentation reconciliation only. No code/tests/DB/infra/deploy changes. No DB connections, no index creation/migration, no secret/URI/env-value access.

### Application-declared AUTH-008 index requirements (local model definitions; not Atlas/runtime-verified)

| Collection | Key | Required option | Declaration note |
|---|---|---|---|
| `notificationoutboxes` | `{ idempotencyKey: 1 }` | `unique: true` | `backend/src/models/NotificationOutbox.ts` (`idempotencyKey` field: `unique: true, index: true`); name not explicitly set in schema. |
| `otpsendcooldowns` | `{ expiresAt: 1 }` | `expireAfterSeconds: 0` | `backend/src/models/OtpSendCooldown.ts` (`index: { expires: 0 }`); name not explicitly set. |
| `otpsessions` | `{ expiresAt: 1 }` | `expireAfterSeconds: 0` | `backend/src/models/OtpSession.ts` (`index: { expires: 0 }`); name not explicitly set. |
| `pendingregistrations` | `{ email: 1 }` | `unique: true` | `backend/src/models/PendingRegistration.ts` (`email`: `unique: true, index: true`); name not explicitly set. |
| `pendingregistrations` | `{ expiresAt: 1 }` | `expireAfterSeconds: 0` | `backend/src/models/PendingRegistration.ts` (`index: { expires: 0 }`); name not explicitly set. |

- Index names such as `idempotencyKey_1`, `expiresAt_1`, and `email_1` are **expected Mongoose-generated names** (inference from key pattern), not explicitly named in schemas. Actual deployed names/options are unverified.
- Previously observed live Atlas index names/key patterns (prior observation) do **not** independently establish `unique` or `expireAfterSeconds` options. SEC-037 could not independently verify live options.

### Infrastructure verification evidence (classified)

| Item | Classification | Evidence / note |
|---|---|---|
| Render staging service identity/env-var names observed (`MONGODB_URI`, `STAGING_SAFE_MODE`, `UAT_SAFE_MODE`, `EMAIL_EXTERNAL_DELIVERY_BLOCKED`) | Previously observed (not re-verified in SEC-037) | Earlier connected Render metadata observation only; not re-verified this session (no Render metadata capability used). |
| Atlas `bakery_staging` and `test` databases/collection/index names-key patterns observed | Previously observed (not re-verified in SEC-037) | Prior observation only; not proof of Render staging mapping or index options. |
| App DB config uses `MONGODB_URI` only; no `dbName` override; no alternate URI fallback in code | Independently verified (local code, SEC-037) | `backend/src/config/db.ts` inspected 2026-12-06. |
| AUTH-008 index requirements declared in local models | Independently verified (local code, SEC-037) | Model files inspected 2026-12-06. |
| Staging DB dedication / safe-mode true values | Owner-confirmed (not independently verified) | Prior owner statements only; no runtime/value proof. |
| Actual `MONGODB_URI` target / Render -> `bakery_staging` mapping | Unverified | No secret-safe mapping proof; URI value not accessed. |
| Database/cluster/project/account isolation (staging vs production) | Unverified | No resource comparison/mapping/inheritance evidence. |
| Actual Atlas unique/TTL index options for 5 required indexes | Blocked/Unverified | No Atlas metadata/API capability exposing options in this environment; SEC-037 blocked. |
| Local `UAT_SAFE_MODE` behavior as proof of Render staging isolation | Not proof | `UAT_SAFE_MODE` is a local-UAT guard in code (`mongodb://` localhost:27018 / `bluebell_whatsapp_uat` when enabled); it does not prove Render staging Atlas isolation. |

### Outstanding evidence (release blockers unchanged)

1. Actual Atlas index unique/TTL options.
2. Secret-safe Render staging URI-to-database mapping.
3. Production/staging database and infrastructure isolation evidence.
4. AUTH-008 timing analysis.
5. Failure-injection, concurrency, and worker crash-recovery tests.
6. Staging E2E and provider sandbox verification.
7. Log-redaction evidence and written client sign-off.

**Gate status (unchanged):** AUTH-008 = **PARTIAL**. GATE 3 = **NOT SATISFIED**. GATE 5 = **NOT SATISFIED**. Release verdict = **NO-GO**.
