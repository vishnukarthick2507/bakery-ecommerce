# PHASE 12C P2-A3 — MONGOOSE MANIFEST & MOCK COMPATIBILITY DEEP INVESTIGATION

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers  
**Date:** 2026-12-06  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Mode:** Strictly read-only investigation + one report creation only

---

## 1. Executive summary

- **VERIFIED:** `backend/package.json` at HEAD declares `"mongoose": "^9.10.3"` and is **not** currently modified in the dirty worktree. `pnpm-lock.yaml` resolves `mongoose@9.11.4` (same as HEAD’s mongoose entry) and is modified as part of pre-existing Phase 12B dependency work (not a mongoose-only change).
- **VERIFIED (manifest discrepancy):** Phase 12B report text claiming baseline/revert to `^9.1.5` is inconsistent with committed HEAD (`^9.10.3`). The current manifest value is not a new change introduced by this task and is not a dirty-worktree edit.
- **VERIFIED:** The 3 affected tests all use `vi.mock("mongoose", () => ({ default: { ... } }))` (default-export-only mock) and all SUTs use `import mongoose from "mongoose"` (default import). Vitest config is plain (`node`, no custom pool/transform/deps settings); backend is ESM (`"type":"module"`, TS `module:nodenext`). Installed mongoose is `9.11.4` (`commonjs`, `main ./index.js`).
- **PARTIALLY VERIFIED:** The 9.12.2 trial failure symptom (real mongoose called / mock not intercepted) is consistent with module interop/mock interception mismatch, but exact failing test names/stack traces and the exact 9.12.2 package-shape cause are NOT VERIFIED (no stored logs; 9.12.2 not installed; no network).
- **Recommendation (safe sequence):** keep 9.11.4 interim; if/when approved, apply minimal test-only mock hardening (default+named-compatible factory that matches actual SUT default import, no assertions weakened), verify on 9.11.4, then run a separately approved 9.12.2 trial. No manifest/lockfile/source edits in this phase.

---

## 2. Repository baseline

| Item | Actual (VERIFIED) |
|---|---|
| Branch | `fix/public-product-api-security-pr5-ci-remediation` |
| HEAD | `b5d0008fccf04b852f178f8ebab405ba12b66edc` |
| `git status --short` count | 74 (at audit start) |
| Node / pnpm | `v22.23.3` / `12.3.4` |
| `backend/package.json` mongoose | `^9.10.3` (line 25) |
| Lockfile mongoose | `mongoose@9.11.4` / `mongoose@9.11.4(socks@2.8.9)` |
| Installed mongoose | `9.11.4`, `type=commonjs`, `main=./index.js` |
| Dirty status (mongoose-related files) | `M pnpm-lock.yaml`; `backend/package.json` not modified |

---

## 3. Manifest discrepancy investigation

| Question | Finding | Status |
|---|---|---|
| Current manifest value | `backend/package.json` declares `^9.10.3` | VERIFIED |
| Is manifest currently dirty? | No (`git diff -- backend/package.json` empty; status does not list it) | VERIFIED |
| HEAD manifest value | `git show HEAD:backend/package.json` => `^9.10.3` | VERIFIED |
| Phase 12B report said | “reverted to baseline ^9.1.5 / 9.11.4” and “backend/package.json restored to baseline” | VERIFIED (report text) |
| Discrepancy | Report baseline `^9.1.5` conflicts with committed HEAD `^9.10.3` | VERIFIED |
| Was `^9.10.3` introduced by Phase 12B? | No evidence of current worktree change; HEAD already `^9.10.3` | PARTIALLY VERIFIED (cannot prove Phase 12B never touched it transiently, but final state is HEAD-consistent) |
| Was it part of attempted upgrade/revert? | Phase 12B says it temporarily changed to `^9.12.2` then restored; actual restored/committed value is `^9.10.3` | PARTIALLY VERIFIED |
| Intentional? | No evidence | NOT VERIFIED |
| Reproducibility impact | Documentation/reporting inconsistency only; lockfile pins 9.11.4 | PARTIALLY VERIFIED |

**No manifest change made.**

---

## 4. Git history findings

- `git log --oneline -n 5 -- backend/package.json` (VERIFIED): most recent commits touching backend/package.json include `28e4c00 Add complete customer authentication system` ... `6139e5f ...` (older). No recent Phase 12B commit (repo has no new commits; HEAD unchanged).
- `git status --short -- backend/package.json pnpm-lock.yaml` (VERIFIED): only `M pnpm-lock.yaml`.
- `git show HEAD:pnpm-lock.yaml` mongoose entry (VERIFIED): `mongoose@9.11.4` (same resolved version as current lockfile).
- Conclusion: manifest `^9.10.3` is committed HEAD state; lockfile is dirty from broader Phase 12B dependency remediation, not mongoose.

---

## 5. Lockfile consistency

| Check | Result | Status |
|---|---|---|
| Manifest range | `^9.10.3` | VERIFIED |
| Lockfile resolved | `9.11.4` | VERIFIED |
| Consistent? | Yes (`9.11.4` satisfies `^9.10.3`) | VERIFIED |
| Lockfile mongoose changed vs HEAD? | Mongoose entry version same as HEAD (9.11.4); lockfile file is modified overall for other deps | PARTIALLY VERIFIED |

---

## 6. Vitest and module interoperability configuration

| Item | Evidence | Status |
|---|---|---|
| Vitest config | `backend/vitest.config.ts`: node env, globals true, clearMocks/restoreMocks true, fileParallelism false, maxWorkers 1; no deps/transform/ssr optimizer customizations | VERIFIED |
| Backend module type | `backend/package.json` `"type":"module"` | VERIFIED |
| TS module resolution | `backend/tsconfig.json` `module:nodenext`, `target:esnext`, `verbatimModuleSyntax:true` | VERIFIED |
| Test setup files | No dedicated setup file referenced in vitest config | PARTIALLY VERIFIED |
| Mongoose package shape (installed) | `commonjs`, `main ./index.js` | VERIFIED |
| SUT import style | All relevant SUTs: `import mongoose from "mongoose"` (default import) | VERIFIED |
| Mock hoisting | All 3 tests use `vi.hoisted(...)` + `vi.mock(...)` before SUT import | VERIFIED |
| Module reset | server/readiness tests call `vi.resetModules()` in beforeEach | VERIFIED |

---

## 7. Three affected test files

### 7.1 `backend/tests/db.connectDB.test.ts` (4 tests)
- **SUT:** `../src/config/db.js` (default import mongoose; calls `mongoose.connect(...)`) — VERIFIED
- **Mock:** `default: { connect: connectMock }` — VERIFIED
- **Also mocks:** logger, uatSafeMode config — VERIFIED
- **Risk:** default-only mock; depends on Vitest CJS/ESM interop for `mongoose.connect` access path — PARTIALLY VERIFIED

### 7.2 `backend/tests/server.readiness.test.ts` (5 tests)
- **SUT:** `../src/server.js` (default import mongoose; uses `mongoose.connection.on`, `mongoose.disconnect`) and mocked readiness/config/routes — VERIFIED
- **Mock:** `default: { connection: { on: mongooseConnectionOnMock }, disconnect: mongooseDisconnectMock }` — VERIFIED
- **Risk:** default-only mock; also relies on `connection` object identity — PARTIALLY VERIFIED

### 7.3 `backend/tests/server.readiness.integration.test.ts` (5 tests)
- **SUTs:** `../src/server.js` + real `../src/config/razorpayWebhookIndexReadiness.js` (default import mongoose; uses `mongoose.connection.readyState`) — VERIFIED
- **Mock:** `default: { connection: { on, get readyState(), set readyState(v) }, disconnect }` — VERIFIED
- **Extra:** mocks `RazorpayWebhookEvent` collection indexes; does NOT mock readiness module — VERIFIED
- **Risk:** highest coupling to mongoose.connection shape; still only default import used by SUTs — PARTIALLY VERIFIED

---

## 8. Exact Mongoose mock requirements

| Requirement | db.connectDB | server.readiness | server.readiness.integration | Status |
|---|---:|---:|---:|---|
| `default.connect(uri, opts)` | Yes | No | No | VERIFIED |
| `default.connection.on(event, cb)` | No | Yes | Yes | VERIFIED |
| `default.disconnect()` | No | Yes | Yes | VERIFIED |
| `default.connection.readyState` getter/setter | No | No | Yes (real readiness reads it) | VERIFIED |
| Named exports required by SUTs | No evidence | No evidence | No evidence | PARTIALLY VERIFIED |
| Namespace import support | No | No | No | VERIFIED |
| Event handler invocation capture | No (register only) | Yes (captured/invoked) | Yes | VERIFIED |
| Async return contracts | `connect` returns Promise | disconnect Promise | disconnect Promise/indexes Promise | VERIFIED |

**Minimum safe shape (evidence-based):** provide `default` object with exactly the accessed members; optionally also expose same members as named exports for interop resilience *only if needed* (NOT VERIFIED as required now). No `__esModule` hack required by evidence.

---

## 9. Historical upgrade failure evidence

| Evidence | Status |
|---|---|
| 9.12.2 trial caused 9 failures / 3 files | VERIFIED (Phase 12B report) |
| Symptom: real mongoose called / DNS/connect errors / missing mock handlers | VERIFIED (Phase 12B report) |
| Revert restored 14/14 for 3 files and 64/846 full suite | VERIFIED (Phase 12B report) |
| Exact 9 failing test names | NOT VERIFIED |
| Stack traces / Vitest resolution errors | NOT VERIFIED |
| 9.12.2 package shape change | NOT VERIFIED |

---

## 10. Root-cause confidence assessment

| Hypothesis | Confidence | Status |
|---|---:|---|
| Mock interception/interop mismatch for mongoose 9.12.2 under Vitest/ESM-CJS boundary | Medium | PARTIALLY VERIFIED |
| Application defect in db/server/readiness | Low | NOT VERIFIED |
| Mongoose 9.12.2 runtime regression | Low | NOT VERIFIED |
| Test-order/state leakage as primary cause | Low | NOT VERIFIED |

---

## 11. Advisory and production exposure implications

| Advisory | Severity | Fixed threshold (prior evidence) | Current | Status |
|---|---|---|---:|---|
| 1251555 | High | >=9.12.2 (Phase 12A/12B) | 9.11.4 | UNRESOLVED / PARTIALLY VERIFIED |
| 1251551 | Moderate | >=9.12.2 (Phase 12A/12B) | 9.11.4 | UNRESOLVED / PARTIALLY VERIFIED |

- Manifest `^9.10.3` and lockfile `9.11.4` are consistent. (VERIFIED)
- Mock compatibility fix does **not** resolve advisories. (VERIFIED)
- Production reachability/exploitability: NOT VERIFIED.

---

## 12. Mock design comparison

| Design | Compat 9.11.4 | May address 9.12.2 symptom | Hides defects risk | Leakage risk | Maintenance | Evidence needed |
|---|---|---|---|---|---:|---|
| A. Explicit default-export mock (current shape, tightened) | High | Medium | Low | Low | Low | rerun 3 + full suite |
| B. Default + named export compatibility (same values) | High | Medium/High | Low | Low | Low | confirm SUT imports; rerun |
| C. Shared test-only adapter/helper | High | Medium/High | Low/Medium | Low if factory per test | Medium | helper + 3 tests proof |
| D. Partial actual-module mock | Unknown | Unknown | Medium/High | Medium | Medium/High | supported by Vitest/mongoose shape |

**Best design:** **B (minimal) over A**, implemented as a tiny per-test factory pattern only if needed; avoid C unless duplication grows; avoid D. Do **not** add `__esModule: true` blindly.

---

## 13. Recommended implementation sequence

1. **Do nothing now** (keep 9.11.4, keep manifest/lockfile unchanged).
2. If approved: create a test-only change making the 3 mocks explicitly robust for default import interop (default export + same named members only where harmless) while preserving assertions.
3. Verify on current 9.11.4: run 3 affected tests, then full backend suite.
4. If approved separately: trial mongoose upgrade to 9.12.2 in controlled temp workspace/workflow; run 3 tests + full backend suite + typecheck/build.
5. If pass: approve manifest/lockfile update with evidence. If fail: revert trial only.

---

## 14. Approval boundaries and rollback

- Approval required for any test edit, any dependency/manifest/lockfile change, any upgrade trial.
- Rollback: revert test-only diff; revert dep trial completely (manifest+lockfile) if attempted.
- Never weaken assertions; never connect real DB.

---

## 15. Missing evidence and unresolved questions

- Exact 9 failing test names and stack traces (NOT VERIFIED).
- Actual 9.12.2 package `type/exports` shape under Vitest in this repo (NOT VERIFIED).
- Why Phase 12B report recorded `^9.1.5` baseline vs committed `^9.10.3` (NOT VERIFIED).
- Whether a minimal mock-shape change alone resolves 9.12.2 interception (NOT VERIFIED until trial).

---

## 16. Final recommendation

**VERIFIED:** no code/test/manifest/lockfile change now. **PARTIALLY VERIFIED:** safest next technical step is a minimal test-only mock interop hardening (Design B), then a separately approved mongoose 9.12.2 trial. **NOT VERIFIED:** that this will fully resolve 9.12.2 failures. Keep GATE 2 dependency risk open until patched version is safely adopted.