# BLB-MASTER-106 — Owner Decision Register

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers (bakery-ecommerce)  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Branch:** `fix/public-product-api-security`  
**HEAD:** `3a94d876eebae3147510558d3b8ded32f32c4075`  
**Report date:** 2026-12-03  
**Maintained by:** Delivery Lead  
**Source:** BLB-MASTER-105 execution plan, BLB-MASTER-106 independent verification

---

## 1. Preflight

| Item | Value |
|------|-------|
| Repository path | `C:\Users\Admin\Documents\bakery-ecommerce` |
| Branch | `fix/public-product-api-security` |
| HEAD commit | `3a94d876eebae3147510558d3b8ded32f32c4075` |
| Working tree status | 3 modified test files + untracked docs/ + test-results/ |
| All worktrees | Preserved (6 worktrees) |

No source code, tests, lockfiles, or Git history were modified. No implementation has been performed.

---

## 2. Owner Decision Table

| # | Action | Evidence Available | Missing Evidence | Risk | Required Approval | Recommended Decision |
|---|--------|-------------------|------------------|------|-------------------|---------------------|
| **D-01** | PR #5 CI remediation — fix stale date fixtures in `settings.test.ts`, `reschedule.test.ts`, `fulfillment.test.ts` | PR #5 CI run #47128246489: backend tests FAILED with 11 annotations. PR #6 CI run #47139095828: all 3 jobs PASS with same fixture fix pattern. Local vitest run: 731/731 PASS with local fixture fix. | None — root cause confirmed (hardcoded `scheduledDate: "2026-12-01"` is past relative to 2026-12-03) | LOW — test data fix only, no production code, no assertions weakened | Project owner | **APPROVE** — implement fixture fix using PR #6 pattern (`futureBusinessHourSlot()` + `FUTURE_SLOT` constant) for completeness |
| **D-02** | PR #6 integration decision — merge PR #6 or adopt local changes | PR #6 CI: all 3 jobs PASS. Local vitest run: 731/731 PASS. PR #6 changes 3 test files only. | None | LOW — PR #6 is more complete (includes `FUTURE_SLOT_START`, `userId` linking, DB-inserted order dates) | Project owner | **APPROVE** — merge PR #6 or adopt its approach in local files |
| **D-03** | Local uncommitted changes — keep or discard | Local `git status --short` shows 3 modified test files. Local vitest run: 731/731 PASS. | None | LOW — local changes fix same stale-date problem but are less complete than PR #6 | Project owner | **APPROVE** — keep local changes, optionally enhance with PR #6's `FUTURE_SLOT_START` and `userId` linking |
| **D-04** | Vercel configuration remediation — create `backend-internal-url` secret | GitHub statuses API: PR #5 and PR #6 Vercel deployments FAIL with "Secret `backend-internal-url` does not exist". PR #4 Vercel deployment succeeded. | Correct secret value (backend URL) not known | MEDIUM — wrong secret value could break frontend-backend connectivity | Project owner / DevOps | **APPROVE** — create secret with correct backend URL; do NOT remove entire `env` section from `vercel.json` |
| **D-05** | Render staging access | `render.yaml` defines service `bakery-ecommerce-backend`, branch `main`, region `oregon`. No Render connector available. | Deployed backend SHA, staging DB identity (`bakery_staging`), DB isolation, safety controls | MEDIUM — no Render access; cannot verify staging without it | Project owner / DevOps | **APPROVE** — grant Render dashboard access for staging verification |
| **D-06** | PR #4 public API staging verification | Source code `PUBLIC_PRODUCT_FIELDS` correctly excludes internal fields (verified by inspection + 7 passing tests). Deployed Render origin still returns `stock` (from PR #4 body rechecks). | Staging backend deployed from PR #4 source; HTTP checks against staging endpoints | MEDIUM — staging deployment required; must not point staging at production | Project owner / Backend / DevOps | **APPROVE** — deploy PR #4 source to isolated staging backend; run 6 HTTP checks |
| **D-07** | Security remediation S01–S07 | BLB-03T security review documents all 7 findings. S05 Step 4C design complete. | Owner approval per finding; implementation effort | MEDIUM — code changes could introduce regressions; mitigated by security regression tests | Project owner / Security | **APPROVE** — implement S05 first (design complete), then S01–S04, S06, S07 |
| **D-08** | Provider sandbox verification | `.env.example`/`backend/.env.example` declare variable names. No sandbox credentials available. | Sandbox credentials for Razorpay, Brevo, Cloudinary, Google OAuth | LOW — sandbox only, no real customer data or operations | Project owner / Providers | **APPROVE** — grant sandbox credentials for test-mode verification |
| **D-09** | Customer/admin UAT | `CLIENT_HANDOVER_STATUS.md` records all workflows as NOT TESTED. `BLB-03-UAT-RESULTS.md` shows execution NOT STARTED. | Synthetic accounts/credentials, approved DB-write/cleanup permissions, UAT environment (`127.0.0.1:27018/bluebell_whatsapp_uat`, `UAT_SAFE_MODE=true`) | LOW — UAT safe mode suppresses external side effects; no real customer data | Client / Owner | **APPROVE** — grant UAT approvals (AP-01–AP-10) and provision synthetic data |
| **D-10** | BLB-21 WhatsApp implementation | BLB-21 NOT AUTHORIZED per `MASTER-PROJECT-COMPLETION-TRACKER.md`. WhatsApp code present but fail-closed/disabled. | Legal/Meta/D-19 approvals (BLK-08) first | MEDIUM — accidental sends possible; mitigated by fail-closed design | Project owner | **DEFER** — wait for BLK-08 approvals first |

---

## 3. Decision Dependencies

| Decision | Depends On | Can Proceed In Parallel With |
|----------|-----------|------------------------------|
| D-01 (PR #5 CI fix) | None | D-04, D-05, D-07, D-08 |
| D-02 (PR #6 integration) | None | D-01, D-04, D-05, D-07, D-08 |
| D-03 (Local changes) | None | D-01, D-04, D-05, D-07, D-08 |
| D-04 (Vercel secret) | None | D-01, D-02, D-03, D-05, D-07, D-08 |
| D-05 (Render access) | None | D-01, D-04, D-07, D-08 |
| D-06 (PR #4 API verification) | D-05 (Render access) | D-07, D-08 |
| D-07 (Security remediation) | None | D-01, D-04, D-05, D-08 |
| D-08 (Provider sandbox) | None | D-01, D-04, D-05, D-07 |
| D-09 (Customer/admin UAT) | D-05, D-06, D-07, D-01 (PR #5 merge) | None |
| D-10 (BLB-21) | D-08 (WhatsApp legal/Meta/D-19) | None |

---

## 4. Recommended Decision Sequence

### Phase 1: Immediate Approvals (P0 — can start immediately)

| Decision | Why First |
|----------|-----------|
| D-01 (PR #5 CI fix) | Unblocks PR #5 merge; CI failure is blocking |
| D-04 (Vercel secret) | Unblocks PR #5 and PR #6 Vercel deployments |
| D-07 (Security remediation S05) | Design complete; independent of infrastructure |
| D-07 (Security remediation S01-S07) | Independent of infrastructure |

### Phase 2: Dependent Approvals (P1 — after P0)

| Decision | Depends On |
|----------|-----------|
| D-02 (PR #6 integration) | D-01 (CI fix) |
| D-05 (Render access) | None (can start with P0) |
| D-08 (Provider sandbox) | None (can start with P0) |
| D-06 (PR #4 API verification) | D-05 (Render access) |

### Phase 3: UAT and Handover (P2 — after P1)

| Decision | Depends On |
|----------|-----------|
| D-09 (Customer/admin UAT) | D-05, D-06, D-07, D-01 |
| D-10 (BLB-21 WhatsApp) | D-08 (WhatsApp legal/Meta/D-19) |

---

## 8. Single Safest Next Implementation Action

**Implement PR #5 CI remediation (test fixture fix in `settings.test.ts`, `reschedule.test.ts`, `fulfillment.test.ts`).**

**Why this is the safest next action:**

1. **Lowest risk:** Test data fix only — no production code, no lockfile changes, no assertions weakened
2. **Highest unblocking value:** Unblocks PR #5 CI failure, which blocks PR #5 merge, which blocks UAT
3. **Already validated locally:** Local vitest run: 731/731 tests PASS with the same fixture fix pattern
4. **Already validated in CI:** PR #6 CI run #47139095828: all 3 jobs PASS with the same fixture fix approach
5. **No external dependencies:** Does not require Render access, Vercel secret, provider credentials, or client approval
6. **Preserves all existing work:** Only modifies the 3 already-modified test files; no Git operations needed beyond owner approval to implement

**Required approval:** Project owner (D-01)

**Implementation approach:** Replace hardcoded `scheduledDate: "2026-12-01"` with dynamically computed future business-hour slots using `futureBusinessHourSlot()` + `FUTURE_SLOT` constant (PR #6 pattern), including `FUTURE_SLOT_START` for DB-inserted orders and `userId` linking in proposal-accept test.

---

## 7. Documents Created

This document is part of BLB-MASTER-106. Related documents:
- `BLB-MASTER-106-PR5-INDEPENDENT-VERIFICATION.md` — PR #5 failure analysis
- `BLB-MASTER-106-PR6-INDEPENDENT-VERIFICATION.md` — PR #6 verification
- `BLB-MASTER-106-LOCAL-CHANGES-PRESERVATION.md` — Local vs PR #6 comparison
- `BLB-MASTER-106-VERCEL-VARIABLE-DEPENDENCY-REVIEW.md` — Vercel configuration analysis
- `BLB-MASTER-106-PR4-SECURITY-EVIDENCE.md` — PR #4 source vs deployed evidence
- `BLB-MASTER-106-CORRECTED-DEPENDENCY-MAP.md` — Corrected dependency map
- `BLB-MASTER-106-FINAL-REPORT.md` — Final report
