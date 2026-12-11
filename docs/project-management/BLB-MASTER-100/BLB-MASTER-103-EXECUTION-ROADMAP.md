# BLB-MASTER-103 — Execution Roadmap

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers (bakery-ecommerce)  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Branch:** `fix/public-product-api-security`  
**HEAD:** `3a94d876eebae3147510558d3b8ded32f32c4075`  
**Report date:** 2026-12-03  
**Maintained by:** Delivery Lead  
**Rule:** Roadmap only. No implementation authorized. No deployment, merge, or external action.

---

## 1. Priority Classification

| Priority | Blockers | Rationale |
|----------|----------|-----------|
| **P0** | BLK-01, BLK-02, BLK-03, BLK-04 | Infrastructure/staging foundation — gates all downstream verification |
| **P0** | BLK-05, BLK-06 | Security release gate (GATE 3) — release-blocking findings |
| **P0** | BLK-10 | Client UAT — final acceptance gate (GATE 8) |
| **P1** | BLK-07 | PR #5 merge — GATE 2 backend correctness |
| **P1** | BLK-08 | WhatsApp legal/Meta/D-19 — external, blocks BLK-11 |
| **P1** | BLK-09 | Provider integrations — GATE 4 |
| **P1** | BLK-12 | Dependency vulnerabilities — GATE 3 |
| **P2** | BLK-11 | BLB-21 WhatsApp implementation — depends on BLK-08 |

---

## 2. P0 Execution Roadmap (Infrastructure + Security Foundation)

### Phase P0.1 — Infrastructure Approval (External, waiting)

| Task | Blocker | Depends on | Owner | External waiting | Engineering effort |
|------|---------|------------|-------|------------------|-------------------|
| Approve Vercel secret resolution | BLK-01 | None | Project owner / DevOps | High | Low |
| Approve Render staging access | BLK-02 | None | Project owner / DevOps | High | Low |

**Cannot proceed until both P0.1 approvals received.**

### Phase P0.2 — Staging Provisioning (External access, then engineering)

| Task | Blocker | Depends on | Owner | External waiting | Engineering effort |
|------|---------|------------|-------|------------------|-------------------|
| Obtain Render access | BLK-02 | P0.1 approval | DevOps | — (access grant) | Low |
| Verify staging DB = `bakery_staging` | BLK-02 | Render access | DevOps | Low | Low |
| Verify staging safety controls | BLK-03 | BLK-02 | DevOps | Low | Low |
| Deploy PR #4 to staging | BLK-04 | BLK-02, BLK-03 | Backend / DevOps | Medium | Medium |
| Verify public API omits internal fields | BLK-04 | Staging deploy | QA | Low | Low |

**Cannot proceed to P0.3 until BLK-04 verified.**

### Phase P0.3 — Security Remediation Approval (External, waiting)

| Task | Blocker | Depends on | Owner | External waiting | Engineering effort |
|------|---------|------------|-------|------------------|-------------------|
| Approve S05 Step 4C | BLK-05 | None | Project owner / Security | High | Low |
| Approve S01–S04, S06, S07 | BLK-06 | None | Project owner / Security | High | Low |
| Approve dependency scan | BLK-12 | None | Project owner / Security | High | Low |

**Cannot proceed to P0.4 until all P0.3 approvals received.**

### Phase P0.4 — Security Implementation (Engineering, after approval)

| Task | Blocker | Depends on | Owner | External waiting | Engineering effort |
|------|---------|------------|-------|------------------|-------------------|
| Implement S05 C1-C4 | BLK-05 | P0.3 approval | Security engineer | — | Medium |
| Implement S01–S04, S06, S07 | BLK-06 | P0.3 approval | Security engineer | — | Medium |
| Run `pnpm audit` | BLK-12 | P0.3 approval | Security engineer | — | Low |
| Security regression tests | BLK-05, BLK-06 | Implementation complete | QA | — | Low |

**P0 complete when:** Staging API verified (BLK-04) + Security remediations implemented and tested (BLK-05, BLK-06) + Dependencies scanned (BLK-12).

---

## 3. P1 Execution Roadmap (Integrations + PR #5)

### Phase P1.1 — PR #5 Decision (External, waiting)

| Task | Blocker | Depends on | Owner | External waiting | Engineering effort |
|------|---------|------------|-------|------------------|-------------------|
| Decide PR #5 merge/close | BLK-07 | None | Project owner | High | Low |

**If merged:** Re-verify backend TS + vitest + frontend TS + build (engineering, Low effort).

### Phase P1.2 — WhatsApp Legal/Meta/D-19 (External, waiting)

| Task | Blocker | Depends on | Owner | External waiting | Engineering effort |
|------|---------|------------|-------|------------------|-------------------|
| Receive W01 legal compliance | BLK-08 | None | Legal / Client | Very High | None |
| Meta business verification/WABA | BLK-08 | None | Meta | Very High | None |
| Template submission/approval | BLK-08 | Meta config | Meta / Client | Very High | None |
| D-19 production GO | BLK-08 | All above | Client / Owner | Very High | None |

**Cannot proceed to P1.3 until BLK-08 approvals received.**

### Phase P1.3 — Provider Sandbox Verification (External credentials, then engineering)

| Task | Blocker | Depends on | Owner | External waiting | Engineering effort |
|------|---------|------------|-------|------------------|-------------------|
| Approve sandbox credentials | BLK-09 | None | Project owner / Providers | High | None |
| Razorpay test-mode verification | BLK-09 | Credentials | QA / Backend | Low | Low |
| Brevo suppression confirmation | BLK-09 | Staging (BLK-03) | QA | Low | Low |
| Cloudinary upload validation | BLK-09 | Credentials | QA | Low | Low |
| Google OAuth callback structure | BLK-09 | Credentials | QA | Low | Low |

### Phase P1.4 — BLB-21 Authorization (External, waiting)

| Task | Blocker | Depends on | Owner | External waiting | Engineering effort |
|------|---------|------------|-------|------------------|-------------------|
| Approve BLB-21 scope | BLK-11 | BLK-08 | Project owner | High | None |

**P1 complete when:** PR #5 decided + WhatsApp approvals received + Providers verified + BLB-21 authorized.

---

## 4. P2 Execution Roadmap (UAT + Release + Handover)

### Phase P2.1 — UAT Approval and Execution (External, waiting)

| Task | Blocker | Depends on | Owner | External waiting | Engineering effort |
|------|---------|------------|-------|------------------|-------------------|
| BLB-03M client/owner decision | BLK-10 | BLK-02, BLK-03, BLK-05, BLK-06, BLK-07 | Client / Owner | High | None |
| AP-01–AP-10 approvals | BLK-10 | BLB-03M | Client / Owner | High | None |
| Provision synthetic accounts | BLK-10 | AP approvals | DevOps | Medium | Low |
| Execute customer UAT (CUST-01–14) | BLK-10 | Provisioning | QA / Client | Low | Medium |
| Execute admin UAT (ADM-01–13) | BLK-10 | Provisioning | QA / Client | Low | Medium |
| Written client acceptance | BLK-10 | UAT results | Client | High | None |

**Cannot proceed to P2.2 until written client acceptance received.**

### Phase P2.2 — Operations Verification

| Task | Blocker | Depends on | Owner | External waiting | Engineering effort |
|------|---------|------------|-------|------------------|-------------------|
| BLB-02G DB read verification | — | BLK-02 approval | DevOps | Medium | Low |
| Backup/restore procedure verification | — | BLB-02G | DevOps | Low | Low |
| Rollback procedure verification | — | — | DevOps | Low | Low |
| Monitoring verification | — | — | DevOps | Low | Low |

### Phase P2.3 — Release Readiness

| Task | Blocker | Depends on | Owner | External waiting | Engineering effort |
|------|---------|------------|-------|------------------|-------------------|
| Release candidate preparation | GATE 9 | All gates GATE 1–GATE 8 | Release engineer | — | Medium |
| Release notes | GATE 9 | All gates | Release engineer | — | Low |
| Rollback plan | GATE 9 | P2.2 | DevOps | — | Low |
| Release approval | GATE 9 | All docs | Project owner | High | None |

### Phase P2.4 — Handover

| Task | Blocker | Depends on | Owner | External waiting | Engineering effort |
|------|---------|------------|-------|------------------|-------------------|
| Handover package | GATE 10 | P2.3 | Delivery lead | — | Medium |
| Client acceptance/sign-off | GATE 10 | Handover package | Client | High | None |
| Access ownership transfer | GATE 10 | Acceptance | Project owner | Medium | Low |
| Support responsibilities | GATE 10 | Acceptance | Project owner | Medium | Low |

**P2 complete when:** GATE 10 satisfied + written client acceptance + handover package delivered.

---

## 5. Critical Path Summary

### Critical Path to Staging Verification
```
BLK-01 (Vercel) → BLK-02 (Render) → BLK-03 (Staging safety) → BLK-04 (Public API verify)
```
**Blocking:** External (DevOps/owner approvals)  
**Engineering effort:** Low-Medium once access granted

### Critical Path to Security Gate (GATE 3)
```
BLK-05 (S05 approval) → S05 implementation → Regression tests
BLK-06 (S01–S07 approvals) → Remediation → Regression tests
BLK-12 (Dependency scan) → (standalone)
```
**Blocking:** External (owner approvals per finding)  
**Engineering effort:** Medium

### Critical Path to UAT (GATE 8)
```
BLK-02 → BLK-03 → BLK-05 → BLK-06 → BLK-07 → BLK-10
```
**Blocking:** External (client scheduling, synthetic data)  
**Engineering effort:** Medium

### Critical Path to Handover (GATE 10)
```
All gates → GATE 9 → GATE 10
```
**Blocking:** External (client acceptance)  
**Engineering effort:** Medium

---

## 6. Estimated Engineering Days vs External Waiting Time

| Phase | Engineering days | External waiting (days, estimate) | Notes |
|-------|-----------------|----------------------------------|-------|
| P0.1 Infrastructure approval | 0 | 2–10 | Owner/DevOps response time unknown |
| P0.2 Staging provisioning | 3–5 | 1–3 | After access granted |
| P0.3 Security approval | 0 | 2–10 | Owner approval per finding |
| P0.4 Security implementation | 5–8 | 0 | After approval |
| P1.1 PR #5 decision | 0 | 1–5 | Owner response |
| P1.2 WhatsApp legal/Meta/D-19 | 0 | 10–30+ | External parties — highest risk |
| P1.3 Provider sandbox | 2–4 | 2–5 | After credentials approved |
| P1.4 BLB-21 authorization | 0 | 2–5 | Owner approval |
| P2.1 UAT | 5–8 | 5–15 | Client scheduling |
| P2.2 Operations | 2–3 | 0–2 | After staging verified |
| P2.3 Release readiness | 3–5 | 2–5 | Owner approval |
| P2.4 Handover | 3–5 | 2–5 | Client acceptance |
| **Total** | **23–38 days** | **29–85+ days** | External waiting dominates |

**Key insight:** External waiting time (29–85+ days) significantly exceeds engineering effort (23–38 days). The 17 December 2026 handover target is at risk if external approvals (especially WhatsApp legal/Meta/D-19 and client UAT scheduling) are not received promptly.

---

## 7. Handover Target Risk Assessment (17 December 2026)

| Risk factor | Severity | Likelihood | Mitigation |
|-------------|----------|------------|------------|
| WhatsApp legal/Meta/D-19 not received | High | High | Escalate to legal/client immediately; document as external blocker |
| Client UAT scheduling delayed | High | Medium | Prepare UAT scenarios in advance; request early synthetic data provisioning |
| Render/Vercel access delayed | Medium | Medium | Request infrastructure access early; document as blocker |
| Security remediation approvals delayed | Medium | Medium | Submit all remediation proposals together for batch review |
| Dependency vulnerability findings | Low | Medium | Prepare remediation proposals in advance; no lockfile changes without approval |

**Overall:** Handover target is AT RISK. External dependencies dominate the critical path. Engineering is ready to proceed immediately upon approvals.

---

## 8. Release-Gate Completion Projection

| Gate | Current status | Required to complete | Depends on |
|------|---------------|---------------------|------------|
| GATE 1 | PARTIAL | BLK-10 | UAT execution |
| GATE 2 | TESTED | BLK-07 (if merged) | PR #5 decision |
| GATE 3 | NOT SATISFIED | BLK-04, BLK-05, BLK-06, BLK-12 | Approvals + implementation |
| GATE 4 | NOT SATISFIED | BLK-08, BLK-09, BLK-11 | External approvals |
| GATE 5 | NOT SATISFIED | BLK-01, BLK-02, BLK-03, BLK-04 | Infrastructure access |
| GATE 6 | PARTIAL | BLK-06 | Security regression tests |
| GATE 7 | PARTIAL | None | Procedural verification |
| GATE 8 | NOT SATISFIED | BLK-10 | Client UAT approval |
| GATE 9 | NOT SATISFIED | All gates above | Release readiness |
| GATE 10 | NOT SATISFIED | BLK-10, GATE 9 | Client acceptance |

**No gate can be marked fully satisfied without external approval.** Engineering-side work (TypeScript, tests, build, Playwright) is complete.

---

## 9. Independently Actionable Work (No Approval Required)

| Item | Description | Status |
|------|-------------|--------|
| Documentation consistency checks | Verify all BLB-MASTER-100/103 documents consistent | Can proceed |
| Test coverage mapping | Map tests to requirements | Can proceed |
| Release checklist preparation | Draft for post-approval execution | Can proceed |
| UAT scenario preparation | Prepare scenarios for when approved | Can proceed |
| Handover documentation planning | Plan package contents | Can proceed |
| Read-only deployment config analysis | Analyze vercel.json, render.yaml (no changes) | Complete |

**No implementation work can proceed without approval.** All locally executable tests already pass.

---

## 10. Strict Boundaries (Re-stated)

This roadmap does NOT authorize:
- Editing `vercel.json` or creating/modifying Vercel secrets
- Changing Render configuration or deploying to staging/production
- Changing databases or running migrations
- Modifying authentication, security, or business logic
- Implementing S01–S07 or S05 Step 4C
- Merging PR #4, #5, or #6
- Pushing commits or creating new branches
- Changing dependencies or lockfiles
- Sending WhatsApp messages or emails
- Making provider changes
- Performing UAT against production
- Running BLB-21 implementation
- Deleting or cleaning existing files or artifacts

Each requires separate explicit authorization.
