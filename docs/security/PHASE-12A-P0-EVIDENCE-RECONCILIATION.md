# PHASE 12A — P0 Dependency Evidence Reconciliation

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers  
**Date:** 2026-12-06  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Mode:** READ-ONLY AUDIT + ONE NEW REPORT  
**Status:** Evidence reconciliation only — **NO DEPENDENCY REMEDIATION PERFORMED**

---

## 1. Executive summary

- Git state verified: branch `fix/public-product-api-security-pr5-ci-remediation`, HEAD `b5d0008fccf04b852f178f8ebab405ba12b66edc` (matches historical baseline). Worktree dirty with **67** status entries (historical baseline reported 67 after Phase 11; previously 65/66 in earlier phases) — all preserved.
- Package-manager state is **actually aligned** on `pnpm@12.3.4` (root `package.json` `packageManager`, local `pnpm -v`, lockfile `packageManagerDependencies`, CI `pnpm/action-setup@v4` + frozen lockfile). Phase 10's note claiming manifest declared `pnpm@10.32.1` is **stale/inaccurate versus current files**.
- Fresh non-mutating audit (`pnpm audit --json`, 2026-12-06T03:18:56.6842178-08:00, exit 1) matches Phase 10 totals exactly: **796 deps** (560/162 dev/143 optional), **120 advisories** (Critical 5, High 43, Moderate 62, Low 10, Info 0).
- All 5 previously reported critical advisories remain **CONFIRMED VULNERABLE** (no manifest/lockfile remediation): `next@16.3.3` (3 criticals, direct prod), `proxy-addr@2.0.7` (1 critical, transitive prod runtime via express; also appears in tooling chain), `cross-spawn@7.0.6` (1 critical, transitive dev/tooling chain).
- P0 runtime priority remains: **next** (direct production framework, critical RCE/SSRF/DoS surface) and **proxy-addr** (backend runtime IP trust/spoofing surface) require owner-approved remediation planning/execution. **cross-spawn** is critical but development/tooling-only exposure.

---

## 2. Scope and safety limitations

- Read-only inspection only. No dependency install/update/upgrade/downgrade. No `pnpm install/update`. No manifest/lockfile/source/CI edits. No git destructive commands. No deploy/staging/prod/live provider/payment actions. No secrets displayed.
- Only new file created: this report.
- Audit command used was non-mutating (`pnpm audit --json`); it did not install deps or alter lockfile.

---

## 3. Initial Git status (verified)

| Item | Value |
|---|---|
| Command | `git status --short` / `git branch --show-current` / `git rev-parse HEAD` / `git diff --check` |
| Branch | `fix/public-product-api-security-pr5-ci-remediation` |
| HEAD | `b5d0008fccf04b852f178f8ebab405ba12b66edc` |
| Dirty entries (`git status --short`) | 67 |
| Staged | 0 (no staged lines observed) |
| Unstaged tracked | 36 (M/D files) |
| Untracked | 31 (`??` entries, including prior docs/tests/artifacts and 2 junk-named files) |
| `git diff --check` | Exit 0 (LF/CRLF warnings only) |

Historical baseline comparison: branch/HEAD match. Dirty count 67 matches most recent post-Phase-11 state (Phase 11A reported 66 after adding its report; current includes Phase 11A + Phase 11 tracker already present in worktree). No restoration attempted.

---

## 4. Branch and HEAD

- Branch: `fix/public-product-api-security-pr5-ci-remediation`
- HEAD: `b5d0008fccf04b852f178f8ebab405ba12b66edc`

---

## 5. Existing reports inspected

| File | Result | Notes |
|---|---|---|
| `docs/security/PHASE-10-DEPENDENCY-REMEDIATION-PLAN.md` | FOUND | 120 advisories (5/43/62/10), 796 deps; contains stale PM mismatch note (`pnpm@10.32.1`) vs current manifest. |
| `docs/security/PHASE-11A-P0-REMEDIATION-REPORT.md` | FOUND | PM gate passed (aligned 12.3.4); no remediation applied; 5 criticals deferred. |
| `docs/PROJECT-MASTER-FINALIZATION-TRACKER.md` | FOUND | NO-GO release; dependency P0 unresolved. |
| `package.json` (root) | FOUND | `packageManager: pnpm@12.3.4`; next 16.3.3 direct. |
| `backend/package.json` | FOUND | mongoose ^9.11.4, express ^5.2.1, exceljs ^4.4.0; no packageManager field. |
| `pnpm-lock.yaml` | FOUND | lockfileVersion 9.0; packageManagerDependencies pnpm 12.3.4. |
| `.github/workflows/ci.yml` | FOUND | `pnpm/action-setup@v4`, `pnpm install --frozen-lockfile`, Node setup/cache pnpm. |
| Existing dependency audit reports | FOUND (Phase 10 JSON/temp evidence referenced by prior phase; no other audit report file except Phase 10/11A docs) | Fresh audit re-run performed. |

---

## 6. Package-manager reconciliation

| Check | Evidence | Status |
|---|---|---|
| Root `packageManager` | `package.json` => `pnpm@12.3.4` | ALIGNED |
| Backend `packageManager` | none declared | N/A (workspace root governs) |
| Installed pnpm | `pnpm -v` => `12.3.4` | ALIGNED |
| Corepack | `corepack --version` => `0.36.0` (present) | PRESENT |
| CI pnpm version | `pnpm/action-setup@v4` (no hardcoded version) + `pnpm install --frozen-lockfile` | ALIGNED via packageManager |
| Lockfile format/version | `lockfileVersion: '9.0'`; `packageManagerDependencies.pnpm` = 12.3.4 | ALIGNED |
| Frozen lockfile | CI uses `--frozen-lockfile` | YES |
| Workspace consistency | `pnpm-workspace.yaml` packages `.` and `backend`; root manifest/lockfile govern | ALIGNED |

**Reconciliation result:** Current manifests/lockfile/local/CI are aligned to pnpm 12.3.4. **Discrepancy in Phase 10 report text** (claimed manifest `pnpm@10.32.1`) is stale/documentation inaccuracy; no manifest/lockfile change performed now.

---

## 7. Dependency audit summary (fresh, non-mutating)

| Field | Value |
|---|---|
| Command | `pnpm audit --json` |
| Timestamp (local) | 2026-12-06T03:18:56.6842178-08:00 |
| Exit code | 1 (vulnerabilities found) |
| Package manager | pnpm 12.3.4 |
| Total dependencies | 796 (560 deps, 162 dev, 143 optional) |
| Advisories | 120 |
| Critical | 5 |
| High | 43 |
| Moderate | 62 |
| Low | 10 |
| Info | 0 |

Comparison to Phase 10: **identical totals/counts**.

---

## 8. Five Critical advisory investigations

| Advisory | Package | Installed | Vulnerable range | Patched | Direct/Transitive | Parent/path (evidence) | Prod/Dev | Runtime exposure | Status |
|---|---|---:|---|---|---|---|---|---|---|
| 1240609 | next | 16.3.3 | >=16.2.0 <16.3.6 | >=16.3.6 | DIRECT (root) | `.>@vercel/analytics>next` (audit sample); root dep `next@16.3.3` | Production | High: framework RCE in `next/og` ImageResponse; app is Next.js production frontend | CONFIRMED VULNERABLE |
| 1242816 | next | 16.3.3 | >=16.0.0 <=16.4.0 | >=16.4.1 | DIRECT (root) | `.>@vercel/analytics>next` | Production | High: unauth RCE in Image Optimization API when SVG files used | CONFIRMED VULNERABLE |
| 1242859 | next | 16.3.3 | >=16.0.0 <=16.4.0 | >=16.4.1 | DIRECT (root) | `.>@vercel/analytics>next` | Production | High: unauth RCE in `use cache` functions returning typed arrays | CONFIRMED VULNERABLE |
| 1241210 | proxy-addr | 2.0.7 | >=1.1.0 <2.0.8 | >=2.0.8 | Transitive | `backend>express>proxy-addr` (also shadcn MCP express chain) | Production runtime (backend) + tooling | Medium/High: IP spoofing via IPv4-mapped IPv6 trust subnet; impacts trust/IP-based decisions/rate limiting behind proxies | CONFIRMED VULNERABLE |
| 1250823 | cross-spawn | 7.0.6 | >=7.0.0 <7.1.0 | >=7.1.0 | Transitive | `.>shadcn>execa>cross-spawn` | Dev/tooling | Low prod runtime exposure (CLI/tooling path), but critical class on Windows command injection | CONFIRMED VULNERABLE (dev/tooling exposure) |

---

## 9. High advisory investigation (requested chains + related)

| Package | Installed | Sev (count) | Fixed (max needed) | Direct/Transitive | Exposure | Status |
|---|---:|---|---|---|---|---|
| next | 16.3.3 | High (2) + Moderate (11) + Low (1) | >=16.4.5 covers listed ranges | DIRECT | Production | CONFIRMED VULNERABLE |
| mongoose | 9.11.4 | High (1), Moderate (1) | >=9.12.2 | DIRECT backend | Production runtime (query sanitization) | CONFIRMED VULNERABLE |
| body-parser | 2.2.2 | High (1), Low (1) | >=2.4.0 | Transitive via express | Production runtime | CONFIRMED VULNERABLE |
| qs | 6.15.2 | Moderate (3) | >=6.16.1 | Transitive via express/body-parser (+supertest) | Runtime + dev test | CONFIRMED VULNERABLE |
| proxy-addr | 2.0.7 | Critical (1) | >=2.0.8 | Transitive | Prod runtime | CONFIRMED VULNERABLE |
| ip-address | 10.2.0 | High (1), Moderate (7) | >=10.7.4 | Transitive via socks/mongodb/mongoose chain (+rate-limit chain) | Runtime/dev mixed | CONFIRMED VULNERABLE |
| postcss | 8.5.6/8.5.19/8.5.23/8.5.31 | High (2), Moderate (2) | >=8.5.23 | DIRECT root + transitive | Build/tooling | CONFIRMED VULNERABLE |
| exceljs | 4.4.0 | (via deps glob/uuid/minimatch/brace-expansion chain) | parent upgrade needed | DIRECT backend | Prod runtime feature | POTENTIAL EXPOSURE (own package no direct advisory listed; chain vulnerable) |
| glob | 7.2.3 | Moderate (1) | >=14.0.6 | Transitive via exceljs | Prod runtime chain | CONFIRMED VULNERABLE |
| uuid | 8.3.2 | Moderate (1) | >=11.1.1 | Transitive via exceljs | Prod runtime chain | CONFIRMED VULNERABLE |
| cross-spawn | 7.0.6 | Critical (1), High (2) | >=7.1.1 | Transitive via shadcn/execa | Dev/tooling | CONFIRMED VULNERABLE (dev/tooling) |
| express | 5.2.1 (observed) | no direct advisory row; carries vulnerable transitive deps | n/a (parent) | DIRECT backend | Prod runtime | POTENTIAL EXPOSURE via chain |

Not in requested list but relevant: `sharp` (transitive next, high), `zod` (transitive vulnerable 3.25.76 chain; backend 4.6.7 appears outside <4.6.6 advisory), `undici/hono/fast-uri/js-yaml/minimatch/brace-expansion` tooling chains.

---

## 10. Direct/transitive dependency paths (key)

- `next@16.3.3` — direct root (`package.json`), also appears under `@vercel/analytics>next`.
- `mongoose@9.11.4` — direct backend (`backend/package.json`).
- `proxy-addr@2.0.7` — transitive `backend>express>proxy-addr` (runtime) and `shadcn>@modelcontextprotocol/sdk>express-rate-limit>express>proxy-addr`.
- `body-parser@2.2.2` — transitive `backend>express>body-parser`.
- `qs@6.15.2` — transitive `backend>express>qs` and body-parser/supertest chains.
- `ip-address@10.2.0` — transitive `backend>mongoose>mongodb>socks>ip-address` and rate-limit/socks chains.
- `postcss` multiple versions — direct root dev + transitive tailwind/next/vitest.
- `exceljs@4.4.0` direct backend; `glob@7.2.3`/`uuid@8.3.2` transitive under exceljs.
- `cross-spawn@7.0.6` transitive under shadcn/execa/dotenvx.

---

## 11. Production/development exposure

| Classification | Packages/findings |
|---|---|
| Production runtime (highest priority) | next (direct), mongoose (direct), express chain body-parser/qs/proxy-addr, ip-address in runtime chains, exceljs/glob/uuid |
| Build/dev tooling (lower runtime priority) | cross-spawn, postcss/nanoid/source-map-js, shadcn MCP/hono/undici/fast-uri/js-yaml/minimatch/brace-expansion/browserslist |
| Mixed | zod (backend 4.6.7 ok for listed advisory; shadcn 3.25.76 vulnerable), ip-address |

---

## 12. Confirmed remediation status

| Item | Status |
|---|---|
| Phase 10 audit/plan | Complete (doc only) |
| Phase 11A P0 remediation | No fixes applied (report only) |
| Actual manifests/lockfile dependency versions | Unchanged; still vulnerable versions installed/resolved |
| Critical advisories remediated | 0/5 |
| High advisories remediated | Not remediated (counts unchanged) |

---

## 13. P0 classification

| Finding | P0? | Rationale |
|---|---|---|
| next 3 critical advisories | **YES (production P0)** | Direct prod framework; critical RCE/SSRF-class advisories; public attack surface. |
| proxy-addr critical | **YES (production P0)** | Backend runtime proxy trust/IP spoofing; affects rate-limit/auth boundary assumptions. |
| cross-spawn critical/highs | **NO (dev/tooling P1/P2)** | Critical severity class but tooling chain only; no production runtime path evidenced. |
| mongoose high/moderate | **P1 production** | Direct backend runtime query sanitization bypass. |
| body-parser/qs/ip-address highs/moderates | **P1 production** | Runtime request/parsing/IP trust surface. |
| postcss/exceljs/glob/uuid | **P1/P2** | build or backend feature chain; lower than next/proxy-addr. |

---

## 14. Proposed package-by-package remediation plan (planning only; no changes made)

| Priority | Package | Current | Target (min evidence-based) | Method | Risk/tests |
|---|---:|---:|---:|---|---|
| P0 | next | 16.3.3 | >=16.4.5 (covers all listed next advisories) or >=16.4.1 (criticals) — owner decision | Direct root manifest bump + controlled lockfile resolution | Medium/High; tsc/build/Playwright/auth/image/webhook smoke |
| P0 | proxy-addr | 2.0.7 | >=2.0.8 | Override or parent express/rate-limit refresh with diff review | Low/Medium; backend tests/rate-limit/proxy behavior |
| P1 | mongoose | 9.11.4 | >=9.12.2 | Direct backend bump | Medium; full backend suite + auth/orders/payments |
| P1 | express/body-parser/qs/ip-address chain | 5.2.1/2.2.2/6.15.2/10.2.0 | patched transitive versions | parent upgrades/controlled refresh | Medium; API parsing/rate-limit tests |
| P2 | postcss chain | 8.5.x/… | >=8.5.23 | root bump + lockfile refresh | Medium; build/CSS |
| P2 | exceljs/glob/uuid | 4.4.0/7.2.3/8.3.2 | exceljs upgrade path TBD | parent upgrade; evaluate major | High compatibility risk |
| P2 | cross-spawn/tooling chain | 7.0.6 etc. | patched via shadcn/tooling updates | parent upgrade | Low runtime risk |

All require owner approval and controlled lockfile diff review.

---

## 15. Compatibility risks

- Next 16.3.3 -> 16.4.x: App Router/caching/image/middleware behavior.
- Mongoose 9.11.4 -> 9.12.2: query sanitization/index/schema behavior.
- Express/qs/body-parser: parsing strictness/trust proxy.
- exceljs/glob/uuid: possible major chain jump.

---

## 16. Evidence gaps

- No exploitability proof-of-concept performed (and not appropriate without scope).
- No fresh full backend suite on this exact dirty worktree after Phase 11 docs (prior evidence exists).
- No staging/runtime confirmation of proxy trust config.
- Phase 10 PM mismatch note is stale vs current files (reconciled here).

---

## 17. External blockers

- Owner approval for lockfile/manifest changes.
- Decision on Next target version (16.4.1 critical-only vs 16.4.5 broader).
- Staging/DB isolation and sandbox provider access for runtime validation after remediation.

---

## 18. Recommended Phase 12B actions (approval-gated)

1. Owner approves lockfile-changing remediation and target versions.
2. Batch P0-A: bump `next` to agreed patched version; controlled lockfile resolution; run tsc/build/backend tests/Playwright/audit.
3. Batch P0-B: remediate `proxy-addr` via override or parent refresh; rerun tests/audit.
4. Re-run `pnpm audit --json` and record delta.
5. Then proceed P1 runtime chain (mongoose/express/body-parser/qs/ip-address) separately.

---

## 19. Confirmation

**No dependency remediation was performed. No manifests/lockfiles/source/CI files were modified. No packages installed/updated/removed. No git destructive actions. No deploy/provider/live tests.** Only this report file was created.
