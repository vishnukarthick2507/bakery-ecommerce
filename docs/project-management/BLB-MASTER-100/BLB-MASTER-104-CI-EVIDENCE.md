# BLB-MASTER-104 — CI Evidence

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers (bakery-ecommerce)  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**GitHub:** https://github.com/vishnukarthick2507/bakery-ecommerce  
**Report date:** 2026-12-03  
**Maintained by:** QA Engineer / Delivery Lead  
**Source:** GitHub Actions API (read-only) — live CI run data, not historical PR description claims

---

## 1. CI Evidence by Exact Head SHA

### PR #4 — `fix/api-product-data-access` @ `02b14f8237bbc9eccafecbfb75c29f24b880428b`

| Field | Value |
|-------|-------|
| Run ID | 46811157353 |
| Run number | 60 |
| Workflow | CI — S.V. Sweets & Bakers |
| Path | `.github/workflows/ci.yml` |
| Event | pull_request |
| Status | completed |
| Conclusion | **success** |
| Run started | 2026-12-02T04:37:07Z |
| Run completed | 2026-12-02T04:41:07Z |
| Actor | vishnukarthick2507 |
| Check suite ID | 126598054679 |

#### Job-level results (4 jobs, all success)

| Job | Conclusion | Started | Completed | Duration |
|-----|-----------|---------|-----------|----------|
| TypeScript typecheck | success | 04:37:13 | 04:37:47 | ~34s |
| Frontend production build | success | 04:37:47 | 04:38:28 | ~41s |
| Backend unit & integration tests | success | 04:37:47 | 04:41:06 | ~3m19s |
| Playwright end-to-end tests | success | 04:37:47 | 04:39:06 | ~1m19s |

#### CI config used
PR #4 modified `.github/workflows/ci.yml` to add a `frontend-production-build` job. All 4 jobs ran and passed.

#### Verdict
**All CI checks passed for PR #4 head SHA.** This is the most recent successful CI run among the three PRs.

---

### PR #5 — `fix/forgot-password-otp-reset-flow` @ `269851a92e7192da69fef63052a49697d00523c9`

| Field | Value |
|-------|-------|
| Run ID | 47128246489 |
| Run number | 61 |
| Workflow | CI — S.V. Sweets & Bakers |
| Path | `.github/workflows/ci.yml` |
| Event | pull_request |
| Status | completed |
| Conclusion | **failure** |
| Run started | 2026-12-03T14:34:37Z |
| Run completed | 2026-12-03T14:39:13Z |
| Actor | vishnukarthick2507 |
| Check suite ID | 127456664802 |

#### Job-level results (3 jobs)

| Job | Conclusion | Started | Completed | Duration |
|-----|-----------|---------|-----------|----------|
| TypeScript typecheck | success | 14:34:41 | 14:35:22 | ~41s |
| Backend unit & integration tests | **failure** | 14:35:23 | 14:39:12 | ~3m49s |
| Playwright end-to-end tests | success | 14:35:23 | 14:37:00 | ~1m14s |
| Frontend production build | NOT RUN | — | — | — |

#### CI config used
PR #5 branches from `main` (`06b8475`), which does NOT include the `frontend-production-build` CI job added in PR #4. Therefore only 3 jobs ran.

#### Verdict
**CI run failed for PR #5 head SHA.** The `Backend unit & integration tests` job failed. This contradicts the PR description which claims all checks passed. The failure is likely related to the stale date fixtures (`scheduledDate: "2026-12-01"`) that PR #6 fixes — PR #5's changes may interact with test date dependencies.

#### PR #5 description vs CI reality
| Claim in PR #5 description | CI reality |
|---------------------------|------------|
| Backend OTP Vitest: 46/46 passed | CI backend-tests job **failed** — not 46/46 |
| Frontend production build: PASS | Frontend production build job **NOT RUN** (3 jobs only) |
| All checks PASS | CI conclusion: **failure** |

---

### PR #6 — `fix/backend-test-date-fixtures-blb056` @ `98b66d19b406a601b90ca9c92d2e139d397e9691`

| Field | Value |
|-------|-------|
| Run ID | 47139095828 |
| Run number | 62 |
| Workflow | CI — S.V. Sweets & Bakers |
| Path | `.github/workflows/ci.yml` |
| Event | pull_request |
| Status | completed |
| Conclusion | **success** |
| Run started | 2026-12-03T15:29:09Z |
| Run completed | 2026-12-03T15:33:26Z |
| Actor | vishnukarthick2507 |
| Check suite ID | 127486348071 |

#### Job-level results (3 jobs, all success)

| Job | Conclusion | Started | Completed | Duration |
|-----|-----------|---------|-----------|----------|
| TypeScript typecheck | success | 15:29:12 | 15:29:42 | ~30s |
| Backend unit & integration tests | success | 15:29:42 | 15:33:24 | ~3m42s |
| Playwright end-to-end tests | success | 15:29:42 | 15:30:33 | ~51s |
| Frontend production build | NOT RUN | — | — | — |

#### CI config used
PR #6 branches from `main` (`06b8475`), which does NOT include the `frontend-production-build` CI job. Only 3 jobs ran, all passed.

#### Verdict
**All CI checks passed for PR #6 head SHA.** PR #6's CI run is the most recent successful run.

---

## 2. CI Run Comparison Summary

| PR | Run ID | Run # | Conclusion | Jobs | TypeScript | Backend Tests | Playwright | Frontend Build | Vercel Status |
|----|--------|-------|------------|------|------------|---------------|------------|----------------|---------------|
| #4 | 46811157353 | 60 | **success** | 4 | success | success | success | success | success |
| #5 | 47128246489 | 61 | **failure** | 3 | success | **failure** | success | not run | failure |
| #6 | 47139095828 | 62 | **success** | 3 | success | success | success | not run | failure |

---

## 3. Key Findings

### Finding 1: PR #5 CI backend tests failed
PR #5's CI run #47128246489 concluded **failure** because the `Backend unit & integration tests` job failed. This is not mentioned in the PR description, which claims all checks passed. The failure may be related to stale date fixtures (`scheduledDate: "2026-12-01"`) that are fixed in PR #6.

### Finding 2: PR #5 and PR #6 both fail Vercel deployment
Both PR #5 and PR #6 Vercel statuses show **failure** due to the missing `backend-internal-url` secret:
- `Environment Variable "NEXT_PUBLIC_API_URL" references Secret "backend-internal-url", which does not exist.`

This is confirmed by GitHub status API, not just PR description claims.

### Finding 3: mergeable_state is "unstable" for PR #5 and PR #6
- PR #5: `mergeable_state: unstable` — likely due to CI backend test failure + Vercel deployment failure
- PR #6: `mergeable_state: unstable` — likely due to Vercel deployment failure only (CI tests passed)

### Finding 4: PR #4 is the only PR with all CI jobs passing
PR #4's CI run #46811157353 is the only run where all configured jobs passed AND the Vercel deployment succeeded.

### Finding 5: Historical CI run claims in PR #4 description are stale
PR #4 description references CI runs #45892503668, #45953974973, #45956180853, #45957660765 and head SHAs `515a5ab`, `a9a41e2e`, `bab6692`, `433195c` — all older than the current head `02b14f82`. The current CI run is #46811157353 (run 60).

### Finding 6: Local vs CI test counts differ
- Local backend vitest: 57 files / 731 tests (includes local fixture fixes not in PR #6)
- PR #6 CI backend tests: success (file/test count not individually reported in CI API)
- PR #6 description claims "56 files, 721 passed" — this may reflect the state before local fixture fixes added more tests

### Finding 7: No GitHub Actions CI status in statuses API
The GitHub statuses API returned only Vercel statuses for all three PRs. GitHub Actions CI conclusions are available only through the Actions API, which was queried separately.

---

## 3. CI Evidence Quality

| Evidence Type | Source | Quality | Verifiable |
|--------------|--------|---------|------------|
| PR #4 CI run #46811157353 | GitHub Actions API | High — direct API | Yes |
| PR #5 CI run #47128246489 | GitHub Actions API | High — direct API | Yes |
| PR #6 CI run #47139095828 | GitHub Actions API | High — direct API | Yes |
| Local backend vitest | Local OpenCode execution | High — direct execution | Yes |
| Local frontend build | Local OpenCode execution | High — direct execution | Yes |
| Local Playwright E2E | Local OpenCode execution | High — direct execution | Yes |
| PR description CI claims | PR body text | Low — historical, not current | No |

**Rule:** GitHub Actions API results are treated as authoritative. PR description CI claims are treated as historical and potentially stale.
