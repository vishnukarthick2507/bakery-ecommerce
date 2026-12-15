# PHASE 10 — Dependency Security Audit & Remediation Plan

## Bluebell Bakehouse / S.V. Sweets & Bakers

**Document:** `docs/security/PHASE-10-DEPENDENCY-REMEDIATION-PLAN.md`  
**Phase:** 10 (planning/audit only)  
**Status:** DRAFT / evidence-based planning artifact — **NO UPGRADES PERFORMED**  
**No production security acceptance claimed.**

---

## 1. Executive summary

- Report-only dependency audit was re-run on **2026-12-06T02:32:45.4684194-08:00** (local) using `pnpm audit --json` (exit code **1** = vulnerabilities found). No fix/update/install commands were used.
- Scope (pnpm audit metadata): **796 total dependencies** (560 dependencies, 162 devDependencies, 143 optionalDependencies).
- Advisories: **120 total** — **Critical 5, High 43, Moderate 62, Low 10, Info 0**.
- Highest production/runtime exposure: **`next@16.3.3` (DIRECT root dep, declared exact `16.3.3`)** has critical/high/moderate/low advisories (RCE/SSRF/DoS/cache poisoning/disclosure). **`mongoose@9.11.4` (DIRECT backend dep, declared `^9.1.5`)** has high+moderate query-sanitization bypass advisories. **Express runtime chain** (`body-parser@2.2.2`, `qs@6.15.2`, `proxy-addr@2.0.7`, `ip-address@10.2.0`, transitive) has DoS/spoofing/trust-boundary issues.
- Most remaining findings are transitive tooling/dev dependencies (shadcn/MCP/Hono/undici/fast-uri/brace-expansion/minimatch/js-yaml/cross-spawn/etc.) with lower direct production runtime exposure but non-zero supply-chain/CI/dev risk.
- **No package manifests or lockfiles were changed. No packages installed/upgraded/removed. No application source code changed.**

---

## 2. Repository baseline (independently rechecked)

| Item | Evidence |
|---|---|
| Repository path | `C:\Users\Admin\Documents\bakery-ecommerce` |
| Branch | `fix/public-product-api-security-pr5-ci-remediation` |
| HEAD | `b5d0008fccf04b852f178f8ebab405ba12b66edc` (short `b5d0008`) |
| Worktree | Dirty; `git status --short` = **64 entries** (modified/staged/untracked present; preserved). |
| Baseline comparison | Matches previously reported baseline (same branch/HEAD/64 dirty entries). No restore attempted. |
| Package manager | Local `pnpm -v` = **12.3.4**; root `package.json` declares `"packageManager": "pnpm@10.32.1"` (**version mismatch noted; not changed**). |
| Workspace | `pnpm-workspace.yaml` present (`packages: '.', 'backend'`; `allowBuilds: esbuild,mongodb-memory-server`). |
| Root manifest/lock | `package.json`, `pnpm-lock.yaml` present. |
| Backend manifest/lock | `backend/package.json` present; **no separate backend lockfile** (workspace uses root lockfile). |
| Overrides/resolutions/patched deps | None observed in root manifest (no `pnpm.overrides` / `resolutions` / `patchedDependencies` fields identified). |
| Existing user changes | Preserved; no reset/clean/checkout/stash/rebase/discard. |

---

## 3. Audit command and timestamp

| Field | Value |
|---|---|
| Command | `pnpm audit --json` (report-only; no `--fix`) |
| Working directory | `C:\Users\Admin\Documents\bakery-ecommerce` |
| Timestamp (local) | 2026-12-06T02:32:45.4684194-08:00 |
| Exit code | 1 (vulnerabilities reported) |
| Raw JSON captured (temp, not committed) | `%TEMP%\opencode\phase10-audit.json` |
| Supporting evidence commands | `git status --short`; `git branch --show-current`; `git rev-parse HEAD`; `pnpm -v`; `pnpm why -r <packages>`; Node JSON parse of audit metadata/advisories |

**Limitations / audit notes**
- Audit reflects lockfile-resolved graph at run time; it does **not** prove runtime exploitability.
- Some advisories overlap same package across version ranges/paths.
- "Direct/Transitive (sample path)" in the inventory uses the first finding path from audit JSON; a package may be direct in one path and transitive in another (notably `next` is a direct root dep but sample path shows `.@vercel/analytics>next`).
- No automatic fix/update was run. No manifest/lockfile changes were made.

---

## 4. Vulnerability totals

| Metric | Value |
|---|---:|
| Total dependencies (metadata) | 796 |
| Dependencies | 560 |
| Dev dependencies | 162 |
| Optional dependencies | 143 |
| Total advisories | 120 |
| Critical | 5 |
| High | 43 |
| Moderate | 62 |
| Low | 10 |
| Info | 0 |

---

## 5. Complete advisory inventory (all 120)

| Sev | Package | Advisory | Vulnerable | Patched | Direct/Transitive (sample path) | Title |
|---|---|---|---|---|---|---|
| CRITICAL | cross-spawn | 1250823 | >=7.0.0 <7.1.0 | >=7.1.0 | transitive `.>shadcn>execa>cross-spawn` | cross-spawn: Command injection on Windows when spawning batch files |
| CRITICAL | next | 1240609 | >=16.2.0 <16.3.6 | >=16.3.6 | transitive `.>@vercel/analytics>next` | Next.js: Remote Code Execution in next/og ImageResponse |
| CRITICAL | next | 1242816 | >=16.0.0 <=16.4.0 | >=16.4.1 | transitive `.>@vercel/analytics>next` | Next.js: Unauthenticated Remote Code Execution in Image Optimization API when SVG files are used |
| CRITICAL | next | 1242859 | >=16.0.0 <=16.4.0 | >=16.4.1 | transitive `.>@vercel/analytics>next` | Next.js: Unauthenticated Remote Code Execution in `use cache` functions returning typed arrays |
| CRITICAL | proxy-addr | 1241210 | >=1.1.0 <2.0.8 | >=2.0.8 | transitive `.>shadcn>@modelcontextprotocol/sdk>express-rate-limit>express>proxy-addr` | proxy-addr vulnerable to IP spoofing via IPv4-mapped IPv6 trust subnet |
| HIGH | @modelcontextprotocol/sdk | 1242628 | >=1.24.0 <1.32.0 | >=1.32.0 | transitive `.>shadcn>@modelcontextprotocol/sdk` | MCP TypeScript SDK: Experimental tasks were not tied to the session that created them |
| HIGH | @modelcontextprotocol/sdk | 1242649 | >=1.3.0 <1.32.0 | >=1.32.0 | transitive `.>shadcn>@modelcontextprotocol/sdk` | MCP TypeScript SDK: One HTTP request within the default size limit could exhaust server memory during validation |
| HIGH | @modelcontextprotocol/sdk | 1243488 | >=1.10.0 <1.30.1 | >=1.30.1 | transitive `.>shadcn>@modelcontextprotocol/sdk` | MCP TypeScript SDK: HTTP server transports and handlers did not limit request body size or JSON-RPC batch length |
| HIGH | @modelcontextprotocol/sdk | 1250728 | >=1.12.0 <1.31.0 | >=1.31.0 | transitive `.>shadcn>@modelcontextprotocol/sdk` | MCP TypeScript SDK: OAuth client could send credentials to an authorization server chosen by the MCP server |
| HIGH | body-parser | 1243074 | >=2.0.0 <2.4.0 | >=2.4.0 | transitive `.>shadcn>@modelcontextprotocol/sdk>express-rate-limit>express>body-parser` | body-parser vulnerable to Denial of Service via trailing bytes after a compressed request body |
| HIGH | brace-expansion | 1123898 | >=3.0.0 <5.0.7 | >=5.0.7 | transitive `.>shadcn>ts-morph>@ts-morph/common>minimatch>brace-expansion` | brace-expansion: DoS via exponential-time expansion of consecutive non-expanding {} groups |
| HIGH | brace-expansion | 1130591 | >=4.0.0 <5.0.8 | >=5.0.8 | transitive `.>shadcn>ts-morph>@ts-morph/common>minimatch>brace-expansion` | brace-expansion: DoS via unbounded expansion length causing an out-of-memory process crash |
| HIGH | brace-expansion | 1130734 | >=4.0.0 <5.0.9 | >=5.0.9 | transitive `.>shadcn>ts-morph>@ts-morph/common>minimatch>brace-expansion` | brace-expansion: DoS via unbounded intermediate arrays, bypassing the CVE-2026-14257 mitigation |
| HIGH | brace-expansion | 1240107 | >=4.0.0 <5.0.11 | >=5.0.11 | transitive `.>shadcn>ts-morph>@ts-morph/common>minimatch>brace-expansion` | brace-expansion: DoS via uncontrolled recursion on nested brace groups causing stack exhaustion |
| HIGH | brace-expansion | 1240111 | >=4.0.0 <5.0.10 | >=5.0.10 | transitive `.>shadcn>ts-morph>@ts-morph/common>minimatch>brace-expansion` | brace-expansion: DoS via uncontrolled recursion in parseCommaParts causing stack exhaustion |
| HIGH | browserslist | 1153171 | <=4.28.6 | >=4.28.7 | transitive `.>shadcn>@babel/preset-typescript>@babel/plugin-transform-typescript>@babel/plugin-syntax-typescript>@babel/core>@babel/helper-compilation-targets>browserslist` | Browserslist: Unbounded memory growth (no cache eviction) via distinct query results, leading to eventual OOM |
| HIGH | browserslist | 1153172 | <=4.28.6 | >=4.28.7 | transitive `.>shadcn>@babel/preset-typescript>@babel/plugin-transform-typescript>@babel/plugin-syntax-typescript>@babel/core>@babel/helper-compilation-targets>browserslist` | Browserslist: Uncaught crash / prototype write via untrusted browserslist-stats.json custom stats (normalizeStats) |
| HIGH | cross-spawn | 1251546 | >=7.0.4 <7.1.0 | >=7.1.0 | transitive `.>shadcn>execa>cross-spawn` | cross-spawn: Argument injection on Windows via backslashes before a double quote |
| HIGH | cross-spawn | 1251581 | >=7.0.0 <7.1.1 | >=7.1.1 | transitive `.>shadcn>execa>cross-spawn` | cross-spawn: Command injection on Windows when the command is not a plain program name or path |
| HIGH | fast-uri | 1124064 | >=3.0.0 <=3.1.3 | >=3.1.4 | transitive `.>shadcn>@modelcontextprotocol/sdk>ajv>fast-uri` | fast-uri vulnerable to host confusion via literal backslash authority delimiter |
| HIGH | fast-uri | 1130720 | >=3.0.0 <3.1.5 | >=3.1.5 | transitive `.>shadcn>@modelcontextprotocol/sdk>ajv>fast-uri` | fast-uri vulnerable to host confusion via backslash authority introducer |
| HIGH | fast-uri | 1158524 | >=3.0.0 <3.1.6 | >=3.1.6 | transitive `.>shadcn>@modelcontextprotocol/sdk>ajv>fast-uri` | fast-uri vulnerable to server-side request forgery via malformed IPv6 normalization |
| HIGH | fast-uri | 1158527 | >=3.1.2 <3.1.6 | >=3.1.6 | transitive `.>shadcn>@modelcontextprotocol/sdk>ajv>fast-uri` | fast-uri vulnerable to server-side request forgery via repeated hostname percent-decoding |
| HIGH | fast-uri | 1158530 | >=3.0.0 <3.1.6 | >=3.1.6 | transitive `.>shadcn>@modelcontextprotocol/sdk>ajv>fast-uri` | fast-uri vulnerable to host confusion via percent-encoded scheme normalization |
| HIGH | fast-uri | 1204921 | >=3.0.0 <3.1.3 | >=3.1.3 | transitive `.>shadcn>@modelcontextprotocol/sdk>ajv>fast-uri` | fast-uri vulnerable to host confusion via failed IDN canonicalization |
| HIGH | fast-uri | 1239943 | >=3.0.0 <3.1.7 | >=3.1.7 | transitive `.>shadcn>@modelcontextprotocol/sdk>ajv>fast-uri` | fast-uri vulnerable to authority injection via an unvalidated port in serialize |
| HIGH | ip-address | 1130722 | <=10.3.0 | >=10.3.1 | transitive `.>shadcn>socks>ip-address` | ip-address: Address4 decodes leading-zero octets as decimal while resolvers decode them as octal, allowing SSRF and trust-boundary bypass |
| HIGH | js-yaml | 1123911 | >=4.0.0 <4.3.0 | >=4.3.0 | transitive `.>shadcn>cosmiconfig>js-yaml` | js-yaml: YAML merge-key chains can force quadratic CPU consumption |
| HIGH | js-yaml | 1138115 | >=4.0.0 <4.3.1 | >=4.3.1 | transitive `.>shadcn>cosmiconfig>js-yaml` | JS-YAML: Quadratic CPU consumption in !!omap resolution (3.x and 4.x) — CVE-2026-59870 fix not backported |
| HIGH | js-yaml | 1193727 | >=4.0.0 <4.3.2 | >=4.3.2 | transitive `.>shadcn>cosmiconfig>js-yaml` | js-yaml: maxTotalMergeKeys does not limit CPU use for empty merge sources |
| HIGH | mongoose | 1251555 | >=9.0.0 <9.12.2 | >=9.12.2 | transitive `backend>mongoose` | Mongoose: sanitizeProjection can be bypassed to include fields deselected with `select: false` |
| HIGH | nanoid | 1138811 | <3.3.16 | >=3.3.16 | transitive `.>postcss>nanoid` | nanoid: non-secure generators can loop indefinitely with negative size |
| HIGH | nanoid | 1139427 | <3.3.18 | >=3.3.18 | transitive `.>postcss>nanoid` | nanoid: custom generators can loop indefinitely when size is zero |
| HIGH | nanoid | 1153189 | <3.3.12 | >=3.3.12 | transitive `.>postcss>nanoid` | nanoid: Integer Overflow or Wraparound |
| HIGH | next | 1241496 | >=16.0.0 <16.3.8 | >=16.3.8 | transitive `.>@vercel/analytics>next` | Next.js has Server-Side Request Forgery in Image Optimization |
| HIGH | next | 1242818 | >=16.0.0 <=16.4.0 | >=16.4.1 | transitive `.>@vercel/analytics>next` | Next.js: Denial of Service in App Router using Server Actions |
| HIGH | postcss | 1124252 | <=8.5.11 | >=8.5.12 | transitive `.>postcss` | PostCSS: Arbitrary file read and information disclosure via attacker-controlled sourceMappingURL in CSS comments |
| HIGH | postcss | 1139510 | <=8.5.17 | >=8.5.18 | transitive `.>postcss` | PostCSS: Path Traversal in Previous Source Map Auto-Loading (sourceMappingURL) leads to Arbitrary .map File Disclosure |
| HIGH | sharp | 1193725 | <0.35.4 | >=0.35.4 | transitive `.>@vercel/analytics>next>sharp` | sharp: Vulnerabilities in libheif: GHSA-g89c-p67h-r497 and GHSA-2jg2-4ch7-h545 |
| HIGH | sharp | 1241331 | <0.35.5 | >=0.35.5 | transitive `.>@vercel/analytics>next>sharp` | sharp : Vulnerability in librsvg dependency CVE-2026-96889 |
| HIGH | source-map-js | 1241209 | >=1.0.0 <1.2.2 | >=1.2.2 | transitive `.>shadcn>postcss>source-map-js` | source-map-js allows event-loop denial of service through indexed source-map section offsets |
| HIGH | undici | 1240041 | >=7.0.0 <7.29.1 | >=7.29.1 | transitive `.>shadcn>undici` | undici vulnerable to Denial of Service via unrequested WebSocket subprotocol |
| HIGH | undici | 1240050 | >=7.24.1 <7.29.1 | >=7.29.1 | transitive `.>shadcn>undici` | undici vulnerable to TLS certificate validation bypass via dropped connect options in BalancedPool |
| HIGH | undici | 1243113 | >=7.18.0 <7.30.1 | >=7.30.1 | transitive `.>shadcn>undici` | undici vulnerable to Denial of Service via unhandled error on excessive content-encodings |
| HIGH | undici | 1243473 | >=7.0.0 <7.30.1 | >=7.30.1 | transitive `.>shadcn>undici` | undici vulnerable to cache poisoning and cross-user disclosure via cross-origin redirects |
| HIGH | undici | 1243475 | >=7.0.0 <7.30.1 | >=7.30.1 | transitive `.>shadcn>undici` | undici vulnerable to TLS certificate validation bypass via dropped tls options in Agent |
| HIGH | undici | 1243478 | >=7.0.0 <7.30.1 | >=7.30.1 | transitive `.>shadcn>undici` | undici vulnerable to Denial of Service via TLS 1.2 certificate-changing renegotiation |
| HIGH | zod | 1243066 | <4.6.6 | >=4.6.6 | transitive `.>shadcn>zod-to-json-schema>zod` | Zod can exhaust memory while validating oversized constrained collections |
| MODERATE | @hono/node-server | 1139322 | <1.19.15 | >=1.19.15 | transitive `.>shadcn>@modelcontextprotocol/sdk>@hono/node-server` | Node.js Adapter for Hono: Path traversal in `serve-static` on Windows via encoded backslash (`%5C`) |
| MODERATE | @hono/node-server | 1243661 | >=1.19.10 <2.1.3 | >=2.1.3 | transitive `.>shadcn>@modelcontextprotocol/sdk>@hono/node-server` | @hono/node-server: `serveStatic` decodes the request path a second time, leading to bypass of middleware on static paths |
| MODERATE | @hono/node-server | 1246357 | <1.19.18 | >=1.19.18 | transitive `.>shadcn>@modelcontextprotocol/sdk>@hono/node-server` | @hono/node-server: Backslash in the request path is parsed as a path separator, bypassing path-based access control at a reverse proxy |
| MODERATE | @modelcontextprotocol/sdk | 1242667 | >=1.6.0 <1.32.0 | >=1.32.0 | transitive `.>shadcn>@modelcontextprotocol/sdk` | MCP TypeScript SDK: Server bearer authentication accepted tokens issued for another service |
| MODERATE | @modelcontextprotocol/sdk | 1244498 | <1.32.0 | >=1.32.0 | transitive `.>shadcn>@modelcontextprotocol/sdk` | MCP TypeScript client SDK: HTTP client transports and OAuth requests followed cross-origin redirects and re-sent custom headers and request bodies |
| MODERATE | baseline-browser-mapping | 1193686 | >=2.0.0 <2.11.0 | >=2.11.0 | transitive `.>shadcn>@babel/preset-typescript>@babel/plugin-transform-typescript>@babel/plugin-syntax-typescript>@babel/core>@babel/helper-compilation-targets>browserslist>baseline-browser-mapping` | baseline-browser-mapping process termination on invalid input causes denial of service |
| MODERATE | brace-expansion | 1240103 | >=4.0.0 <5.0.12 | >=5.0.12 | transitive `.>shadcn>ts-morph>@ts-morph/common>minimatch>brace-expansion` | brace-expansion: Quadratic-time expansion of the `{a},b}` rewrite causes CPU denial of service |
| MODERATE | fast-uri | 1240091 | >=3.0.0 <3.1.8 | >=3.1.8 | transitive `.>shadcn>@modelcontextprotocol/sdk>ajv>fast-uri` | fast-uri vulnerable to inconsistent host case normalization via percent-encoded octets |
| MODERATE | fast-uri | 1243098 | >=3.0.0 <3.1.9 | >=3.1.9 | transitive `.>shadcn>@modelcontextprotocol/sdk>ajv>fast-uri` | fast-uri vulnerable to URI scheme spoofing via percent-encoded scheme decoding |
| MODERATE | glob | 1251594 | <=14.0.5 | >=14.0.6 | transitive `backend>exceljs>unzipper>fstream>rimraf>glob` | Glob: Absolute `ignore` pattern silently bypassed when `root`/`cwd` path contains braces |
| MODERATE | hono | 1124005 | >=4.3.3 <4.12.27 | >=4.12.27 | transitive `.>shadcn>@modelcontextprotocol/sdk>@hono/node-server>hono` | Hono: API Gateway v1 adapter can drop a distinct repeated request header value during de-duplication |
| MODERATE | hono | 1124009 | >=4.11.8 <4.12.27 | >=4.12.27 | transitive `.>shadcn>@modelcontextprotocol/sdk>@hono/node-server>hono` | hono/jsx does not isolate context per request, leading to cross-request data disclosure |
| MODERATE | hono | 1124010 | >=4.0.0 <4.12.27 | >=4.12.27 | transitive `.>shadcn>@modelcontextprotocol/sdk>@hono/node-server>hono` | Hono: Server-Side XSS via JSX Escaping Bypass in cx() Utility |
| MODERATE | hono | 1130733 | <4.12.34 | >=4.12.34 | transitive `.>shadcn>@modelcontextprotocol/sdk>@hono/node-server>hono` | Hono: ReDoS in CORS middleware via Access-Control-Request-Headers |
| MODERATE | hono | 1138771 | >=3.8.0 <4.12.34 | >=4.12.34 | transitive `.>shadcn>@modelcontextprotocol/sdk>@hono/node-server>hono` | Hono: `memo()` retains SSR output across requests, leading to cross-user data disclosure |
| MODERATE | hono | 1138773 | >=4.12.0 <4.12.34 | >=4.12.34 | transitive `.>shadcn>@modelcontextprotocol/sdk>@hono/node-server>hono` | Hono: Algorithmic Complexity DoS in Language Middleware |
| MODERATE | hono | 1193729 | <4.13.5 | >=4.13.5 | transitive `.>shadcn>@modelcontextprotocol/sdk>@hono/node-server>hono` | Hono: Incomplete fix for CVE-2026-39408: `toSSG()` still writes files outside the output directory |
| MODERATE | hono | 1193730 | <4.13.5 | >=4.13.5 | transitive `.>shadcn>@modelcontextprotocol/sdk>@hono/node-server>hono` | Hono: Unbounded dot-notation nesting in `parseBody()` can cause memory exhaustion |
| MODERATE | hono | 1193731 | <4.13.5 | >=4.13.5 | transitive `.>shadcn>@modelcontextprotocol/sdk>@hono/node-server>hono` | Hono: Query parser reads parameters after the URL fragment, causing cache-key and proxy interpretation differentials |
| MODERATE | hono | 1240640 | <4.13.7 | >=4.13.7 | transitive `.>shadcn>@modelcontextprotocol/sdk>@hono/node-server>hono` | hono/jsx renders plain strings unescaped in boundary components, leading to XSS |
| MODERATE | hono | 1242595 | >=4.12.4 <4.13.11 | >=4.13.11 | transitive `.>shadcn>@modelcontextprotocol/sdk>@hono/node-server>hono` | Hono: `serveStatic` decodes the request path a second time, leading to bypass of middleware on static paths |
| MODERATE | hono | 1246368 | <4.13.16 | >=4.13.16 | transitive `.>shadcn>@modelcontextprotocol/sdk>@hono/node-server>hono` | Hono: `mount()` and `app.mount()` can forward a path that bypasses middleware scoped inside the mount prefix |
| MODERATE | hono | 1246369 | >=4.1.4 <=4.13.15 | >=4.13.16 | transitive `.>shadcn>@modelcontextprotocol/sdk>@hono/node-server>hono` | Hono: RegExpRouter skips wildcard middleware for some route sets and for paths with an encoded line terminator |
| MODERATE | hono | 1246373 | <4.13.16 | >=4.13.16 | transitive `.>shadcn>@modelcontextprotocol/sdk>@hono/node-server>hono` | Hono: `csrf()` does not check requests sent by hyperlink auditing (`text/ping`) |
| MODERATE | hono | 1246374 | >=4.5.1 <=4.13.15 | >=4.13.16 | transitive `.>shadcn>@modelcontextprotocol/sdk>@hono/node-server>hono` | Hono: `validator('form')` skips validation for `multipart/form-data` requests with extra parameters |
| MODERATE | ip-address | 1130723 | >=10.1.1 <=10.2.1 | >=10.2.2 | transitive `.>shadcn>socks>ip-address` | ip-address: a CIDR suffix on the parsed address suppresses special-use classification and can bypass SSRF and trust-boundary checks |
| MODERATE | ip-address | 1130724 | >=10.1.1 <=10.2.0 | >=10.2.1 | transitive `.>shadcn>socks>ip-address` | ip-address: misclassification of IPv4-mapped/NAT64 IPv6 addresses can bypass SSRF and trust-boundary checks |
| MODERATE | ip-address | 1239948 | <=10.5.0 | >=10.5.1 | transitive `.>shadcn>socks>ip-address` | ip-address: Address6.isLinkLocal() recognizes fe80::/64 rather than fe80::/10, allowing SSRF and trust-boundary bypass to on-link hosts |
| MODERATE | ip-address | 1239949 | >=10.2.0 <=10.5.0 | >=10.5.1 | transitive `.>shadcn>socks>ip-address` | ip-address: no classifier recognizes the NAT64 local-use range 64:ff9b:1::/48, allowing SSRF and trust-boundary bypass |
| MODERATE | ip-address | 1240097 | <=10.7.0 | >=10.7.1 | transitive `.>shadcn>socks>ip-address` | ip-address: isInSubnet() and isHostInSubnet() compare addresses of different families as if they shared an address space, allowing an allowlist check to admit an address outside its range |
| MODERATE | ip-address | 1240098 | <=10.7.0 | >=10.7.1 | transitive `.>shadcn>socks>ip-address` | ip-address: Address6 builds a parse diagnostic proportional to the input with no length bound, allowing a single long string to stall or crash the process |
| MODERATE | ip-address | 1242883 | <=10.7.3 | >=10.7.4 | transitive `.>shadcn>socks>ip-address` | ip-address: Address6 matches a zone identifier in quadratic time ahead of its length limit, allowing a single long string to stall the process |
| MODERATE | minimatch | 1244623 | >=7.0.0 <11.0.1 | >=11.0.1 | transitive `.>shadcn>ts-morph>@ts-morph/common>minimatch` | minimatch has potential denial of service via globparts amplification |
| MODERATE | minimatch | 1251034 | >=7.4.0 <=11.0.7 | >=11.0.8 | transitive `.>shadcn>ts-morph>@ts-morph/common>minimatch` | minimatch: minimatch.escape() output matches more or less than the literal input |
| MODERATE | mongoose | 1251551 | >=9.0.0 <9.12.2 | >=9.12.2 | transitive `backend>mongoose` | Mongoose: `sanitizeFilter` bypass via MongoDB internal top-level query operators such as `$_internalSchemaXor` |
| MODERATE | next | 1241489 | >=16.3.0 <16.3.8 | >=16.3.8 | transitive `.>@vercel/analytics>next` | Next.js: Pending `use cache` fill can leak Draft Mode content into regular responses and persisted pages |
| MODERATE | next | 1241490 | >=16.0.0 <16.3.8 | >=16.3.8 | transitive `.>@vercel/analytics>next` | Next.js has cache poisoning of SSG and ISR pages in self-hosted applications |
| MODERATE | next | 1241493 | >=16.0.0 <16.3.8 | >=16.3.8 | transitive `.>@vercel/analytics>next` | Next.js has information disclosure in App Router metadata image routes via dynamicParams bypass |
| MODERATE | next | 1241495 | >=16.0.0 <16.3.8 | >=16.3.8 | transitive `.>@vercel/analytics>next` | Next.js has cache poisoning in SSG/ISR rendering that leads to cross-user content substitution and persistent denial of service |
| MODERATE | next | 1242825 | >=16.3.0 <16.3.8 | >=16.3.8 | transitive `.>@vercel/analytics>next` | next.js cache leak across root param values in nested 'use cache' functions |
| MODERATE | next | 1247486 | >=16.3.0 <=16.4.4 | >=16.4.5 | transitive `.>@vercel/analytics>next` | Next.js: Information disclosure across root params when a 'use cache' function is called through unstable_cache() |
| MODERATE | next | 1247712 | >=16.2.0 <=16.4.4 | >=16.4.5 | transitive `.>@vercel/analytics>next` | Next.js: Cache leak across root param values in nested 'use cache' functions via delayed inner stream metadata |
| MODERATE | next | 1248078 | >=16.0.0 <=16.4.4 | >=16.4.5 | transitive `.>@vercel/analytics>next` | Next.js: SVG rejection bypass in the image optimization |
| MODERATE | next | 1248080 | >=16.0.0 <=16.4.4 | >=16.4.5 | transitive `.>@vercel/analytics>next` | Next.js: HttpOnly cookie exposure through internal response header on Next.js Edge runtime routes |
| MODERATE | next | 1248083 | >=16.0.0 <=16.4.4 | >=16.4.5 | transitive `.>@vercel/analytics>next` | Next.js: Cross-client response injection and disclosure in self-hosted Next.js applications forwarding fetched responses |
| MODERATE | next | 1248084 | >=16.0.0 <=16.4.4 | >=16.4.5 | transitive `.>@vercel/analytics>next` | Next.js: Cross-user cache disclosure and poisoning in Next.js use cache with binary arguments |
| MODERATE | postcss | 1117015 | <8.5.10 | >=8.5.10 | transitive `.>postcss` | PostCSS has XSS via Unescaped </style> in its CSS Stringify Output |
| MODERATE | postcss | 1130709 | <=8.5.22 | >=8.5.23 | transitive `.>@tailwindcss/postcss>postcss` | PostCSS: incomplete fix of GHSA-6g55-p6wh-862q — attacker-controlled sourceMappingURL reads arbitrary .map files when `from` is unset |
| MODERATE | postcss-selector-parser | 1243380 | >=7.0.0 <7.1.6 | >=7.1.6 | transitive `.>shadcn>postcss-selector-parser` | PostCSS: Quadratic complexity in flat selector parsing allows CPU exhaustion |
| MODERATE | qs | 1158506 | >=6.14.2 <=6.15.3 | >=6.15.4 | transitive `.>shadcn>@modelcontextprotocol/sdk>express-rate-limit>express>body-parser>qs` | qs array-limit bypass via bracket-key comma parsing |
| MODERATE | qs | 1158507 | >=2.2.5 <6.16.0 | >=6.16.0 | transitive `.>shadcn>@modelcontextprotocol/sdk>express-rate-limit>express>body-parser>qs` | qs: Denial of Service via Attacker Controlled isBuffer |
| MODERATE | qs | 1243687 | >=6.7.0 <=6.16.0 | >=6.16.1 | transitive `.>shadcn>@modelcontextprotocol/sdk>express-rate-limit>express>body-parser>qs` | qs : qs.stringify with arrayFormat 'comma' throws an uncaught TypeError on array elements carrying a non-callable own toString (DoS) |
| MODERATE | undici | 1239933 | >=7.28.0 <7.29.1 | >=7.29.1 | transitive `.>shadcn>undici` | undici vulnerable to Denial of Service via unhandled error in WebSocket permessage-deflate decompression |
| MODERATE | undici | 1240036 | >=7.11.0 <7.29.1 | >=7.29.1 | transitive `.>shadcn>undici` | undici vulnerable to Denial of Service via orphaned RetryHandler response body |
| MODERATE | undici | 1240044 | >=7.15.0 <7.29.1 | >=7.29.1 | transitive `.>shadcn>undici` | undici vulnerable to Denial of Service via unbounded decompression of compressed responses |
| MODERATE | undici | 1240046 | >=7.0.0 <7.29.1 | >=7.29.1 | transitive `.>shadcn>undici` | undici vulnerable to cross-user cookie disclosure via Set-Cookie caching in shared caches |
| MODERATE | undici | 1240055 | >=7.0.0 <7.29.1 | >=7.29.1 | transitive `.>shadcn>undici` | undici vulnerable to Denial of Service via WebSocketStream unclean close |
| MODERATE | undici | 1243078 | >=7.0.0 <7.30.1 | >=7.30.1 | transitive `.>shadcn>undici` | undici vulnerable to Denial of Service via unbounded memory in the EventSource parser |
| MODERATE | undici | 1243081 | >=7.15.0 <7.30.1 | >=7.30.1 | transitive `.>shadcn>undici` | undici vulnerable to Subresource Integrity bypass via non-lowercase algorithm tokens |
| MODERATE | undici | 1243481 | >=7.0.0 <7.30.1 | >=7.30.1 | transitive `.>shadcn>undici` | undici WebSocket client vulnerable to Denial of Service via unbounded automatic PONG buffering |
| MODERATE | undici | 1243484 | >=7.15.0 <7.30.1 | >=7.30.1 | transitive `.>shadcn>undici` | undici vulnerable to Denial of Service via unhandled exception in the decompress interceptor |
| MODERATE | uuid | 1119441 | <11.1.1 | >=11.1.1 | transitive `backend>exceljs>uuid` | uuid: Missing buffer bounds check in v3/v5/v6 when buf is provided |
| LOW | body-parser | 1123976 | >=2.0.0 <2.3.0 | >=2.3.0 | transitive `.>shadcn>@modelcontextprotocol/sdk>express-rate-limit>express>body-parser` | body-parser vulnerable to denial of service when invalid limit value silently disables size enforcement |
| LOW | fast-uri | 1243101 | >=3.0.0 <3.1.9 | >=3.1.9 | transitive `.>shadcn>@modelcontextprotocol/sdk>ajv>fast-uri` | fast-uri vulnerable to improper path equivalence in relative reference normalization |
| LOW | fast-uri | 1243107 | >=3.0.0 <3.1.9 | >=3.1.9 | transitive `.>shadcn>@modelcontextprotocol/sdk>ajv>fast-uri` | fast-uri vulnerable to scheme injection via an unescaped first-segment colon in suffix references |
| LOW | hono | 1138772 | >=4.7.0 <4.12.34 | >=4.12.34 | transitive `.>shadcn>@modelcontextprotocol/sdk>@hono/node-server>hono` | Hono: Proxy Helper does not remove response headers listed in the `Connection` header |
| LOW | hono | 1250776 | >=3.12.0 <=4.13.15 | >=4.13.16 | transitive `.>shadcn>@modelcontextprotocol/sdk>@hono/node-server>hono` | Hono: `css` helper does not escape a closing tag split between the template and an interpolated value, allowing HTML injection |
| LOW | next | 1241492 | >=16.0.0 <16.3.8 | >=16.3.8 | transitive `.>@vercel/analytics>next` | Next.js has information disclosure in development server's Model Context Protocol endpoint |
| LOW | postcss-selector-parser | 1153169 | >=7.1.0 <7.1.3 | >=7.1.3 | transitive `.>shadcn>postcss-selector-parser` | postcss-selector-parser allows denial of service through uncontrolled AST recursion |
| LOW | undici | 1240038 | >=7.0.0 <7.29.1 | >=7.29.1 | transitive `.>shadcn>undici` | undici vulnerable to downstream response splitting via retry interceptor |
| LOW | undici | 1240048 | >=7.1.0 <7.29.1 | >=7.29.1 | transitive `.>shadcn>undici` | undici vulnerable to response truncation via oversized chunked responses in the dump interceptor |
| LOW | undici | 1240052 | >=7.0.0 <7.29.1 | >=7.29.1 | transitive `.>shadcn>undici` | undici vulnerable to caching and replay of unsafe HTTP method responses |

---

## 6. Direct/transitive dependency map & production/dev classification (priority packages)

Evidence source: `pnpm why -r ...` (workspace) + manifests.

| Package | Installed/resolved (observed) | Declared range | Direct/Transitive | Prod/Dev | Dependency path(s) (evidence) |
|---|---|---|---|---|---|
| next | 16.3.3 | root `next: 16.3.3` (exact) | DIRECT | Production (root) | `my-project@0.1.0 > next@16.3.3` |
| mongoose | 9.11.4 | backend `mongoose: ^9.1.5` | DIRECT | Production (backend) | `backend@1.0.0 > mongoose@9.11.4` |
| body-parser | 2.2.2 | (transitive) | Transitive | Production runtime | `express>body-parser@2.2.2` (backend + shadcn MCP chain) |
| qs | 6.15.2 | (transitive) | Transitive | Prod runtime + dev test (supertest) | `express/body-parser>qs`; `supertest>superagent>qs` |
| proxy-addr | 2.0.7 | (transitive) | Transitive | Production runtime | `express > proxy-addr@2.0.7` |
| ip-address | 10.2.0 | (transitive) | Transitive | Prod runtime + dev (mongodb-memory-server) | `express-rate-limit>ip-address`; `socks>ip-address` |
| postcss | 8.5.6, 8.5.19, 8.5.23, 8.5.31 | root dev `postcss: ^8.5` | DIRECT + transitive | Dev/build (and Next/shadcn/vitest chains) | root dev; `@tailwindcss/postcss`; `next`; `shadcn`; `vitest/vite` |
| exceljs | 4.4.0 | backend `exceljs: ^4.4.0` | DIRECT | Production (backend) | `backend@1.0.0 > exceljs@4.4.0` |
| glob | 7.2.3 | (transitive) | Transitive | Production (exceljs chain) | `exceljs>archiver/unzipper/rimraf>glob@7.2.3` |
| uuid | 8.3.2 | (transitive) | Transitive | Production (exceljs chain) | `exceljs>uuid@8.3.2` |
| @modelcontextprotocol/sdk | 1.29.0 | (transitive) | Transitive | Dev/tooling (shadcn) | `shadcn@4.19.0 > @modelcontextprotocol/sdk@1.29.0` |
| hono | 4.12.25 | (transitive) | Transitive | Dev/tooling (MCP) | `@modelcontextprotocol/sdk>@hono/node-server>hono@4.12.25` |
| undici | 7.29.0 | (transitive) | Transitive | Dev/tooling (shadcn) | `shadcn>undici@7.29.0` |
| fast-uri | 3.1.2 | (transitive) | Transitive | Dev/tooling (MCP/ajv) | `ajv>fast-uri@3.1.2` |
| zod | 3.25.76, 4.6.7 | backend `zod: ^4.3.6`; root transitive via shadcn | DIRECT (backend 4.x) + transitive (3.x) | Prod backend + tooling | `backend>zod@4.6.7`; `shadcn/@modelcontextprotocol/sdk>zod@3.25.76` |
| brace-expansion | 1.1.21, 2.1.7, 5.0.6 | (transitive) | Transitive | Prod (exceljs/glob chain) + tooling | glob/minimatch; `@ts-morph/common>minimatch>brace-expansion@5.0.6` |
| minimatch | 3.1.5, 5.1.9, 10.2.5 | (transitive) | Transitive | Prod (exceljs/glob) + tooling | glob/readdir-glob/@ts-morph/common chains |
| cross-spawn | 7.0.6 | (transitive) | Transitive | Dev/tooling (shadcn/execa) | `shadcn>execa/@dotenvx/dotenvx/@modelcontextprotocol/sdk>cross-spawn` |
| nanoid | 3.3.11, 3.3.16, 3.3.20 | (transitive) | Transitive | Dev/build + Next/shadcn chain | postcss chains (root/next/tailwind/shadcn/vite) |
| js-yaml | 4.2.0 | (transitive) | Transitive | Dev/tooling (shadcn cosmiconfig) | `shadcn>cosmiconfig>js-yaml@4.2.0` |
| browserslist | 4.28.1 | (transitive) | Transitive | Build/tooling (Next/babel/shadcn) | `next/styled-jsx/babel`, `shadcn` |
| sharp | 0.35.3 | (transitive/Next optional dep) | Transitive | Production image optimization (Next) | `next@16.3.3 > sharp@0.35.3` |
| source-map-js | 1.2.1, 1.2.2 | (transitive) | Transitive | Dev/build | postcss chains (tailwind/next/shadcn 1.2.1; vite 1.2.2) |
| postcss-selector-parser | 7.1.1 | (transitive) | Transitive | Dev/tooling (shadcn) | `shadcn>postcss-selector-parser@7.1.1` |
| baseline-browser-mapping | 2.9.19 | (transitive) | Transitive | Build/tooling | `browserslist/next>baseline-browser-mapping` |

---

## 7. Production/development classification summary

- **Production runtime (high priority):** `next`, `mongoose`, Express chain (`body-parser`/`qs`/`proxy-addr`/`ip-address`), `exceljs`+`glob`+`uuid`, `sharp` (Next image path).
- **Build/test/dev tooling (lower runtime priority, still remediate):** `postcss`/`nanoid`/`source-map-js`/vite chain, shadcn/MCP chain (`@modelcontextprotocol/sdk`, `hono`, `@hono/node-server`, `undici`, `fast-uri`, `zod@3.25.76`, `cross-spawn`, `js-yaml`, `postcss-selector-parser`, `brace-expansion`/`minimatch` via ts-morph), `browserslist`/`baseline-browser-mapping`.
- **Mixed:** `zod` (backend direct `4.6.7` is above vulnerable `<4.6.6` range; shadcn transitive `3.25.76` is in vulnerable range). `ip-address` appears in runtime and dev test chains.

---

## 8. Prioritized P0–P3 remediation matrix

| Priority | Package(s) | Why necessary | Upgrade first / parent | Override? | Breaking-change risk | Required tests | Rollback |
|---|---|---|---|---|---|---|---|
| P0 | next (DIRECT) | Critical RCE/SSRF/DoS + cache/disclosure advisories on 16.3.3; production-facing framework | Upgrade root `next` first (align any `@next/*` packages). Direct dep. | No override; direct upgrade | Medium/High: Next 16/React 19 App Router, image optimization, `use cache`, middleware/proxy, headers/cookies behavior | root tsc, build, Playwright safe-CI, auth/cookie/API routes, image routes, payment/webhook routes, smoke preview | revert manifest+lockfile in dedicated PR; redeploy previous build |
| P0 | mongoose (DIRECT backend) | High/moderate query sanitization bypasses in backend runtime | Upgrade backend `mongoose` directly to >=9.12.2 (compatible 9.x) | No | Medium: query/schema/transaction/index behavior; driver compat | backend tsc, full backend vitest, auth/OTP, orders/checkout/payments/webhooks, custom cake, admin, DB connection/index readiness | revert manifest+lockfile; rerun backend suite |
| P1 | body-parser, qs, proxy-addr (express chain) | DoS/IP spoofing in request/proxy parsing; backend runtime exposure | Refresh/upgrade `express`/`body-parser`/rate-limit chain to resolve patched transitive versions | Avoid overrides unless blocked; prefer parent bump | Medium: body/query parsing strictness, trust proxy/IP handling | backend vitest, rate-limit tests, auth/checkout/order/custom-cake payload tests, proxy/rate-limit integration | revert lockfile; validate parsing behavior |
| P1 | ip-address (express-rate-limit + socks/mongodb chains) | SSRF/trust-boundary bypass/DoS affecting IP classification | Upgrade `express-rate-limit` and mongodb/mongoose toolchain as needed; verify resolved `ip-address` | Avoid | Medium: client IP/rate-limit decisions | rate-limit tests, backend suite, startup/DB connectivity smoke | revert |
| P1 | postcss (DIRECT+transitive) + nanoid/source-map-js | High/moderate file read/path traversal/XSS/DoS in build chain; direct dep | Upgrade root `postcss` to patched (>=8.5.23 covers listed ranges) and refresh lockfile for transitive chains (`@tailwindcss/postcss`, next, vite) | No | Medium: CSS build/source-map output changes | root tsc/build, Playwright smoke, frontend tests, vitest | revert |
| P1 | sharp (Next image chain) | High native dependency CVEs (libheif/librsvg) | Upgrade via Next-compatible sharp (or Next upgrade that pulls fixed >=0.35.5) | No | Medium: image optimization behavior/platform binaries | build, image optimization smoke, Next image routes | revert |
| P2 | exceljs + glob + uuid + minimatch/brace-expansion (exceljs path) | Runtime/backend export/import dependency chain; old transitive graph | Evaluate `exceljs` upgrade first; may require major/version jump off vulnerable glob/uuid/fstream/rimraf chain | Targeted override only if no safe parent upgrade and risk accepted (owner approval) | High: exceljs API/streaming/export behavior | admin/report export flows, backend tests, manual export smoke in staging | revert |
| P2 | shadcn/MCP toolchain (`@modelcontextprotocol/sdk`, hono, @hono/node-server, undici, fast-uri, zod@3.25.76, cross-spawn, js-yaml, postcss-selector-parser) | Many advisories but mostly dev/tooling surface (shadcn CLI/MCP) | Upgrade `shadcn` (direct) to version pulling patched deps | Avoid overrides | Medium: shadcn CLI behavior; low app runtime impact | `pnpm why`, type/build, shadcn CLI smoke if used | revert |
| P2 | browserslist/baseline-browser-mapping | Build/tooling DoS/memory issues | Refresh via Next/toolchain update | No | Low/Medium | build, CSS/JS output smoke | revert |
| P2 | brace-expansion/minimatch (ts-morph/shadcn path) | ReDoS/DoS in tooling | Upgrade parent `shadcn`/`ts-morph` chain | Avoid | Low | typecheck/build | revert |
| P3 | dev-only residual lows/moderates after parent upgrades | Hygiene/defense-in-depth | Batch after P0-P2 | Only with approval/expiry | Low | CI/build/tests | revert |

---

## 9. Recommended upgrade order (planning only)

1. **Pre-req (approval gate):** obtain owner approval for lockfile/manifest changes; use dedicated remediation branch/worktree; confirm standard pnpm toolchain (manifest says `pnpm@10.32.1`, local observed `12.3.4`).
2. **next (direct, P0):** bump to patched 16.4.x+ (minimum satisfying listed advisories: >=16.4.5; confirm latest stable compatible 16.x). Re-run audit.
3. **mongoose (direct, P0):** bump to >=9.12.2 (latest compatible 9.x). Re-run backend suite.
4. **Express runtime chain (P1):** refresh/upgrade backend `express`, `express-rate-limit`, and root MCP-related express where resolved; verify body-parser/qs/proxy-addr/ip-address patched.
5. **postcss/sharp/build chain (P1):** bump root postcss to >=8.5.23 (or latest safe) and refresh lockfile; confirm sharp >=0.35.5 via Next.
6. **exceljs chain (P2):** evaluate exceljs upgrade; test exports carefully; only consider override if no upstream fix and risk accepted.
7. **shadcn/tooling chain (P2):** upgrade shadcn to pull patched MCP/hono/undici/fast-uri/zod/js-yaml/cross-spawn.
8. **Residual audit cleanup (P3):** re-run audit and address remaining transitive advisories case-by-case.

---

## 10. Compatibility risks

- **Next 16.3.3 -> patched 16.4.x:** possible behavior changes in image optimization, `use cache`/App Router caching, middleware/proxy semantics, metadata/image routes, HttpOnly header handling. Validate App Router, auth cookies, API routes, admin/public pages.
- **Mongoose 9.11.4 -> >=9.12.2:** patch-level expected but verify query sanitization behavior, schema hooks, transactions/index assumptions, `select:false` semantics (advisory-related), and MongoDB driver compatibility.
- **Express 5 chain:** qs/body-parser/proxy-addr updates may alter parsing strictness, IP normalization, and trust-proxy behavior; rate limiting depends on correct client IP.
- **PostCSS/Vite/Tailwind:** can change CSS output/source maps/build behavior.
- **exceljs/glob/uuid legacy chain:** moving off vulnerable transitive deps may require exceljs major upgrade; export formatting/streaming regressions possible.
- **shadcn/MCP/Hono/undici:** tooling-only but can break developer workflows.

---

## 11. Regression test matrix (for future remediation)

| Area | Required checks | Existing known evidence (this session/planning context) | New verification needed before upgrade merge |
|---|---|---|---|
| Root TypeScript | `npx tsc --noEmit` (root) | PASS exit 0 (2026-12-06) | rerun after each upgrade |
| Backend TypeScript | `cd backend && npx tsc --noEmit` | PASS exit 0 | rerun |
| Frontend production build | `pnpm run build` | PASS exit 0 | rerun |
| Backend full Vitest | `cd backend && npx vitest run` | 842 passed/3 skipped/1 failed suite due stale artifact; sec043 rerun 3/3 PASS; targeted suites PASS | fresh full run after upgrades |
| Frontend tests | project-defined frontend tests (if any) | not evidenced this phase | run if present |
| Playwright safe-CI | configured safe-CI Playwright suite | not run this phase | run |
| Public product API sanitization | `productController`/`publicProductRoute.sanitization` tests | PASS (19 tests) | rerun |
| Customer auth/OTP | otp/auth.otp/customerAuth/securityRemediation tests | PASS (108 tests) | rerun |
| Admin authorization | adminAuth/adminToken/adminModel/authz/adminWhatsApp | PASS (43 tests) | rerun |
| Upload security | upload/customerUpload/uploadRateLimit | PASS (11 tests) | rerun |
| Orders/checkout | orderValidation/orderCheckoutWhatsappConsent/orderRateLimit/proposalExpiry/fulfillment | PASS (99 tests) | rerun |
| Razorpay payments/webhook | payment/paymentRateLimit/payment.logging/razorpayWebhookIndexReadiness/sec043 | PASS (64 tests incl sec043) | rerun + sandbox evidence when approved |
| Razorpay unique eventId index readiness | readiness tests + real DB index evidence | local tests PASS; real DB/index evidence BLOCKED | read-only staging DB evidence (owner-approved) |
| WhatsApp fail-closed | whatsapp* fail-closed/webhook/template tests | PASS (15 tests) | rerun |
| Notification outbox | notificationOutbox* tests | PASS (56 tests focused); full-suite coverage otherwise | rerun |
| Custom cake | customCake* tests | PASS (51 tests) | rerun |
| Rate limiting | upload/order/payment/custom-cake/admin rate limit tests | PASS in targeted/full suite evidence | rerun under real proxy config |
| Security headers/cookie behavior | security headers/cookie/session tests | covered by existing suites; no new run this phase | rerun |

---

## 12. Rollback plan

- Use a dedicated remediation branch/PR per upgrade group (P0 next, P0 mongoose, etc.).
- Keep lockfile/manifest diff minimal and reviewable.
- If regression found: revert the specific upgrade commit/PR (git revert) or restore previous manifest+lockfile pair; rerun typecheck/build/targeted tests.
- Do not use broad overrides as rollback substitute.
- For Next.js upgrades: keep previous Vercel/Render-compatible build config; smoke preview before promote.
- For mongoose upgrades: validate read paths first in staging (owner-approved), then write/payment flows; no migration/index creation without approval.

---

## 13. Unresolved questions / external approvals

- Owner approval required for any dependency/lockfile change (including direct next/mongoose/postcss bumps).
- Confirm acceptable Next target version (>=16.4.5 minimum by advisories; choose latest stable compatible).
- Confirm mongoose target (>=9.12.2) compatible with MongoDB Atlas/Render runtime.
- Staging/read-only DB access needed for Razorpay webhook index evidence (still blocked).
- Need decision on exceljs chain: upgrade vs replace vs accept risk with mitigations.
- Need decision on shadcn/tooling upgrades (dev-only risk vs effort).
- pnpm version mismatch (manifest `pnpm@10.32.1` vs local `pnpm@12.3.4`) — confirm standard toolchain before lockfile regen.

---

## 14. Explicit statement

**No dependency upgrades were performed. No packages were installed, removed, or updated. No package.json, pnpm-lock.yaml, or any lockfile/manifest/override was modified. No application source code was modified. This phase produced planning/audit documentation only.**
