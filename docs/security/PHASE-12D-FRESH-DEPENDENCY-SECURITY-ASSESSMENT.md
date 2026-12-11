# PHASE 12D — FRESH DEPENDENCY SECURITY EVIDENCE & RISK ASSESSMENT

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Date:** 2026-12-06  
**Mode:** Strictly read-only investigation + one report creation  
**Status:** EVIDENCE CAPTURED (no remediation performed)

---

## 1. Executive summary

- **VERIFIED:** Fresh `pnpm audit --json` (report-only, existing lockfile) returned **76 advisories**: **0 critical / 29 high / 39 moderate / 8 low** (exit code 1). This matches the previously reported Phase 12B/12C post-remediation baseline.
- **VERIFIED:** Mongoose advisories remain present on installed `mongoose@9.11.4` (direct backend dependency, `backend>mongoose`): **1251555 (HIGH)** “sanitizeProjection can be bypassed to include fields deselected with `select: false`” (`>=9.0.0 <9.12.2`, patched `>=9.12.2`) and **1251551 (MODERATE)** “`sanitizeFilter` bypass via MongoDB internal top-level query operators…” (`>=9.0.0 <9.12.2`, patched `>=9.12.2`).
- **LIKELY (low practical reachability, not proven safe):** The app does not enable `sanitizeFilter`/`sanitizeProjection` and does not pass user-controlled projection/filter objects to Mongoose queries (selects observed as hardcoded strings/constants). Schema uses `select:false` for sensitive fields (User passwordHash/tokenVersion, Admin field, Order field). Dependency is affected by version range; practical exploitability is **NOT VERIFIED**.
- **VERIFIED (remediation constraint):** Mongoose patched version is 9.12.2 per audit, but P2-A6 in-place main-repo upgrade trial failed (9 failed/5 passed in 3 targeted tests; rollback restored 14/14 and 846/846). P2-A8/A9/A10 isolated/high-fidelity/full-workspace clean repros did **not** reproduce the failure. Root cause remains unresolved; in-place upgrade risk remains.
- **VERIFIED:** Most other high advisories are in dev/tooling transitive paths (`.>shadcn>...` / build toolchain), not direct backend runtime paths. No dependency changes were made.

**Final recommendation:** **NO-GO** for an immediate in-place Mongoose remediation in main repo. **GO for a separately approved, disposable-clone preflight + controlled upgrade trial** (not in-place) with full regression gates, followed by owner-approved decision. Other advisories require prioritized, approval-gated remediation planning (dev-toolchain first where safe, then runtime transitive as needed).

---

## 2. Preflight evidence

| Item | Value | Status |
|---|---|---|
| Repository | `C:\Users\Admin\Documents\bakery-ecommerce` | VERIFIED |
| Branch | `fix/public-product-api-security-pr5-ci-remediation` | VERIFIED |
| HEAD | `b5d0008fccf04b852f178f8ebab405ba12b66edc` | VERIFIED |
| Worktree entries (`git status --short` count) | 80 (dirty; preserved) | VERIFIED |
| Root manifest | `package.json` present | VERIFIED |
| Backend manifest | `backend/package.json` present | VERIFIED |
| Root lockfile | `pnpm-lock.yaml` present (dirty/pre-existing changes preserved) | VERIFIED |
| Node / pnpm | `v22.23.3` / `12.3.4` | VERIFIED |
| Backend mongoose manifest | `^9.10.3` | VERIFIED |
| Installed mongoose | `9.11.4` | VERIFIED |
| Installed vitest (backend) | `5.0.5` | VERIFIED |
| Existing reports reviewed (by name/presence) | P2-A5..P2-A10, Phase 12B/12C reports | VERIFIED |

No source/tests/manifests/lockfiles/dependencies changed during this phase.

---

## 3. Fresh audit results

| Field | Value | Status |
|---|---|---|
| Command | `pnpm audit --json` (report-only; output captured to temp file) | VERIFIED |
| Timestamp (local) | `2026-12-06T20:39:29.2950761-08:00` | VERIFIED |
| Exit code | `1` (vulnerabilities found; not a command execution failure) | VERIFIED |
| Total advisories | **76** | VERIFIED |
| Critical | **0** | VERIFIED |
| High | **29** | VERIFIED |
| Moderate | **39** | VERIFIED |
| Low | **8** | VERIFIED |

Comparison to prior baseline (Phase 12B post-remediation / P2-A6 context): same counts (0/29/39/8 = 76). **VERIFIED**.

---

## 4. Full advisory inventory (summary)

### High (29) — key items
| Package | Advisory | Patched | Path | Notes |
|---|---:|---|---|---|
| mongoose | 1251555 | >=9.12.2 | `backend>mongoose` | Direct backend runtime dep (select:false/projection bypass) |
| @modelcontextprotocol/sdk | 1242628,1242649,1243488,1250728 | >=1.30.1/1.31.0/1.32.0 | `.>shadcn>@modelcontextprotocol/sdk` | Dev/tooling transitive |
| brace-expansion | 1123898,1130591,1130734,1240107,1240111 | >=5.0.7+ | `.>shadcn>...>minimatch>brace-expansion` | Dev/tooling transitive |
| browserslist | 1153171,1153172 | >=4.28.7 | `.>next>styled-jsx>...>browserslist` | Build/tooling transitive |
| fast-uri | 1124064,1130720,1158524,1158527,1158530,1204921,1239943 | >=3.1.3-3.1.7 | `.>shadcn>...>ajv>fast-uri` | Dev/tooling transitive |
| js-yaml | 1123911,1138115,1193727 | >=4.3.0-4.3.2 | `.>shadcn>cosmiconfig>js-yaml` | Dev/tooling transitive |
| undici | 1240041,1240050,1243113,1243473,1243475,1243478 | >=7.29.1/7.30.1 | `.>shadcn>undici` | Dev/tooling transitive |
| zod | 1243066 | >=4.6.6 | `.>shadcn>...>zod` | Dev/tooling transitive |

### Moderate/Low (47 total)
- Not exhaustively enumerated in this executive report; present in audit JSON (`C:\Users\Admin\AppData\Local\Temp\bb-p2d-audit.json` captured during this phase). Most observed in tooling transitive paths. **PARTIALLY VERIFIED** (full itemization available in audit JSON).

---

## 5. Mongoose advisory reassessment

### 5.1 Advisory 1251555 (HIGH) — GHSA-xfcm-rmv3-crmq
| Field | Evidence | Status |
|---|---|---|
| Advisory | 1251555 | VERIFIED |
| Title | Mongoose: sanitizeProjection can be bypassed to include fields deselected with `select: false` | VERIFIED (audit) |
| Affected range | `>=9.0.0 <9.12.2` | VERIFIED (audit) |
| Patched | `>=9.12.2` | VERIFIED (audit) |
| Installed | `9.11.4` | VERIFIED |
| Direct/transitive | Direct backend dependency (`backend>mongoose`) | VERIFIED |
| App uses `select:false` | Yes (e.g. `backend/src/models/User.ts` passwordHash/tokenVersion select:false; `backend/src/models/Admin.ts`; `backend/src/models/Order.ts`) | VERIFIED |
| App enables `sanitizeProjection` | No explicit enablement found | VERIFIED (code search) |
| User-controlled projection passed to queries | No evidence found; `.select()` usages observed as hardcoded strings/constants | PARTIALLY VERIFIED (static grep, not full dataflow proof) |
| Practical exploitability | **NOT VERIFIED / LIKELY LOW** given no sanitizeProjection use and no observed user-controlled projections; dependency remains in affected range | NOT VERIFIED |

### 5.2 Advisory 1251551 (MODERATE) — GHSA-25v4-hrwm-qj9f
| Field | Evidence | Status |
|---|---|---|
| Advisory | 1251551 | VERIFIED |
| Title | Mongoose: `sanitizeFilter` bypass via MongoDB internal top-level query operators such as `$_internalSchemaXor` | VERIFIED (audit) |
| Affected range | `>=9.0.0 <9.12.2` | VERIFIED (audit) |
| Patched | `>=9.12.2` | VERIFIED (audit) |
| Installed | `9.11.4` | VERIFIED |
| Direct/transitive | Direct backend dependency (`backend>mongoose`) | VERIFIED |
| App enables `sanitizeFilter` | No explicit enablement found | VERIFIED (code search) |
| User-controlled filters reach Mongoose queries | Some endpoints accept user input used in query construction (normal app behavior); specific bypass is of sanitizeFilter feature | PARTIALLY VERIFIED |
| Practical exploitability | **NOT VERIFIED / LIKELY LOW-MODERATE** depending on filter construction; advisory is a bypass of sanitizeFilter (defense not explicitly enabled). Dependency remains in affected range. | NOT VERIFIED |

**Important:** Both advisories are version-applicable (VERIFIED). Reachability/exploitability is not proven. Do not claim fixed.

---

## 6. Application reachability analysis

- **Mongoose (backend runtime):** used throughout backend (models/controllers/services). Sensitive fields protected with `select:false` exist. No `sanitizeFilter`/`sanitizeProjection`/`strictQuery` explicit config found. Projections observed as hardcoded.
- **Tooling/high-severity transitive packages (shadcn/MCP/undici/fast-uri/js-yaml/brace-expansion):** primarily dev/CLI/build-time paths; runtime production exposure appears limited. **PARTIALLY VERIFIED** (path-based assessment only).
- **browserslist (next toolchain path):** build-time transitive. **PARTIALLY VERIFIED**.

---

## 7. Direct/transitive dependency risk matrix

| Package | Current | Risk | Reachability | Patched | Compatibility risk | Recommendation |
|---|---|---|---|---|---|---|
| mongoose | 9.11.4 | High+Moderate (2 advisories) | Direct backend runtime; exploitability NOT VERIFIED | >=9.12.2 | **High operational** (P2-A6 in-place trial failed; clean repros passed) | **REQUIRES ADDITIONAL INVESTIGATION / controlled trial approval** |
| @modelcontextprotocol/sdk | transitive (shadcn) | High (4) | Dev/tooling path | >=1.32.0 | Medium (tooling) | READY FOR APPROVAL (tooling-only, isolated) |
| undici | transitive (shadcn) | High (6) | Dev/tooling path | >=7.30.1 | Medium | READY FOR APPROVAL (tooling-only) |
| fast-uri | transitive (shadcn) | High (7) | Dev/tooling path | >=3.1.7 | Low-Medium | READY FOR APPROVAL (tooling-only) |
| js-yaml | transitive (shadcn) | High (3) | Dev/tooling path | >=4.3.2 | Low-Medium | READY FOR APPROVAL (tooling-only) |
| brace-expansion | transitive (shadcn) | High (5) | Dev/tooling path | >=5.0.11 | Low-Medium | READY FOR APPROVAL (tooling-only) |
| browserslist | transitive (next) | High (2) | Build/tooling path | >=4.28.7 | Medium (next toolchain) | REQUIRES ADDITIONAL INVESTIGATION |
| zod | transitive (shadcn) | High (1) | Dev/tooling path | >=4.6.6 | Medium | READY FOR APPROVAL (tooling-only) |

*Moderate/low advisories: DEFER/triage in separate approved batch after high items.*

---

## 8. Recommended remediation order

1. **Governance:** owner approval for any dependency changes. No in-place mongoose bump.
2. **Mongoose (separately approved):** clean disposable-clone preflight trial (same as P2-A10 procedure) against 9.12.2+ with full gates (3 targeted tests, full backend 64/846, tsc, build, audit). Only if passes in clean clone, plan controlled main-repo apply with rollback plan. **Do not use in-place trial as first step.**
3. **Tooling-only high advisories (shadcn/undici/fast-uri/js-yaml/brace-expansion/zod):** approval-gated isolated patch/minor updates in lockfile with regression (lint/type/build/smoke as applicable).
4. **Next/browserslist chain:** separate investigation (may require next patch alignment).
5. **Moderate/low:** batch after highs.

---

## 9. Compatibility and regression risks

- **Mongoose:** P2-A6 in-place upgrade failed (real symptom). P2-A8/A9/A10 clean repros passed. Root cause unresolved => in-place main-repo upgrade risk remains HIGH until explained. (VERIFIED)
- **Tooling updates:** lower runtime risk, but lockfile churn and CLI behavior changes possible.
- **No changes made now.**

---

## 10. Owner approvals required

- Any dependency/manifest/lockfile change (including audit-driven).
- Mongoose upgrade trial/apply (separately approved, clean-clone first).
- Any tooling dependency bump.
- Any CI/workflow/package-manager behavior change.
- Any future P2-A6 retry (must not be retried as in-place blind bump).

---

## 11. Explicit unresolved questions

- Exact exploitability/reachability of mongoose 1251555/1251551 in this codebase (NOT VERIFIED).
- Root cause of original P2-A6 in-place failure (NOT VERIFIED).
- Whether a clean-clone-proven 9.12.2 apply will succeed in main repo without transient install-state issue (NOT VERIFIED).
- Full moderate/low advisory itemization and reachability (PARTIALLY VERIFIED).
- Whether next/browserslist can be safely bumped without next version change (NOT VERIFIED).

---

## 12. Final GO / NO-GO recommendation for a future remediation phase

| Decision | Recommendation | Status |
|---|---|---|
| Immediate in-place mongoose upgrade in main repo | **NO-GO** | VERIFIED rationale |
| Separately approved mongoose clean-clone preflight + controlled apply plan | **CONDITIONAL GO** (approval + gates required) | PARTIALLY VERIFIED |
| Tooling-only high-advisory remediation batch (isolated) | **CONDITIONAL GO** (approval + regression required) | PARTIALLY VERIFIED |
| Broad `pnpm audit --fix` / blanket updates | **NO-GO** | VERIFIED |
| P2-A11 / reopening P2-A6 reproduction | **NO-GO in this phase** | VERIFIED |

**STOP. No dependency fixes, no upgrades, no P2-A11, no commit/deploy.**