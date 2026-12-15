# PHASE 13A — PRODUCTION READINESS GATE ASSESSMENT

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Date:** 2026-12-07  
**Mode:** READ-ONLY INVESTIGATION + ONE REPORT CREATION ONLY  
**Phase:** 13A (P0 production-readiness blockers)  
**Status:** COMPLETE (assessment only; no remediation/execution)

## 1. Executive summary

- **VERIFIED:** Repo baseline is unchanged (`fix/public-product-api-security-pr5-ci-remediation` @ `b5d0008fccf04b852f178f8ebab405ba12b66edc`; 4 manifest/lockfile hashes unchanged; dirty worktree preserved).
- **VERIFIED (local evidence):** Core app exists (Next.js frontend + Express/TS backend + MongoDB + Razorpay + Brevo + Cloudinary + Google OAuth/WhatsApp code paths). Prior local gates reported in tracker/checklists include backend/frontend typechecks, build, and backend Vitest 64/846 PASS (pre-12G rollback context) / 63/793 historical; Phase 12G-C confirms main repo remains on restored dependency baseline and E1/E2 not reapplied.
- **PARTIAL:** Security hardening and fail-closed behaviors exist in code/tests (JWT/cookie auth, CSRF, rate limits, webhook signature/index readiness guard, email safety controls, upload controls). These are local/static/test evidence only.
- **BLOCKED / NOT VERIFIED:** Staging/prod DB/env isolation, real provider sandbox verification (Razorpay/Brevo/Cloudinary/Google/WhatsApp), real webhook replay/invalid-signature staging evidence, backups/restore drills, monitoring/alerting, rollback ownership, UAT sign-off, and release approval. 
- **Production go/no-go (evidence-based): NO-GO.** No production/staging release actions were performed.

## 2. Repository baseline and integrity

| Item | Value |
|---|---|
| Branch | `fix/public-product-api-security-pr5-ci-remediation` |
| HEAD | `b5d0008fccf04b852f178f8ebab405ba12b66edc` |
| `git status --short` | Dirty worktree preserved (pre-existing modified/untracked files; no cleanup) |
| `git diff --check` | Exit 0 (LF/CRLF warnings only) |
| `package.json` SHA256 | `188078169C65F7ACDC4F2A23AB6D40EBB6B96424136A010839350AFA5393912C` |
| `pnpm-lock.yaml` SHA256 | `1231F3636F75539D5A0ABD7907401072E8C3EAB5F020F6B5CD0BC6BFF50C68DD` |
| `pnpm-workspace.yaml` SHA256 | `9BB57A89E2F27BA1F20FC23461F654F791144992C2916478721E65E8387FA812` |
| `backend/package.json` SHA256 | `049CCA81022B995CF6FD7D384AAE594817F661376C4695BEB7F6835B814E0DA4` |

## 3. Evidence reviewed (static/read-only)

- `docs/PROJECT-MASTER-FINALIZATION-TRACKER.md` (2026-12-06)
- `docs/security/PHASE-12G-C-DEPENDENCY-REMEDIATION-EVIDENCE-CONSOLIDATION.md`
- `docs/security/RELEASE_READINESS_CHECKLIST.md`
- `docs/security/OPERATIONAL_GAPS.md`
- `docs/security/SECURITY_AUDIT.md`, `docs/security/SECURITY_EVIDENCE_MATRIX.md` (present; used as existing evidence references)
- `docs/CLIENT_HANDOVER_STATUS.md` and BLB handover package docs (inventory present)
- Deployment/config: `render.yaml`, `backend/.env.example`, `.env.example` (names/structure only), `backend/src/config/db.ts`, `backend/src/server.ts` (health/readiness/static), `DEPLOYMENT_WORKFLOW.md` (present)
- Existing security reports: Phase 10/11A/12A/12B/12C/12D/12E/12F/12G/12G-A/12G-B reports
- No secrets/values inspected or exposed. No provider/DB connections. No tests/install commands run.

## 4. Workstream assessments

| Workstream | Current status | Existing evidence | Missing evidence | Risk | Dependency | Owner | Acceptance criteria | Safe next action |
|---|---|---|---|---|---|---|---|---|
| A. DB & environment isolation | Blocked/Partial | `render.yaml` shows single backend service/env keys (no secret values); `backend/src/config/db.ts` connects via `MONGODB_URI` + UAT safe-mode target check; `server.ts` has `/health` DB/readiness; tracker/checklist mark isolation NOT VERIFIED | Staging vs prod DB name/provider/project/cluster/resource IDs; URI-to-resource mapping; Render/Vercel env-group/effective config; credential inheritance proof; confirmed `STAGING_SAFE_MODE`/`EMAIL_EXTERNAL_DELIVERY_BLOCKED` runtime values | Critical | Owner metadata access | DevOps + Owner | Written metadata evidence showing separate staging/prod DB resources and separate env credentials; staging points only to staging DB | Request metadata-only owner attestation + resource comparison checklist (no secrets) |
| B. Razorpay order/payment/webhook | Partial (local) / Blocked (real) | Code/tests exist for signature verification, webhook ledger/index readiness guard (`razorpayWebhookIndexReadiness`), fail-closed behavior; local test evidence historically strong; checklist/runbook references exist | Real staging DB unique `eventId` index verification/creation evidence; real Razorpay sandbox signed webhook success; duplicate replay no-side-effect evidence; invalid-signature rejection evidence in staging; provider dashboard config evidence | Critical | A complete (safe target) + owner approval + sandbox creds | Developer + DevOps + Owner | Staging: index present/ready in health, sandbox payment + signed webhook processed once, replay idempotent, invalid signature rejected; all evidenced | Prepare staging-only verification runbook (read-only inspection first) for owner approval |
| C1. Brevo email | Partial | `backend/.env.example` defines `BREVO_*`, `ADMIN_NOTIFICATION_EMAIL`, `EMAIL_EXTERNAL_DELIVERY_BLOCKED`; code has safety/outbox controls (per tracker/reports); tests exist in repo history | Real sandbox/domain sender verification; actual delivery/blocked-mode runtime evidence in staging; SPF/DKIM/DMARC/provider setup evidence | High | A + provider access | Developer + DevOps + Owner | Staging-safe mode blocks external delivery as configured; controlled sandbox sends/alerts verified when authorized | Document required Brevo env names and staging-safe test plan (no sends) |
| C2. Cloudinary uploads | Partial | Env names in `.env.example`/render; upload routes/services/tests exist (per tracker) | Real Cloudinary sandbox/credentialed upload/delete/authz evidence; size/type/ownership runtime verification | High | A + provider access | Developer + DevOps | Authorized staging upload succeeds/fails per rules; no public/internal field leakage; cleanup verified | Static review checklist + staging test cases (owner-approved) |
| C3. Google OAuth | Partial/Unknown | Mentioned in tracker/workstreams; route/config presence requires provider config | Actual Google OAuth client config, redirect URIs, staging callback verification, consent/scope review evidence | High | A + provider access | Developer + Owner | Staging OAuth login/link flows pass with test account; redirects/cookies/CSRF correct | Inventory exact env/redirect requirements from code/docs (no secrets) |
| C4. WhatsApp Business | Partial/Blocked | Env names in `.env.example`; policy/consent/remediation docs exist (BLB-05C/06A W01); code/tests referenced | W01 legal/consent decision, Meta verification, template approvals, sandbox/E2E evidence, opt-in/opt-out proof | High | Legal/W01 + A + provider access | Owner/Legal + DevOps + Developer | Approved consent/template evidence + sandbox message/webhook flows verified with authorized numbers | Keep blocked until W01/legal/provider prerequisites evidenced |
| D. Customer/admin E2E UAT | Not started (real staging) | Local Playwright/test inventories exist; tracker lists UAT scenarios; prior local suites reported | Executed staging UAT evidence for guest checkout, auth/OTP, payment success/failure, order tracking, admin flows, custom cake, uploads, notifications | Critical | A, B, C1-C4 as applicable | Client + QA/Developer | Signed UAT checklist with pass/fail evidence on isolated staging | Draft UAT script from existing scenarios; do not run against prod |
| E1. Monitoring/logging/alerting | Partial | `/health` exists with DB/readiness (code verified); logger/redaction work referenced in reports | Alerting/on-call config, log sink/retention, degraded-health/webhook 5xx alerts, secret redaction runtime audit | High | A | DevOps + Owner | Alerts fire on `/health` degraded/index-not-ready and 5xx spikes; logs redacted and retained | Define minimal alert spec (health, 5xx, webhook failures) |
| E2. Backups & restoration | Not verified | Release checklist marks backup/restore unverified | Backup schedule, retention, restore drill evidence, pre-migration backup point | Critical | A | DevOps + Owner | Successful non-prod restore drill documented; backup/restore owner named | Request backup/restore procedure and last-drill evidence |
| E3. Rollback & release candidate | Partial | `DEPLOYMENT_WORKFLOW.md` and runbook references exist; no destructive git used | Env-specific rollback steps, immutable release candidate/tag/SHA procedure, owner responsibilities | High | A, E2 | DevOps + Owner | Written rollback runbook tested on staging; release candidate SHA/tag + approval recorded | Draft release-candidate/rollback checklist from existing workflow docs |
| F. Client/owner approval & handover | Not started/Partial | Handover docs and decision registers exist (`docs/client-handover/*`, `CLIENT_HANDOVER_STATUS.md`) | Formal owner/client approvals, W01/legal sign-off, UAT sign-off, production GO sign-off | Critical | D, E1-E3, B/C verified | Client/Owner | Signed acceptance/handover record with evidence links | Prepare approval packet listing blockers/evidence gaps |

## 5. P0/P1/P2 blocker register

### P0 — Must complete before staging/UAT or release
| ID | Blocker | Dependency | Measurable exit condition |
|---|---|---|---|
| P0-01 | Staging/prod DB & env isolation unproven | Owner/DevOps metadata | Evidence shows separate DB resources + separate env creds; staging target identified. |
| P0-02 | No owner-approved read-only staging DB inspection target | P0-01 | Written approval + staging-only target identifier recorded. |
| P0-03 | Razorpay webhook unique `eventId` index not verified in real DB | P0-01,P0-02 | Read-only inspection shows correct unique index (or approved create+verify completed). |
| P0-04 | No real Razorpay sandbox webhook/replay/invalid-signature evidence | P0-03 | Staging sandbox: signed success, replay idempotent, invalid signature rejected. |
| P0-05 | `/health`/runtime readiness not verified in staging | P0-01 | `/health` shows DB connected and `razorpayWebhook.indexReady=true` in staging. |
| P0-06 | Payment/order UAT not executed on isolated staging | P0-01..P0-05 | Signed UAT for checkout/payment success/failure/order confirmation. |
| P0-07 | Backup/restore precondition missing before any DB/index mutation | Owner/DevOps | Backup/restore point confirmed before index change. |

### P1 — Required before production handover
| ID | Blocker | Dependency | Measurable exit condition |
|---|---|---|---|
| P1-01 | Brevo staging/provider verification missing | P0-01 | Sandbox/staging-safe email behavior verified with evidence. |
| P1-02 | Cloudinary staging verification missing | P0-01 | Upload/authz/type/size/cleanup verified in staging. |
| P1-03 | Google OAuth staging verification missing | P0-01 | OAuth flows verified with test account on staging. |
| P1-04 | WhatsApp consent/provider/UAT prerequisites missing | Legal W01 + P0-01 | Legal approval + provider config + sandbox evidence recorded. |
| P1-05 | Monitoring/alerting not evidenced | P0-01 | Alerts for health degradation/webhook failures/5xx configured and test-fired. |
| P1-06 | Restore drill/rollback procedure not evidenced | P0-07 | Non-prod restore drill + rollback rehearsal documented. |
| P1-07 | Full customer/admin UAT sign-off missing | P0/P1 flow deps | Signed end-to-end UAT report. |
| P1-08 | Client/owner production approval missing | P1-07 | Signed release approval/handover record. |
| P1-09 | Dependency remediation not retained in main repo (12G rolled back) | separate approval | Future authorized remediation passes full gates with preserved evidence; otherwise accepted risk documented. |

### P2 — Post-release improvements
| ID | Item | Dependency | Exit condition |
|---|---|---|---|
| P2-01 | Reduce moderate/low dependency advisories (glob/uuid/baseline-browser-mapping, mongoose follow-up) | approved remediation window | Audits/gates pass with no regressions. |
| P2-02 | CI/reporting polish (persisted test reporters, log capture) | dev approval | CI artifacts capture full logs/JSON reports. |
| P2-03 | Operational runbook hardening and drills cadence | P1-06 | Scheduled drill calendar + owners. |

## 6. External owner-input register

| Input | Needed for | Owner | Status |
|---|---|---|---|
| Staging/prod DB resource identities + env metadata (no secrets) | P0-01/02/03 | DevOps/Owner | Missing |
| Explicit approval for read-only staging DB inspection | P0-02 | Owner | Missing |
| Approval for staging index creation (if needed) + backup confirmation | P0-03/P0-07 | Owner/DevOps | Missing |
| Razorpay sandbox access/verification window | P0-04 | Owner/DevOps | Missing |
| Brevo/Cloudinary/Google/WhatsApp provider sandbox creds/access | P1-01..P1-04 | Owner/DevOps | Missing |
| WhatsApp W01 legal/consent approval | P1-04 | Legal/Owner | Missing |
| UAT tester availability + acceptance criteria sign-off | P0-06/P1-07 | Client/Owner | Missing |
| Monitoring/backup/rollback platform access evidence | P1-05/P1-06 | DevOps | Missing |
| Production release sign-off | P1-08 | Client/Owner | Missing |

## 7. Dependency-ordered execution plan

1. **Internal, no credentials (safe now):** finalize runbooks/checklists from existing code/docs; prepare UAT scripts and evidence templates; identify exact env/redirect/index requirements (done partially by this assessment).
2. **Owner/DevOps metadata (no secrets):** prove staging/prod isolation and provide staging-only inspection target + backup/restore evidence.
3. **Owner-approved read-only staging inspection:** verify DB identity and Razorpay `eventId` index state; no mutations.
4. **If approved + backup confirmed:** create/verify unique index in staging only; confirm `/health` indexReady.
5. **Provider sandbox verification (after isolation proven):** Razorpay sandbox webhook/replay/invalid-signature; Brevo/Cloudinary/Google/WhatsApp sandbox checks per approved scope.
6. **Staging UAT (isolated staging only):** customer/admin end-to-end scenarios including payment outcomes and notifications.
7. **Ops readiness:** monitoring/alerts, restore drill, rollback rehearsal, release-candidate SHA immutability.
8. **Release gates:** owner/client sign-off only after P0/P1 evidence complete.

**Must not run before isolation proven:** any staging DB inspection/mutation, real provider sandbox tests tied to wrong env, or UAT that could touch production data/side effects.

## 8. Acceptance criteria (release)

- All P0 items closed with artifacts (metadata, DB index evidence, webhook replay evidence, health evidence, UAT).
- All P1 items closed or explicitly risk-accepted by owner with evidence.
- No unresolved critical integrity risk in payment/webhook/idempotency path.
- Backup/restore and rollback verified for target environment.
- Monitoring/alerts active.
- Dependency/security status explicitly accepted (including rolled-back E1/E2 and mongoose advisories).
- Signed owner/client production GO.

## 9. Explicit evidence limitations

- No staging/prod DB/provider access performed. No secrets inspected.
- No tests/builds/audits executed in this phase.
- Some docs contain historical/owner-reported claims marked owner-confirmed but not independently verified (per checklist).
- Existing dirty worktree was not cleaned/restored.
- 12G-B candidate was procedurally reconstructed, not byte-identical to 12G post-apply lockfile (caveat).

## 10. Production go/no-go decision

**Decision: NO-GO (current).**

Rationale (evidence-based): critical isolation, real payment/webhook staging verification, backups/restore/monitoring/rollback verification, provider/UAT evidence, and owner release sign-off are missing or blocked. Local code/test evidence is positive but insufficient for production readiness.