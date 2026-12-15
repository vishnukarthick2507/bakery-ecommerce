# PHASE 12G — MAIN REPOSITORY E1 + E2 REMEDIATION (CONTROLLED APPLY)

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers  
**Date:** 2026-12-07  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Branch:** `fix/public-product-api-security-pr5-ci-remediation`  
**HEAD (preflight/unchanged):** `b5d0008fccf04b852f178f8ebab405ba12b66edc`  
**Mode:** Explicitly authorized, controlled main-repository dependency remediation  
**Scope:** E1 shadcn upgrade + E2 browserslist override only

## 1. Authorization and scope

- User explicitly authorized Phase 12G.
- Authorized intentional file changes (only): `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`.
- This report is an additional evidence/documentation artifact.
- Not performed: Mongoose upgrade/remediation, source/test/mock changes, backend manifest changes, env/provider changes, commit/push/merge/PR/deploy/release, destructive git.

## 2. Preflight (read-only)

- Branch: `fix/public-product-api-security-pr5-ci-remediation`
- HEAD: `b5d0008fccf04b852f178f8ebab405ba12b66edc`
- `git status --short` count: 81 (pre-existing dirty/untracked work preserved)
- Baseline hashes (verified):
  - `package.json`: `188078169C65F7ACDC4F2A23AB6D40EBB6B96424136A010839350AFA5393912C`
  - `pnpm-lock.yaml`: `1231F3636F75539D5A0ABD7907401072E8C3EAB5F020F6B5CD0BC6BFF50C68DD`
  - `backend/package.json`: `049CCA81022B995CF6FD7D384AAE594817F661376C4695BEB7F6835B814E0DA4`
  - `pnpm-workspace.yaml`: `9BB57A89E2F27BA1F20FC23461F654F791144992C2916478721E65E8387FA812`
- Baseline confirmed: shadcn `^4.11.0`, backend mongoose `^9.10.3`, installed mongoose `9.11.4`, Node `v22.23.3`, pnpm `12.3.4`.

## 3. Backups

- Backup dir (outside repo): `C:\Users\Admin\AppData\Local\Temp\bb-phase-12g-backup-20261207-001647`
- Backed up: `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`
- Backup SHA256s verified to match preflight source hashes before changes (all MATCH=True).

## 4. Exact E1 and E2 changes

### E1 (root shadcn)
- Command: `pnpm add -D shadcn@4.24.1 -w` (repo root) — exit code 0.
- `package.json` diff vs pre-E1 dirty baseline: only `"shadcn": "^4.11.0"` -> `"shadcn": "^4.24.1"` (2-line diff). No other direct dependency declaration changed.
- `backend/package.json` hash unchanged.

### E2 (narrow browserslist override)
- Edited `pnpm-workspace.yaml` to append (existing settings preserved; no existing overrides section):
  ```yaml
  overrides:
    'browserslist@<=4.28.6': '4.28.7'
  ```
- Command: `pnpm install` — exit code 0.

## 5. Final dependency versions / lockfile evidence

| Dependency | Result (VERIFIED in lockfile) |
|---|---|
| shadcn | `4.24.1` |
| @modelcontextprotocol/sdk | vulnerable `1.29.0` absent |
| undici | `7.30.5` |
| fast-uri | vulnerable `3.1.2` absent |
| js-yaml | vulnerable `4.2.0` absent |
| brace-expansion | `5.1.2` (5.0.6 absent) |
| transitive zod 3 | `3.25.76` absent; `zod@4.6.7` remains |
| browserslist | `4.28.7` (4.28.1 absent) |
| backend mongoose | `9.11.4` unchanged |
| backend zod | `4.6.7` unchanged |

No mongoose change. No unrelated manifest changes.

## 6. Fresh audit before/after

- Before (preflight baseline, same session): **76** total — 0 critical / 29 high / 39 moderate / 8 low (exit 1).
- After (`pnpm audit --json`, saved to external backup dir): **5** total — 0 critical / 1 high / 4 moderate / 0 low (exit 1).
- Remaining advisory IDs (all out of E1/E2 scope / known):
  - `1251555` HIGH — mongoose `9.11.4` (`backend>mongoose`)
  - `1251551` MODERATE — mongoose `9.11.4`
  - `1193686` MODERATE — baseline-browser-mapping `2.9.19`
  - `1251594` MODERATE — glob `7.2.3` (`backend>exceljs>unzipper>fstream>rimraf>glob`)
  - `1119441` MODERATE — uuid `8.3.2` (`backend>exceljs>uuid`)
- No new advisories observed. All E1/E2 targeted advisories cleared.

## 7. Regression results

| Check | Result | Exit |
|---|---|---:|
| Root TypeScript (`npx tsc --noEmit`) | PASS | 0 |
| Backend TypeScript (`cd backend && npx tsc --noEmit`) | PASS | 0 |
| Frontend production build (`pnpm run build`) | PASS | 0 |
| Backend full Vitest (run 1) | **FAIL/ANOMALY** — 1 failed \| 63 passed (64 files), 805 passed \| 41 skipped (846 tests), duration 857.55s | 1 |
| Backend full Vitest (run 2, full output captured externally) | **PASS** — 64 test files passed, 846 tests passed, 0 failed, duration 589.78s | 0 |
| `git diff --check` | PASS (exit 0; LF/CRLF warnings on existing/modified files only) | 0 |

**Test anomaly note (factual):** The first full-suite run reported 1 failed file / 41 skipped tests and exited 1, but the truncated tail did not include the failing test name. A second full run with complete output captured to `C:\Users\Admin\AppData\Local\Temp\bb-phase-12g-backup-20261207-001647\backend-test-full.out` passed cleanly (64/846/0 failed, exit 0). No source/tests were modified. The anomaly is documented; cause not proven (possible transient/environment/worker issue; not evidenced as dependency regression). Rollback was not executed because the second run passed with expected counts and all other gates passed, but this anomaly should be considered before any further release action.

## 8. Changed-file inventory / scope

- Intentional Phase 12G changes: `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`.
- `backend/package.json` unchanged (hash verified).
- No application source/test/mock/env/provider changes made by Phase 12G.
- Pre-existing dirty/untracked worktree entries preserved (status count remained 81 before/after Phase 12G changes; report creation adds this docs file as an untracked artifact).
- No files staged.

## 9. Rollback status

- **Not required/executed.** All gates passed on verified rerun; no new critical/high advisories; no mongoose/unrelated runtime dep changes. Backups remain available for manual rollback if owner requests.

## 10. Unresolved risks and limitations

- Not production-ready / no GATE 3 / GATE 5 closure.
- Mongoose 1251555 (high) / 1251551 (moderate) remain unresolved (out of scope; in-place upgrade previously NO-GO).
- glob/uuid/baseline-browser-mapping moderate advisories remain.
- First backend test run anomaly (1 failed/41 skipped) is unexplained by captured detail; rerun passed cleanly. Treat as evidence gap requiring caution.
- No commit/push/deploy performed.

## 11. Rollback addendum (final)

**Final status: FAIL — ROLLED BACK**

### Reason
The isolated E1/E2 trials (12F) and the combined E3 clone trial succeeded, but the main-repository Phase 12G application was **not accepted** because the first full backend Vitest run failed (`1 failed | 63 passed (64 files)`, `805 passed | 41 skipped (846 tests)`, exit 1, duration 857.55s) and the exact failure cause could not be established from captured detail. A second full run passed (64/846/0 failed, exit 0, 589.78s), but this did not prove the first failure was environmental or unrelated to the dependency changes. Per Phase 12G instructions, rollback was required/executed.

### Rollback procedure (executed)
1. Verified backup files exist in `C:\Users\Admin\AppData\Local\Temp\bb-phase-12g-backup-20261207-001647`.
2. Verified backup SHA256s matched recorded pre-change hashes (all matched).
3. Restored only: `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml` (no full-repo restore, no destructive git).
4. Verified restored hashes match original baseline:
   - `package.json`: `188078169C65F7ACDC4F2A23AB6D40EBB6B96424136A010839350AFA5393912C` (MATCH)
   - `pnpm-lock.yaml`: `1231F3636F75539D5A0ABD7907401072E8C3EAB5F020F6B5CD0BC6BFF50C68DD` (MATCH)
   - `pnpm-workspace.yaml`: `9BB57A89E2F27BA1F20FC23461F654F791144992C2916478721E65E8387FA812` (MATCH)
5. Ran `pnpm install --frozen-lockfile` — exit code 0.
6. Verified restored state:
   - shadcn declaration restored to `^4.11.0` (lockfile `shadcn@4.19.0`; browserslist `4.28.1` present)
   - Phase 12G browserslist override removed from `pnpm-workspace.yaml`
   - baseline lockfile dependency graph restored
   - mongoose remains `9.11.4`
   - `backend/package.json` hash unchanged: `049CCA81022B995CF6FD7D384AAE594817F661376C4695BEB7F6835B814E0DA4`
7. `git diff --check`: exit code 0 (LF/CRLF warnings on existing/modified files only).
8. Branch/HEAD unchanged: `fix/public-product-api-security-pr5-ci-remediation` / `b5d0008fccf04b852f178f8ebab405ba12b66edc`.
9. Pre-existing dirty/untracked work preserved; no destructive git commands used. Phase 12G report/logs preserved. (`git status --short` count 81 after rollback; report file remains present as untracked.)

### Audit status after rollback
- No post-rollback audit rerun performed (no dependency changes beyond restore to baseline). Baseline remains the known 76-advisory state (0C/29H/39M/8L) from preflight/Phase 12D evidence; E1/E2 are not applied on main repo.

### Evidence preserved
- `C:\Users\Admin\AppData\Local\Temp\bb-phase-12g-backup-20261207-001647\audit-post-12g.json`
- `C:\Users\Admin\AppData\Local\Temp\bb-phase-12g-backup-20261207-001647\backend-test-full.out` (rerun, PASS)
- First-run failure summary was console-captured only (truncated tail; no failing test name).

### Next step
Do not begin Phase 12H. Main-repo E1/E2 application remains unapplied. Any future attempt requires separate explicit authorization and a plan to capture full first-run failure detail.
