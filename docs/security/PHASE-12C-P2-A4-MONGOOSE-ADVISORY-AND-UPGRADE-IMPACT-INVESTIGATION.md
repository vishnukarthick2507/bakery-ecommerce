# PHASE 12C P2-A4 — MONGOOSE ADVISORY AND UPGRADE-IMPACT INVESTIGATION

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers  
**Date:** 2026-12-06  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Mode:** Strictly read-only investigation + one new report only

---

## 1. Executive summary

- **VERIFIED:** Baseline unchanged: branch `fix/public-product-api-security-pr5-ci-remediation`, HEAD `b5d0008fccf04b852f178f8ebab405ba12b66edc`. Manifest `backend/package.json` declares `mongoose ^9.10.3`; lockfile resolves `mongoose@9.11.4`; installed `9.11.4` (commonjs). `pnpm-lock.yaml` remains pre-existing modified (`M`); `backend/package.json` not modified.
- **PARTIALLY VERIFIED (advisories):** Phase 10/12A/12B evidence records mongoose advisories **1251555 (High)** and **1251551 (Moderate)**, affected range `>=9.0.0 <9.12.2`, patched `>=9.12.2`, direct backend dependency. 9.11.4 falls in affected range. No fresh audit/registry metadata was fetched (network not used); advisory details are based on existing reports only.
- **VERIFIED (app usage):** Mongoose is used directly in backend runtime (`connect`, `connection.readyState/on`, `startSession/withTransaction`, `Types.ObjectId`, models/queries/lean). No explicit `sanitizeFilter`/`sanitizeProjection`/`strictQuery` config found by grep.
- **VERIFIED (prior upgrade impact):** 9.12.2 trial (Phase 12B) caused 9 failures across 3 mock-based tests; revert restored 14/14 and full backend suite 64/846 PASS. Root cause assessed as mock/interop incompatibility (medium confidence), not proven app defect.
- **Recommendation:** **REQUIRES ADDITIONAL INVESTIGATION** (then approval-gated trial). Security urgency is real but exploitability is unproven; upgrade is plausible but must not be retried until mock-compat (Design B) is proven on 9.11.4 and a separate controlled 9.12.2 trial passes full regression.

---

## 2. Repository baseline

| Item | Actual (VERIFIED) |
|---|---|
| Branch | `fix/public-product-api-security-pr5-ci-remediation` |
| HEAD | `b5d0008fccf04b852f178f8ebab405ba12b66edc` |
| `git status --short` count | 75 (at audit start) |
| Manifest (`backend/package.json`) | `"mongoose": "^9.10.3"` |
| Lockfile (`pnpm-lock.yaml`) | `mongoose@9.11.4` (+ socks peer entry) |
| Installed | `9.11.4`, commonjs, main `./index.js` |
| `backend/package.json` dirty? | No |
| `pnpm-lock.yaml` dirty? | Yes (`M`, pre-existing) |

---

## 3. Advisory verification

| Field | 1251555 | 1251551 | Status |
|---|---|---|---|
| Advisory ID | 1251555 | 1251551 | VERIFIED (Phase 10/12B) |
| Severity | High | Moderate | VERIFIED (Phase 10/12B) |
| Package | mongoose | mongoose | VERIFIED |
| Reported title/context | "sanitizeProjection can be bypassed to include fields deselected with `select: false`" (Phase 10) | "`sanitizeFilter` bypass via MongoDB internal top-level query operators such as `$_internalSchemaXor`" (Phase 10) | PARTIALLY VERIFIED (from existing report text only) |
| Affected range (reported) | `>=9.0.0 <9.12.2` | `>=9.0.0 <9.12.2` | PARTIALLY VERIFIED |
| Patched version (reported) | `>=9.12.2` | `>=9.12.2` | PARTIALLY VERIFIED |
| 9.11.4 affected? | Yes (within range) | Yes (within range) | PARTIALLY VERIFIED |
| Present in current dependency audit? | Reported unresolved in Phase 12B final audit (76 total, mongoose 2) | same | PARTIALLY VERIFIED (no fresh audit run) |
| Direct/transitive | Direct backend dependency (`backend/package.json`) | Direct backend dependency | VERIFIED |
| Dependency path | `backend > mongoose@9.11.4` | same | VERIFIED |
| Actual app exposure evidence | App uses Mongoose queries/models broadly; no explicit `sanitizeProjection`/`select:false` reliance audited for this advisory | App uses Mongoose query filters; no explicit `sanitizeFilter` hardening/config found | NOT VERIFIED (exploitability/reachability) |
| Registry/advisory metadata fetched now | No | No | NOT VERIFIED (network not used) |

---

## 4. Affected-version analysis

- **Current:** 9.11.4 (affected by reported range). (PARTIALLY VERIFIED)
- **Proposed patched:** >=9.12.2 per prior evidence. (PARTIALLY VERIFIED)
- **Later versions:** not evaluated; no registry access. (NOT VERIFIED)
- **Manifest compatibility:** `^9.10.3` allows 9.12.2+ (semver minor/patch) but lockfile is pinned to 9.11.4. Upgrade would require lockfile (and possibly manifest) change with approval. (VERIFIED)

---

## 5. Dependency path and exposure

| Aspect | Evidence | Status |
|---|---|---|
| Direct backend dep | `backend/package.json` mongoose `^9.10.3` | VERIFIED |
| Runtime usage | `backend/src/config/db.ts` (`mongoose.connect`), `backend/src/server.ts` (`mongoose.connection.on/disconnect`), `backend/src/config/razorpayWebhookIndexReadiness.ts` (`mongoose.connection.readyState`), controllers use `mongoose.Types.ObjectId`, `startSession/withTransaction` (custom cake), model queries/lean | VERIFIED |
| `select:false` sensitive fields | Not specifically audited in this pass | NOT VERIFIED |
| `sanitizeFilter` bypass reachability | No explicit sanitize config; depends on query construction/input paths | NOT VERIFIED |
| Production runtime exposure | Potential (direct backend runtime dep) | PARTIALLY VERIFIED |

---

## 6. Mongoose compatibility findings

| Topic | Finding | Status |
|---|---|---|
| Official 9.12.2 release/migration notes | Not reviewed (no network) | NOT VERIFIED |
| Breaking/behavior changes 9.11.4->9.12.2 | Unknown from primary source; prior trial showed test-harness incompatibility only | NOT VERIFIED |
| Node compatibility | Current Node v22.23.3; mongoose 9.x generally supports modern Node, but 9.12.2-specific confirmation not fetched | NOT VERIFIED |
| MongoDB driver compatibility | Not verified from 9.12.2 notes | NOT VERIFIED |
| Connection behavior | App uses connect/on/readyState/disconnect; simple surface | PARTIALLY VERIFIED |
| Transactions | App uses `startSession`/`withTransaction` in custom cake controller | VERIFIED (usage exists) |
| Schema/query/model behavior | Broad usage; no specific incompatibility evidence | NOT VERIFIED |

---

## 7. Application usage findings

- **VERIFIED:** Mongoose used for connection lifecycle, readiness checks, ObjectId construction, sessions/transactions (custom cake), and model CRUD/query operations across controllers/services.
- **VERIFIED:** No explicit `sanitizeFilter`/`sanitizeProjection`/`strictQuery` calls found by source grep.
- **NOT VERIFIED:** Whether any schema uses `select:false` on security-sensitive fields relevant to 1251555.
- **NOT VERIFIED:** Whether untrusted input reaches query shapes relevant to 1251551.

---

## 8. Test/mock compatibility

From P2-A3 (VERIFIED requirements):
- `db.connectDB.test.ts`: `default.connect(uri, opts)`
- `server.readiness.test.ts`: `default.connection.on(event, cb)`, `default.disconnect()`
- `server.readiness.integration.test.ts`: `default.connection.on(event, cb)`, `default.connection.readyState` getter/setter, `default.disconnect()`

**Impact on Design B:** Design B (minimal default + harmless named-export compatibility) remains a recommendation, not implemented/tested. It may address Vitest interop shape issues but this is **NOT VERIFIED** against 9.12.2. A 9.12.2 upgrade could still fail if package entry/exports semantics differ in ways Design B doesn't cover.

**Constraint:** No mock/test edits in this phase. No 9.12.2 trial in this phase.

---

## 9. Upgrade risk assessment

| Risk | Level | Status |
|---|---:|---|
| Reintroducing 3-file/9-test mock failure (known prior) | High (if retried without compat proof) | VERIFIED historical |
| Runtime mongoose API/behavior regression | Medium/Unknown | NOT VERIFIED |
| Transaction behavior regression (custom cake) | Medium/Unknown | NOT VERIFIED |
| Security advisory remains if not upgraded | Medium | PARTIALLY VERIFIED |
| Manifest/lockfile drift during trial | Medium (process) | PARTIALLY VERIFIED |

**Overall:** technically plausible minor/patch upgrade, but **not safe to execute now** without mock-compat proof and controlled trial.

---

## 10. Recommendation and approval requirements

**Recommendation: REQUIRES ADDITIONAL INVESTIGATION**

Rationale:
- Security urgency: two unresolved advisories (high/moderate) on direct backend runtime dep. (PARTIALLY VERIFIED)
- Upgrade safety: prior 9.12.2 trial failed due mock/interop incompatibility; no proof Design B solves it. (VERIFIED historical + NOT VERIFIED fix)
- Therefore do not upgrade yet; do not claim safe.

**Required before proposing approval:**
1. Approval to apply test-only mock Design B on 9.11.4.
2. Proof 3 files + full backend suite pass on 9.11.4 after mock change.
3. Separate approval for isolated 9.12.2 trial (manifest+lockfile temp change) with full regression.
4. Fresh audit after trial.

---

## 11. Future implementation and regression-test plan

If later approved (separate phases):
1. Test-only mock compat (Design B) for 3 files. Verify: 3 files + full backend suite (64/846 baseline).
2. Isolated mongoose 9.12.2 trial. Verify: root/backend tsc, build, 3 affected files, full backend suite, targeted payment/order/custom-cake/auth/admin tests, `pnpm audit --json`.
3. If any failure: revert manifest/lockfile (and test change only if needed).

**Rollback:** restore `backend/package.json` mongoose line + `pnpm-lock.yaml` to pre-trial state; rerun 3 tests + full suite.

---

## 12. Explicit limitations

- No fresh advisory registry/network lookup performed.
- No 9.12.2 release notes inspected.
- No 9.12.2 package installed/tested.
- No mock changes made.
- No code/tests/manifests/lockfile changed.
- Reachability/exploitability of 1251555/1251551 not proven.
- This report is not approval to upgrade.
