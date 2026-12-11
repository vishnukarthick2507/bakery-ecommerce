# BLB-MASTER-100 — Open Blockers

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers (bakery-ecommerce)  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Report date:** 2026-12-05 (BLB-SEC-035 reconciliation)  
**Maintained by:** Delivery Lead  
**Rule:** Record exact decision needed for each blocker; continue safe independent work while blocked.

---

## Blocker register

| ID | Blocker | Workstream affected | Gate impacted | Decision / approval required | Decision owner | Status |
|----|---------|---------------------|---------------|------------------------------|----------------|--------|
| BLK-01 | Local `vercel.json` retains legacy `@backend-internal-url` aliases; current Vercel metadata has relevant key names and a READY Preview deployment, but effective values and API destinations are unverified | Vercel / frontend deployment | GATE 5 (Deployment) | Verify Preview routes to staging and Production routes to production using redacted name/target evidence; do not disclose values or change settings | Project owner / DevOps | OPEN — prior Preview build-failure claim superseded by READY Preview evidence |
| BLK-02 | Render staging service identity and live SHA are independently verified under BLB-SEC-033; actual staging DB name/resource, production resource comparison, URI-to-resource mapping and credential-inheritance status remain unverified. `bakery_staging` is intended only. | Render / staging | GATE 5 (Deployment) | Obtain redacted resource comparison, staging mapping evidence, and environment-group/credential-inheritance confirmation; do not access secret values or databases | Project owner / DevOps | OPEN — database isolation NOT VERIFIED |
| BLK-03 | `STAGING_SAFE_MODE` and `EMAIL_EXTERNAL_DELIVERY_BLOCKED` values are owner-confirmed but not independently verified at runtime; DB target remains unknown | Staging operations | GATE 5 | Obtain safe redacted evidence through authorized channels; verify effective values without exposing secrets | Project owner / DevOps | OPEN |
| BLK-04 | Prior deployed origin was reported to expose `stock`; owner-reported staging list/ID/slug checks found no restricted fields on SHA `02b14f8237bbc9eccafecbfb75c29f24b880428b`, now independently tied to the staging service; that SHA differs from local HEAD and does not verify the current candidate | Public product API | GATE 3 (Security) / GATE 5 | After database isolation and authorization gates, verify current candidate and admin inactive-product behavior; preserve earlier stock-exposure observation as separate | Project owner / Backend / DevOps | OPEN |
| BLK-05 | S05 C1-C3 is implemented in the current workspace and focused tests pass; formal closure/provenance and operational verification remain open | Security | GATE 3 (Security) | Reconcile A1 provisional acceptance, document missing historical design as a provenance gap, verify deployed behavior/log retention when authorized | Project owner / Security | OPEN — implementation no longer pending; acceptance/operational evidence pending |
| BLK-06 | S01–S04, S06, S07 local remediations present; security evidence and formal acceptance incomplete (supersedes earlier “not remediated” wording) | Security | GATE 3 | Reconcile remaining evidence and formal acceptance per finding | Project owner / Security | OPEN |
| BLK-07 | PR #5 (forgot-password OTP reset) open draft, not merged | Customer auth | GATE 2 | Owner explicit confirmation to merge PR #5 | Project owner | OPEN |
| BLK-08 | WhatsApp Business blocked until W01 legal compliance, Meta business verification, template approval, D-19 GO | WhatsApp | GATE 4 (Integrations) | Legal/compliance (W01), Meta approval, D-19 GO | Legal / Client / Meta | OPEN |
| BLK-09 | Razorpay test-mode, Brevo, Cloudinary, Google OAuth not verified in approved environments | Payments/Email/Media/OAuth | GATE 4 | Provider sandbox/test credentials approval (no real operations) | Project owner / Providers | OPEN |
| BLK-10 | Customer/admin UAT not executed (CUST-10–14, ADM-01–ADM-13 blocked); AP-01–AP-10 all PENDING | UAT | GATE 8 (Client UAT) | Client/owner BLB-03M decision + AP-01–AP-10 approvals; synthetic data/credentials | Client / Owner | OPEN |
| BLK-11 | BLB-21 (WhatsApp/outbox/registry implementation) NOT AUTHORIZED | WhatsApp infra | Multiple | Explicit BLB-21 implementation authorization (scope, safety controls, rollback) | Project owner | OPEN |
| BLK-12 | Dependency vulnerabilities not scanned; BLB-ENG-042 C1/C2/C3 remediation held | Security / Dependencies | GATE 3 | Separate explicit approval for any dependency/lockfile version change | Project owner / Security | OPEN |

---

## Blocker summary

- **Total open blockers:** 12
- **Approval-gated (owner/client/legal/provider):** BLK-01, BLK-02, BLK-03, BLK-04, BLK-05, BLK-07, BLK-08, BLK-09, BLK-10, BLK-11, BLK-12
- **Independently actionable (no approval needed):** None currently unblocked at release-gate level; source-level validation (TS/tests) is actionable.

---

## Continuation guidance

### BLB-PM-001 correction (2026-12-05)

BLK-05's former statement that Step 4C was unimplemented/awaiting implementation approval is superseded. Current-workspace S05 C1-C3 implementation and fresh focused verification are recorded in `BLB-MASTER-100-MASTER-TRACKER.md` and `BLB-MASTER-100-TEST-RESULTS.md`. This does not close the security release gate: provenance/formal acceptance, provider-side retention/deployed configuration, and production log-sink evidence remain open. Other blocker IDs remain open.

While blocked on approvals, safe independent work already completed or available:
- Phase 0 preflight (complete)
- Phase 1 master tracker (complete)
- Backend TypeScript validation (PASS)
- Frontend TypeScript validation (PASS)
- Source inspection of public product API, auth, routes (complete)
- Evidence docs: test results, security review, integration status, staging readiness (complete)

### BLB-SEC-035 database-isolation status (2026-12-05)

The existing BLB-SEC-034 checklist in the staging-readiness document is **REQUEST ONLY**; no owner evidence has been received. The `bakery_staging` name is intended only, not verified. BLB-SEC-033 independently verified the Render staging service identity and live SHA; that does not establish the database target or isolation.

**Exact remaining blocker:** Staging database isolation cannot be verified without resource comparison, URI-to-resource mapping evidence, and environment-group/credential-inheritance confirmation.

GATE 5 remains **NOT SATISFIED**. Overall release remains **NOT READY / NO-GO**.

Next safe task: obtain and review the requested redacted owner evidence. Do not access credentials or connect to either database.

### BLB auth finding status correction (2026-12-05)

The BLK-06 description that S01-S04, S06, and S07 are “not remediated” is stale. Source review confirms the local remediations and regression suites are present; this task did not repeat those code changes. AUTH-007 now queues encrypted reset-email payloads through the existing durable worker and defers account lookup/session creation until after the HTTP response path. Local in-memory timing results are diagnostic only and do not establish deployed constant-time behavior. Key-distribution, dead-letter operations, and formal security acceptance remain open. S03 process-local limiter and deployment-topology limitations also remain. BLK-06 stays OPEN for full security evidence/acceptance; GATE 3 remains NOT SATISFIED.
