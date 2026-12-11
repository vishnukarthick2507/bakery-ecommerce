# PHASE 12G-C — DEPENDENCY REMEDIATION EVIDENCE CONSOLIDATION & RETRY READINESS

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Date:** 2026-12-07  
**Mode:** STRICTLY READ-ONLY INVESTIGATION + ONE REPORT CREATION ONLY  
**Status:** PHASE 12G-C: COMPLETE — READ-ONLY EVIDENCE CONSOLIDATION.

## Decision

**NO AUTHORIZATION TO REAPPLY E1/E2. NO PHASE 12H. MAIN REPOSITORY REMAINS ON RESTORED BASELINE.**

---

## 1. Executive summary

- **VERIFIED:** Main repository remains on restored dependency baseline on `fix/public-product-api-security-pr5-ci-remediation` @ `b5d0008fccf04b852f178f8ebab405ba12b66edc`. The 4 baseline manifest/lockfile hashes are unchanged.
- **VERIFIED (Phase 12D):** Fresh baseline audit = **76 advisories (0 critical / 29 high / 39 moderate / 8 low)**.
- **VERIFIED (Phase 12F E1/E2/E3, disposable clones only):** E1 (shadcn `^4.11.0` -> `4.24.1`) and E2 (narrow `browserslist@<=4.28.6: 4.28.7` override) resolved all targeted advisories in isolated/combined clone trials. Combined E3 audit = **5 (0C/1H/4M/0L)**. Build/tsc/backend Vitest (64/846 PASS) passed in clones.
- **VERIFIED (Phase 12G, main repo):** E1/E2 were applied to main repo (authorized) with same dependency/audit outcome (76 -> 5). Root tsc, backend tsc, frontend build passed. First full backend Vitest run failed (`1 failed | 63 passed (64 files)`, `805 passed | 41 skipped (846)`, exit 1, 857.55s); exact failure detail was not captured (output truncated). Second full run passed (64/846, exit 0, 589.78s). Per instructions, Phase 12G was **rolled back** (only 3 files restored; frozen install exit 0; baseline hashes restored). Main repo remained on restored baseline.
- **VERIFIED (Phase 12G-A, read-only):** Original failure detail not recoverable. Only tail summary survives. Circumstantial clue: `backend/tests/payment.test.ts` contains exactly 41 tests (matches 41 skipped) — candidate file only, not proven cause. Classification: **PARTIALLY RECOVERED — CAUSE UNRESOLVED**.
- **VERIFIED (Phase 12G-B, disposable clones):** Targeted `payment.test.ts` diagnostics: 3/3 runs PASS on baseline clone and 3/3 runs PASS on procedurally reconstructed E1/E2 candidate clone (246/246 test executions, 0 failures, 0 skipped). Classification: **NOT REPRODUCED (CAVEATED)**. Candidate lockfile was procedurally reconstructed and verified against preserved audit/version evidence, but not byte-for-byte identical to the original Phase 12G post-apply lockfile.
- **Conclusion:** Security improvement from E1/E2 is evidenced in isolated clones but was not accepted/retained in main repo. Original test failure remains unexplained. No basis to claim E1/E2 caused it; no basis to claim they are fully safe for main-repo apply. Mongoose 9.11.4 remains with 2 reported advisories.

## 2. Baseline integrity (read-only, this phase)

Commands (all read-only) and exit codes:
- `git branch --show-current` — exit 0 — `fix/public-product-api-security-pr5-ci-remediation`
- `git rev-parse HEAD` — exit 0 — `b5d0008fccf04b852f178f8ebab405ba12b66edc`
- `git status --short` — exit 0 — 83 entries (pre-existing dirty/untracked preserved; includes prior 12G/12G-A/12G-B reports)
- `git diff --check` — exit 0 (LF/CRLF warnings only)
- `Get-FileHash` (SHA256) for 4 files — exit 0

| Item | Expected / Baseline | Observed (2026-12-07) | Match |
|---|---|---|---|
| Branch | `fix/public-product-api-security-pr5-ci-remediation` | same | YES |
| HEAD | `b5d0008fccf04b852f178f8ebab405ba12b66edc` | same | YES |
| `package.json` SHA256 | `188078169C65F7ACDC4F2A23AB6D40EBB6B96424136A010839350AFA5393912C` | same | YES |
| `pnpm-lock.yaml` SHA256 | `1231F3636F75539D5A0ABD7907401072E8C3EAB5F020F6B5CD0BC6BFF50C68DD` | same | YES |
| `pnpm-workspace.yaml` SHA256 | `9BB57A89E2F27BA1F20FC23461F654F791144992C2916478721E65E8387FA812` | same | YES |
| `backend/package.json` SHA256 | `049CCA81022B995CF6FD7D384AAE594817F661376C4695BEB7F6835B814E0DA4` | same | YES |
| Worktree dirty/untracked | preserved (no cleanup) | preserved (83 entries) | YES |

No discrepancy detected.

## 3. Chronological phase table

| Phase | Objective | Environment | Changes | Verification | Outcome |
|---|---|---|---|---|---|
| 12D | Fresh dependency security evidence/risk assessment | Main repo read-only + temp audit output | None (report-only) | `pnpm audit --json` (report-only): 76 (0C/29H/39M/8L), exit 1; code reachability review | COMPLETE. NO-GO in-place mongoose; conditional planning for isolated tooling/mongoose clone trials. |
| 12E | Tooling high-advisory remediation preflight | Main repo read-only | None (report-only) | Audit/path analysis for 7 tooling groups (28 highs) | COMPLETE. NO-GO blanket fixes; CONDITIONAL GO for isolated E1/E2 clone trials. |
| 12F E1 | shadcn isolated remediation trial | Disposable temp clone only | Clone-only: `shadcn ^4.11.0 -> 4.24.1` | Install/audit/tsc/build/full backend Vitest 64/846 PASS; rollback verified | PASS (clone only). Audit 76 -> 7. Main repo unchanged. |
| 12F E2 | browserslist isolated remediation trial | Disposable temp clone only | Clone-only: narrow pnpm override `browserslist@<=4.28.6: 4.28.7` | Install/audit/tsc/build/full backend Vitest 64/846 PASS; rollback verified | PASS (clone only). Audit 76 -> 74. Main repo unchanged. |
| 12F E3 | Combined E1+E2 integration trial | Disposable temp clone only | Clone-only: E1+E2 together | Install/audit/tsc/build/full backend Vitest 64/846 PASS; rollback verified | PASS (clone only). Audit 76 -> 5. Main repo unchanged. |
| 12G | Controlled main-repo E1+E2 apply | **Main repository** (authorized) | Main repo (then rolled back): `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml` | Audit 76 -> 5; root/backend tsc PASS; build PASS; full Vitest run 1 FAIL (1 failed file/63 passed, 805 passed/41 skipped, exit 1, 857.55s); run 2 PASS (64/846, exit 0, 589.78s) | **FAIL — ROLLED BACK.** 3 files restored from verified backups; frozen install exit 0; baseline hashes restored. |
| 12G-A | First-run failure forensics | Read-only investigation + temp evidence | None (report-only) | Recovered tail summary only; no failure detail/stack; circumstantial payment.test.ts 41-test match | **PARTIALLY RECOVERED — CAUSE UNRESOLVED.** |
| 12G-B | Isolated payment.test.ts reproduction | Disposable clones only (A baseline, B reconstructed candidate) | Clone-only installs/tests | Targeted `payment.test.ts`: 3/3 PASS baseline, 3/3 PASS candidate (246 executions, 0 fail/skip) | **NOT REPRODUCED (CAVEATED).** Original failure remains unexplained. |

## 4. Dependency audit comparison

| Metric | Baseline (12D/12G preflight, VERIFIED) | Combined E1+E2 candidate (12F E3 / 12G apply state, VERIFIED in clone/main apply) | Restored main repo after 12G rollback |
|---|---:|---:|---:|
| Total | 76 | 5 | 76 (baseline restored; no post-rollback audit rerun) |
| Critical | 0 | 0 | 0 |
| High | 29 | 1 | 29 |
| Moderate | 39 | 4 | 39 |
| Low | 8 | 0 | 8 |

- **Isolated candidate reduction:** 71 advisories removed in candidate graph (not retained in main repo).
- **Remaining advisories (candidate / still relevant on baseline):** `1251555` HIGH mongoose `9.11.4` (sanitizeProjection bypass, `>=9.0.0 <9.12.2`, patched `>=9.12.2`, path `backend>mongoose`); `1251551` MODERATE mongoose `9.11.4` (sanitizeFilter bypass, same range/path); `1193686` MODERATE `baseline-browser-mapping@2.9.19`; `1251594` MODERATE `glob@7.2.3` (`backend>exceljs>unzipper>fstream>rimraf>glob`); `1119441` MODERATE `uuid@8.3.2` (`backend>exceljs>uuid`).
- **Mongoose reachability (12D, NOT VERIFIED exploitability):** app uses `select:false` on sensitive fields; no explicit `sanitizeFilter`/`sanitizeProjection` enablement found; projections observed as hardcoded strings/constants. Version remains in affected range. Do not claim safe/unreachable.
- **Tooling highs (E1/E2 targets):** cleared in candidate graph; remain present on restored main baseline because E1/E2 not retained.

## 5. Detailed test evidence

### 5.1 Phase 12G main-repo (E1/E2 applied, before rollback)

| Run | Scope | Result | Exit | Notes |
|---|---|---|---:|---|
| TSC root | `npx tsc --noEmit` | PASS | 0 | |
| TSC backend | `cd backend && npx tsc --noEmit` | PASS | 0 | |
| Build | `pnpm run build` | PASS | 0 | |
| Full backend Vitest run 1 | `pnpm test` (backend) | FAIL/ANOMALY | 1 | 1 failed / 63 passed (64 files); 805 passed / 41 skipped (846 tests); 857.55s. Exact failure detail not captured (tail truncation). |
| Full backend Vitest run 2 | `pnpm test` (backend, full output captured to external file) | PASS | 0 | 64 passed (64 files); 846 passed (846 tests); 0 failed; 589.78s. |
| `git diff --check` | repo | PASS | 0 | LF/CRLF warnings only. |

### 5.2 Phase 12G-A forensics

- Only tail summary recovered (520B). No failing test name/stack/error. No JUnit/JSON/worker dump.
- Circumstantial: `payment.test.ts` has exactly 41 `it/test(` cases (matches 41 skipped). Not proof.
- Both 12G runs were on the same E1/E2-applied dependency graph.

### 5.3 Phase 12G-B isolated reproduction (disposable clones)

| Run | Graph | Command | Result | Exit | Tests |
|---|---|---|---|---:|---|
| A1 | baseline | `pnpm exec vitest run tests/payment.test.ts --config vitest.config.ts` | PASS | 0 | 41/41 |
| A2 | baseline | same | PASS | 0 | 41/41 |
| A3 | baseline | same | PASS | 0 | 41/41 |
| B1 | reconstructed E1/E2 candidate | same | PASS | 0 | 41/41 |
| B2 | reconstructed E1/E2 candidate | same | PASS | 0 | 41/41 |
| B3 | reconstructed E1/E2 candidate | same | PASS | 0 | 41/41 |

Total: 6 runs, 246 test executions, 0 failures, 0 skipped. Stderr empty. No MongoMemoryServer startup/replica-set failure observed.

## 6. Phase 12G-A / 12G-B caveats

- 12G-A: failure detail **not recoverable**; cause unresolved.
- 12G-B: **NOT REPRODUCED (CAVEATED)**. Candidate was procedurally reconstructed (same commands) and version/audit-verified, but **not byte-for-byte identical** to the original Phase 12G post-apply lockfile (that lockfile was not preserved).
- A non-reproduction does **not** prove the original failure was environmental.
- A non-reproduction does **not** prove E1/E2 were unrelated.
- No claim that E1/E2 are fully safe for main-repo apply.

## 7. Remaining security risks

- **Mongoose (direct backend runtime):** 1251555 HIGH + 1251551 MODERATE on `9.11.4`; patched `>=9.12.2`. In-place main-repo upgrade previously NO-GO (P2-A6); clean-clone repros passed but root cause unresolved. Exploitability NOT VERIFIED.
- **Tooling/build-chain highs (restored baseline):** shadcn-chain advisories (mcp-sdk/undici/fast-uri/js-yaml/brace-expansion/zod3) and browserslist remain on restored baseline because E1/E2 rolled back.
- **Moderate/low residuals:** baseline-browser-mapping, glob (exceljs chain), uuid (exceljs chain), plus other moderate/low advisories from 12D baseline.
- **Release/security gates:** GATE 3/GATE 5 not closed; staging/prod isolation, provider sandbox/UAT/sign-off/monitoring/backup/rollback evidence missing (per prior tracker context).

## 8. Main-repository decision

- **E1/E2 isolated security improvement:** VERIFIED in clones (76 -> 5, tests/tsc/build pass).
- **Main-repo remediation acceptance:** FAILED (12G rolled back due to unexplained first full-suite failure).
- **Current main-repo state:** restored baseline (E1/E2 not applied).
- **Decision:** **NO AUTHORIZATION TO REAPPLY E1/E2. NO PHASE 12H. MAIN REPOSITORY REMAINS ON RESTORED BASELINE.**

## 9. Future retry prerequisites (proposed; not performed)

A separately authorized future remediation attempt must satisfy all of the following before/during apply:

1. Preserve exact baseline hashes and a complete backup manifest outside repo.
2. Preserve the exact candidate lockfile + dependency graph before testing (byte-identical artifact).
3. Capture full stdout/stderr for every test command to files (no `Select-Object -Last`/tail truncation).
4. Use a persistent Vitest reporter (JSON/JUnit) and/or complete log files.
5. Run full backend suite at least twice on the candidate with full logs.
6. Run targeted payment tests and security-sensitive regression suites.
7. Run root TypeScript, backend TypeScript, and frontend build checks.
8. Run fresh dependency audit and compare advisory IDs/severities/paths.
9. Verify rollback hashes and frozen-lockfile installation.
10. Stop immediately on unexplained failures.
11. Require separate explicit user authorization before any future main-repo dependency changes.

## 10. Explicit non-actions and limitations

- No dependency remediation applied.
- No manifests/lockfiles/source/tests changed.
- No installs/updates in main repo.
- No tests run.
- No DB/provider access. No secrets exposed.
- No commit/push/merge/deploy.
- 12G-A did not recover original failure detail.
- 12G-B used a procedurally reconstructed candidate lockfile (caveat).
- No post-rollback fresh audit was run (would require command execution in main repo context; baseline is evidenced by restored hashes and prior 12D audit).

## 11. Final status

**PHASE 12G-C: COMPLETE — READ-ONLY EVIDENCE CONSOLIDATION.**

**Decision:** **NO AUTHORIZATION TO REAPPLY E1/E2. NO PHASE 12H. MAIN REPOSITORY REMAINS ON RESTORED BASELINE.**