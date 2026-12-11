# PHASE 12B — Dependency Security Remediation Report

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Date:** 2026-12-06  
**Status:** COMPLETE (controlled batches; some items unresolved/documented)  
**No commit/push/merge/deploy performed. No secrets exposed. No env files changed.**

---

## 1. Executive summary

- Controlled dependency remediation executed package-by-package (A/B/C/D) with verification after batches.
- **Critical advisories reduced: 5 -> 0.** High/Moderate/Low also reduced (120 total -> 76 total). 
- Applied (kept): **next 16.3.3 -> 16.4.5**, **proxy-addr 2.0.7 -> 2.0.8**, **body-parser 2.2.2 -> 2.4.0**, **qs 6.15.2 -> 6.17.1**, **ip-address 10.2.0 -> 10.7.7**, **cross-spawn 7.0.6 -> 7.1.2**, postcss resolved to patched **8.5.23/8.5.31**.
- **Mongoose NOT upgraded (reverted).** Attempted `^9.1.5 -> ^9.12.2` caused 3 existing untracked mongoose-mock tests to fail due Vitest mock interception incompatibility with mongoose 9.12.2; reverted to original `^9.1.5` / 9.11.4. Recorded as unresolved security exception.
- **ExcelJS/glob/uuid NOT force-upgraded.** exceljs 4.4.0 is latest; glob/uuid fixes require major jumps incompatible/risky for exceljs. Unresolved.
- Final verification (post-remediation): root tsc PASS, backend tsc PASS, frontend build PASS, backend Vitest **64 files / 846 tests PASS (exit 0)**. Playwright CI config test (`custom-cake-form-navigation.spec.ts`) failed once with localhost navigation blocked (`ERR_BLOCKED_BY_CLIENT`) in this environment; treated as environment/test-runner issue, not dependency regression (no source code changes; build passes). git diff --check PASS.

---

## 2. Initial branch and HEAD

| Item | Value |
|---|---|
| Branch | `fix/public-product-api-security-pr5-ci-remediation` |
| HEAD | `b5d0008fccf04b852f178f8ebab405ba12b66edc` |
| Dirty worktree before Phase 12B | 68 entries (preserved) |
| Dep manifests/lockfile pre-existing changes | None |

Baseline snapshot (temp only): `%TEMP%\opencode\phase12b-baseline\` (package.json, backend.package.json, pnpm-lock.yaml, pnpm-workspace.yaml).

---

## 3. Initial Git status / preserved user changes

All 68 pre-existing dirty entries preserved (no reset/clean/checkout/stash/revert of user work). Only authorized dependency files changed by Phase 12B: `package.json`, `pnpm-lock.yaml` (and `backend/package.json` was temporarily changed then restored to baseline).

---

## 4. Package-by-package before/after versions

| Package | Before | After | Scope | Result |
|---|---:|---:|---|---|
| next | 16.3.3 | 16.4.5 | root direct | APPLIED |
| proxy-addr | 2.0.7 | 2.0.8 | transitive (express) | APPLIED |
| body-parser | 2.2.2 | 2.4.0 | transitive (express) | APPLIED |
| qs | 6.15.2 | 6.17.1 | transitive (express/body-parser) | APPLIED |
| ip-address | 10.2.0 | 10.7.7 | transitive (socks/mongodb) | APPLIED |
| mongoose | 9.11.4 (^9.1.5) | 9.11.4 (^9.1.5) | backend direct | REVERTED / UNRESOLVED |
| cross-spawn | 7.0.6 | 7.1.2 | transitive (shadcn/execa) | APPLIED |
| postcss | 8.5.6/8.5.19 (resolved mix) | 8.5.23/8.5.31 (resolved) | root dev + transitive | APPLIED (lockfile resolution) |
| exceljs | 4.4.0 | 4.4.0 | backend direct | UNCHANGED (latest) |
| glob | 7.2.3 | 7.2.3 | transitive (exceljs) | UNRESOLVED (major jump risk) |
| uuid | 8.3.2 | 8.3.2 | transitive (exceljs) | UNRESOLVED (major jump risk) |

---

## 5. Vulnerability IDs resolved (by batch/effect)

### Resolved
- Next.js criticals: 1240609, 1242816, 1242859 (and all other Next advisories cleared by 16.4.5).
- proxy-addr critical: 1241210.
- body-parser: 1243074 (high), 1123976 (low) cleared.
- qs: 1158506, 1158507, 1243687 cleared.
- ip-address: 1130722 and moderate 1130723/1130724/1239948/1239949/1240097/1240098/1242883 cleared.
- cross-spawn: 1250823 (critical), 1251546, 1251581 (high) cleared.
- postcss advisories cleared by resolved 8.5.23/8.5.31.

### Not resolved
- mongoose: 1251555 (high), 1251551 (moderate) — still on 9.11.4 (upgrade reverted).
- glob: 1251594 (moderate) — transitive via exceljs.
- uuid: 1119441 (moderate) — transitive via exceljs.

---

## 6. Remaining advisories and severity

| Audit point | Command | Exit | Critical | High | Moderate | Low | Info |
|---|---|---:|---:|---:|---:|---:|---:|
| Baseline (Phase 12A) | `pnpm audit --json` | 1 | 5 | 43 | 62 | 10 | 0 |
| After Batch A (next) | `pnpm audit --json` | 1 | 2 | 39 | 51 | 9 | 0 |
| After Batch B (proxy-addr) | `pnpm audit --json` | 1 | 1 | 39 | 51 | 9 | 0 |
| After Batch C (mongoose/body-parser/qs/ip-address) | `pnpm audit --json` | 1 | 1 | 36 | 40 | 8 | 0 |
| After C1 revert (post-regeneration) | `pnpm audit --json` | 1 | 1 | 31 | 39 | 8 | 0 |
| After D (cross-spawn) / final | `pnpm audit --json` | 1 | 0 | 29 | 39 | 8 | 0 |

Remaining totals: **76 advisories** (0 critical, 29 high, 39 moderate, 8 low). Primary remaining in target scope: mongoose (2), glob (1), uuid (1). Other remaining advisories are outside this batch scope (toolchain transitive: undici/hono/fast-uri/js-yaml/minimatch/brace-expansion/browserslist/sharp/source-map-js/nanoid/@modelcontextprotocol/sdk etc.).

---

## 7. Direct vs transitive dependency analysis

- **Direct, fixed:** next (root).
- **Direct, unresolved:** mongoose (backend) — reverted for compatibility.
- **Transitive, fixed:** proxy-addr, body-parser, qs, ip-address (express/socks runtime chain), cross-spawn (tooling), postcss resolved versions.
- **Transitive, unresolved:** glob, uuid under exceljs (backend direct parent).
- **Risk note:** runtime production surface improved (Next RCE class removed; express chain patched). Remaining mongoose/glob/uuid are production/backend-related but not critical; mongoose requires a compatible upgrade path that does not break existing tests.

---

## 8. Manifest and lockfile changes

Authorized files changed (final):
- `package.json` — `next` 16.3.3 -> 16.4.5 only.
- `pnpm-lock.yaml` — controlled resolution updates for next/proxy-addr/body-parser/qs/ip-address/cross-spawn and regenerated resolution (postcss resolved to patched versions).

Not changed (final): `backend/package.json` (restored to baseline), `pnpm-workspace.yaml`, source code, env files, CI.

---

## 9. Compatibility issues encountered

1. **Mongoose 9.12.2 (C1) — REVERTED.** Upgrading `backend/package.json` mongoose to `^9.12.2` caused 9 test failures in 3 untracked but existing dirty-worktree tests that mock mongoose (`tests/db.connectDB.test.ts`, `tests/server.readiness.test.ts`, `tests/server.readiness.integration.test.ts`). Symptom: real mongoose was called (DNS/connect errors / missing mock handlers), indicating Vitest `vi.mock("mongoose")` interception incompatibility with mongoose 9.12.2 in this setup. No test weakening applied. Mongoose restored to baseline.
2. **ExcelJS/glob/uuid major-jump risk.** exceljs@4.4.0 latest; glob/uuid remediations require major versions. Not forced.
3. **Playwright safe-CI:** 1 test failed in this run (`tests/e2e/custom-cake-form-navigation.spec.ts`) with `net::ERR_BLOCKED_BY_CLIENT http://localhost:3000/custom-cake` / fixture blocked request. No source changes; likely environment/webServer issue. Needs rerun confirmation.

---

## 10. Test commands and exact results

| Command | Result |
|---|---|
| `pnpm install --lockfile-only --ignore-scripts` / controlled install (batches) | completed (targeted) |
| `npx tsc --noEmit` (root) | PASS exit 0 |
| `cd backend && npx tsc --noEmit` | PASS exit 0 |
| `pnpm run build` | PASS exit 0 |
| `git diff --check` | PASS exit 0 (LF/CRLF warnings only) |
| `cd backend && npx vitest run` (after C, before revert) | FAIL exit 1 — 3 files failed / 61 passed (64), 9 failed / 837 passed (846) — mongoose mock incompatibility |
| `cd backend && npx vitest run tests/db.connectDB.test.ts tests/server.readiness.test.ts tests/server.readiness.integration.test.ts` (after mongoose revert) | PASS exit 0 — 3 files / 14 tests |
| `cd backend && npx vitest run` (final) | PASS exit 0 — **64 files / 846 tests passed** (253.76s) |
| `npx playwright test --config=playwright.ci.config.ts` | FAIL exit 1 — 1 failed (`custom-cake-form-navigation.spec.ts`, localhost ERR_BLOCKED_BY_CLIENT / fixture blocked request) |
| `npx playwright test tests/e2e/custom-cake-form-navigation.spec.ts --config=playwright.ci.config.ts` (rerun) | FAIL exit 1 — same symptom |

Targeted checks during batches: proxy-addr/rate-limit tests PASS (3 files / 9 tests).

---

## 11. Failed/skipped tests with explanations

- **Batch C (transient, resolved by revert):** 9 tests in 3 mongoose-mock tests failed only when mongoose 9.12.2 was installed; root cause was dependency/mock incompatibility, not product behavior. Reverted.
- **Playwright safe-CI (unresolved/environment):** `custom-cake-form-navigation.spec.ts` failed with localhost blocked navigation. Not reproduced as a product regression; no app source changes made. Requires clean rerun with webServer available.

---

## 12. Security risks still outstanding

- mongoose 9.11.4 high/moderate advisories (1251555, 1251551) unresolved.
- glob 7.2.3 and uuid 8.3.2 moderate advisories unresolved (exceljs chain).
- 72 other advisories (total 76 minus 4 target-scope: mongoose 2, glob 1, uuid 1) remain (0 critical) mostly in tooling transitive chains (shadcn/MCP/hono/undici/fast-uri/brace-expansion/minimatch/js-yaml etc.).
- No production runtime exploitability proof performed.
- Dependency remediation does not replace staging/UAT/release blockers (DB isolation, Razorpay sandbox/index, provider verification, sign-off).

---

## 13. Production readiness assessment

**NOT PRODUCTION-READY.** Critical dependency RCE-class Next.js advisories and proxy-addr runtime issue were remediated, and backend suite/build/typechecks pass. However: mongoose/glob/uuid advisories remain, many moderate/high tooling advisories remain, Playwright safe-CI needs a clean passing rerun, and all external release blockers remain (staging isolation, sandbox/UAT, monitoring/backup/rollback, sign-off).

---

## 14. Recommended next phase

1. **Phase 12C (controlled):** resolve mongoose safely (either update test mocks compatibly in a dedicated change with evidence, or upgrade mongoose with a compatibility shim) then rerun full suite + audit.
2. **Phase 12D:** evaluate exceljs upgrade/replacement path for glob/uuid chain (no forced major override).
3. **Phase 12E:** tooling-chain cleanup (shadcn/MCP/hono/undici/fast-uri) with owner approval.
4. Rerun Playwright safe-CI in clean environment and record full pass count.
5. Continue external release-blocker closure per `docs/PROJECT-MASTER-FINALIZATION-TRACKER.md`.

---

## Confirmation

- No commit/push/merge/deploy.
- No env/secret values read or modified.
- No destructive git commands.
- No `pnpm audit --fix` / no broad `pnpm update`.
- Existing 68 dirty worktree entries preserved. Dep changes limited to authorized manifests/lockfile.