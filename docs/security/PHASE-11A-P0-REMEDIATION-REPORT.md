# PHASE 11A — Critical Dependency Vulnerability Remediation Report (P0)

## Bluebell Bakehouse / S.V. Sweets & Bakers

**Document:** `docs/security/PHASE-11A-P0-REMEDIATION-REPORT.md`  
**Phase:** 11A (P0 critical remediation attempt / execution gate)  
**Status:** **STOPPED — NO DEPENDENCY CHANGES APPLIED (planning-only outcome)**  
**No production security acceptance claimed. No commit/push/merge/deployment performed.**

---

## 1. Repository baseline (rechecked)

| Item | Evidence |
|---|---|
| Repository path | `C:\Users\Admin\Documents\bakery-ecommerce` |
| Branch | `fix/public-product-api-security-pr5-ci-remediation` |
| HEAD | `b5d0008fccf04b852f178f8ebab405ba12b66edc` (short `b5d0008`) |
| Dirty worktree entries (`git status --short`) | **65** (matches expected 65) |
| Expected baseline | Branch/HEAD matched. Dirty count matched (65). |
| Existing user changes | Preserved. No reset/clean/stash/checkout/rebase/discard. |

---

## 2. Package-manager version gate (PASSED with evidence)

Phase 10 noted a mismatch (`local 12.3.4` vs manifest `pnpm@10.32.1`). Recheck evidence:

| Evidence | Value |
|---|---|
| Root `package.json` `packageManager` | `pnpm@12.3.4` |
| Backend `package.json` `packageManager` | none |
| Local `pnpm -v` | `12.3.4` |
| CI (`.github/workflows/ci.yml`) | uses `pnpm/action-setup@v4` with no explicit version; action reads `packageManager` from package.json |
| `pnpm-workspace.yaml` | present; no packageManager override |
| Lockfile | root `pnpm-lock.yaml` present; no backend lockfile |

**Gate result:** PASS (intended version confidently established as **pnpm@12.3.4**). Phase 10 mismatch note was stale/inaccurate; manifests/CI/local now align. No package-manager version change made.

---

## 3. Phase 10 P0 critical advisories considered (all 5)

Source: `docs/security/PHASE-10-DEPENDENCY-REMEDIATION-PLAN.md` + `pnpm audit --json` (2026-12-06T02:32:45.4684194-08:00, exit 1).

| Advisory | Package | Installed | Vulnerable range | Patched | Direct/Transitive | Dep path (audit) | Prod/Dev | Runtime exposure assessment |
|---|---|---:|---|---|---|---|---|---|
| 1240609 | next | 16.3.3 | >=16.2.0 <16.3.6 | >=16.3.6 | DIRECT (root) | `.>@vercel/analytics>next` (sample path; also direct root dep) | Production | **Meaningful production runtime exposure.** Next.js is the production frontend framework; RCE in `next/og` ImageResponse is critical. Reachability depends on route usage/config, but framework-level critical RCE warrants remediation. |
| 1242816 | next | 16.3.3 | >=16.0.0 <=16.4.0 | >=16.4.1 | DIRECT (root) | `.>@vercel/analytics>next` | Production | **Meaningful production runtime exposure.** Unauth RCE in Image Optimization API when SVG files used; app uses Next image stack. |
| 1242859 | next | 16.3.3 | >=16.0.0 <=16.4.0 | >=16.4.1 | DIRECT (root) | `.>@vercel/analytics>next` | Production | **Meaningful production runtime exposure.** Unauth RCE in `use cache` functions returning typed arrays; App Router/Next 16 caching surface present. |
| 1241210 | proxy-addr | 2.0.7 | >=1.1.0 <2.0.8 | >=2.0.8 | Transitive | `.>shadcn>@modelcontextprotocol/sdk>express-rate-limit>express>proxy-addr` (also express backend chain) | Mixed (backend runtime + tooling) | **Potential production runtime exposure (backend).** IP spoofing via IPv4-mapped IPv6 trust subnet affects proxy trust/IP handling; backend uses Express/rate limiting. Requires patch. |
| 1250823 | cross-spawn | 7.0.6 | >=7.0.0 <7.1.0 | >=7.1.0 | Transitive | `.>shadcn>execa>cross-spawn` | Dev/tooling only | **No meaningful production runtime exposure.** shadcn/execa/dotenvx CLI/tooling chain; not deployed app runtime. Deferred (not P0 runtime). |

---

## 4. P0 eligibility decision

| Package | Eligible P0 runtime fix? | Decision | Reason |
|---|---|---|---|
| next | Yes (critical, direct, prod) | **Deferred (no change applied)** | Fix requires Next minor bump (16.3.3 -> >=16.4.1 for all 3 criticals; >=16.4.5 for broader listed Next advisories). This is within major 16 but touches production framework, App Router/middleware/image/caching behavior, and lockfile. Requires controlled upgrade + full regression (build, tsc, Playwright, auth/cookies/API/image/webhook smoke). No safe unattended lockfile-changing execution performed in this pass. |
| proxy-addr | Yes (critical, transitive, backend runtime) | **Deferred (no change applied)** | Fix is patch (2.0.7 -> 2.0.8) but package is transitive. Applying safely requires either pnpm override + `pnpm install --lockfile-only` (lockfile change) or parent upgrade path; both risk unintended lockfile drift. Prohibited commands include `pnpm update/up/audit --fix` but not `pnpm install`; however lockfile drift would violate “only intended dependency changes / no unrelated dependency drift”. No controlled lockfile edit performed. |
| cross-spawn | No | **Deferred** | Dev/tooling only; not meaningful production runtime exposure. |

---

## 5. Packages selected for remediation / changes applied

- **Selected:** none.
- **Applied:** none.
- **Manifests changed:** none.
- **Lockfile changed:** none.
- **Overrides added:** none.

---

## 6. Proposed (not applied) smallest safe P0 batches (for approval)

### Batch P0-A (next, direct, prod)
- Change: `package.json` `dependencies.next`: `16.3.3` -> `16.4.1` (minimum for the 3 critical advisories) or `16.4.5` (covers all listed Next advisories in Phase 10; still within P0-adjacent Next surface but broader than critical-only). Prefer explicit owner choice.
- Also verify `@next/*` packages (none declared) and Next/React peer compatibility.
- Commands (would require approval): edit manifest, then `pnpm install --lockfile-only` or equivalent controlled install; verify lockfile diff limited to next/@next/sharp related entries.
- Risk: App Router/image/cache/middleware behavior changes.

### Batch P0-B (proxy-addr, transitive patch)
- Change: add `pnpm.overrides` entry for `proxy-addr` to `2.0.8` (or `>=2.0.8 <3`) in root `package.json` or workspace override mechanism; then controlled lockfile update.
- Risk: low code risk (patch), but lockfile drift possible.

---

## 7. Regression tests (not run — no dependency changes applied)

No dependency changes were applied, so no remediation regression run was executed. Existing evidence remains (from prior phases): root tsc PASS, backend tsc PASS, build PASS, targeted backend vitest suites PASS, full backend suite had stale-artifact sec043 failure then sec043 rerun PASS.

Required before any P0 upgrade merge (per instructions): root `npx tsc --noEmit`, backend `npx tsc --noEmit`, `pnpm run build`, relevant backend Vitest suites, relevant frontend tests, `git diff --check`, plus targeted Next/auth/middleware/proxy/rate-limit/payment smoke as applicable.

---

## 8. Audit/lockfile status

- `pnpm audit --json` was **not** re-run after changes because no changes were applied.
- Previous audit (Phase 10): 120 advisories (critical 5, high 43, moderate 62, low 10).
- Current audit (unchanged): expected unchanged.

---

## 9. Commands executed (this phase)

- `git branch --show-current`, `git rev-parse HEAD`, `git status --short`
- Read `package.json`, `backend/package.json`, `pnpm-workspace.yaml`, `.github/workflows/ci.yml`
- `pnpm -v`
- `pnpm why -r ...` / lockfile grep for `next@16.3.3`, `proxy-addr@2.0.7`, `cross-spawn@7.0.6`
- Parsed Phase 10 audit JSON for critical advisories
- `git diff --check` / manifest-lock diff checks

No dependency install/update/upgrade/audit-fix commands executed.

---

## 10. Remaining vulnerabilities / outstanding risk

- All 5 critical advisories remain **unfixed** (no code/dep changes). 
- 3 Next criticals: production runtime exposure remains until approved Next upgrade.
- 1 proxy-addr critical: transitive runtime exposure remains until approved patch/override.
- 1 cross-spawn critical: dev-tooling exposure remains (deferred, non-runtime).
- All P1-P3 advisories remain unchanged (out of scope).

---

## 11. Rollback instructions (if future batches applied)

- Batch P0-A: revert `package.json` + `pnpm-lock.yaml` next bump; run `pnpm install --frozen-lockfile` on reverted state; rerun tsc/build/tests.
- Batch P0-B: remove `proxy-addr` override; restore lockfile; rerun backend tests/rate-limit checks.

---

## 12. Outstanding approvals needed

1. Approve package-manager/lockfile modification for P0 remediation (PM gate itself passed).
2. Choose Next target: `16.4.1` (criticals only) vs `16.4.5` (covers all listed Next advisories).
3. Approve controlled lockfile update method (no `pnpm update/up/audit --fix`; likely manifest edit + `pnpm install --lockfile-only` with strict diff review).
4. Approve proxy-addr override strategy vs parent refresh.
5. Approve running full regression/build/tests after each batch.

---

## 13. Final confirmation

- No commit, push, merge, or deployment occurred.
- No manifest/lockfile/package-manager version changes occurred.
- No application source code changes occurred.
- No env/secret/prod-staging/provider operations occurred.
- Existing dirty worktree preserved (65 entries before/after this report creation).
