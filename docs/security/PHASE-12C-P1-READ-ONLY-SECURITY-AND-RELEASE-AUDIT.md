# PHASE 12C P1 — READ-ONLY SECURITY & RELEASE-BLOCKER AUDIT

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers  
**Date:** 2026-12-06  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Mode:** Strictly read-only inspection + new report only  
**Scope:** Security/dependency/QA/release-blocker evidence reconciliation (no fixes, no deployments)

---

## 1. Executive summary

- **Baseline (verified now):** branch `fix/public-product-api-security-pr5-ci-remediation`, HEAD `b5d0008fccf04b852f178f8ebab405ba12b66edc`, worktree **72** dirty/untracked entries (matches expected 72). No restore attempted.
- **Phase 12B (verified):** dependency audit reduced from 120 (5C/43H/62M/10L) to **76** (0C/29H/39M/8L), exit code 1, 44 fewer (~36.7%). Applied: next 16.3.3->16.4.5, proxy-addr 2.0.7->2.0.8, body-parser 2.4.0, qs 6.17.1, ip-address 10.7.7, cross-spawn 7.1.2, postcss patched resolution. Mongoose reverted to `^9.1.5`/9.11.4 (mock incompatibility); glob/uuid unresolved.
- **Phase 12C P0 (verified, targeted):** custom-cake Playwright WS isolation/hydration blocker **CLOSED (targeted only)** — 4/4 runs PASS, exit 0, no unexpected external requests. Not a full Playwright suite claim.
- **Application security (code-inspected):** core controls present (JWT httpOnly cookies, admin/customer auth, CSRF origin checks for cookie-auth state changes, trusted CORS allowlist, rate limiting, Zod validation, public product field projection + admin-gated `includeInactive`, Razorpay raw-body signature verification + idempotent webhook ledger + index-readiness fail-closed + production-safe test helper guard, Cloudinary signed upload signatures with auth/rate limits/UAT block). No new exploitable vulnerability was proven by this read-only pass; several items remain **PARTIALLY VERIFIED / NOT VERIFIED** (staging runtime, provider sandbox, proxy/rate-limit effectiveness in deployed topology, constant-time behavior proof, full E2E).
- **Release posture:** **NOT READY / NO-GO for production.** Main remaining blockers are external/approval/staging/provider/UAT/ops evidence plus unresolved dependency compatibility (mongoose/glob/uuid) and remaining non-target-scope advisories.

---

## 2. Repository baseline

| Item | Value |
|---|---|
| `git branch --show-current` | `fix/public-product-api-security-pr5-ci-remediation` |
| `git rev-parse HEAD` | `b5d0008fccf04b852f178f8ebab405ba12b66edc` |
| `git status --short` entry count | 72 |
| `git diff --stat --shortstat` | 39 files changed, 3919 insertions(+), 761 deletions(-) (dirty tracked work) |
| Historical baseline (expected) | same branch/HEAD, 72 entries |
| Delta | None (matches) |

All pre-existing dirty/untracked files preserved. No restore/cleanup attempted.

---

## 3. Evidence reviewed and missing evidence

### Reviewed
- `docs/PROJECT-MASTER-FINALIZATION-TRACKER.md` (present)
- `docs/security/PHASE-10-DEPENDENCY-REMEDIATION-PLAN.md` (present)
- `docs/security/PHASE-11A-P0-REMEDIATION-REPORT.md` (present)
- `docs/security/PHASE-12A-P0-EVIDENCE-RECONCILIATION.md` (present)
- `docs/security/PHASE-12B-DEPENDENCY-REMEDIATION-REPORT.md` (present)
- `package.json`, `backend/package.json`, `pnpm-lock.yaml` (metadata/versions)
- `.github/workflows/ci.yml` (exists per Phase 12A evidence; not re-opened in full)
- Code evidence: `backend/src/server.ts`, `middleware/auth.ts`, `middleware/csrf.ts`, `middleware/rateLimit.ts` (partial), `controllers/productController.ts`, `controllers/paymentController.ts`, `controllers/uploadController.ts`, `routes/paymentRoutes.ts`, `routes/productRoutes.ts`, `routes/uploadRoutes.ts`, `routes/customerUploadRoutes.ts`, `services/cloudinary.ts`, `config/razorpayWebhookIndexReadiness.ts`, `lib/origin.ts`, `tests/e2e/fixtures.ts`, `tests/e2e/custom-cake-form-navigation.spec.ts`.

### Missing / not verified
- No Phase 12C P1/P0 dedicated report file found (Phase 12C P0 evidence is in tracker/chat context only).
- No fresh `pnpm audit --json` run in this phase (read-only; avoided package-manager side effects beyond necessity). Dependency counts use Phase 12B verified evidence.
- No staging deployment/runtime evidence.
- No Razorpay sandbox/webhook replay/invalid-signature/index runtime evidence on real DB.
- No Brevo/Cloudinary/Google/WhatsApp sandbox verification evidence.
- No full Playwright safe-CI suite evidence (only targeted custom-cake spec 4/4).
- No production monitoring/backup/restore/rollback evidence.
- No client written sign-off / immutable release candidate.

---

## 4. Application security findings

| ID | Area | Evidence (files/lines) | Severity | Status | Notes / next action |
|---|---|---|---|---|---|
| APP-SEC-001 | Admin/customer auth tokens | `backend/src/middleware/auth.ts` L27-140: admin prefers httpOnly `admin-token` cookie then Bearer; verifies JWT, checks admin exists, enforces tokenVersion. Customer prefers Bearer then `customer-token` cookie; requires accountType CUSTOMER, active user, tokenVersion match. | P1 control | PARTIALLY VERIFIED | Local code/tests exist historically; runtime cookie flags/expiry/rotation need staging evidence. |
| APP-SEC-002 | CSRF for cookie-auth state changes | `backend/src/middleware/csrf.ts` L24-107: safe methods exempt; `/api/payments/webhook` exempt (signature-auth); only cookie-auth requests require Origin; missing/invalid/untrusted Origin -> 403. Uses normalized trusted origins. | P1 control | PARTIALLY VERIFIED | Correct pattern; depends on trusted origin config in deployed env. Verify staging CORS_ORIGIN values (names only). |
| APP-SEC-003 | CORS/origin allowlist | `backend/src/server.ts` L72-104, `backend/src/lib/origin.ts` L24-43: CORS allows no-origin requests and only trusted normalized origins; default localhost:3000 when unset. `trust proxy` set to 1. | P2 | PARTIALLY VERIFIED | Needs staging/proxy topology confirmation; no-origin allowance is acceptable for server-to-server/curl but should be understood. |
| APP-SEC-004 | Public product sanitization | `backend/src/controllers/productController.ts` L89-156, 222, 271; `routes/productRoutes.ts` L21-47: `PUBLIC_PRODUCT_FIELDS` excludes sensitive fields; public list/detail/select uses projection when not `includeInactive=true`; `includeInactive=true` requires admin auth. Admin create/update/delete routes require `authenticateAdmin`. | P0 control | PARTIALLY VERIFIED (local) | Local code/tests PASS previously. Runtime staging evidence still required before release. |
| APP-SEC-005 | Razorpay webhook signature/index/idempotency | `backend/src/controllers/paymentController.ts` L30-33, 1036-1145+: raw-body HMAC verification; fail-closed when webhook index not ready (`RAZORPAY_WEBHOOK_INDEX_NOT_READY` 503); event-id ledger claim with processing/lease/retry/duplicate handling; UAT safe mode blocks live webhook processing. `config/razorpayWebhookIndexReadiness.ts` verifies unique `{eventId:1}` index read-only; test helper blocked in production. | P0 control | PARTIALLY VERIFIED (local) | Local tests PASS. Missing: real Mongo unique-index evidence on staging/prod target, sandbox invalid-signature/replay/live webhook behavior. |
| APP-SEC-006 | Payment verification | `paymentController.ts` L724-840: Zod validation, signature verify, order lookup by Razorpay order id(s), ownership check for customer-bound orders, duplicate paid no-op for same payment, mismatch/invalid signature 400. | P0 control | PARTIALLY VERIFIED | Local tests pass; sandbox end-to-end required. |
| APP-SEC-007 | Upload auth/rate-limit/fail-closed | `routes/uploadRoutes.ts` L10-16 admin auth + rate limit; `routes/customerUploadRoutes.ts` L10-16 customer auth + rate limit; `controllers/uploadController.ts` requires auth, blocks in UAT safe mode, checks Cloudinary configured, returns signed params only for fixed folders (`sv-bakery/products`, `sv-bakery/custom-cakes`). `services/cloudinary.ts` validates folder/publicId/resource type helpers. | P1 control | PARTIALLY VERIFIED | Direct upload size/type constraints depend partly on Cloudinary/client-side settings; sandbox verification needed. No arbitrary folder from client observed. |
| APP-SEC-008 | Rate limiting coverage | `server.ts` uses rate limit middleware imports; `middleware/rateLimit.ts` present (not fully reviewed). Upload routes apply specific limiters. | P2 | NOT VERIFIED | Confirm sensitive auth/payment/upload/admin endpoints all have appropriate limits and deployed proxy behavior. |
| APP-SEC-009 | Secrets/logging | Logger used in server; CSRF logs untrusted origin (origin string) warning; webhook/payment errors logged with sanitized names/messages in inspected paths. No secret values printed by this audit. | P2 | NOT VERIFIED | Needs broader log review and deployed log sink check; avoid logging PII/tokens. |
| APP-SEC-010 | Dependency/runtime exposure | See section 5. Next/proxy-addr/body-parser/qs/ip-address/cross-spawn remediated in Phase 12B. Mongoose/glob/uuid remain. | P1 | PARTIALLY VERIFIED | No exploit PoC; no zero-vuln claim. |

No new confirmed exploitable vulnerability was proven. Absence of proof is not proof of absence.

---

## 5. Dependency exposure classification

Source: Phase 12A/12B evidence (no new audit run). Current manifests show `next@16.4.5` (root), `mongoose@^9.1.5` (backend, reverted baseline), `express@^5.2.1`, `exceljs@^4.4.0`.

| Package / area | Direct/Transitive | Runtime class | Evidence | Classification | Notes |
|---|---|---|---|---|---|
| next (was critical) | Direct root | Production frontend runtime | upgraded to 16.4.5 | REMEDIATED | re-audit after future changes |
| proxy-addr | Transitive (express) | Production backend runtime | 2.0.8 applied | REMEDIATED | verify proxy trust in staging |
| body-parser | Transitive (express) | Production backend runtime | 2.4.0 applied | REMEDIATED |  |
| qs | Transitive | Production/runtime parsing | 6.17.1 applied | REMEDIATED |  |
| ip-address | Transitive (socks/mongodb) | Runtime/toolchain mixed | 10.7.7 applied | REMEDIATED |  |
| cross-spawn | Transitive tooling | Dev/tooling | 7.1.2 applied | REMEDIATED |  |
| postcss | direct/transitive tooling | Build/dev | patched resolved | REMEDIATED |  |
| mongoose 9.11.4 | Direct backend | Production runtime | advisories 1251555/1251551 remain; upgrade reverted due mock incompatibility | **POTENTIAL PRODUCTION RUNTIME EXPOSURE** | Do not upgrade in this phase; compat investigation needs approval |
| glob 7.2.3 | Transitive via exceljs | Production runtime chain (exceljs feature) | advisory 1251594 moderate | **POTENTIAL PRODUCTION RUNTIME EXPOSURE** | major jump; no force |
| uuid 8.3.2 | Transitive via exceljs | Production runtime chain (exceljs feature) | advisory 1119441 moderate | **POTENTIAL PRODUCTION RUNTIME EXPOSURE** | major jump; no force |
| undici/hono/fast-uri/js-yaml/minimatch/brace-expansion/sharp/etc. | mostly transitive tooling | Dev/build/test/tooling (mostly) | Phase 12B: 72 other advisories remain (0 critical) | **DEVELOPMENT/BUILD/TEST TOOLING EXPOSURE** (mostly) | classify individually before remediation; no blanket "safe" claim |

**No zero vulnerabilities claim.**

---

## 6. Phase 12C P0 closure record

`CLOSED — targeted custom-cake E2E hydration/WebSocket isolation scope only`

Evidence (verified by prior execution, recorded in tracker):
- Command: `pnpm exec playwright test tests/e2e/custom-cake-form-navigation.spec.ts --config=playwright.ci.config.ts`
- 4/4 runs PASS, 1 passed per run, exit 0 each, 0 failures, 0 flaky.
- No unexpected external requests.
- WS allowlist only: `ws://127.0.0.1:3000`, `ws://localhost:3000`; allowlisted WS proxied through Playwright `connectToServer()` with bidirectional forwarding and close propagation.
- Non-allowlisted WS blocked and recorded (1008). HTTP isolation preserved.
- Assertions passed: empty-form validation/feedback, forward/back navigation, data preservation, duplicate submit prevention, one POST, success screen `CC-TEST-0001`.

**Not closed:** full Playwright suite, all e2e flows, staging/UAT, production.

---

## 7. QA and release readiness matrix

| Area | Evidence | Status |
|---|---|---|
| Backend Vitest | 64 files / 846 tests PASS (Phase 12B, exit 0) | PASS (local) |
| Root TypeScript | PASS (Phase 12B) | PASS (local) |
| Backend TypeScript | PASS (Phase 12B) | PASS (local) |
| Frontend build | PASS (Phase 12B) | PASS (local) |
| Targeted Playwright custom-cake | 4/4 PASS (Phase 12C P0) | PASS (targeted local) |
| Full Playwright safe-CI | not recorded as passing after P0 fix | NOT VERIFIED |
| CI workflow | exists (Phase 12A) | PARTIAL (no current green release-candidate evidence) |
| Env validation | code has JWT/UAT/email safety checks | PARTIAL |
| Staging DB isolation | no proof | NO-GO / NOT VERIFIED |
| Razorpay index runtime | readiness guard exists locally; real DB index not verified | NOT VERIFIED |
| Webhook sandbox replay/invalid signature | not evidenced | NOT VERIFIED |
| Provider sandbox (Brevo/Cloudinary/Google/WhatsApp) | not evidenced | NOT VERIFIED |
| Staging smoke/UAT | not evidenced | NOT VERIFIED |
| Client sign-off | none | NOT VERIFIED |
| Immutable release candidate | none | NOT VERIFIED |
| Monitoring/backup/restore/rollback | none | NOT VERIFIED |

---

## 8. Prioritized blocker register

| ID | Sev | Description | Evidence | Impact | Dependencies | Category | Safe next action | Verification | Closure criteria |
|---|---|---|---|---|---|---|---|---|---|
| BLK-001 | P0 | Staging/prod DB + env isolation unproven | Tracker/Phase 12A/12B | Real-data/prod corruption risk during UAT | owner access | STAGING_REQUIRED | Obtain metadata-only env/DB mapping evidence | screenshots/redacted config mapping | Separate staging DB/URLs/secrets proven |
| BLK-002 | P0 | Razorpay webhook unique `eventId` index runtime not verified on real DB | readiness code + no runtime proof | replay/idempotency safety not guaranteed in real env | BLK-001 | STAGING_REQUIRED / APPROVAL_REQUIRED | Read-only index inspection on approved isolated DB | index listing evidence | unique `{eventId:1}` verified on target |
| BLK-003 | P0 | Razorpay sandbox create/verify/webhook/replay/invalid-signature not evidenced | code/tests only | payment correctness unknown | BLK-001,002 | PROVIDER_REQUIRED | sandbox runbook execution with approvals | recorded sandbox outcomes | all scenarios pass |
| BLK-004 | P1 | Mongoose advisories remain (1251555/1251551) and upgrade previously reverted | Phase 12B | potential runtime query sanitization exposure | local compat work + approval | LOCAL_SAFE (investigation) / APPROVAL_REQUIRED (change) | make 3 mongoose-mock tests compatible, then trial upgrade in isolated branch/workflow | targeted+full backend suite+audit | patched version installed, tests pass, audit clears |
| BLK-005 | P1 | glob/uuid advisories remain via exceljs | Phase 12B | potential runtime/toolchain exposure via exceljs chain | owner decision | APPROVAL_REQUIRED | evaluate exceljs upgrade/replacement/override risk with tests | backend suite + export path tests + audit | advisories cleared or accepted with evidence |
| BLK-006 | P1 | Full Playwright safe-CI suite not re-verified after P0 fix | 12B had localhost fixture issue before fix | E2E regressions unknown | local | LOCAL_SAFE | run full Playwright safe-CI config/suite | command/count/exit | suite passes or failures triaged |
| BLK-007 | P1 | Provider sandbox verification missing (Brevo/Cloudinary/Google/WhatsApp) | no evidence | integration failures / unsafe side effects | owner/provider | PROVIDER_REQUIRED | staged sandbox verification | per-provider evidence | verified or explicitly deferred/fail-closed |
| BLK-008 | P1 | UAT approvals/sign-off missing (AP-01..AP-10 etc.) | tracker | no authorized acceptance | client/owner | CLIENT_REQUIRED | collect written approvals/policy | signed decisions | approvals recorded |
| BLK-009 | P1 | Monitoring/backup/restore/rollback evidence missing | tracker | operational readiness unknown | owner/ops | STAGING_REQUIRED | prepare runbooks and drill evidence | logs/restore/rollback proof | evidence captured |
| BLK-010 | P2 | Remaining 72 non-target-scope advisories (tooling mostly) | Phase 12B | supply-chain hygiene/dev risk | approval | APPROVAL_REQUIRED | batch by owner/toolchain after runtime blockers | audit delta | reduced/accepted |
| BLK-011 | P2 | Rate-limit/proxy/CORS runtime behavior not proven in deployed topology | code review only | auth/abuse control uncertainty | staging | STAGING_REQUIRED | verify headers/trust proxy/rate limits | staging checks | behavior confirmed |
| BLK-012 | P2 | Log/PII/secret sink review not fully evidenced | partial code inspection | leakage risk | local+staging | LOCAL_SAFE / STAGING_REQUIRED | targeted log audit | code/log review record | no sensitive leakage |

---

## 9. Ordered execution roadmap

### Track A — Local safe remediation (no external access)
1. **A1: Full Playwright safe-CI recheck** (P1) — run existing safe-CI suite/config; record counts/exit. Exit: pass or documented failures.
2. **A2: Mongoose mock-compat investigation** (P1) — update only tests if approved later? (investigation now; code change requires approval). Identify minimal mock pattern compatible with mongoose 9.12.2. Exit: documented patch plan.
3. **A3: Log/rate-limit/CORS code audit completion** (P2) — focused read-only review. Exit: findings recorded.

### Track B — Dependency compatibility (approval required before changes)
1. **B1: Mongoose controlled upgrade trial** after A2 plan + explicit approval. Tests: 3 affected files, then full backend suite, build/typecheck, audit.
2. **B2: exceljs/glob/uuid decision** — replace/upgrade/accept with evidence. No forced major overrides.
3. **B3: Toolchain advisory batches** (shadcn/MCP/hono/undici/fast-uri etc.) after runtime blockers.

### Track C — Staging readiness (isolated env required)
1. **C1: Env/DB isolation proof** (P0).
2. **C2: Read-only webhook index inspection** on approved isolated DB.
3. **C3: Staging deploy candidate + smoke**.

### Track D — Provider sandbox verification
1. **D1: Razorpay sandbox** (create/verify/webhook replay/invalid signature/idempotency).
2. **D2: Brevo/Cloudinary/Google OAuth** sandbox checks.
3. **D3: WhatsApp** only after legal/Meta/client approval; otherwise keep fail-closed.

### Track E — UAT and client approval
1. **E1: UAT approvals/policy (AP-01..AP-10).**
2. **E2: Isolated UAT execution** with synthetic data.
3. **E3: Written sign-off.**

### Track F — Release and operations
1. **F1: Immutable release candidate.**
2. **F2: Monitoring/logging/alerts.**
3. **F3: Backup/restore/rollback drill.**
4. **F4: Final go/no-go.**

Ordering rule: A1/A2 can start locally now (A2 code changes need approval). C1 blocks C2/C3/D1/E2. E3/F4 last.

---

## 10. Gate assessment

| Gate | Status | Evidence |
|---|---|---|
| GATE 1: Local application correctness | **PARTIAL** | Build/tsc/backend 64/846 PASS; targeted Playwright 4/4 PASS; full Playwright suite not re-verified |
| GATE 2: Security and dependency readiness | **NO-GO** | 0 critical but 76 advisories remain (mongoose/glob/uuid unresolved); runtime staging/provider proofs missing |
| GATE 3: Staging and launch/UAT readiness | **NO-GO** | No staging isolation/UAT/provider sandbox evidence |
| GATE 4: Client acceptance and release candidate readiness | **NO-GO** | No sign-off, no immutable RC |
| GATE 5: Production readiness | **NO-GO** | No production evidence/ops drills/sign-off |

---

## 11. Approval and safety boundaries

- No code/dep/manifest/lockfile changes without explicit approval.
- No Mongoose upgrade without mock-compat plan + approval.
- No DB index creation/migration without approval (read-only inspection first).
- No staging/prod/provider/live payment/email/WhatsApp/OAuth actions without approval.
- No claim of "zero vulnerabilities", "constant-time proven", "exactly-once proven in production", or "production ready".

---

## 12. Final recommendations

1. Run full Playwright safe-CI suite locally (safe, no external side effects) and record evidence.
2. Prepare mongoose mock-compat patch plan (local investigation) before any upgrade attempt.
3. Obtain staging/env isolation evidence (owner).
4. Perform read-only Razorpay index verification on approved isolated DB.
5. Execute provider sandbox/UAT only after approvals and isolation proof.
6. Keep GATE 3/5 NO-GO until evidence exists.

**This audit is read-only. No fixes implemented.**
