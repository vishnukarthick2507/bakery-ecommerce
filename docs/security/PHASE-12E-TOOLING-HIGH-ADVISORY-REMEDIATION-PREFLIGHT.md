# PHASE 12E — TOOLING HIGH-ADVISORY REMEDIATION PREFLIGHT

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Date:** 2026-12-06  
**Mode:** Strictly read-only investigation + one report creation  
**Prerequisite:** Phase 12D completed

---

## 1. Executive summary

- **VERIFIED:** Baseline unchanged (branch `fix/public-product-api-security-pr5-ci-remediation`, HEAD `b5d0008fccf04b852f178f8ebab405ba12b66edc`, worktree 80 dirty/untracked entries preserved). No manifests/lockfiles/source/tests/deps changed.
- **VERIFIED (Phase 12D audit, 2026-12-06T20:39:29 local, exit 1):** 76 total advisories (0 critical / 29 high / 39 moderate / 8 low). The 7 requested package groups account for **28 high advisories** (all highs except mongoose 1251555).
- **VERIFIED:** All 7 vulnerable packages in scope are **transitive**. 6/7 are under root dev-tooling path `shadcn` (`.>shadcn>...`). 1/7 (`browserslist`) is under root production-dependency build chain `next>styled-jsx>@babel/core>@babel/helper-compilation-targets>browserslist`.
- **LIKELY:** None of these 7 are imported by application runtime code; they are tooling/build/CLI transitive deps. Production runtime reachability is low but not fully proven (NOT VERIFIED by runtime trace).
- **Recommendation:** NO-GO for blanket fixes/overrides now. CONDITIONAL GO for a separately approved, isolated remediation phase in small batches (shadcn toolchain batch first; browserslist/next chain separate investigation), with lockfile-only changes and regression gates.

---

## 2. Preflight evidence

| Item | Value | Status |
|---|---|---|
| Branch | `fix/public-product-api-security-pr5-ci-remediation` | VERIFIED |
| HEAD | `b5d0008fccf04b852f178f8ebab405ba12b66edc` | VERIFIED |
| Worktree entries | 80 (preserved) | VERIFIED |
| Root manifest | `package.json` (shadcn `^4.11.0` devDep; next `16.4.5` dep) | VERIFIED |
| Backend manifest | `backend/package.json` (mongoose `^9.10.3`; zod `^4.6.5` dep) | VERIFIED |
| Lockfile | `pnpm-lock.yaml` (dirty/pre-existing preserved) | VERIFIED |
| Node / pnpm | `v22.23.3` / `12.3.4` | VERIFIED |
| Audit source | `pnpm audit --json` (Phase 12D, 2026-12-06T20:39:29.2950761-08:00, exit 1) | VERIFIED |

Installed/locked versions (from lockfile/audit findings):

| Package | Vulnerable installed copy (audit) | Lockfile copies observed | Status |
|---|---:|---|---|
| `@modelcontextprotocol/sdk` | 1.29.0 | 1.29.0 | VERIFIED |
| `undici` | 7.29.0 | 7.29.0 | VERIFIED |
| `fast-uri` | 3.1.2 | 3.1.2 | VERIFIED |
| `js-yaml` | 4.2.0 | 4.2.0 | VERIFIED |
| `brace-expansion` | 5.0.6 | 5.0.6 (also 1.1.21 copy exists in backend node_modules) | VERIFIED/PARTIALLY VERIFIED |
| `browserslist` | 4.28.1 | 4.28.1 | VERIFIED |
| `zod` | 3.25.76 (vulnerable transitive copy) | 3.25.76 and 4.6.7 copies present | VERIFIED |

Note: backend `zod@^4.6.5` (prod dep) resolves to 4.6.7 (not in vulnerable <4.6.6 range for the reported high). Vulnerable `zod@3.25.76` is a separate transitive copy under shadcn/MCP SDK. **VERIFIED**.

---

## 3. Complete seven-package advisory inventory

| Package | Advisory | Sev | Installed | Vulnerable range | Patched | Direct? | Path | Prod/Dev | Status |
|---|---:|---:|---:|---|---|---|---|---|---|
| @modelcontextprotocol/sdk | 1242628 | high | 1.29.0 | >=1.24.0 <1.32.0 | >=1.32.0 | transitive | `.>shadcn>@modelcontextprotocol/sdk` | dev/tooling | VERIFIED |
| @modelcontextprotocol/sdk | 1242649 | high | 1.29.0 | >=1.3.0 <1.32.0 | >=1.32.0 | transitive | same | dev/tooling | VERIFIED |
| @modelcontextprotocol/sdk | 1243488 | high | 1.29.0 | >=1.10.0 <1.30.1 | >=1.30.1 | transitive | same | dev/tooling | VERIFIED |
| @modelcontextprotocol/sdk | 1250728 | high | 1.29.0 | >=1.12.0 <1.31.0 | >=1.31.0 | transitive | same | dev/tooling | VERIFIED |
| brace-expansion | 1123898 | high | 5.0.6 | >=3.0.0 <5.0.7 | >=5.0.7 | transitive | `.>shadcn>ts-morph>@ts-morph/common>minimatch>brace-expansion` | dev/tooling | VERIFIED |
| brace-expansion | 1130591 | high | 5.0.6 | >=4.0.0 <5.0.8 | >=5.0.8 | transitive | same | dev/tooling | VERIFIED |
| brace-expansion | 1130734 | high | 5.0.6 | >=4.0.0 <5.0.9 | >=5.0.9 | transitive | same | dev/tooling | VERIFIED |
| brace-expansion | 1240107 | high | 5.0.6 | >=4.0.0 <5.0.11 | >=5.0.11 | transitive | same | dev/tooling | VERIFIED |
| brace-expansion | 1240111 | high | 5.0.6 | >=4.0.0 <5.0.10 | >=5.0.10 | transitive | same | dev/tooling | VERIFIED |
| browserslist | 1153171 | high | 4.28.1 | <=4.28.6 | >=4.28.7 | transitive | `.>next>styled-jsx>@babel/core>@babel/helper-compilation-targets>browserslist` | build toolchain (next prod dep) | VERIFIED |
| browserslist | 1153172 | high | 4.28.1 | <=4.28.6 | >=4.28.7 | transitive | same | build toolchain | VERIFIED |
| fast-uri | 1124064 | high | 3.1.2 | >=3.0.0 <=3.1.3 | >=3.1.4 | transitive | `.>shadcn>@modelcontextprotocol/sdk>ajv>fast-uri` | dev/tooling | VERIFIED |
| fast-uri | 1130720 | high | 3.1.2 | >=3.0.0 <3.1.5 | >=3.1.5 | transitive | same | dev/tooling | VERIFIED |
| fast-uri | 1158524 | high | 3.1.2 | >=3.0.0 <3.1.6 | >=3.1.6 | transitive | same | dev/tooling | VERIFIED |
| fast-uri | 1158527 | high | 3.1.2 | >=3.1.2 <3.1.6 | >=3.1.6 | transitive | same | dev/tooling | VERIFIED |
| fast-uri | 1158530 | high | 3.1.2 | >=3.0.0 <3.1.6 | >=3.1.6 | transitive | same | dev/tooling | VERIFIED |
| fast-uri | 1204921 | high | 3.1.2 | >=3.0.0 <3.1.3 | >=3.1.3 | transitive | same | dev/tooling | VERIFIED |
| fast-uri | 1239943 | high | 3.1.2 | >=3.0.0 <3.1.7 | >=3.1.7 | transitive | same | dev/tooling | VERIFIED |
| js-yaml | 1123911 | high | 4.2.0 | >=4.0.0 <4.3.0 | >=4.3.0 | transitive | `.>shadcn>cosmiconfig>js-yaml` | dev/tooling | VERIFIED |
| js-yaml | 1138115 | high | 4.2.0 | >=4.0.0 <4.3.1 | >=4.3.1 | transitive | same | dev/tooling | VERIFIED |
| js-yaml | 1193727 | high | 4.2.0 | >=4.0.0 <4.3.2 | >=4.3.2 | transitive | same | dev/tooling | VERIFIED |
| undici | 1240041 | high | 7.29.0 | >=7.0.0 <7.29.1 | >=7.29.1 | transitive | `.>shadcn>undici` | dev/tooling | VERIFIED |
| undici | 1240050 | high | 7.29.0 | >=7.24.1 <7.29.1 | >=7.29.1 | transitive | same | dev/tooling | VERIFIED |
| undici | 1243113 | high | 7.29.0 | >=7.18.0 <7.30.1 | >=7.30.1 | transitive | same | dev/tooling | VERIFIED |
| undici | 1243473 | high | 7.29.0 | >=7.0.0 <7.30.1 | >=7.30.1 | transitive | same | dev/tooling | VERIFIED |
| undici | 1243475 | high | 7.29.0 | >=7.0.0 <7.30.1 | >=7.30.1 | transitive | same | dev/tooling | VERIFIED |
| undici | 1243478 | high | 7.29.0 | >=7.0.0 <7.30.1 | >=7.30.1 | transitive | same | dev/tooling | VERIFIED |
| zod | 1243066 | high | 3.25.76 | <4.6.6 | >=4.6.6 | transitive | `.>shadcn>@modelcontextprotocol/sdk>zod` | dev/tooling | VERIFIED |

---

## 4. Dependency-tree analysis

- **`shadcn@^4.11.0` (root devDependency)** is the parent for: `@modelcontextprotocol/sdk`, `undici`, `fast-uri` (via mcp sdk -> ajv), `js-yaml` (via cosmiconfig), `brace-expansion` (via ts-morph -> @ts-morph/common -> minimatch), `zod` (via mcp sdk). **VERIFIED by audit paths.**
- **`next@16.4.5` (root prod dependency)** is the parent for: `browserslist` (via styled-jsx/@babel chain). **VERIFIED.**
- Multiple vulnerable packages share the same parent (`shadcn`) — a shadcn upgrade may resolve several. **LIKELY, NOT VERIFIED without resolution test.**
- `zod` has multiple copies: vulnerable 3.25.76 is only under shadcn/mcp-sdk chain; backend uses zod 4.6.7. **VERIFIED.**
- `brace-expansion` also has 1.1.21 copy in backend node_modules (different major/chain) — not the vulnerable 5.0.6 copy reported by audit. **PARTIALLY VERIFIED.**

---

## 5. Production versus development reachability

| Package | Reachability | Evidence | Status |
|---|---|---|---|
| @modelcontextprotocol/sdk | Dev tooling (shadcn CLI/MCP integration), not app runtime | path `.>shadcn>...` | LIKELY |
| undici | Dev tooling transitive via shadcn | path `.>shadcn>undici` | LIKELY |
| fast-uri | Dev tooling transitive via shadcn/mcp/ajv | path | LIKELY |
| js-yaml | Dev tooling transitive via shadcn/cosmiconfig | path | LIKELY |
| brace-expansion | Dev tooling transitive via shadcn/ts-morph/minimatch | path | LIKELY |
| browserslist | Build toolchain under Next.js (prod dep) but executes in build/dev tooling context, not request runtime | path under next styled-jsx/babel | PARTIALLY VERIFIED |
| zod 3.25.76 | Dev tooling transitive via shadcn/mcp | path | LIKELY |

No application runtime import/use of these packages was established. **NOT VERIFIED by full code trace**.

---

## 6. Parent-update versus override comparison

| Group | Option | Candidate (verified) | Pros | Cons/Risk | Status |
|---|---|---|---|---|---|
| shadcn toolchain (mcp-sdk, undici, fast-uri, js-yaml, brace-expansion, zod copy) | Parent update `shadcn` ^4.11.0 -> 4.24.1 (latest observed) | `shadcn@4.24.1` exists (registry) | May resolve multiple advisories at once | May change CLI behavior/lockfile widely; not tested | PARTIALLY VERIFIED |
| same | Targeted pnpm overrides for specific transitive packages | e.g. mcp-sdk >=1.32.0, fast-uri >=3.1.7, js-yaml >=4.3.2, brace-expansion >=5.0.11, undici >=7.30.1, zod >=4.6.6 | Narrower | Override may conflict with parent constraints; could break shadcn internals; must verify | NOT VERIFIED |
| same | Defer | n/a | No regression | Known highs remain (tooling) | VERIFIED option |
| browserslist (next chain) | Update next | next already 16.4.5; need to confirm if newer next patches browserslist | aligned | next upgrade risk; may be unnecessary if already latest patch line | NOT VERIFIED |
| browserslist | Override browserslist | >=4.28.7 | small | may affect babel/next build; low-medium risk | PARTIALLY VERIFIED |
| browserslist | Defer | n/a | none | build-time DoS risk remains | VERIFIED option |

**No blanket override recommended.**

---

## 7. Proposed remediation batches (separate approval required)

### Batch E1 — shadcn toolchain (P2, dev-only)
- Target: resolve mcp-sdk/fast-uri/js-yaml/brace-expansion/undici/zod(3.25.76) via one shadcn parent update if safe.
- Precondition: confirm `shadcn@4.24.1` (or chosen) resolves vulnerable transitive versions in a disposable clone.
- Rollback: restore manifest/lockfile.

### Batch E2 — browserslist (P2/P1 build-chain)
- Investigate whether next patch or targeted override to `browserslist>=4.28.7` is safe.
- Verify build passes.

### Not in scope
- Mongoose (Phase 12D/12C: NO-GO in-place).
- Broad audit --fix.

---

## 8. Compatibility and regression risks

- **shadcn upgrade:** CLI/tooling behavior changes possible; dev-only but can affect UI workflow. (LIKELY)
- **Overrides:** can create duplicate/incompatible versions; must be tested in disposable clone. (LIKELY)
- **browserslist override:** may affect Next build output/targets. (PARTIALLY VERIFIED)
- **No runtime code changes planned.**

Regression gates for any future approved batch: `pnpm install` (frozen where appropriate), `pnpm run build`, root/backend `tsc --noEmit`, backend vitest, `pnpm audit --json` comparison.

---

## 9. Exact owner approvals required

- Any manifest/lockfile change.
- Any shadcn version bump.
- Any pnpm override addition/removal.
- Any next/browserslist-related dependency change.
- Any command that installs/updates packages.

## 10. Unresolved questions

- Does `shadcn@4.24.1` actually pull patched mcp-sdk/undici/fast-uri/js-yaml/brace-expansion/zod? (NOT VERIFIED)
- Is there a next patch that bumps browserslist without major Next changes? (NOT VERIFIED)
- Are any of these tooling packages reachable in CI/prod runtime beyond local dev? (NOT VERIFIED)
- Will pnpm overrides conflict with shadcn/mcp-sdk constraints? (NOT VERIFIED)

## 11. Final GO / NO-GO recommendation for a separate remediation phase

- **NO-GO** for immediate remediation/overrides in main repo now.
- **CONDITIONAL GO** for a separate approval-gated Phase 12E-REMEDIATION-TRIAL in a disposable clone first: Batch E1 (shadcn parent update) then evaluate; Batch E2 (browserslist) separately. Main repo apply only after clone proof + owner approval.

**STOP. No dependency changes, no Mongoose upgrade, no P2-A11, no commit or deployment.**