# FINAL PROJECT SECURITY REPORT — Bluebell Bakehouse

**Date:** 2026-12-11  
**Scope:** local code/config review + existing reports + targeted verification. No live pen test against production, no secret extraction.

## Confirmed controls (code/evidence)

- **AuthN/AuthZ:** separate admin/customer middleware and route guards (`requireAdmin`, `requireCustomer`, `requireAdminOrCustomer`); ownership checks in customer order/custom-cake flows.
- **Admin prefetch fail-closed:** `proxy.ts` redirects to `/admin/login` when backend verification unavailable (including prefetch). Proxy tests 5/5 PASS.
- **Public product data minimization:** `PUBLIC_PRODUCT_FIELDS` excludes `stock,cost,reorderLevel,leadTimeDays` for public list/slug/id. Regression tests PASS (19/19).
- **Payment:** server-side Razorpay verification/webhook handling exists; payment logging redaction test PASS (1/1). No real-payment execution in this session.
- **Validation/rate limiting:** Zod validation, rate-limit middleware, helmet/CORS config present.
- **Upload safety:** Cloudinary upload path validation tests exist/pass in product controller suite.

## Open security risks / blockers

| ID | Severity | Status | Finding | Required action |
|---|---|---|---|---|
| SEC-001 | P0 | OPEN | Live deployed backend may still expose internal product fields (PR #4 evidence) despite source fix. | Verify deployed Render service/SHA; redeploy authorized build; recheck 3 public endpoints. |
| SEC-002 | P0 | OPEN | Production MongoDB credential rotation reported updated but not verified deployed. | Controlled Render deploy/restart + health verification; rotate only owner-side. |
| SEC-003 | P0 | OPEN | Staging/prod DB isolation not live-proven. | Provide evidence of separate DB/creds. |
| SEC-004 | P1 | OPEN | Vercel `JWT_SECRET` env var absent in name-only listing; proxy local fast-check depends on it (backend verify still fail-closed). | Owner decides/adds correct env mapping. |
| SEC-005 | P1 | OPEN | `NEXT_PUBLIC_SITE_URL` missing in Preview env (name-only). | Set Preview env if required. |
| SEC-006 | P1 | OPEN | Multiple overlapping open PRs increase merge/regression risk. | Consolidate/review merge plan. |
| SEC-007 | P2 | UNVERIFIED | Webhook/provider idempotency and signature handling not revalidated against live sandbox/staging. | Staging sandbox verification. |
| SEC-008 | P2 | UNVERIFIED | Dependency vulnerabilities not fully remediated in audited branch; local uncommitted dependency bumps exist. | Review/commit safe upgrades; rerun tests and audits. | Dirty (preserved): `backend/package.json` bumps mongoose 9.10.3→9.13.4, zod 4.6.5→4.6.7, mongodb-memory-server 11.3.0→12.0.0 (major/risky), adds direct pins `body-parser@2.4.0` and `follow-redirects@1.16.3`. `backend/package-lock.json` (npm) modified but project uses pnpm — inconsistent. `pnpm-lock.yaml` has 97-line diff synced to dirty backend/package.json (cause: pnpm lock sync during earlier command; not intentionally regenerated/discarded). `backend/audit-staging.json`: body-parser HIGH (GHSA-27r3-jxmh-p828, fixable) + exceljs/archiver/glob moderate chain (fix requires breaking exceljs downgrade to 1.7.0 — avoid). No dep install/lockfile regeneration performed. | No. |
| SEC-009 | P2 | UNVERIFIED | WhatsApp/SMTP/OAuth secrets/config not verified. | Staging-only verification with approved creds. |

## Not performed
- Live DAST/pentest, production log review, Render/Vercel secret-value inspection, DB access review on live clusters.

## Release security recommendation
**NO-GO** until SEC-001..004 have deployment/environment evidence and provider/staging verification is complete.