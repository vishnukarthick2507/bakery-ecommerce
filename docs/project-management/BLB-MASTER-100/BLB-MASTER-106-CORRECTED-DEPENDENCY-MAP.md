# BLB-MASTER-106 — Corrected Dependency Map

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers (bakery-ecommerce)  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Branch:** `fix/public-product-api-security`  
**HEAD:** `3a94d876eebae3147510558d3b8ded32f32c4075`  
**Report date:** 2026-12-03  
**Maintained by:** Delivery Lead  
**Source:** BLB-MASTER-105 dependency map, corrected with GitHub API evidence

---

## 1. Preflight

| Item | Value |
|------|-------|
| Repository path | `C:\Users\Admin\Documents\bakery-ecommerce` |
| Branch | `fix/public-product-api-security` |
| HEAD commit | `3a94d876eebae3147510558d3b8ded32f32c4075` |
| Working tree status | 3 modified test files + untracked docs/ + test-results/ |
| All worktrees | Preserved (6 worktrees) |

No source code, tests, lockfiles, or Git history were modified.

---

## 2. Corrected Dependency Graph

```
INFRASTRUCTURE LAYER (parallel starting points):
BLK-01 (Vercel secret `backend-internal-url`) ─────────────┐
BLK-02 (Render access) ────────────────────────────────────┼──→ BLK-03 (Staging safety controls)
                                                            │
                                                            ↓
BLK-04 (Public API staging verification) ◄─────────────────┘
                                                            ↓
SECURITY LAYER (independent of infrastructure):
BLK-05 (S05 remediation) ─────────────┐
BLK-06 (S01–S04, S06, S07 remediation) ─────────────┐
BLK-12 (Dependency vulnerability scan) ─────────────┘
                                                            ↓
INTEGRATIONS LAYER:
BLK-08 (WhatsApp legal/Meta/D-19) ────┐
BLK-09 (Provider sandbox checks) ─────┼──→ BLK-11 (BLB-21 WhatsApp implementation)
                                                            ↓
UAT LAYER:
BLK-10 (Customer/admin UAT) ◄─────────────────────────────────┘
        ↑
        └── Depends on: BLK-02, BLK-03, BLK-05, BLK-06, BLK-07
```

### Key Corrections from BLB-MASTER-105

| Correction | Before | After | Reason |
|------------|--------|-------|--------|
| BLK-05/BLK-06 dependency on infrastructure | Listed as potentially dependent on infrastructure | Corrected: Independent of infrastructure — security remediation is source code changes that don't require Render/Vercel access | CI runs on GitHub Actions runners, not on Vercel/Render |
| BLK-08/BLK-09 dependency on infrastructure | Implied dependency on infrastructure | Corrected: Independent — provider sandbox verification doesn't require Render/Vercel access | Sandbox testing is separate from deployment infrastructure |
| PR #5 CI failure dependency | Not captured as a blocker | Added: PR #5 CI backend test failure must be resolved before PR #5 can merge | CI failure is due to stale date fixtures fixed in PR #6 |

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

### Key Dependencies

| Blocker | Depends On | Can Proceed In Parallel With |
|---------|-----------|------------------------------|
| BLK-01 (Vercel secret) | None | BLK-02, BLK-05, BLK-06, BLK-12 |
| BLK-02 (Render access) | None | BLK-01, BLK-05, BLK-06, BLK-12 |
| BLK-03 (Staging safety) | BLK-02 | BLK-05, BLK-06, BLK-12 |
| BLK-04 (Public API verify) | BLK-02, BLK-03 | BLK-05, BLK-06, BLK-12 |
| BLK-05 (S05 remediation) | None | BLK-01, BLK-02, BLK-08, BLK-09 |
| BLK-06 (S01-S07 remediation) | None | BLK-01, BLK-02, BLK-08, BLK-09 |
| BLK-07 (PR #5 merge) | PR #5 CI fix + Vercel secret | None |
| BLK-08 (WhatsApp legal/Meta/D-19) | None | BLK-01, BLK-02, BLK-05, BLK-06, BLK-12 |
| BLK-09 (Provider sandbox) | None | BLK-01, BLK-02, BLK-05, BLK-06, BLK-12 |
| BLK-10 (Customer/admin UAT) | BLK-02, BLK-03, BLK-05, BLK-06, BLK-07 | None |
| BLK-11 (BLB-21 WhatsApp impl) | BLK-08 | None |
| BLK-12 (Dependency scan) | None | BLK-01, BLK-02, BLK-05, BLK-06, BLK-08, BLK-09 |

---

## 4. Parallel Work Groups

| Group | Blockers | Can Start When |
|-------|----------|----------------|
| **P0-A** (Infrastructure) | BLK-01, BLK-02 | Owner/DevOps approval |
| **P0-B** (Security remediation) | BLK-05, BLK-06, BLK-12 | Owner/Security approval |
| **P0-C** (Provider/integrations) | BLK-08, BLK-09 | Owner/Legal/Provider approval |
| **P1** (Staging verification) | BLK-03 (after BLK-02), BLK-04 (after BLK-02+03) | Staging access granted |
| **P2** (PR #5 merge) | BLK-07 (after BLK-01 + PR #5 CI fix) | CI failure resolved + Vercel secret created |
| **P3** (UAT) | BLK-10 (after BLK-02, 03, 05, 06, 07) | Client/owner approval |

---

## 5. Critical Paths

### Critical Path to Staging Verification
```
BLK-01 (Vercel secret) → BLK-02 (Render access) → BLK-03 (Staging safety) → BLK-04 (Public API verify)
```

**Blocking:** External (DevOps/owner approvals)  
**Engineering effort:** Low once access granted

### Critical Path to Security Gate (GATE 3)
```
BLK-05 (S05 approval) → S05 implementation → Security regression tests
BLK-06 (S01-S07 approvals) → Remediation → Security regression tests
BLK-12 (Dependency scan) → (standalone)
```

**Blocking:** External (owner approvals per finding)  
**Engineering effort:** Medium

### Critical Path to PR #5 Merge (GATE 2)
```
BLK-01 (Vercel secret) → PR #5 Vercel deploy success
PR #5 CI fix (test fixture) → Backend tests pass
BLK-01 + PR #5 CI fix → PR #5 mergeable
```

**Blocking:** External (owner approval + Vercel secret)  
**Engineering effort:** Low (test fixture fix)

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

## 6. Tasks That Can Run in Parallel

| Priority | Group | Blockers | Can Start When |
|----------|-------|----------|----------------|
| P0-A | BLK-01, BLK-02 | Owner/DevOps approval |
| P0-B | BLK-05, BLK-06, BLK-12 | Owner/Security approval |
| P0-C | BLK-08, BLK-09 | Legal/client/provider approval |
| P1 | BLK-03, BLK-04 | After BLK-02 (and BLK-03 for BLK-04) |
| P2 | BLK-07 | After BLK-01 + PR #5 CI fix |
| P3 | BLK-10 | After BLK-02, BLK-03, BLK-05, BLK-06, BLK-07 |

---

## 7. Documents Created

This document is part of BLB-MASTER-106. Related documents:
- `BLB-MASTER-106-PR5-INDEPENDENT-VERIFICATION.md` — PR #5 failure analysis
- `BLB-MASTER-106-PR6-INDEPENDENT-VERIFICATION.md` — PR #6 verification
- `BLB-MASTER-106-LOCAL-CHANGES-PRESERVATION.md` — Local vs PR #6 comparison
- `BLB-MASTER-106-VERCEL-VARIABLE-DEPENDENCY-REVIEW.md` — Vercel configuration analysis
- `BLB-MASTER-106-PR4-SECURITY-EVIDENCE.md` — PR #4 source vs deployed evidence
- `BLB-MASTER-106-OWNER-DECISION-REGISTER.md` — Owner decision table
- `BLB-MASTER-106-FINAL-REPORT.md` — Final report
