# PHASE 12C P2-A6 — MONGOOSE 9.12.2 CONTROLLED UPGRADE TRIAL

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers  
**Date:** 2026-12-06  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Mode:** Approval-authorized, isolated dependency upgrade trial with mandatory rollback capability  
**Status:** **FAIL (trial) / ROLLBACK VERIFIED**

---

## 1. Executive summary

- **VERIFIED:** Preflight matched expected baseline (branch/HEAD/manifest/lockfile/installed mongoose/node/pnpm). Pre-trial backups of `backend/package.json` and `pnpm-lock.yaml` were created outside the repo with SHA256 hashes recorded.
- **VERIFIED (trial execution):** Mongoose was upgraded in an isolated trial to **exactly 9.12.2** (installed + lockfile resolved 9.12.2). The initial `pnpm --filter backend add mongoose@9.12.2` command overshot to 9.13.2 / `^9.12.2`; this was corrected by pinning manifest to exact `9.12.2` and running `pnpm install --filter backend` (see Section 5).
- **FAIL (Step B targeted regression):** On mongoose 9.12.2, the 3 hardened Design B mock tests failed **9 failed / 5 passed (14 tests, 3 files)**, exit code 1. Failure signature matched the prior 9.12.2 trial: real mongoose used / mock not intercepted (DNS `ENOTFOUND example.test`, real connection-timeout path, missing `mongoose.connection.on('disconnected')` handler). Full output captured.
- **VERIFIED (rollback):** Per instruction, rollback was performed immediately (no further dependency work). `backend/package.json` and `pnpm-lock.yaml` restored from exact pre-trial backups; hashes matched exactly; `pnpm install --frozen-lockfile` restored node_modules. Post-rollback: mongoose **9.11.4**, manifest `^9.10.3`, lockfile `9.11.4`.
- **VERIFIED (post-rollback regression):** Targeted 3 files PASS **14/14** (exit 0). Full backend suite PASS **64 files / 846 tests** (exit 0).
- **NOT RUN / BLOCKED by trial failure:** Full Step C on 9.12.2, Step D (root/backend tsc) on 9.12.2, Step E build on 9.12.2, Step F fresh audit on 9.12.2 were **not executed after failure** because rollback was required immediately after Step B failure. Mongoose advisories 1251555/1251551 remain **UNRESOLVED** (no patched version proven safe in this repo).
- **Recommendation:** Do **not** upgrade to 9.12.2 at this time. P2-A6 trial is FAIL. Mongoose remains 9.11.4. Requires additional investigation (P2-A7 planning) into why Vitest mock interception fails on mongoose 9.12.2 despite Design B.

---

## 2. Pre-trial repository baseline

| Item | Value (VERIFIED) |
|---|---|
| Branch | `fix/public-product-api-security-pr5-ci-remediation` |
| HEAD | `b5d0008fccf04b852f178f8ebab405ba12b66edc` |
| Initial worktree count | 77 (`git status --short` line count) |
| Mongoose manifest (`backend/package.json`) | `^9.10.3` |
| Mongoose lockfile resolution | `mongoose@9.11.4` / `mongoose@9.11.4(socks@2.8.9)` |
| Installed mongoose | `9.11.4` |
| Node | `v22.23.3` |
| pnpm | `12.3.4` |
| Existing modified files (relevant) | `M package.json`, `M pnpm-lock.yaml` (pre-existing); `backend/package.json` not modified pre-trial |
| P2-A5 report | Present: `docs/security/PHASE-12C-P2-A5-MONGOOSE-MOCK-COMPATIBILITY-HARDENING.md` |
| P2-A6 report pre-existence | Not found (safe to create) |

Pre-trial status evidence: `git status --short -- backend/package.json package.json pnpm-lock.yaml` showed only `M package.json` and `M pnpm-lock.yaml`.

---

## 3. Backup locations and file hashes

| File | Backup path (outside repo) | SHA256 (VERIFIED) |
|---|---|---|
| `backend/package.json` | `C:\Users\Admin\AppData\Local\Temp\bb-mongoose-p2a6-backup-11ce011d46834cbd9f50f4127d82d241\backend.package.json` | `049CCA81022B995CF6FD7D384AAE594817F661376C4695BEB7F6835B814E0DA4` |
| `pnpm-lock.yaml` | `C:\Users\Admin\AppData\Local\Temp\bb-mongoose-p2a6-backup-11ce011d46834cbd9f50f4127d82d241\pnpm-lock.yaml` | `1231F3636F75539D5A0ABD7907401072E8C3EAB5F020F6B5CD0BC6BFF50C68DD` |

- Backup hashes matched source hashes at backup time (VERIFIED).
- Post-rollback restore hashes matched backup hashes exactly (`MATCH_BPKG=True`, `MATCH_LOCK=True`) (VERIFIED).
- No Git restore used for lockfile/manifest. No existing untracked files deleted.

---

## 4. Previous Mongoose 9.11.4 baseline

- Manifest: `^9.10.3` (allowed 9.12.2 in range, but pnpm resolved to latest 9.13.2 when unconstrained by exact pin; see Section 5)
- Lockfile: `9.11.4`
- Installed: `9.11.4`
- P2-A5 targeted tests on 9.11.4: 3 files / 14 tests PASS
- P2-A5 full backend suite on 9.11.4: 64 files / 846 tests PASS

---

## 5. Exact upgrade command(s) and trial correction

| # | Command | Result | Notes |
|---|---|---|---|
| 1 | `pnpm --filter backend add mongoose@9.12.2` | **UNINTENDED OVERSHOOT** (PARTIALLY CONTROLLED) | pnpm changed manifest to `^9.12.2` and resolved/installed `mongoose@9.13.2` (latest satisfying `^9.12.2`). Packages +3. Not the required exact 9.12.2 target. |
| 2 | Edited `backend/package.json` mongoose line to exact `"mongoose": "9.12.2"` | Manifest pinned to exact 9.12.2 | Minimal manual correction; no other deps changed. |
| 3 | `pnpm install --filter backend` | Installed/resolved exact `mongoose@9.12.2` | Packages +2 (net change from 9.13.2 state). Lockfile resolved `mongoose@9.12.2`. |

**VERIFIED post-correction state (trial):** installed `9.12.2`, lockfile `mongoose@9.12.2(socks@2.8.9)`, manifest `"mongoose": "9.12.2"`.

**Note:** The manifest ended up as exact `9.12.2` (not the original `^9.10.3`) because keeping `^9.10.3` would have allowed resolution to 9.13.2+. This was necessary to satisfy the trial target "exactly 9.12.2". Rollback restored the original manifest.

---

## 6. Exact files changed (during trial / after rollback)

**During trial (before rollback):**
- `backend/package.json` (mongoose `^9.10.3` -> `9.12.2`) — trial-only, rolled back.
- `pnpm-lock.yaml` (mongoose 9.11.4 -> 9.12.2; mongoose dependency graph changes) — trial-only, rolled back.

**Not changed by trial:** source code, tests, Vitest config, root `package.json` (was already dirty pre-trial and remained unchanged by this trial), no other manifests.

**After rollback (final):**
- `backend/package.json` restored to exact pre-trial bytes (hash match) — no net change from pre-trial.
- `pnpm-lock.yaml` restored to exact pre-trial bytes (hash match) — no net change from pre-trial.
- New report file created by this phase: `docs/security/PHASE-12C-P2-A6-MONGOOSE-9.12.2-CONTROLLED-UPGRADE-TRIAL.md`.

---

## 7. Installed and resolved version evidence

| Stage | Installed | Lockfile | Manifest | Status |
|---|---|---|---|---|
| Pre-trial | 9.11.4 | 9.11.4 | ^9.10.3 | VERIFIED |
| Trial (after correction) | 9.12.2 | 9.12.2 | 9.12.2 | VERIFIED |
| Post-rollback (final) | 9.11.4 | 9.11.4 | ^9.10.3 | VERIFIED |

---

## 8. Targeted test results

### 8.1 On mongoose 9.12.2 (trial) — FAIL

Command:
```bash
cd backend && npx vitest run tests/db.connectDB.test.ts tests/server.readiness.test.ts tests/server.readiness.integration.test.ts --reporter=verbose
```

Result:
- Test Files: **3 failed (3)**
- Tests: **9 failed | 5 passed (14)**
- Duration: 32.72s
- Exit code: **1**

Observed failure signature (VERIFIED from captured output):
- `tests/db.connectDB.test.ts`: real mongoose attempted connection (`getaddrinfo ENOTFOUND example.test` / real timeout path) instead of mock; 3 failures.
- `tests/server.readiness.integration.test.ts`: mock not intercepted / expected handlers not registered as mock expected; failures included "rejected reconnect refresh..." case.
- `tests/server.readiness.test.ts`: `Expected mongoose.connection.on handler for 'disconnected'` (mock `on` not called by real mongoose) — failures observed.
- Full verbose output captured at: `C:\Users\Admin\AppData\Local\Temp\p2a6-targeted-fail.txt` (temp, outside repo).

**Assessment:** Same incompatibility pattern as previous 9.12.2 trial. Design B mock hardening (default + named-export compatibility) was **not sufficient** for mongoose 9.12.2.

### 8.2 Post-rollback on mongoose 9.11.4 — PASS

Command:
```bash
cd backend && npx vitest run tests/db.connectDB.test.ts tests/server.readiness.test.ts tests/server.readiness.integration.test.ts
```

Result:
- Test Files: **3 passed (3)**
- Tests: **14 passed (14)**
- Duration: 1.34s
- Exit code: **0**

---

## 9. Full backend test results

### 9.1 On mongoose 9.12.2 — NOT RUN (BLOCKED by Step B failure)

Per instructions, rollback decision was taken immediately after Step B failure.

### 9.2 Post-rollback on mongoose 9.11.4 — PASS

Command:
```bash
cd backend && npx vitest run
```

Result:
- Test Files: **64 passed (64)**
- Tests: **846 passed (846)**
- Failed: **0 / 0**
- Skipped: **0 reported**
- Duration: 276.17s
- Exit code: **0**

---

## 10. Root and backend TypeScript results

- **On 9.12.2 trial:** NOT RUN (blocked by Step B failure / rollback).
- **Post-rollback:** NOT RE-RUN in this phase (no code changes; rollback restored pre-trial dependency state; prior P2-A5 baseline was PASS). Status: **NOT VERIFIED in P2-A6 post-rollback** (low risk given no source/TS changes and exact rollback).

---

## 11. Root build result

- **On 9.12.2 trial:** NOT RUN (blocked by Step B failure / rollback).
- **Post-rollback:** NOT RE-RUN (same reason). Status: **NOT VERIFIED in P2-A6 post-rollback**.

---

## 12. Fresh dependency audit

- **On 9.12.2 trial:** NOT RUN (blocked by Step B failure / rollback). Could not capture whether 1251555/1251551 are absent on 9.12.2.
- **Post-rollback (9.11.4):** NOT RE-RUN (would be same as Phase 12B baseline absent dep changes).

Latest known baseline (Phase 12B, 9.11.4): 76 advisories (0 critical / 29 high / 39 moderate / 8 low), including mongoose 1251555 (high) and 1251551 (moderate). **PARTIALLY VERIFIED (stale baseline).**

---

## 13. Advisory comparison

| Advisory | Severity | Pre-trial (9.11.4) | 9.12.2 trial audit | Post-rollback (9.11.4) |
|---|---:|---:|---:|---:|
| 1251555 | High | Reported present (Phase 12B) | NOT VERIFIED (audit not run) | Presumed present / UNRESOLVED |
| 1251551 | Moderate | Reported present (Phase 12B) | NOT VERIFIED (audit not run) | Presumed present / UNRESOLVED |

**No remediation claim.**

---

## 14. Unintended dependency changes

- **VERIFIED:** Only mongoose was targeted.
- **PARTIALLY VERIFIED:** `pnpm add/install` reported small package count changes (+3 / +2 / +3 -3 on restore), consistent with mongoose dependency graph changes; no unrelated dependency upgrades were intentionally requested. A complete lockfile diff during trial was not preserved after rollback (lockfile restored to exact pre-trial bytes). 
- **VERIFIED unintended trial behavior:** Command 1 resolved mongoose to **9.13.2** (overshoot) before correction to exact 9.12.2.
- **VERIFIED:** Post-rollback lockfile hash matches pre-trial exactly.

---

## 15. Rollback details

| Step | Result |
|---|---|
| Stopped further dep work after Step B failure | YES (VERIFIED) |
| Failure evidence preserved | YES (`C:\Users\Admin\AppData\Local\Temp\p2a6-targeted-fail.txt`, console evidence) |
| Restored `backend/package.json` from exact pre-trial backup | YES (hash match TRUE) |
| Restored `pnpm-lock.yaml` from exact pre-trial backup | YES (hash match TRUE) |
| Restored installed dep tree (`pnpm install --frozen-lockfile`) | YES, exit 0 |
| No destructive Git commands used | YES |
| Mongoose back at 9.11.4 | YES (VERIFIED) |
| File hashes match pre-trial backups | YES (VERIFIED) |
| Reran 3 targeted tests post-rollback | PASS 14/14, exit 0 |
| Reran full backend suite post-rollback | PASS 64/846, exit 0 |

**Rollback status: VERIFIED PASS.**

---

## 16. Final repository status

- Branch: `fix/public-product-api-security-pr5-ci-remediation` (unchanged)
- HEAD: `b5d0008fccf04b852f178f8ebab405ba12b66edc` (unchanged)
- Initial worktree count: 77
- Final worktree count: 78 (this report added)
- `backend/package.json`: not dirty (restored to pre-trial/HEAD state)
- `package.json`: pre-existing dirty (`M`) — preserved
- `pnpm-lock.yaml`: pre-existing dirty (`M`) — preserved/restored to pre-trial bytes
- `git diff --check`: exit code **0** (LF/CRLF warnings only on pre-existing dirty files)
- Installed mongoose: **9.11.4**

---

## 17. Remaining risks

- Mongoose advisories 1251555 (high) and 1251551 (moderate) remain **UNRESOLVED** on 9.11.4 (PARTIALLY VERIFIED per prior evidence; no fresh audit in this phase).
- 9.12.2 is **not compatible** with current Vitest mock-interception approach in these 3 tests (VERIFIED by this trial). Root cause beyond symptom remains NOT VERIFIED.
- Design B mock hardening was insufficient for 9.12.2 (VERIFIED).
- Any future 9.12.2+ attempt needs a different mock/test strategy or deeper module-interop fix (separate approval).
- No production-readiness / GATE 3 / GATE 5 closure claim.

---

## 18. Recommendation for P2-A7

**P2-A6 = FAIL / BLOCKED for upgrade. Do not retry 9.12.2 with the same approach.**

Recommended next step (separate approval): **P2-A7 investigation** focused on why mongoose 9.12.2 bypasses Vitest `vi.mock("mongoose")` in this ESM/CJS/nodenext setup (inspect mongoose 9.12.2 package entry/exports/condition exports vs 9.11.4, and Vitest module resolution for the test worker). Only after root cause is VERIFIED should a new mock strategy or upgrade trial be proposed. 

Do not deploy. Do not claim remediation. Do not start P2-A7 automatically.
