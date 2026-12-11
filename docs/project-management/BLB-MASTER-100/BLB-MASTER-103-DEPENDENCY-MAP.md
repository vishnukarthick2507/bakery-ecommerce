# BLB-MASTER-103 — Dependency Map

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers (bakery-ecommerce)  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Branch:** `fix/public-product-api-security`  
**HEAD:** `3a94d876eebae3147510558d3b8ded32f32c4075`  
**Report date:** 2026-12-03  
**Maintained by:** Delivery Lead

---

## 1. Dependency Graph Overview

The dependency graph shows which blockers must be resolved before others can proceed. Infrastructure blockers (BLK-01–BLK-03) form the foundation — without Render access and Vercel config resolution, staging cannot be provisioned, which blocks API verification, which blocks QA, which blocks release.

```
INFRASTRUCTURE LAYER:
BLK-01 (Vercel secret) ─────────────┐
BLK-02 (Render access) ─────────────┼──→ BLK-03 (Staging safety controls)
BLK-03 (Staging safety controls) ──┘         │
                                             ↓
BLK-04 (Public API staging verification) ◄──┘
                                             ↓
SECURITY LAYER:
BLK-05 (S05 remediation) ─────────────┐
BLK-06 (S01–S04, S06, S07) ───────────┼──→ Security regression tests
                                             ↓
INTEGRATIONS LAYER:
BLK-08 (WhatsApp legal/Meta/D-19) ────┐
BLK-09 (Provider sandbox checks) ─────┼──→ BLK-11 (BLB-21 WhatsApp impl)
BLK-11 (BLB-21 authorization) ────────┘         ↓
                                             ↓
UAT LAYER:
BLK-10 (Customer/admin UAT) ◄──────────────────┘
        ↑
        └── Depends on: BLK-02, BLK-03, BLK-05, BLK-06, BLK-07

RELEASE/HANDOVER LAYER:
GATE 9 (Release readiness) ◄── All gates GATE 1–GATE 8 satisfied
GATE 10 (Handover) ◄── GATE 9 + written client acceptance
```

---

## 2. Dependency Sequences by Workstream

### Infrastructure Sequence (must be sequential)

| Step | Blocker | Depends on | Parallel with |
|------|---------|------------|---------------|
| 1 | BLK-01 (Vercel secret) | None | — |
| 2 | BLK-02 (Render access) | None | BLK-01 |
| 3 | BLK-03 (Staging safety controls) | BLK-02 | — |
| 4 | BLK-04 (Public API staging verification) | BLK-02, BLK-03 | — |

**Critical path:** BLK-01 → BLK-02 → BLK-03 → BLK-04

### Security Sequence

| Step | Blocker | Depends on | Parallel with |
|------|---------|------------|---------------|
| 1 | BLK-05 (S05 remediation approval) | None | BLK-06 |
| 2 | BLK-06 (S01–S04, S06, S07 approvals) | None | BLK-05 |
| 3 | BLK-12 (Dependency vulnerability assessment) | None | BLK-05, BLK-06 |

**Critical path:** BLK-05 → Security regression tests; BLK-06 → Security regression tests; BLK-12 → None dependent

### Integrations Sequence

| Step | Blocker | Depends on | Parallel with |
|------|---------|------------|---------------|
| 1 | BLK-08 (WhatsApp legal/Meta/D-19) | None | BLK-09 |
| 2 | BLK-09 (Provider sandbox checks) | None | BLK-08 |
| 3 | BLK-11 (BLB-21 implementation auth) | BLK-08 | — |

**Critical path:** BLK-08 → BLK-11

### UAT Sequence

| Step | Blocker | Depends on | Parallel with |
|------|---------|------------|---------------|
| 1 | BLK-10 (Customer/admin UAT) | BLK-02, BLK-03, BLK-05, BLK-06, BLK-07 | — |

**Critical path:** BLK-02 → BLK-03 → BLK-05 → BLK-10; BLK-07 → BLK-10

---

## 3. Cross-Workstream Dependency Matrix

| Depends on | BLK-01 | BLK-02 | BLK-03 | BLK-04 | BLK-05 | BLK-06 | BLK-07 | BLK-08 | BLK-09 | BLK-10 | BLK-11 | BLK-12 |
|------------|--------|--------|--------|--------|--------|--------|--------|--------|--------|--------|--------|--------|
| BLK-01 | — | — | — | — | — | — | — | — | — | — | — | — |
| BLK-02 | — | — | — | — | — | — | — | — | — | — | — | — |
| BLK-03 | — | ✓ | — | — | — | — | — | — | — | — | — | — |
| BLK-04 | — | ✓ | ✓ | — | — | — | — | — | — | — | — | — |
| BLK-05 | — | — | — | — | — | — | — | — | — | — | — | — |
| BLK-06 | — | — | — | — | — | — | — | — | — | — | — | — |
| BLK-07 | — | — | — | — | — | — | — | — | — | — | — | — |
| BLK-08 | — | — | — | — | — | — | — | — | — | — | — | — |
| BLK-09 | — | — | — | — | — | — | — | — | — | — | — | — |
| BLK-10 | — | ✓ | ✓ | — | ✓ | ✓ | ✓ | — | — | — | — | — |
| BLK-11 | — | — | — | — | — | — | — | ✓ | — | — | — | — |
| BLK-12 | — | — | — | — | — | — | — | — | — | — | — | — |

✓ = depends on

---

## 4. Parallel Work Opportunities

The following blockers can be worked on IN PARALLEL (no dependencies between them):

**Parallel Group A (Infrastructure, can start immediately upon approval):**
- BLK-01 (Vercel secret)
- BLK-02 (Render access)

**Parallel Group B (Security, can start immediately upon approval):**
- BLK-05 (S05 remediation)
- BLK-06 (S01–S04, S06, S07)
- BLK-12 (Dependency vulnerability scan)

**Parallel Group C (Integrations, can start immediately upon approval):**
- BLK-08 (WhatsApp legal/Meta/D-19)
- BLK-09 (Provider sandbox verification)

**Sequential after Group A:**
- BLK-03 (needs BLK-02)
- BLK-04 (needs BLK-02, BLK-03)

**Sequential after Group C:**
- BLK-11 (needs BLK-08)

**Sequential after Groups A+B+BLK-07:**
- BLK-10 (UAT, needs BLK-02, BLK-03, BLK-05, BLK-06, BLK-07)

---

## 5. Critical Paths

### Critical Path to Staging Verification
```
BLK-01 (Vercel secret) → BLK-02 (Render access) → BLK-03 (Staging safety) → BLK-04 (Public API staging verification)
```
**Estimated external waiting time:** Unknown (depends on owner/DevOps response time)  
**Estimated engineering effort:** Low (once access granted)

### Critical Path to Security Gate (GATE 3)
```
BLK-05 (S05 approval) → S05 implementation → Security regression tests
BLK-06 (S01–S07 approvals) → Remediation implementation → Security regression tests
BLK-12 (Dependency scan) → (no implementation dependency)
```
**Estimated external waiting time:** Unknown (owner approval for each finding)  
**Estimated engineering effort:** Medium (implementation of approved remediations)

### Critical Path to Production Release
```
BLK-01 → BLK-02 → BLK-03 → BLK-04 (staging verification)
BLK-05 → BLK-06 → Security regression (GATE 3)
BLK-08 → BLK-09 → BLK-11 (GATE 4 integrations)
BLK-02 → BLK-03 → BLK-05 → BLK-06 → BLK-07 → BLK-10 (GATE 8 UAT)
All gates → GATE 9 (Release readiness) → GATE 10 (Handover)
```
**Estimated external waiting time:** Unknown (multiple external parties: owner, DevOps, legal, client, Meta)  
**Estimated engineering effort:** Medium-High (implementation + UAT execution + documentation)

---

## 6. Tasks That Can Run in Parallel

| Group | Blockers | Can start when |
|-------|----------|----------------|
| P0-A | BLK-01, BLK-02 | Owner/DevOps approval |
| P0-B | BLK-05, BLK-06, BLK-12 | Owner/Security approval |
| P0-C | BLK-08, BLK-09 | Legal/client/provider approval |
| P1 | BLK-03 (after BLK-02), BLK-04 (after BLK-02+03) | Staging access |
| P2 | BLK-11 (after BLK-08) | Owner authorization |
| P3 | BLK-10 (after BLK-02, 03, 05, 06, 07) | Client/owner UAT approval |

---

## 7. Critical Path to Handover Target (17 December 2026)

| Phase | Critical path | External waiting | Engineering effort |
|-------|--------------|-------------------|-------------------|
| Staging readiness | BLK-01 → BLK-02 → BLK-03 → BLK-04 | High (DevOps/infrastructure) | Low |
| Security gate | BLK-05 → BLK-06 → regression tests | High (owner approval per finding) | Medium |
| Integrations gate | BLK-08 → BLK-09 → BLK-11 | Very High (legal/Meta external) | Low |
| UAT gate | BLK-10 | High (client scheduling) | Medium |
| Release/handover | GATE 9 → GATE 10 | High (client acceptance) | Medium |

**Overall assessment:** The critical path is dominated by external waiting time (owner approvals, DevOps access, legal/compliance, Meta approval, client UAT scheduling). Engineering effort is comparatively low once approvals are granted. The 17 December 2026 handover target is at risk if external approvals are not received promptly.

---

## 8. Release-Gate Completion Dependencies

| Gate | Status | Blocking items | Can proceed without? |
|------|--------|----------------|----------------------|
| GATE 1 | PARTIAL | BLK-10 | No |
| GATE 2 | TESTED | BLK-07 | Partially (source correct, PR #5 unmerged) |
| GATE 3 | NOT SATISFIED | BLK-04, BLK-05, BLK-06, BLK-12 | No |
| GATE 4 | NOT SATISFIED | BLK-08, BLK-09, BLK-11 | No |
| GATE 5 | NOT SATISFIED | BLK-01, BLK-02, BLK-03, BLK-04 | No |
| GATE 6 | PARTIAL | BLK-06 | Partially (local tests pass) |
| GATE 7 | PARTIAL | None (procedural) | N/A |
| GATE 8 | NOT SATISFIED | BLK-10 | No |
| GATE 9 | NOT SATISFIED | All gates above | No |
| GATE 10 | NOT SATISFIED | BLK-10, GATE 9 | No |
