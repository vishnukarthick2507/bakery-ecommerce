# BLB-MASTER-113 — Integration Decision

**Date:** 2026-12-04  
**Mode:** Read-only recommendation (no actions taken)

## Question

What is the safest way to resolve PR #5's backend CI failures using the existing PR #6 fix, without duplicating changes or introducing unrelated commits?

## Evidence-based decision

### 1) Does PR #6 fix the PR #5 failing tests?

**YES (verified).**
- PR #5 failed 12 tests in 3 files (`fulfillment.test.ts`, `reschedule.test.ts`, `settings.test.ts`) due stale hardcoded 2026-12-01 fixtures (run 47128246489).
- PR #6 modifies exactly those 3 files with deterministic future IST slots and passes backend CI: 56 files / 721 tests / 0 failed (run 47139095828, all 3 Actions jobs SUCCESS).
- PR #5 does not touch these 3 files.

### 2) Would merging PR #6 into `main` resolve PR #5's backend CI failures without modifying PR #5?

**NO — not by itself (verified by git/PR mechanics).**

- PR #5 head is `269851a` based on old `main` (`06b8475`). Its CI ran against that head and failed.
- Merging PR #6 into `main` would update `main` only. It would **not** change PR #5's head SHA, not update PR #5's branch contents, and not convert the existing failed PR #5 check run into a pass.
- PR #5 would still contain the unfixed test fixtures in its own checkout until PR #5's branch is updated from `main` (merge/rebase/update-branch) or equivalent owner-approved action is taken.
- Therefore: PR #6 merge is a necessary prerequisite, but **PR #5 still needs an owner-approved branch update/recheck after PR #6 lands**.

### 3) Should the local remediation branch be used or abandoned?

**ABANDON for PR #5 CI remediation. Do not PR/merge/cherry-pick from it.**

Reasons:
- Contains `3a94d87` (`fix: secure public product API and stock compatibility`) — **unrelated production-code change** touching 13 files including product controller/routes/cart/frontend types. This is outside PR #5 CI fixture scope and risky to mix.
- Contains `b5d0008` which duplicates PR #6's fix but is not byte-identical (`fulfillment.test.ts` function ordering differs) and has no PR/green-CI GitHub evidence equivalent to PR #6.
- PR #6 already exists, is scoped, and is green on CI.

`3a94d87` requires separate owner decision/review on its own merits; it must not be dragged into PR #5/PR #6 remediation.

### 4) Safest sequence (owner approval required for each action)

1. **Owner reviews PR #6** (including BLB-058/059 P2 disclosure already documented). Optionally apply the approved PR description disclosure (BLB-059 draft) — owner-approved PR edit only.
2. **Owner approves merge of PR #6 into `main`** (after review). *This is a merge action — not performed.*
3. **Owner approves updating PR #5 branch from `main`** (GitHub "Update branch" / merge main into PR #5) so PR #5 picks up fixed fixtures. *This modifies PR #5 branch — not performed.*
4. **Re-run / await PR #5 CI** after branch update. Confirm backend tests pass.
5. Only then consider PR #5 review/merge on its own merits.

### What NOT to do

- Do not create a PR from `fix/public-product-api-security-pr5-ci-remediation` to PR #5 or main.
- Do not cherry-pick `b5d0008`/`3a94d87` into PR #5.
- Do not merge PR #5 before its backend CI blocker is resolved.
- Do not duplicate PR #6's test changes in PR #5.
- Do not treat Vercel FAILURE as resolved (BLB-061: unverified env-secret ref in `vercel.json`).