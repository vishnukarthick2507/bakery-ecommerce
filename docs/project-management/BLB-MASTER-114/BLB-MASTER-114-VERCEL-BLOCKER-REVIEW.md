# BLB-MASTER-114 — Vercel Blocker Review

**Date:** 2026-12-04  
**Mode:** Strictly READ-ONLY  
**PR:** #6 https://github.com/vishnukarthick2507/bakery-ecommerce/pull/6

## Evidence

- PR #6 statusCheckRollup: `Vercel` status context = FAILURE, `targetUrl=https://vercel.com/docs/environment-variables`, `startedAt=2026-12-03T15:28:26Z` (no completedAt in context payload).
- PR #6 Vercel bot comment (2026-12-03T15:29:11Z): "Environment Variable \"NEXT_PUBLIC_API_URL\" references Secret \"backend-internal-url\", which does not exist." Link: https://vercel.com/docs/environment-variables
- `vercel.json` (repo, unchanged by PR #6): legacy `env` block contains `"NEXT_PUBLIC_API_URL": "@backend-internal-url"` and `"BACKEND_INTERNAL_URL": "@backend-internal-url"` (also `@next-public-site-url`, `@next-public-google-client-id`, `@jwt-secret`).
- BLB-ENG-061: repo-side source verified; Vercel project/secret store not inspectable; no GitHub deployment found for PR #6 SHA.

## Findings

| Question | Result | Confidence |
|---|---|---|
| Exact failed status context | Vercel FAILURE / docs URL; bot comment names missing secret `backend-internal-url` for `NEXT_PUBLIC_API_URL` | VERIFIED |
| Related config | `vercel.json` legacy `@secret` references (lines 7,10 etc.) | VERIFIED |
| Is referenced secret/var required? | `BACKEND_INTERNAL_URL`/`NEXT_PUBLIC_API_URL` are consumed by `next.config.mjs` for backend URL (production throws if missing). The *Vercel secret alias* is the broken reference mechanism. | VERIFIED (code/config) |
| Invalid/unavailable secret reference? | Yes — Vercel reports secret `backend-internal-url` does not exist | VERIFIED as reported by Vercel; Vercel-side secret store not directly inspected |
| GitHub Actions independent/green? | Yes. TypeScript, Backend tests, Playwright all SUCCESS on run 47139095828 | VERIFIED |
| Preview failure / warning / actual deployment blocker? | Appears to be a **Vercel deployment configuration/preview failure** (bot says "Deployment failed..."), not a GitHub Actions failure. Actual Vercel deployment object/log not accessible. | PARTIALLY VERIFIED |
| Caused by PR #6 test changes? | No. PR #6 touches only 3 backend test files; `vercel.json` unchanged | VERIFIED |

## Root cause

- **Repo-side source (VERIFIED):** `vercel.json` legacy Vercel Secret alias `@backend-internal-url` referenced by `NEXT_PUBLIC_API_URL` and `BACKEND_INTERNAL_URL`.
- **Vercel-side missing secret (REPORTED BY VERCEL, not dashboard-verified):** secret `backend-internal-url` does not exist in the relevant Vercel scope/project.
- **Overall confidence:** HIGH for repo config source; MEDIUM for full Vercel-side state (no dashboard/log access).

## Impact

- Does **not** invalidate PR #6's test-fixture fix or GitHub Actions results.
- **Does** block/taint Vercel preview status for PR #6 (and likely other PRs using same `vercel.json`) until fixed.
- Production impact UNKNOWN without Vercel project inspection (BLB-061).

## Required action (owner-approved, separate from PR #6 code)

- Owner-authorized Vercel project inspection + remediation of legacy `vercel.json` secret refs / Vercel env config. See BLB-061.
- Not a PR #6 source change.

## Unresolved questions

- Actual Vercel deployment/log record for SHA not accessible.
- Whether equivalent dashboard env vars exist but do not satisfy `@secret` alias.
- Production environment exposure.