# PHASE 13B — STAGING ISOLATION & OWNER READINESS PACKAGE

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Date:** 2026-12-07  
**Mode:** READ-ONLY INVESTIGATION + ONE REPORT CREATION ONLY  
**Phase:** 13B (P0-01 / P0-02)  
**Status:** PHASE 13B: COMPLETE — STAGING ISOLATION EVIDENCE PACKAGE PREPARED.

## Decision

**STAGING ISOLATION NOT YET VERIFIED. NO DATABASE OR PROVIDER ACCESS AUTHORIZED.**

This phase prepares verification requirements only. It does not prove isolation and does not perform live verification.

---

## 1. Executive summary

- **VERIFIED (static):** The repo defines environment-variable names for DB, auth, Razorpay, Brevo, Cloudinary, Google OAuth (frontend), WhatsApp, staging/UAT safety, and email-delivery blocking in `.env.example` / `backend/.env.example` / `render.yaml`. The backend has UAT-safe Mongo target validation (`backend/src/config/uatSafeMode.ts`) and startup fail-closed behavior in UAT mode (`backend/src/server.ts`, `backend/src/config/db.ts`). `/health` reports DB/readiness and Razorpay webhook index readiness.
- **VERIFIED (static gap):** `render.yaml` includes only a subset of env keys (no `STAGING_SAFE_MODE`/`UAT_SAFE_MODE`, no `EMAIL_EXTERNAL_DELIVERY_BLOCKED`, no WhatsApp vars, no Google OAuth backend vars if any, no `ADMIN_NOTIFICATION_EMAIL` shown as sync key except present in backend env example? actually `ADMIN_NOTIFICATION_EMAIL` is present in render.yaml as sync false — but other safety vars are absent). This is config-drift risk (static observation, not runtime proof).
- **NOT VERIFIED / MISSING:** Actual staging/prod resource identities, DB names/clusters/projects, credential separation, effective Render/Vercel env values, runtime safety-flag values, backup config, network restrictions, and any proof that staging cannot reach production DB/side effects.
- **P0-01 / P0-02 remain BLOCKED.** No DB/provider access authorized.

## 2. Repository integrity

| Item | Value |
|---|---|
| Branch | `fix/public-product-api-security-pr5-ci-remediation` |
| HEAD | `b5d0008fccf04b852f178f8ebab405ba12b66edc` |
| `git status --short` | Dirty worktree preserved (pre-existing modified/untracked files) |
| `git diff --check` | Exit 0 (LF/CRLF warnings only) |
| `package.json` SHA256 | `188078169C65F7ACDC4F2A23AB6D40EBB6B96424136A010839350AFA5393912C` |
| `pnpm-lock.yaml` SHA256 | `1231F3636F75539D5A0ABD7907401072E8C3EAB5F020F6B5CD0BC6BFF50C68DD` |
| `pnpm-workspace.yaml` SHA256 | `9BB57A89E2F27BA1F20FC23461F654F791144992C2916478721E65E8387FA812` |
| `backend/package.json` SHA256 | `049CCA81022B995CF6FD7D384AAE594817F661376C4695BEB7F6835B814E0DA4` |

## 3. Static configuration inventory (names/structure only; no values)

### 3.1 Sources inspected (read-only)
- `render.yaml`
- `.env.example`
- `backend/.env.example`
- `backend/src/config/db.ts`
- `backend/src/server.ts`
- `backend/src/config/uatSafeMode.ts`
- `docs/PHASE-13A-PRODUCTION-READINESS-GATE-ASSESSMENT.md`
- `docs/security/RELEASE_READINESS_CHECKLIST.md`
- `docs/security/OPERATIONAL_GAPS.md`
- `DEPLOYMENT_WORKFLOW.md` (present; referenced)

### 3.2 Environment-variable name inventory

| Category | Variable names (static evidence) | Source |
|---|---|---|
| Database | `MONGODB_URI` | backend/.env.example, render.yaml, db.ts |
| Core server | `PORT`, `NODE_ENV`, `CORS_ORIGIN` | backend/.env.example, render.yaml |
| Auth | `JWT_SECRET`, `OTP_SECRET` | backend/.env.example, render.yaml; root .env.example also has `JWT_SECRET` (frontend edge) |
| Razorpay | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | backend/.env.example, render.yaml |
| Brevo/email | `BREVO_API_KEY`, `BREVO_FROM_EMAIL`, `BREVO_FROM_NAME`, `ADMIN_NOTIFICATION_EMAIL` | backend/.env.example, render.yaml |
| Email safety | `EMAIL_EXTERNAL_DELIVERY_BLOCKED` | backend/.env.example, server.ts validation (not in render.yaml) |
| Staging/UAT safe mode | `UAT_SAFE_MODE` (code) / `STAGING_SAFE_MODE` referenced in checklist/docs; code enforces `UAT_SAFE_MODE` + strict local Mongo target (`bluebell_whatsapp_uat`, port 27018) | uatSafeMode.ts, server.ts, checklist |
| Cloudinary | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | backend/.env.example, render.yaml |
| WhatsApp | `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_API_VERSION`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN` | backend/.env.example (not in render.yaml) |
| Frontend/URLs | `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, `BACKEND_INTERNAL_URL` | root .env.example (not in render.yaml) |

**Note:** Names only. No values inspected.

### 3.3 Static control findings

| Control | Static evidence | Classification | Notes |
|---|---|---|---|
| DB connection via `MONGODB_URI` | `db.ts` reads `MONGODB_URI`; fails safe in normal mode, fail-closed in UAT mode | Static configuration exists | Runtime target/resource not verified |
| UAT-safe Mongo target validation | `uatSafeMode.ts` requires `mongodb://` localhost, port 27018, db `bluebell_whatsapp_uat`; rejects Atlas/SRV/remote/multi-host | Static configuration exists | Only applies when `UAT_SAFE_MODE` enabled; runtime flag not verified |
| `EMAIL_EXTERNAL_DELIVERY_BLOCKED` startup validation | `server.ts` validates regardless of mode | Static configuration exists | Runtime value not verified; missing from render.yaml |
| `/health` DB + Razorpay webhook index readiness | `server.ts` exposes readiness fields | Static configuration exists | Runtime staging/prod health not verified |
| Razorpay secrets/webhook secret | env names present | Static configuration exists | Real sandbox/prod separation not verified |
| Cloudinary/Brevo/WhatsApp/Google names | env names present | Static configuration exists | Provider-side config and runtime separation not verified |
| Render service definition | `render.yaml` defines one web service (`bakery-ecommerce-backend`, branch `main`) | Static configuration exists | Staging service/resource separation not proven; render.yaml may not represent staging |
| Vercel env mapping | not found in inspected static config | Owner/DevOps evidence required | No vercel project/env evidence in repo |
| DB name/resource isolation | not found | Owner/DevOps evidence required | No code-level enforcement for staging vs prod DB name outside UAT mode |
| Backup/network/access restrictions | not found | Owner/DevOps evidence required | No evidence in repo |

## 4. Staging-vs-production evidence matrix

| Evidence ID | Required evidence | Staging | Production | Verification method | Responsible owner |
|---|---|---|---|---|---|
| ENV-001 | Cloud/provider project identity | MISSING | MISSING | Provider dashboard metadata (redacted) | DevOps/Owner |
| ENV-002 | DB provider/project identity | MISSING | MISSING | Atlas/provider metadata (no URI) | DevOps/Owner |
| ENV-003 | DB cluster/resource identity | MISSING | MISSING | Atlas cluster/resource name/ID metadata | DevOps/Owner |
| ENV-004 | DB name | MISSING (not "bakery_staging" assumption) | MISSING | DB metadata screenshot/text (no creds) | DevOps/Owner |
| ENV-005 | Credential separation (DB users/URI sources) | MISSING | MISSING | Owner attestation + env source mapping | DevOps/Owner |
| ENV-006 | Render service identity | Partially known from prior docs: staging service named in checklist (`bakery-ecommerce-staging`) but not independently re-verified in this phase | MISSING | Render dashboard metadata | DevOps/Owner |
| ENV-007 | Vercel project/environment identity | MISSING | MISSING | Vercel dashboard metadata | DevOps/Owner |
| ENV-008 | Effective env var config (names/presence only) | MISSING | MISSING | Render/Vercel env metadata export/redacted view | DevOps/Owner |
| ENV-009 | Network/access restrictions | MISSING | MISSING | Provider/network config metadata | DevOps/Owner |
| ENV-010 | Backup configuration/retention | MISSING | MISSING | Backup policy + last backup evidence | DevOps/Owner |
| ENV-011 | Email delivery blocking config | MISSING (runtime) | MISSING (runtime) | Env metadata showing `EMAIL_EXTERNAL_DELIVERY_BLOCKED` / safe mode | DevOps/Owner |
| ENV-012 | Payment provider environment (test/live) | MISSING | MISSING | Razorpay dashboard mode metadata (no keys) | DevOps/Owner |
| ENV-013 | Callback/webhook endpoint separation | MISSING | MISSING | URL/config metadata per env | DevOps/Owner |
| ENV-014 | Frontend->backend target mapping | MISSING | MISSING | Vercel/Next env metadata showing backend target | DevOps/Owner |

No resource IDs invented. No environment claimed isolated.

## 5. Missing evidence register (P0-01/P0-02)

| ID | Missing evidence | Why required | Blocks |
|---|---|---|---|
| MIS-001 | Staging DB resource/cluster/project identity | Prove staging target is not prod | P0-01,P0-02 |
| MIS-002 | Production DB resource/cluster/project identity | Prove separation | P0-01 |
| MIS-003 | Staging vs prod DB name evidence | Prevent wrong-DB operations | P0-01,P0-02 |
| MIS-004 | Credential/URI source separation proof | Prevent prod credential reuse | P0-01 |
| MIS-005 | Render staging/prod service identity + env-group mapping | Confirm deployment target isolation | P0-01 |
| MIS-006 | Vercel env->backend mapping | Prevent staging frontend hitting prod backend | P0-01 |
| MIS-007 | Runtime safety flags (`UAT_SAFE_MODE`/`STAGING_SAFE_MODE`/`EMAIL_EXTERNAL_DELIVERY_BLOCKED`) | Prevent side effects | P0-01 |
| MIS-008 | Named staging-only inspection target + approval | Authorize P0-02 | P0-02 |
| MIS-009 | Backup status / restore point | Required before any mutation | P0-02/P0-03 future |
| MIS-010 | Approved inspection window/operator | Controlled access | P0-02 |

## 6. Owner/DevOps evidence request (metadata only)

Please provide the following (metadata/redacted confirmations only). **Do not send passwords, tokens, connection strings, private keys, or secret values.**

1. Which database resource is assigned to staging (provider/project/cluster/resource name)?
2. Which database resource is assigned to production?
3. Are staging and production separate databases, separate clusters, or separate projects?
4. Are staging and production credentials independently managed? (yes/no + how, without values)
5. Which Render service is staging? Which is production?
6. Which Vercel project/environment maps to each backend?
7. How is staging prevented from using production database credentials/env groups?
8. What is the approved staging database identifier (name only, if safe to share)?
9. What is the approved staging-only inspection window?
10. Is a recent backup available for staging (and production backup policy known)?
11. Who approves a staging database index mutation if required?
12. Who owns rollback and recovery?
13. Confirm runtime-safe flags for staging (names/presence/state only): `UAT_SAFE_MODE`/staging-safe mode, `EMAIL_EXTERNAL_DELIVERY_BLOCKED`, Razorpay test mode.

## 7. Read-only inspection authorization checklist (future only)

Before any future DB inspection:
- [ ] Written owner approval recorded
- [ ] Named staging resource recorded
- [ ] Confirmed staging database identifier recorded
- [ ] Independent confirmation target is not production
- [ ] Read-only DB access only
- [ ] Named inspection operator
- [ ] Approved inspection window
- [ ] Backup status confirmed
- [ ] Stop conditions defined (stop on any target ambiguity)

Before any future index mutation (separate phase):
- [ ] Separate explicit written authorization
- [ ] Backup/restore point confirmed
- [ ] Staging-only target re-verified
- [ ] Rollback owner named

**No database operation is authorized by this phase.**

## 8. P0-01 / P0-02 acceptance criteria

### P0-01 (staging/prod isolation verified)
Complete only when:
- Staging and production DB resources are identified and shown separate.
- Env/credential separation is evidenced (metadata only).
- Frontend/backend/service mappings are evidenced per environment.
- Safety flags/runtime mode are evidenced for staging.

### P0-02 (staging DB inspection target approved)
Complete only when:
- Owner/DevOps provides staging target identity.
- Target is independently distinguished from production.
- Read-only inspection is explicitly approved.
- Access scope is documented.
- Inspection window is approved.

A written assertion without supporting resource metadata is insufficient.

## 9. Stop conditions

Stop and escalate (no action) if:
- Any resource identifier is ambiguous or conflicts.
- Staging/prod mapping is unclear.
- Credentials/env groups may be shared.
- Backup status is unknown for a mutation request.
- Any request involves secret values.
- Any instruction asks to connect to DB/provider or modify runtime state.

## 10. Explicit non-actions and limitations

- No source/tests/config/deps modified.
- No installs/tests/builds run.
- No DB/provider connections. No queries/migrations/index ops.
- No secrets accessed/exposed.
- No deploy/commit/push/merge.
- Existing dirty worktree preserved.
- This report is a readiness package, not proof of isolation.

**PHASE 13B: COMPLETE — STAGING ISOLATION EVIDENCE PACKAGE PREPARED.**  
**STAGING ISOLATION NOT YET VERIFIED. NO DATABASE OR PROVIDER ACCESS AUTHORIZED.**