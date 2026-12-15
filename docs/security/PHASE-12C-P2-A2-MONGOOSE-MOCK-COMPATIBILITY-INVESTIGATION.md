# PHASE 12C P2-A2 — MONGOOSE MOCK COMPATIBILITY INVESTIGATION

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers  
**Date:** 2026-12-06  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Mode:** Strictly read-only investigation + report creation only

---

## 1. Executive summary

- **VERIFIED:** Historical Phase 12B evidence reports a Mongoose upgrade attempt to `9.12.2` caused **9 test failures across 3 test files**; upgrade was reverted. Final Phase 12B state returned to passing backend suite (64 files / 846 tests PASS).
- **VERIFIED (current):** Mongoose is `mongoose@9.11.4` in `pnpm-lock.yaml`; backend `package.json` currently declares `^9.10.3` (observed drift vs Phase 12B-reported baseline `^9.1.5` — see baseline notes). The 3 affected tests are untracked dirty-worktree files and currently pass as a group in prior Phase 12B post-revert evidence (14/14 PASS).
- **VERIFIED (mock architecture):** All 3 tests use `vi.mock("mongoose", ...)` with a **default-export-only mock shape** (`default: { connect | connection | disconnect }`) and rely on Vitest module interception before importing SUT modules.
- **PARTIALLY VERIFIED (root cause):** Phase 12B report states failure symptom was “real mongoose was called (DNS/connect errors / missing mock handlers), indicating Vitest `vi.mock(\"mongoose\")` interception incompatibility with mongoose 9.12.2 in this setup.” This is consistent with mock interception/export-shape mismatch. Exact 9 failing test names and stack traces are **NOT VERIFIED** from stored artifacts in this audit.
- **NOT VERIFIED:** Mongoose 9.12.2-specific export/package-shape change (network/registry unavailable; 9.12.2 not installed locally). No version-specific breaking change claimed.
- **Recommendation (least risky):** Strategy A first — adapt brittle test mocks to a stable, explicit mock shape compatible with current Vitest + Mongoose CJS/ESM interop, with production code unchanged; only after approved test-only fix and proof, run a separately approved Mongoose upgrade trial.

---

## 2. Repository baseline

| Item | Actual (verified) | Historical expected |
|---|---|---|
| Branch | `fix/public-product-api-security-pr5-ci-remediation` | same |
| HEAD | `b5d0008fccf04b852f178f8ebab405ba12b66edc` | same |
| `git status --short` count | 73 (at audit start) | 72 |
| Node | `v22.23.3` | — |
| pnpm | `12.3.4` | — |
| Backend manifest mongoose | `^9.10.3` (`backend/package.json`) | Phase 12B reported `^9.1.5` restored baseline |
| Lockfile mongoose | `mongoose@9.11.4` (`pnpm-lock.yaml`) | 9.11.4 |
| Installed mongoose package | 9.11.4, `type=commonjs`, `main=./index.js` (`backend/node_modules/mongoose/package.json`) | — |

**Baseline note (VERIFIED):** Manifest range differs from Phase 12B narrative (`^9.1.5`). This audit did not change it. Lockfile remains 9.11.4.

---

## 3. Historical upgrade attempt evidence

| Evidence | Status | Detail |
|---|---|---|
| Upgrade attempted to 9.12.2 | VERIFIED (Phase 12B report) | `backend/package.json` mongoose `^9.1.5 -> ^9.12.2` attempted |
| 9 test failures across 3 files | VERIFIED (Phase 12B report) | “9 test failures in 3 untracked but existing dirty-worktree tests…” |
| Full-suite impact during failure | VERIFIED (Phase 12B report) | “3 files failed / 61 passed (64), 9 failed / 837 passed (846)” |
| Revert | VERIFIED (Phase 12B report) | mongoose restored to baseline; 3 affected files 14/14 PASS after revert; full suite 64/846 PASS |
| Exact 9 failing test names | **NOT VERIFIED** | Not present in Phase 12B report; no saved failing-run log located in repo by this audit |
| Exact stack traces | **NOT VERIFIED** | Phase 12B gives symptom summary only |
| Determinism | PARTIALLY VERIFIED | Reported as consistent incompatibility during that run; no repeated rerun logs stored |

---

## 4. Three affected test files and nine failures

### Affected files (VERIFIED)
1. `backend/tests/db.connectDB.test.ts` (4 tests)
2. `backend/tests/server.readiness.test.ts` (5 tests)
3. `backend/tests/server.readiness.integration.test.ts` (5 tests)

Total in these files: **14 tests**.

### Test names (VERIFIED present; failure subset NOT VERIFIED)
`db.connectDB.test.ts`:
- returns false and logs when MONGODB_URI is missing in normal mode
- connects and returns true on success
- returns false and logs degraded-mode error on normal connection failure
- throws redacted-safe error on UAT failure (no process.exit in helper)

`server.readiness.test.ts`:
- reports degraded /health when database is disconnected
- reports degraded /health when DB connected but webhook index is not verified
- reports ok /health when DB and webhook index are ready
- invalidates readiness on disconnect and refreshes on reconnect (handlers wired)
- marks webhook readiness not ready on disconnect after being ready (health degraded, no stale ready report)

`server.readiness.integration.test.ts`:
- initial disconnected state reports degraded health (real readiness module)
- reconnect does not report webhook ready before index verification completes, then becomes ready on success
- disconnect during pending index refresh cannot leave stale ready status (real readiness module)
- rejected reconnect refresh is logged safely and leaves readiness fail-closed
- repeated refreshes do not produce stale ready state (real readiness module)

### Nine failures
- **NOT VERIFIED (names):** The exact 9 failing test names were not preserved in inspected artifacts. Phase 12B confirms count (9 failures / 3 files) but not per-test identity.

---

## 5. Current mock architecture

| File | Mongoose APIs mocked/used | Mock construction | SUT consumer | Internal-dependence risk | Why 9.12.2 may break (hypothesis) |
|---|---|---|---|---|---|
| `db.connectDB.test.ts` | `mongoose.connect` | `vi.hoisted` fn + `vi.mock("mongoose", () => ({ default: { connect: connectMock } }))` | `../src/config/db.js` (`import mongoose from "mongoose"; mongoose.connect(...)`) | Depends on default-import interop and mock interception | If mongoose 9.12.2 package entry/exports shape changed (ESM/CJS interop), Vitest mock may not intercept or default shape may differ. **NOT VERIFIED** |
| `server.readiness.test.ts` | `mongoose.connection.on`, `mongoose.disconnect` | `vi.mock("mongoose", () => ({ default: { connection: { on: ... }, disconnect: ... } }))` + heavy route/config mocks | `../src/server.js` (imports mongoose default) | Same; also partial default object only | Same interception/default-shape risk. **NOT VERIFIED** |
| `server.readiness.integration.test.ts` | `mongoose.connection.on`, `readyState` getter/setter, `mongoose.disconnect`; real readiness module uses `mongoose.connection.readyState` and model collection indexes via separate mock | `vi.mock("mongoose", () => ({ default: { connection: { on, get readyState, set readyState }, disconnect } }))`; also mocks `../src/models/RazorpayWebhookEvent.js` | `../src/server.js` + real `../src/config/razorpayWebhookIndexReadiness.js` | Higher: real readiness module reads `mongoose.connection.readyState` and touches mongoose model connection paths | Same interception risk; additionally any Mongoose internals touched by real readiness/model code could diverge. **PARTIALLY VERIFIED** |

**Assessment:** Mocks are behavior-oriented for connect/disconnect/connection events but are **brittle to module interop shape** (default-export-only). They do not mock full mongoose API surface.

---

## 6. Mongoose version comparison

| Item | 9.11.4 (current, verified) | 9.12.2 (attempted, not installed) |
|---|---|---|
| Resolved/installed | 9.11.4 installed | NOT INSTALLED locally |
| package.json type | commonjs | NOT VERIFIED |
| exports/main | main `./index.js`; exports field not shown by quick inspection | NOT VERIFIED |
| Advisory status (Phase 12A/12B) | vulnerable to 1251555 (high), 1251551 (moderate) per prior audit evidence | patched per prior audit (`>=9.12.2`) |
| Mock compatibility | 14/14 tests PASS (post-revert evidence) | 9 failures/3 files (Phase 12B) |

**NOT VERIFIED:** Any 9.12.2 changelog/release-note breaking change. Network/registry not used.

---

## 7. Root-cause analysis

| Finding | Status | Evidence |
|---|---|---|
| Failures occurred during mocked startup/readiness/connect paths, not asserted business logic | PARTIALLY VERIFIED | Phase 12B symptom: real mongoose called / DNS connect errors / missing mock handlers. Mocks target connect/connection only. |
| Most likely mechanism: Vitest mock did not intercept mongoose 9.12.2 as expected | PARTIALLY VERIFIED | Symptom + default-export-only mock shape + version bump correlation. |
| Application defect in db/server/readiness code | NOT VERIFIED | No code change; revert restored pass. |
| Mongoose 9.12.2 functional regression | NOT VERIFIED | No direct evidence; failures consistent with test harness mismatch. |

**Conclusion:** Most plausible root cause is **mock/module-interception incompatibility (ESM/CJS default interop or package entry shape) under Vitest** when moving 9.11.4 -> 9.12.2. Confidence: medium (evidence indirect).

---

## 8. Advisory exposure assessment

From Phase 12A/12B evidence (not re-audited):

| Advisory | Severity | Package | Status | Exposure | Notes |
|---|---|---|---|---|---|
| 1251555 | High | mongoose (range includes 9.11.4, fixed >=9.12.2 per prior evidence) | UNRESOLVED (local) | Potential production runtime (query sanitization / `select:false` path per prior report context) | Exploitability not proven in this codebase |
| 1251551 | Moderate | mongoose (range includes 9.11.4, fixed >=9.12.2 per prior evidence) | UNRESOLVED (local) | Potential production runtime (sanitizeFilter/$ operator path per prior report context) | Exploitability not proven in this codebase |

**NOT VERIFIED:** Reachable exploit path in Bluebell code. No false-positive claim.

---

## 9. Strategy comparison

| Strategy | Benefits | Risks | Scope | Complexity | Approval | Verification | Rollback |
|---|---|---|---|---|---|---|---|
| A. Adapt test mocks | Keeps prod code unchanged; removes brittle interop | May miss a real mongoose behavior change | 3 test files (+ maybe small shared helper) | Low/Medium | Yes (test edits) | 3 files, then full backend suite | revert test-only change |
| B. Narrow test adapter/helper | Centralizes mock shape; reusable | Slight indirection | test helper + 3 tests | Medium | Yes | same | revert |
| C. Integration tests for mongoose semantics | Real behavior confidence | Needs isolated disposable DB; slower | selected tests | Medium/High | Yes + DB approval | isolated DB tests + suite | revert tests |
| D. Retain 9.11.4 temporarily | No regression now | advisories remain | none | Low | none | periodic audit | upgrade later |

**Recommended:** **A (primary) + D (interim)**. Do not do C without explicit approval and disposable DB; not needed for current mock-interception symptom.

---

## 10. Recommended remediation strategy

1. Keep mongoose at 9.11.4 until test compatibility is proven (**D interim**).
2. In an approved test-only phase, harden the 3 mocks for both default/named interop shapes expected by Vitest (e.g. include `__esModule: true` / provide both `default` and named exports as needed) without weakening assertions (**A**).
3. Re-run the 3 files on current version to ensure no regression.
4. Only in a separate approved dependency phase, trial mongoose >=9.12.2 (or agreed patched version) with full backend suite + build/typecheck + audit.

---

## 11. Ordered implementation and verification plan

1. Confirm historical evidence (done; names missing).
2. Identify brittle assumptions (default-only mock shape).
3. Design minimal test-only compatibility changes (no prod code).
4. **STOP for approval** before editing tests.
5. Apply test-only mock compatibility changes.
6. Run: 3 affected test files.
7. Run: related backend readiness/db tests.
8. **STOP for approval** before dependency bump.
9. Trial mongoose upgrade in isolated controlled change.
10. Run: full backend suite (`cd backend && npx vitest run`).
11. Run: root/backend typecheck + build.
12. Run fresh `pnpm audit --json` (approval-gated).
13. Decide keep/revert based on evidence.

**Stop conditions:** any unrelated test regression; real DB required; mock requires production code weakening; audit/lockfile drift beyond scope.

---

## 12. Approval boundaries and rollback plan

- **Approval required:** any test edit, any manifest/lockfile change, any mongoose version trial, any DB-using test run.
- **Rollback:** revert only the test-compat commit/change set; if upgrade trial fails, revert manifest+lockfile to 9.11.4 and rerun 3 files + full suite.
- **No-go:** no production claims, no silent skip/weakening.

---

## 13. Unresolved questions and missing evidence

- Exact 9 failing test names/stack traces from the 9.12.2 trial (NOT VERIFIED).
- Whether mongoose 9.12.2 changed package `exports`/`type` in a way that breaks Vitest mock interop here (NOT VERIFIED; no network).
- Whether backend `package.json` `^9.10.3` drift (vs 9.1.5 narrative) is intentional (NOT VERIFIED).
- Whether remaining 5 passing tests in those 3 files during failure were unaffected by mock shape or by execution order (NOT VERIFIED).

---

## 14. Final recommendation

**VERIFIED:** do not retry mongoose upgrade yet. **PARTIALLY VERIFIED:** fix likely belongs to test mock interop hardening, not app code. **Recommended next action:** approval-gated test-only mock compatibility adjustment (Strategy A), then separate approval-gated mongoose upgrade trial. Keep 9.11.4 until proven safe.
