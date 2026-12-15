# Phase 14E — Staging Execution Preflight

**Date:** 2026-12-10  
**Status:** PREPARATION ONLY — staging operations not authorized or performed  
**Current decision:** **NO-GO / staging execution blocked**  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Branch / expected HEAD:** `fix/public-product-api-security-pr5-ci-remediation` / `b5d0008fccf04b852f178f8ebab405ba12b66edc`

This checklist consolidates the open gates in the Phase 14D report and its six operator runbooks. It is intended for an authorized staging operator. A PASS requires the evidence specified below for the exact candidate and target; a source file, owner assertion, or local test alone does not prove a hosted control.

## 1. Phase 14D gates carried forward

| Priority | Outstanding gate | Evidence still required |
|---|---|---|
| P0 | Reproducible, reviewed release-candidate source and provenance | Authorized change scope, reviewed source revision, clean/reproducible candidate, CI evidence bound to its SHA |
| P0 | Staging database and environment isolation | Independently verified staging and production resource identities, separate credentials, effective platform configuration and no production inheritance |
| P0 | Backup/recovery readiness | Owner-approved policy, recovery point, RPO/RTO and isolated restore with database-level integrity/read verification |
| P0 | Payment readiness | Approved staging target, webhook index readiness and Razorpay sandbox behavior for valid, invalid, duplicate/replayed and reconciliation cases |
| P1 | Full candidate verification | Frontend/backend typecheck, full backend tests, isolated Playwright journeys and production build on the same candidate |
| P1 | Operational response | Monitored availability/readiness/errors, tested alert routing, named owners and rehearsed rollback |
| P1 | Provider sandbox/test-mode validation | Isolated Cloudinary, email, WhatsApp and Google OAuth test configuration and bounded tests |
| P1 | Customer/admin acceptance | Synthetic-data critical journey and role/ownership checks, with product/security/business acceptance or explicit documented deferrals |
| P1 | Security evidence currency | Authorized, current dependency/security review and disposition of unresolved findings |
| P2 | Deployment-model/configuration cleanup | Owner review of the root pnpm versus backend npm install paths and unused/duplicate platform variables; change only under separate approval |

The Phase 14D report is `docs/PHASE-14D-RELEASE-READINESS-REPORT-2026-12-10.md`. Supporting procedures are in `docs/operations/`. These gates remain open unless new, attributable evidence is attached.

## 2. Candidate/worktree gate — BLOCKING

At preflight inspection, the branch and HEAD matched the expected values. The worktree contains extensive pre-existing modifications, untracked content and a tracked deletion. It is **not** a safe release candidate and cannot be treated as a reproducible representation of HEAD.

**Required before candidate-specific CI or staging deployment:**

1. Product/engineering owners identify which existing changes are intended for this release and who owns each group; reconcile untracked files and the deleted `middleware.ts` explicitly.
2. Review the complete selected source, tests, manifests/lockfiles, configuration and generated artifacts. Record exclusions and rationale; do not discard or silently omit work.
3. Through the organization's separately authorized version-control process, produce an immutable candidate revision. This preflight does not authorize staging/pushing/committing or any destructive cleanup.
4. Bind all CI, build, deployment and UAT evidence to that exact revision SHA.

**PASS:** reviewed source set is represented by a reproducible candidate SHA; no unexplained dirty/untracked content is part of the candidate; required checks name the same SHA.  
**FAIL:** candidate is inferred from the current dirty worktree, content ownership is unclear, or evidence is from another SHA.  
**Responsible:** engineering lead and change owners; release manager accepts candidate provenance.  
**Authorization:** repository write/version-control authorization is separate; infrastructure owner authorization is additionally required before platform actions.

## 3. Consolidated execution gates

For all gates, store evidence in the approved access-controlled change/evidence system. Include timestamp/timezone, operator and reviewer, target identifier (non-secret), candidate SHA, command/test or platform action, result, and redacted artifact reference. Never include secret values, full connection strings, customer data, tokens or unredacted payment payloads.

| Gate / priority | Prerequisites and responsible operator | Authorization required | Measurable PASS / FAIL | Evidence to retain |
|---|---|---|---|---|
| **A. Staging identity and database isolation — P0** | Infrastructure owner identifies frontend/backend services and DB provider account, project, cluster/resource and database. Database owner independently compares staging and production identities, credentials, linked env groups and inheritance. | Infrastructure owner approval for dashboard inspection; database owner attestation. Explicit approval naming target/window before any DB connection. | **PASS:** both environments' non-secret resource identifiers are recorded and demonstrably distinct; staging credentials are independently managed; no production credential/group inheritance; staging URI mapping is checked by an authorized owner without disclosure; safety flags and network/side-effect controls are effective. Any unknown or shared identity is **FAIL**. | Redacted dashboard exports/screenshots or owner attestation, comparison matrix, service-to-DB mapping, credential-separation evidence (presence/ownership only), reviewers and timestamp. No values. |
| **B. Effective environment configuration — P0** | Platform owner reviews the [environment inventory](operations/ENVIRONMENT-CONFIGURATION.md) against each staging service and records required/optional names, presence, source/group and scope. App owner confirms URL/CORS agreement, `UAT_SAFE_MODE`, email/message blocking, test credentials and webhook configuration. | Infrastructure owner authorizes metadata inspection; each provider/account owner confirms sandbox/test mode. Any change to values requires separate explicit authorization and change record. | **PASS:** required keys are present in the correct scope; effective values resolve to staging targets; safety controls are active; production secrets are not inherited; no secret is disclosed. Missing, ambiguous or production-targeting configuration is **FAIL**. | Name/presence matrix with redacted source and scope, safety-mode attestation, front/back origin mapping, reviewer. Secret values must not appear. |
| **C. Approved revision and platform mapping — P0** | Gate 2 candidate complete. Release manager provides SHA, CI run and deployment plan. Vercel/Render owners identify exact staging services, branch/revision/artifact mapping, domains and frontend-to-backend route. | Explicit release manager and infrastructure owner authorization before deployment. Deployment is outside this preflight. | **PASS:** immutable reviewed SHA is the one checked by CI and scheduled for the named staging services; preview traffic resolves only to the staging backend; services and rollback target are unambiguous. Dirty source, SHA mismatch or production routing is **FAIL**. | Candidate review/change record, CI run links/results, service identifiers and revision mapping, redacted route/config evidence, approvals. |
| **D. Local candidate quality gates — P1** | CI owner runs on the exact candidate with frozen lockfiles: frontend/backend typecheck, full backend tests, isolated Playwright tests, production build. Browser and tooling prerequisites must be provisioned by the CI environment, not bypassed locally. | Normal code review/CI authorization; no infrastructure access required. | **PASS:** all required jobs exit 0 with zero unexpected failures/skips and artifacts identify candidate SHA. Build must not mutate source or rely on undeclared local state. Any failed, unrun or mismatched job is **FAIL/BLOCKED**. | CI run URL/ID, SHA, commands, test counts, skip reasons, durations, build artifact identity. |
| **E. Backup and restore — P0** | Database owner supplies policy, backup schedule/retention/PITR, last successful backup, approved RPO/RTO and recovery target. Restore target is separately identified and isolated. | Database/infrastructure owner approval for the named backup, restore target, operation, window and cleanup. Never restore over source. | **PASS:** restore completes to isolated target; application/data read starts; required indexes and approved synthetic integrity checks pass; measured RPO/RTO meet approved limits; source remains unchanged and temporary resources are handled. Startup-only or missing read/integrity validation is **FAIL**. | Backup identifier/time, target ID, authorization, start/end, redacted logs, index/integrity results, measured recovery time/data window, cleanup signoff. No customer records. |
| **F. Rollback — P1** | Release and infrastructure owners document prior known-good revision/artifact, triggers, database compatibility, incident lead and communications route. Rehearsal target is non-production and isolated. | Release manager and infrastructure owner authorize rehearsal; database owner separately approves any data recovery action. | **PASS:** rollback rehearsal routes app to the documented prior artifact; health/readiness and named critical journeys pass; no unapproved DB rewind or data loss; completion time meets owner-defined objective. Otherwise **FAIL**. | Runbook revision, trigger, source/target artifact IDs, timestamps, health/journey results, data compatibility review, approvals and follow-up. |
| **G. Monitoring and alerts — P1** | Operations owner defines thresholds and routing for availability, API errors/latency, MongoDB readiness, webhook index readiness, payment/reconciliation backlog and provider failures. On-call/escalation owners are named. | Infrastructure/operations owner authorizes a controlled staging alert test and recipient route. | **PASS:** each critical signal is observable; a controlled synthetic alert reaches the named on-call route within its documented threshold; acknowledgement/escalation and recovery are recorded. Dashboard-only visibility without delivery test is **FAIL**. | Signal/threshold list, dashboard IDs, synthetic alert timestamps, redacted notification/ack evidence, operator and escalation path. |
| **H. Razorpay sandbox — P0** | Payment owner confirms sandbox account, test keys, webhook endpoint/secret mapping, event ledger/index readiness and synthetic order fixture. Database gate A and config gate B must pass. | Payment/infrastructure owner authorizes sandbox event generation and staging endpoint test; no production credentials or live payment. | **PASS:** signed valid capture with exact amount/currency reaches paid once; invalid signature changes no state; missing/mismatched data remains unpaid and follows review reconciliation; duplicate/replay is idempotent; ledger/index readiness is healthy. Any live-mode key, unknown DB target, or state/inventory mismatch is **FAIL**. | Sandbox mode/account identifier (non-secret), synthetic order/event references, redacted request/result, signature-case outcomes, before/after payment/order/inventory states and ledger evidence. Never retain secrets or full sensitive payload. |
| **I. Cloudinary test configuration — P1** | Media owner provides test account/credentials, isolated staging folder/prefix and synthetic image; confirms upload/delete limits and cleanup. | Cloudinary/account owner authorizes upload/delete test and any permitted quota use. | **PASS:** synthetic upload is accepted only by staging configuration, returned asset is associated with test context, access policy is correct, and cleanup succeeds without touching unrelated assets. Otherwise **FAIL**. | Account/environment identifier (non-secret), test asset ID, redacted result/access check, cleanup confirmation and timestamps. |
| **J. Brevo/SMTP email — P1** | Email owner identifies supported sandbox/test mode for the configured service (or approved SMTP sink), verified sender and allowlisted test recipient. External-delivery suppression behavior is understood. | Email/provider owner authorizes a single bounded test to the named test recipient; do not contact customers. | **PASS:** exactly the planned synthetic message is accepted by the test sink/allowlisted test mailbox; sender/authentication and suppression rules are confirmed; no other recipient or retry side effect occurs. If provider mode cannot guarantee bounded test delivery, **FAIL/BLOCKED**. | Mode/sink identifier, recipient category (not personal address if avoidable), message correlation ID, acceptance/delivery result and suppression/cleanup evidence; redact content and addresses. |
| **K. WhatsApp test mode — P1** | Messaging owner provides provider-approved test number/sandbox, allowlisted test recipient, test template/config and suppression/retry plan. | Messaging/provider account owner explicitly authorizes the test message and recipient. | **PASS:** one approved synthetic message is delivered only to the test recipient in provider test mode; callback/signature behavior and duplicate suppression are verified; no customer contact. Otherwise **FAIL**. | Test-mode/account ID, template/test event ID, redacted delivery/callback result, recipient authorization and no-duplicate evidence. |
| **L. Google OAuth staging configuration — P1** | Identity owner configures a test OAuth client with exact staging origins and redirect URIs, test users and no production client secret inheritance. App owner checks callback/domain/cookie behavior. | Google Workspace/OAuth client owner authorizes client configuration; infrastructure owner approves staging values. | **PASS:** test account login succeeds only on registered staging origin/redirect, state/nonce and callback checks pass, session is scoped correctly, and unlisted origins are rejected. No production client/secret is used. Otherwise **FAIL**. | Client identifier only, authorized origin/redirect list, test account category, redacted success/rejection evidence and config reviewer. Never record client secret or tokens. |
| **M. Customer and admin UAT — P1** | Gates A–D and required provider gates pass or external integrations are safely stubbed. Product owner supplies synthetic fixtures and approved scripts; admin owner supplies least-privilege test roles. | Product/security owner authorizes staging UAT and test accounts; infrastructure owner confirms isolated target. | **PASS:** customer registration/login/logout, product search, guest/customer cart, checkout, confirmation/history/detail/tracking, payment status and allowed cancellation work; admin listing/detail/status/fulfillment/inventory operations enforce roles; ownership and payment/stock invariants hold; no real data/notifications. All scripted assertions pass. Otherwise **FAIL** with defect record. | Script/version, candidate SHA, synthetic fixture IDs, role matrix, per-case result, redacted screenshots/logs, defect/waiver decisions and tester signoff. |
| **N. Release decision and security disposition — P0/P1** | Release manager compiles A–M and outstanding dependency/security/product findings. Security, product, operations and business owners review open risks. | Named release approver records explicit decision; waivers require accountable owner, scope, expiry and compensating control. | **PASS for staging verification start:** all safety prerequisites A–C and exact action-specific authorization are satisfied. **PASS for release acceptance** only when every mandatory release gate is PASS or has an explicitly authorized waiver. Unknown is not PASS. | Signed decision, gate matrix, candidate SHA, evidence references, waivers/expiry and next review date. |

## 4. Execution order and dependencies

```text
Owner selects changes and establishes candidate SHA
             │
             ├──> CI/typecheck/backend tests/Playwright/build (D)
             │
             └──> Infrastructure identity + DB isolation (A)
                         │
                         ├──> Effective staging configuration (B)
                         ├──> Approved staging backup/restore (E)
                         └──> Approved staging deployment (C)
                                   │
                                   ├──> Monitoring/alert test (G)
                                   ├──> Provider sandbox gates (H–L)
                                   ├──> Customer/admin UAT (M)
                                   └──> Rollback rehearsal (F)
                                                │
                                                └──> Risk disposition/release decision (N)
```

Recommended sequence:

1. **Resolve source provenance first.** No candidate exists while the worktree is dirty and ownership/scope are unresolved.
2. **Owner preflight without connecting:** identify staging services, databases, environment groups, provider test accounts, operators and authorization boundaries.
3. **Prove isolation and safety (A, B).** Stop if any target, credential boundary or side-effect control is unknown.
4. **Create and verify the approved candidate (C, D).** CI and build must be tied to its SHA. Do not deploy before D and the applicable approvals.
5. **Establish recovery controls (E) before deployment or any data/index mutation.** The database owner must approve target and operation.
6. **Deploy only under separate authorization (C),** then verify monitoring and rollback path (G, F) before broad UAT.
7. **Run bounded provider tests (H–L)** against synthetic data and specifically authorized test recipients/accounts.
8. **Run customer/admin UAT (M)** after technical and safety gates; record defects and invariant evidence.
9. **Release manager closes the matrix (N).** Any P0 FAIL/UNKNOWN remains NO-GO. A staging pass is not production approval.

## 5. Blockers and authorization boundaries

- **Current dirty worktree is a hard candidate blocker.** It must not be deployed as an implicit candidate. Existing work must be reconciled and represented in a reviewed immutable revision through separately authorized repository workflow.
- No infrastructure-owner authorization, staging target identifier, effective environment evidence, restore approval, provider sandbox authorization or UAT authorization is established by this document.
- This task did not connect to any database, platform, provider, staging service or customer system; it did not inspect secret values or execute any gate.
- Do not interpret a prior owner-reported fact as independent verification. Record provenance and confidence for each evidence item.
- If a prerequisite is absent, mark the gate **BLOCKED**, identify the named owner and requested evidence, and stop dependent actions. Do not substitute production resources or real customer/provider data.

## 6. Preflight evidence and current Git state

At the pre-document baseline, `git status --short` showed 59 modified tracked entries, 77 untracked entries, one deleted tracked entry (`middleware.ts`), and zero staged entries. After creating this preflight, the fresh status is 59 modified tracked entries, 78 untracked entries (including this file), one deleted tracked entry (`middleware.ts`), and zero staged entries; 138 status entries total. Branch is `fix/public-product-api-security-pr5-ci-remediation`, HEAD is `b5d0008fccf04b852f178f8ebab405ba12b66edc`. The repository is shared with extensive pre-existing dirty work. This document adds no authorization to alter, stage, commit, push, merge or delete any of it.

Final Git counts after creating this deliverable are recorded in the completion response and must be refreshed by an operator before any later action. All PASS/FAIL fields in this preflight begin **UNKNOWN / NOT EXECUTED**. No completion percentage is assigned and no release readiness is claimed.
