# FINAL PROJECT ROADMAP — Bluebell Bakehouse

**Date:** 2026-12-11  
**Based on:** `docs/FINAL-PROJECT-AUDIT.md` (evidence-based)  
**Rule:** no destructive git ops, no merge/deploy/prod mutation without explicit owner approval.

## Priority legend
- **P0** security/data-loss/payment/production blocker
- **P1** core functionality/release correctness
- **P2** integrations/reliability
- **P3** UX/docs polish

## Master task tracker

| ID | Priority | Status | Task | Evidence / notes | Owner action needed |
|---|---|---|---|---|---|
| P0-001 | P0 | VERIFIED IN SOURCE / LIVE UNVERIFIED | Public product API must not expose `stock,cost,reorderLevel,leadTimeDays` on list/slug/id | Source uses `PUBLIC_PRODUCT_FIELDS`; productController tests 19/19 PASS. PR #4 reported live Render origin still exposed `stock`. | Identify deployed Render service/SHA; after authorized deploy, verify live 3 endpoints. |
| P0-002 | P0 | BLOCKED | Rotate/confirm prod MongoDB credential deployment | User stated prod Render `MONGODB_URI` updated; no deploy triggered; cannot verify. | Authorized controlled Render restart/deploy + health check. |
| P0-003 | P0 | BLOCKED | Prove staging/prod DB isolation with live evidence | No live DB access. | Provide/verify isolated staging DB evidence. |
| P0-004 | P0 | OPEN | Vercel env config decisions | `JWT_SECRET` absent in Vercel env list (name-only); `NEXT_PUBLIC_SITE_URL` missing in Preview; vercel.json legacy secret mapping fixed in 9d15565. | Owner decides JWT_SECRET model; sets Preview NEXT_PUBLIC_SITE_URL. |
| P0-005 | P0 | OPEN | Admin auth fail-closed incl. prefetch | Fixed in code (`proxy.ts`) and tests PASS 5/5. | Confirm on deployed preview/prod after merge/deploy. |
| P1-001 | P1 | IN PROGRESS | Resolve dirty local dependency-bump changes | `backend/package.json`, `backend/package-lock.json`, `backend/audit-staging.json` modified/untracked on `fix/backend-dependency-security-dec-2026`. | Decide keep/commit/discard; review for breakage. |
| P1-002 | P1 | NEEDS RERUN | Full backend suite clean confirmation | One full run: 2 hook-timeout failures in `settings.test.ts`; isolated settings 22/22 PASS. | Run one clean full suite. |
| P1-003 | P1 | OPEN | Consolidate PR stack | PRs #1-#7 open/draft; overlapping changes. PR #7 contains most recent fixes. | Owner review/merge strategy. |
| P1-004 | P1 | BLOCKED | Staging deployment verification | No confirmed staging target/creds. | Provide authorized staging target. |
| P2-001 | P2 | BLOCKED | Razorpay sandbox end-to-end | Code/tests present; no sandbox run. | Authorized sandbox creds/env. |
| P2-002 | P2 | BLOCKED | Brevo/SMTP delivery verification | Not run. | Authorized staging provider creds. |
| P2-003 | P2 | BLOCKED | Cloudinary upload/retrieval verification | Not run. | Authorized staging creds. |
| P2-004 | P2 | BLOCKED | Google OAuth verification | Not run. | Authorized test client/redirects. |
| P2-005 | P2 | BLOCKED | WhatsApp safe-mode verification | Code exists; must remain fail-closed until approved. | Legal/Meta/owner approvals + test config. |
| P2-006 | P2 | OPEN | UAT (customer/admin journeys) on staging | Not run. | Authorized staging + test accounts. |
| P3-001 | P3 | DONE (baseline) | Evidence-based audit/roadmap/test/security/deployment/handover docs | This report set. | Review. |

## Execution order (next safe local steps)

1. Preserve dirty work; inspect dependency-bump diff impact.
2. Run clean backend full suite + record result.
3. Run targeted auth/payment/product/public-API tests after any code change.
4. Prepare reviewed commit(s) on PR branch only when owner requests.
5. Stop for owner actions on Render/Vercel/staging/providers/UAT/merge/deploy.

## Completion gate (all required)
- P0-001..005 closed with evidence.
- PR merge/deploy only with owner approval.
- Staging + provider + UAT sign-off complete.
- No secrets exposed; no destructive git ops.
## Phase 3 addendum (2026-12-11)
- Bluebell internal-route Playwright flake fixed (domcontentloaded); bluebell spec 26/26 and targeted 3/3 PASS.
- Full Playwright isolated suite: 72 passed / 3 failed (exit 1, 27.4m) on long run; all 3 failures passed on immediate targeted rerun (3/3) = timing/contention flakes, no product-code regression identified.
- Backend full suite remains PASS 896/896 (exit 0). TS/build PASS.
- Dependency drift remains owner decision: dirty backend/package.json+package-lock.json+npm-lockfile inconsistency; pnpm-lock.yaml synced to dirty manifest (97 lines). No lockfile regeneration/discard.
- Production-readiness blockers unchanged (external).
