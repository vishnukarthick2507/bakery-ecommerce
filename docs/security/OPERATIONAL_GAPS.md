# Operational Gaps

**Project:** Bluebell Bakehouse  
**Branch/HEAD:** `fix/public-product-api-security-pr5-ci-remediation` / `b5d0008fccf04b852f178f8ebab405ba12b66edc`  
**Date:** 2026-12-04  
**Basis:** Local repo inspection only. No staging/production/DB/provider access.

## Gap register

| ID | Severity | Status | Gap | Evidence | Impact | Recommended action | Verification required |
|---|---|---|---|---|---|---|---|
| GAP-001 | Critical | Blocked | Staging MongoDB isolation not positively identified | `docs/project-management/BLB-MASTER-118/BLB-MASTER-118-FINAL-DECISION.md` (DB isolation UNKNOWN); repo has no staging DB var name; no owner attestation | Risk of inspecting/mutating wrong DB; unsafe UAT | Obtain owner metadata-only confirmation of dedicated staging DB/cluster distinct from production; record attestation | Owner attestation + approved staging-only target identifier |
| GAP-002 | Critical | Blocked | No explicit approval for read-only staging DB inspection | Conversation/task record; no approval artifact in repo | Cannot proceed with runbook Phase 2 safely | Get explicit “Approved for read-only staging DB inspection” + staging-only target identifier | Owner approval record |
| GAP-003 | Critical | Not Verified | Razorpay webhook unique `eventId` index not verified in real DB | Runbook exists but marked NOT EXECUTED; `server.ts`/readiness guard fail-closed | Webhooks will return 503 until verified; duplicate risk if index missing/misconfigured outside guarded path | Run runbook Phase 2 read-only inspection on approved staging DB; then approved `createIndex` | DB index metadata + duplicate-check evidence |
| GAP-004 | High | Not Verified | No staging Razorpay sandbox webhook/replay/invalid-signature evidence | No staging execution record | Real provider behavior unproven despite local tests | After index verified, execute approved sandbox webhook test plan | Captured webhook responses/logs/ledger outcomes (no secrets) |
| GAP-005 | High | Partial | Render/Vercel env isolation not verified | `render.yaml` single service; `vercel.json` alias-based; BLB-118 UNKNOWNs | Staging may hit production services/DB or leak side effects | Owner confirms Render/Vercel env targets per environment (metadata only) | Owner metadata checklist completed |
| GAP-006 | High | Not Verified | Backup/restore procedure for DB/index migration not evidenced | No backup/restore runbook found for this change | Harder recovery if unexpected data/index issue occurs | Define backup/restore/rollback point before index migration | Backup confirmation before migration |
| GAP-007 | High | Not Verified | Monitoring/alerting for degraded `/health` and webhook 503s not evidenced | `/health` exists (`server.ts`) but no alert config/docs evidenced | Index/readiness failures may go unnoticed | Configure uptime/alert on health degradation and webhook 5xx/503 | Alert config evidence/screenshot metadata |
| GAP-008 | High | Not Verified | OTP/reset security properties not fully audited | Auth/OTP code exists but not deeply reviewed in this pass | Account takeover/bruteforce/enumeration risk if weak | Focused code audit + tests for OTP entropy/TTL/attempt limits/hash/storage/reset invalidation | Code review + test evidence |
| GAP-009 | High | Not Verified | Upload/Cloudinary authz and file constraints not fully audited | Upload routes/services exist | Malicious upload/storage abuse/content-type risk | Audit auth, MIME/size limits, ownership, signed URLs, deletion controls | Code review + tests |
| GAP-010 | High | Not Verified | WhatsApp webhook/auth/idempotency/consent controls not fully audited | Routes mounted; services exist | Spoofed/replayed webhook or consent/template violations | Audit signature verification, replay protection, consent/template gating | Code review + tests |
| GAP-011 | Medium | Partial | CORS/CSRF/cookie/runtime header posture partially verified | `server.ts`, `middleware/csrf.ts` evidence; cookie issuance/CSP runtime not fully verified | CSRF/session misconfiguration in deployment | Review cookie flags/CSP/HSTS/trust proxy in deployed env | Runtime header/cookie evidence |
| GAP-012 | Medium | Not Verified | Endpoint-wide rate-limit coverage not audited | Payment limiters evidenced; others unknown | Abuse/bruteforce on unprotected endpoints | Audit auth/OTP/search/order tracking/admin/public endpoints | Code review/tests |
| GAP-013 | Medium | Partial | Rollback procedure not environment-specific | DEPLOYMENT_WORKFLOW.md exists | Slow/unsafe rollback during incident | Document per-environment rollback (Render/Vercel/DB/index) | Runbook/checklist updated and owner-approved |
| GAP-014 | Medium | Partial | Secret-scanning/commit hygiene not evidenced in this audit | No scan run | Accidental secret exposure risk | Run approved secret scan in CI/local (no secret output) | Scan report metadata |
| GAP-015 | High | Blocked | Production release approval and handover evidence missing | No sign-off artifact | Premature release risk | Collect owner approvals, staging evidence, sign-off | Signed approval records |

## Priority next actions (safe)
1. Obtain owner metadata confirmations + explicit read-only staging DB inspection approval (GAP-001/002/005).
2. Run approved staging runbook Phase 2 read-only inspection (GAP-003).
3. After approval, create/verify unique index in staging and execute sandbox webhook verification plan (GAP-003/004).
4. Complete focused audits for OTP/uploads/WhatsApp/OAuth/rate limits (GAP-008/009/010/012).
5. Prepare env-specific rollback/monitoring/release sign-off package (GAP-006/007/013/015).