# PHASE 12G-B — ISOLATED PAYMENT TEST REPRODUCTION

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers  
**Date:** 2026-12-07  
**Main repository:** `C:\Users\Admin\Documents\bakery-ecommerce` (READ-ONLY)  
**Branch/HEAD:** `fix/public-product-api-security-pr5-ci-remediation` / `b5d0008fccf04b852f178f8ebab405ba12b66edc`  
**Mode:** Disposable-clone diagnostics only (no main-repo changes)

## 1. Main-repository read-only integrity evidence

Preflight (verified): branch/HEAD as above. `git status --short` count = 82 (pre-existing dirty/untracked preserved; includes prior Phase 12G/12G-A reports).

Baseline hashes (VERIFIED, unchanged before/after):
- `package.json`: `188078169C65F7ACDC4F2A23AB6D40EBB6B96424136A010839350AFA5393912C`
- `pnpm-lock.yaml`: `1231F3636F75539D5A0ABD7907401072E8C3EAB5F020F6B5CD0BC6BFF50C68DD`
- `pnpm-workspace.yaml`: `9BB57A89E2F27BA1F20FC23461F654F791144992C2916478721E65E8387FA812`
- `backend/package.json`: `049CCA81022B995CF6FD7D384AAE594817F661376C4695BEB7F6835B814E0DA4`

Baseline dependency state (main repo): shadcn `^4.11.0`, no browserslist override, browserslist `4.28.1` (lockfile), mongoose `9.11.4`, backend manifest unchanged.

No main-repo source/tests/config/manifests/lockfiles modified. No installs in main repo.

## 2. Clone creation details

Temp base: `C:\Users\Admin\AppData\Local\Temp\bb-phase-12g-b-repro-20261207-011408`

- **Clone A (baseline):** `...\clone-a-baseline` — full working-tree copy of main repo (dirty/untracked included), excluding `.git`, `node_modules`, `.next`, `dist`, `coverage`, `.turbo`, `.cache`, `test-results`, `.env*`, keys/certs.
- **Clone B (candidate):** `...\clone-b-candidate` — same copy, then procedurally reconstructed Phase 12G E1+E2 candidate (see §4).

## 3. Manifest/lockfile hashes and copy integrity

Source-vs-clone copy verification (both clones, SHA256 match True): `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `backend/package.json`, `backend/vitest.config.ts`, `backend/tests/payment.test.ts`, `backend/tests/testDatabase.ts`.

Candidate reconstruction note (important): the exact byte-identical Phase 12G post-apply main-repo lockfile was **not preserved** as a saved artifact (Phase 12G backup dir contains baseline backups only; E3 clone was rolled back). Clone B was reconstructed by the **same constrained procedure** as Phase 12G/E3: `pnpm add -D shadcn@4.24.1 -w` then append `overrides: 'browserslist@<=4.28.6': '4.28.7'` to `pnpm-workspace.yaml` then `pnpm install`; then `pnpm install --frozen-lockfile` confirmed consistency (exit 0). Resulting graph verified against preserved Phase 12G/E3 evidence (same key versions: shadcn 4.24.1, browserslist 4.28.7, undici 7.30.5, mongoose 9.11.4, zod 4.6.7; vulnerable mcp-sdk/fast-uri/js-yaml/zod3.25.76/browserslist4.28.1 absent). This is a procedural reconstruction, not a byte-identical saved lockfile.

## 4. Dependency version comparison

| Component | Clone A (baseline) | Clone B (candidate) |
|---|---|---|
| shadcn (manifest / installed) | `^4.11.0` / `4.19.0` | `^4.24.1` / `4.24.1` |
| browserslist (lockfile) | `4.28.1` | `4.28.7` |
| mongoose (installed) | `9.11.4` | `9.11.4` |
| vitest (installed) | `5.0.5` | `5.0.5` |
| mongodb-memory-server (installed) | `11.3.0` | `11.3.0` |
| Node / pnpm | v22.23.3 / 12.3.4 | v22.23.3 / 12.3.4 |

## 5. Exact commands and exit codes

- Clone A install: `pnpm install --frozen-lockfile` — exit 0.
- Clone B reconstruction: `pnpm add -D shadcn@4.24.1 -w` — exit 0; add workspace override; `pnpm install` — exit 0; `pnpm install --frozen-lockfile` — exit 0.
- Targeted tests (each): `pnpm exec vitest run tests/payment.test.ts --config vitest.config.ts` (run in `backend/`, complete stdout/stderr captured to separate log files; no tail truncation).

## 6. Targeted test execution results

All runs: `backend/tests/payment.test.ts`, same vitest config (`fileParallelism:false`, `maxWorkers:1`, `hookTimeout:120000`, `testTimeout:30000`), no code/config changes between runs.

| Run | Clone | Exit | Duration (ms) | Files | Tests | Skipped | Stderr bytes |
|---|---|---:|---:|---|---|---:|---:|
| A-run1 | baseline | 0 | 65399 | 1 passed (1) | 41 passed (41) | 0 | 0 |
| A-run2 | baseline | 0 | 24783 | 1 passed (1) | 41 passed (41) | 0 | 0 |
| A-run3 | baseline | 0 | 17315 | 1 passed (1) | 41 passed (41) | 0 | 0 |
| B-run1 | candidate | 0 | 57132 | 1 passed (1) | 41 passed (41) | 0 | 0 |
| B-run2 | candidate | 0 | 22969 | 1 passed (1) | 41 passed (41) | 0 | 0 |
| B-run3 | candidate | 0 | 23962 | 1 passed (1) | 41 passed (41) | 0 | 0 |

## 7. Failure messages / stack traces

None. No failures, no skipped tests, no worker/process errors, no hook timeouts, no DB connection/teardown errors observed in captured logs.

## 8. MongoMemoryServer startup / replica-set findings

- No startup/replica-set failure observed in any of the 6 runs. (The test's own setup uses manual replSet initiation with fixed wait/retries; it completed successfully in all runs.)
- Durations varied (A 65.4s/24.8s/17.3s, B 57.1s/23.0s/24.0s), consistent with normal MongoMemoryServer startup/import variance; no timeout.

## 9. Baseline versus candidate comparison

- Both graphs passed 3/3 targeted payment.test.ts runs with identical test counts (41/41 passed, 0 skipped).
- No behavioral difference observed between baseline and E1/E2 candidate for this test file.

## 10. Confirmed facts versus hypotheses

**Confirmed facts:**
- `payment.test.ts` passes reliably (3/3) on baseline clone and (3/3) on procedurally reconstructed E1/E2 candidate clone under same config.
- No reproduction of the Phase 12G run-1 symptom (file-level failure / 41 skipped) in 6 targeted runs.
- Mongoose/vitest/mongodb-memory-server versions identical across clones.

**Hypotheses (unproven):**
- Original run-1 failure may have been transient/environmental/resource-related; not proven.
- Original run-1 failure may have been related to a different file than payment.test.ts; not disproven (41 skipped was circumstantial).
- Original run-1 failure may still be dependency-graph related under different conditions; not reproduced here.

## 11. Root-cause classification

**NOT REPRODUCED** (with caveat).

Caveats: exact byte-identical Phase 12G post-apply lockfile was not preserved (procedural reconstruction used and verified against preserved audit/version evidence). A non-reproduction does **not** prove the original failure was environmental, and does **not** prove it was unrelated to E1/E2. Original failure remains unexplained.

## 12. Recommended next step

- Do not reapply E1/E2 to main repo based on this non-reproduction alone.
- If reattempted later (separate explicit authorization): apply in disposable clone, capture full test output to file (no truncation), enable persisted JSON/JUnit reporter, run full backend suite with captured logs, and keep rollback ready.
- No Phase 12H. No commit/push/deploy.

## 13. Final integrity verification (main repo)

- Branch/HEAD unchanged: `fix/public-product-api-security-pr5-ci-remediation` / `b5d0008fccf04b852f178f8ebab405ba12b66edc`.
- `git status --short` count: 83 after adding this report (82 before this report + this new report file). Pre-existing dirty/untracked work preserved; no other changes.
- 4 baseline hashes unchanged (package.json / pnpm-lock.yaml / pnpm-workspace.yaml / backend/package.json all match).
- No main-repo dependency/source/test/config changes. No staged files.
- `git diff --check`: exit 0 (LF/CRLF warnings only).

**Artifacts:** logs in `C:\Users\Admin\AppData\Local\Temp\bb-phase-12g-b-repro-20261207-011408\logs\` (cloneA/B run1-3 out/err/meta). Clones preserved for review.