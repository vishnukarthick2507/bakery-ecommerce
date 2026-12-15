# PHASE 12C P2-A7 — MONGOOSE / VITEST MODULE-RESOLUTION ROOT-CAUSE INVESTIGATION

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers  
**Date:** 2026-12-06  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Mode:** Strictly read-only investigation + one report creation only

---

## 1. Executive summary

- **VERIFIED:** Baseline matches expected state (branch `fix/public-product-api-security-pr5-ci-remediation`, HEAD `b5d0008fccf04b852f178f8ebab405ba12b66edc`, mongoose manifest `^9.10.3`, lockfile/installed `9.11.4`, Node v22.23.3, pnpm 12.3.4). P2-A5 and P2-A6 reports exist.
- **VERIFIED (P2-A6 evidence):** On mongoose 9.12.2 the 3 targeted tests failed 9/14 with real mongoose execution (DNS `ENOTFOUND example.test`, real connection-timeout path, missing mocked `mongoose.connection.on` handlers). On 9.11.4 the same tests pass 14/14 and full backend suite passes 64/846.
- **VERIFIED:** Mongoose 9.11.4 and 9.12.2 have identical top-level package metadata relevant to resolution (`type: commonjs`, `main: ./index.js`, no `exports`, no `module`, no `browser`). `index.js` and `lib/index.js` are identical. `lib/mongoose.js` differs (9.11.4 55485 chars vs 9.12.2 57043 chars) but observed diffs in inspected regions are documentation/option-description changes; end-of-file export pattern is the same (`module.exports = exports = new Mongoose(...)`).
- **VERIFIED:** All 3 SUTs use `import mongoose from "mongoose"` (bare default import, ESM). All 3 tests use hoisted `vi.mock("mongoose", ...)` and return `{ default: mongooseMock, ...mongooseMock }` (Design B). No aliases, no custom Vitest deps/optimizer/transform config.
- **NOT VERIFIED (root cause mechanism):** The exact reason `vi.mock("mongoose")` was not intercepted on 9.12.2 could not be proven without reproducing on 9.12.2 (no 9.12.2 install present; install/modification forbidden). The strongest evidence points to **module-identity / mock-interception mismatch at runtime** (real module loaded), but the trigger specific to 9.12.2 is unresolved.
- **Recommendation:** Do not retry upgrade. Next safe step is a separately approved, isolated temp experiment (outside repo) that installs 9.11.4 and 9.12.2 side-by-side with Vitest 5.0.5 and a minimal reproduction to observe whether `vi.mock("mongoose")` intercepts, and if not, capture resolved module IDs/transform output. No code/test/manifest/dep changes in this phase.

---

## 2. Current repository baseline

| Item | Value (VERIFIED) |
|---|---|
| Branch | `fix/public-product-api-security-pr5-ci-remediation` |
| HEAD | `b5d0008fccf04b852f178f8ebab405ba12b66edc` |
| `git status --short` count | 78 (initial) |
| Manifest (`backend/package.json`) | `"mongoose": "^9.10.3"` |
| Lockfile | `mongoose@9.11.4` / `mongoose@9.11.4(socks@2.8.9)` |
| Installed mongoose | `9.11.4` |
| Node / pnpm | `v22.23.3` / `12.3.4` |
| Vitest | `^5.0.5` (`backend/package.json`) |
| Vitest config | `backend/vitest.config.ts`: node env, globals true, clearMocks/restoreMocks true, fileParallelism false, maxWorkers 1, no deps/optimizer/alias/transform overrides (except `@` alias to root) |
| TS config | `backend/tsconfig.json`: `module: nodenext`, `target: esnext`, `type: module` backend package |
| P2-A5 report | Exists |
| P2-A6 report | Exists |
| P2-A7 report pre-existence | Not found before creation |

---

## 3. P2-A5 and P2-A6 evidence summary

### P2-A5 (VERIFIED)
- Design B applied to 3 tests only: `vi.mock("mongoose")` returns `{ default: mongooseMock, ...mongooseMock }` with required members.
- On 9.11.4: targeted 3 files / 14 tests PASS; full backend 64 files / 846 tests PASS; backend tsc PASS.

### P2-A6 (VERIFIED)
- Trial upgraded mongoose to exact 9.12.2 (manifest+lockfile+install), then rolled back.
- Targeted on 9.12.2: **3 files failed, 9 failed | 5 passed (14)**, exit 1, 32.72s.
- Failure evidence (captured in `C:\Users\Admin\AppData\Local\Temp\p2a6-targeted-fail.txt`, 23212 bytes; exists): real mongoose executed (`getaddrinfo ENOTFOUND example.test`, real connect-timeout path in `db.connectDB` tests; `Expected mongoose.connection.on handler for 'connected'/'disconnected'` in readiness tests). This means mock handlers were not registered on the real mongoose instance used by SUT.
- Post-rollback on 9.11.4: targeted 14/14 PASS, full backend 64/846 PASS.

**Interpretation (PARTIALLY VERIFIED):** the SUT received the real mongoose module/instance on 9.12.2, not the mock factory result.

---

## 4. Mongoose package entry comparison

| Property | 9.11.4 (installed, VERIFIED) | 9.12.2 (registry tarball inspected in temp, VERIFIED) |
|---|---|---|
| `version` | 9.11.4 | 9.12.2 |
| `type` | commonjs | commonjs |
| `main` | `./index.js` | `./index.js` |
| `module` | absent | absent |
| `exports` | absent | absent |
| `browser` | not observed | not observed |
| `index.js` | CJS; `module.exports = mongoose; module.exports.default = mongoose; module.exports.mongoose = mongoose;` plus named re-exports | **Identical** to 9.11.4 (byte/content match) |
| `lib/index.js` | `module.exports = require('./mongoose');` | **Identical** |
| `lib/mongoose.js` | 55485 chars | 57043 chars; **different content** (inspected diffs were doc/option text additions including `autoSearchIndex`, `createInitialConnection`, `forceRepopulate`, `sanitizeProjection`, `setDefaultsOnInsert`, `strictPopulate`; end-of-file export pattern identical: `const mongoose = module.exports = exports = new Mongoose(...)`) |
| Dependencies | ms 2.1.3, sift 17.1.3, mpath 0.9.0, kareem 3.4.1, mquery 6.0.1, mongodb ~7.7, @standard-schema/spec ^1.1.0 | ms 2.1.3, sift 17.1.4, mpath 0.9.0, kareem 3.4.1, mquery 6.0.1, mongodb ~7.8, @standard-schema/spec ^1.1.0 |

**Conclusion:** No package entry/export-map/ESM-condition change was found. **RULED OUT (for observed metadata):** export-map/type/module-field change as the cause.

---

## 5. Application import-chain analysis

### SUTs (VERIFIED)
- `backend/src/config/db.ts:1` — `import mongoose from "mongoose";` (default). Calls `mongoose.connect(mongoURI, ...)`.
- `backend/src/server.ts:6` — `import mongoose from "mongoose";` (default). Uses `mongoose.connection.on(...)`, `mongoose.disconnect()`.
- `backend/src/config/razorpayWebhookIndexReadiness.ts:1` — `import mongoose from "mongoose";` (default). Reads `mongoose.connection.readyState`.

No named/namespace/dynamic mongoose imports found in these SUTs.

### Tests (VERIFIED)
- `backend/tests/db.connectDB.test.ts`: hoisted `vi.mock("mongoose")` (Design B), mocks logger/uat config, static `import { connectDB } from "../src/config/db.js";`
- `backend/tests/server.readiness.test.ts`: hoisted `vi.mock("mongoose")` (Design B), mocks db/config/routes etc., dynamic `await import("../src/server.js")` after `vi.resetModules()`.
- `backend/tests/server.readiness.integration.test.ts`: hoisted `vi.mock("mongoose")` (Design B), mocks db but **does not** mock readiness module, dynamic imports of server and real readiness module after `vi.resetModules()`.

**Transitive import before mock registration:** No evidence. `vi.mock` is hoisted in all 3 files. (VERIFIED from source structure)
**Different import specifiers:** No; all use bare `"mongoose"`. (VERIFIED)
**Import-order hazard:** server/readiness tests use `vi.resetModules()` + dynamic import pattern, which is compatible with hoisted mocks. (PARTIALLY VERIFIED)

---

## 6. Vitest mock registration analysis

- **VERIFIED:** `backend/vitest.config.ts` has no mock/resolve/optimizer/ssr/deps customization that would explain version-specific behavior.
- **VERIFIED:** `clearMocks`/`restoreMocks` are enabled; not responsible for module interception failure.
- **VERIFIED:** Mock factories return concrete default + spread named members (Design B), matching SUT default-import usage.
- **PARTIALLY VERIFIED:** On 9.11.4 Vitest applies the mock (tests pass). On 9.12.2 the mock was not applied (real module observed). Same test code, same Vitest config, same node version.
- **NOT VERIFIED:** Vitest/Vite internal resolved module ID for `mongoose` on 9.12.2 vs 9.11.4 (requires 9.12.2 installed/reproduction).

---

## 7. Module identity and export-shape analysis

**Critical question:** Does the test mock and the SUT import resolve to the same Mongoose module instance on 9.12.2?

- **NOT VERIFIED directly** (no 9.12.2 reproduction). 
- **LIKELY (strong inference from P2-A6 symptoms):** No — SUT used real mongoose module behavior while tests expected mock functions/handlers. This is consistent with module identity mismatch or mock not applied.
- **RULED OUT:** Mock shape missing required members for observed 9.11.4 SUT usage (shape matches verified SUT imports).
- **RULED OUT:** Package `exports`/`type`/`main`/`module` differences (same metadata).
- **NOT RULED OUT:** Vite CJS interop/SSR transform selecting/producing a different module identity for 9.12.2 due to internal source differences in `lib/mongoose.js` or transitive dependency graph; or a Vitest mock-registry key mismatch under pnpm resolution for 9.12.2 package contents.

**Evidence gap:** No resolved-path/module-identity diagnostic was run on 9.12.2 because it would require installing 9.12.2 or modifying repo/test files.

---

## 8. Failure trace analysis

From P2-A6 (VERIFIED):
- `db.connectDB.test.ts` (4 tests): 3 failed on 9.12.2 — real `mongoose.connect()` attempted network/DNS (`ENOTFOUND example.test`, timeout path) instead of mock. 1 passed? (total 9 failed / 5 passed across 3 files).
- `server.readiness.test.ts` (5 tests): failures showed `Expected mongoose.connection.on handler for 'connected'/'disconnected'` — mock `on` never recorded calls, meaning real mongoose.connection was used.
- `server.readiness.integration.test.ts` (5 tests): same class of failure (mock interception missing; real readiness module read real mongoose connection state / no mock handlers).

**Common cause (LIKELY):** single root cause — `vi.mock("mongoose")` did not intercept mongoose for the SUT import graph on 9.12.2.
**Independent causes:** NOT VERIFIED; symptoms are consistent with one cause.

---

## 9. Root-cause hypothesis classification

| Hypothesis | Classification | Evidence |
|---|---|---|
| Package export-map/`type`/`main`/`module` changed in 9.12.2 | **RULED OUT** | pnpm view + tarball inspection: same commonjs/main/index.js, no exports/module/browser; index.js identical. |
| Mongoose 9.12.2 entry (`index.js`) changed | **RULED OUT** | Identical content. |
| SUT import style changed / named import mismatch | **RULED OUT** | SUTs use default import only; tests already provide default+named compat. |
| Mock not hoisted / registration order issue | **RULED OUT** | Hoisted `vi.mock` in all files; worked on 9.11.4 unchanged. |
| Test assertion weakening needed | **RULED OUT** (inappropriate) | Real mongoose side effects prove real module used. |
| Module identity mismatch (mock registered for different resolved module than SUT imported) on 9.12.2 | **LIKELY CONTRIBUTING FACTOR / NOT VERIFIED as mechanism** | Strong symptom fit; no direct module-id capture on 9.12.2. |
| Vite/Vitest CJS interop transform difference triggered by 9.12.2 internal code/dependency graph | **NOT VERIFIED** | Possible; lib/mongoose.js and deps changed (mongodb ~7.8, sift 17.1.4) but no repro. |
| pnpm resolution/symlink path difference specific to 9.12.2 | **NOT VERIFIED** | Same package name/specifier; would need 9.12.2 install repro. |
| Duplicate mongoose instances from transitive import graph | **NOT VERIFIED** | No evidence of multiple mongoose copies; single package. |

---

## 10. Verified root cause, if found

**No verified root cause.** (NOT VERIFIED)

Verified facts only:
- On 9.12.2, real mongoose module was used by SUTs despite hoisted `vi.mock("mongoose")`. (VERIFIED)
- On 9.11.4, same mocks/tests intercept correctly. (VERIFIED)
- Package metadata/entry shape is not the obvious differentiator. (VERIFIED)

---

## 11. Unresolved questions

1. What exact module ID/path did Vitest resolve for `mongoose` in SUT vs mock under 9.12.2?
2. Did Vite SSR transform produce a different wrapper for 9.12.2's `lib/mongoose.js`?
3. Is the issue reproducible in a minimal temp project with Vitest 5.0.5 + mongoose 9.12.2 only?
4. Does `vi.mock("mongoose")` fail for 9.12.2 even in a minimal default-import CJS case, or only with this repo's config?
5. Would `server.deps.inline: ["mongoose"]` / optimizer settings affect it? (NOT TESTED; would require config change)
6. Is there a Vitest 5 issue with CJS package mocking when package internals change? (NOT VERIFIED)

---

## 12. Recommended next experiment

**Smallest safe next step (requires separate approval, no repo code changes):**
1. Create an isolated temp workspace outside repo with Vitest 5.0.5 and Node 22.23.3.
2. Run two minimal reproductions: (A) mongoose 9.11.4, (B) mongoose 9.12.2. Each with one test that `vi.mock("mongoose")` and one SUT that `import mongoose from "mongoose"; mongoose.connect(...)`.
3. Capture pass/fail and module identity (compare imported object to mock factory object via a test-only diagnostic inside temp workspace).
4. If repro confirms, bisect whether `__esModule`, `default` shape, or `vi.doMock`/`vi.mock` path matters. 
5. Only after repro evidence, propose either a test-only mock pattern fix (P2-A8) or an alternate upgrade strategy.

**Do not** retry 9.12.2 in main repo. **Do not** modify repo tests/config/manifest.

---

## 13. Risks and constraints

- Installing packages in temp is outside repo but would be a dependency install (needs explicit approval per instructions' caution).
- Without 9.12.2 repro, root cause remains NOT VERIFIED.
- Mongoose 1251555/1251551 remain unresolved on 9.11.4.
- No production-readiness/GATE closure claim.

---

## 14. Final repository status

- Branch unchanged: `fix/public-product-api-security-pr5-ci-remediation`
- HEAD unchanged: `b5d0008fccf04b852f178f8ebab405ba12b66edc`
- Existing worktree modifications preserved.
- No package manifests changed.
- No lockfiles changed.
- No source files changed.
- No test files changed.
- No Vitest configuration changed.
- No dependency installation in repo.
- No files staged.
- `git diff --check`: exit code 0 (LF/CRLF warnings on pre-existing dirty files only).
- Only file added by this phase: `docs/security/PHASE-12C-P2-A7-MONGOOSE-VITEST-MODULE-RESOLUTION-ROOT-CAUSE-INVESTIGATION.md`
- Final worktree count: 79 (78 pre-existing + this report) — to be confirmed by final status command.

**STOP. No fix implemented. No upgrade retried. No P2-A8 started.**