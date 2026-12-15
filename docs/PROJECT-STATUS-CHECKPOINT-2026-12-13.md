# Project Status Checkpoint — 2026-12-13

**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`
**Remote:** `https://github.com/vishnukarthick2507/bakery-ecommerce.git`
**Branch:** `fix/backend-dependency-security-dec-2026`
**Checkpoint commit:** `4c163b8` (parent `9d15565`)
**Position vs `origin/main`:** 6 commits ahead, 0 behind
**Upstream:** none configured (see "Push status")

This report records the audit and Git checkpoint taken before new development.
It does not add features. Earlier reports are kept in
`docs/FINAL-PROJECT-*.md`, `docs/FINAL-RELEASE-READINESS-REPORT.md` and
`docs/project-management/BLB-MASTER-100/`.

---

## 1. Git state at audit start

Working tree had 22 modified tracked files and 29 untracked entries:

| Kind | Count | Notes |
|---|---|---|
| Modified tracked | 22 | backend deps and services, docs, `next-env.d.ts`, `playwright.config.ts`, 4 Playwright specs, `pnpm-lock.yaml`, `backend/package-lock.json` |
| Untracked source | 3 | `backend/src/config/stagingSafeMode.ts`, `backend/tests/stagingSafeMode.test.ts`, `backend/tests/stagingSafety.test.ts` |
| Untracked docs | 11 | final audit/security/deployment/test/roadmap/handover reports |
| Generated artifacts | 3 kinds | `backend/audit-staging.json`, `playwright-report/`, `test-results/` (now git-ignored) |
| Screenshots (QA) | 10 | `screenshot-*.png` at repo root; left on disk, not committed |
| Junk files | 2 | `e HEAD` (a `less` man page dump) and a file with a broken non-ASCII name; left on disk, not committed |

No reset, clean, checkout, stash or deletion was run. Nothing was overwritten.

## 2. What the checkpoint commit contains (36 files)

- **STAGING_SAFE_MODE** (new feature already in the tree): `backend/src/config/stagingSafeMode.ts`
  validates that MongoDB targets `bakery_staging`, rejects `bakery` and multi-host
  URIs, and blocks Razorpay, Cloudinary, Google OAuth, WhatsApp and email side
  effects. Wired into `config/db.ts`, `services/{razorpay,cloudinary,googleAuth,
  whatsappService,emailService,notificationOutboxService}.ts`.
- **Backend dependency bumps:** mongoose 9.13.4, zod 4.6.7, mongodb-memory-server
  12.0.0, pinned `body-parser@2.4.0` and `follow-redirects@1.16.3`, lockfiles
  (`backend/package-lock.json`, `pnpm-lock.yaml`).
- **Test hardening:** `backend/tests/settings.test.ts` now uses the shared
  `connectTestDB()` helper (removed the manual replica-set init and 10 s sleep);
  four Playwright specs made timing-stable (`tests/e2e/*`).
- **Docs:** `docs/FINAL-PROJECT-*`, `docs/FINAL-RELEASE-READINESS-REPORT.md`,
  `docs/PHASE-17-*`, `docs/PHASE-18-*`, `docs/STAGING-VERIFICATION-CHECKLIST.md`,
  `docs/project-management/BLB-MASTER-100/BLB-MASTER-112-*`.

### Small corrections made during the audit

1. `backend/tsconfig.json` had been changed to exclude the whole `tests`
   directory, which silently stopped type-checking every backend test. The
   original exclusion (`tests/publicStockCompatibility.test.ts` only) is
   restored and all tests type-check again.
2. The two new staging tests used Vitest globals without importing them; they
   now import `describe/it/expect/vi` explicitly and use type-safe casts.
3. `backend/tests/stagingSafety.test.ts` failed with
   `OverwriteModelError: Cannot overwrite OtpSession model once compiled` when
   `vi.resetModules()` ran before re-importing `emailService`. Removed the
   unnecessary module reset (staging flags are read from `process.env` at call
   time).
4. `.gitignore` now ignores `playwright-report/`, `test-results/` and
   `backend/audit-staging.json`.

## 3. Results executed in this session (13 Dec 2026)

| Command | Result | Evidence |
|---|---|---|
| `cd backend && npx tsc --noEmit` (tests included) | PASS | exit 0 |
| `npx tsc --noEmit` (frontend/root) | PASS | exit 0 |
| `cd backend && npx vitest run` (full suite) | PASS | 70 files, 929 tests, exit 0, 582 s |
| `cd backend && npx vitest run tests/stagingSafeMode.test.ts tests/stagingSafety.test.ts` | PASS | 2 files, 33 tests, exit 0 (re-run stable) |
| `cd backend && npx vitest run tests/settings.test.ts` | PASS | 1 file, 22 tests, exit 0 |
| `npx next build` | PASS | exit 0 |
| `git diff` secret scan (tracked + staged) | CLEAN | no keys, tokens, private keys or credentialed URIs found |

Playwright end-to-end suites were **not** run in this session.

## 4. Earlier evidence (not re-run now)

Recorded in `docs/FINAL-PROJECT-TEST-REPORT.md` for HEAD `9d15565`:
backend full suite 896/896, isolated Playwright 75/75, product-controller
security tests 19/19, proxy fail-closed tests 5/5, payment-log-and-redaction
1/1. Treat these as historical; today's numbers above replace the backend
counts.

## 5. Open issues carried forward

| ID | Severity | Issue | Status |
|---|---|---|---|
| SEC-001 | P0 | Live Render backend may still expose internal product fields (`stock`, `cost`, ...) although the source is fixed | UNVERIFIED — no deploy access |
| SEC-002 | P0 | Rotated production `MONGODB_URI` not proven deployed | UNVERIFIED |
| SEC-003 | P0 | Staging/production database isolation not proven with live evidence | UNVERIFIED |
| SEC-004 | P1 | Vercel `JWT_SECRET` presence in the deployment environment unknown | UNVERIFIED |
| SEC-005 | P1 | `NEXT_PUBLIC_SITE_URL` missing in Vercel Preview | UNVERIFIED |
| SEC-006 | P1 | Seven open PRs (mostly drafts, overlapping) | OPEN — PR #4 and PR #7 still draft, not merged |
| SEC-008 | P2 | `archiver`/`exceljs` advisory chain needs a breaking `exceljs` downgrade | NOT FIXED (accepted risk) |
| SEC-009 | P1 | Legacy custom cake guest requests (no `userId`) are still reachable by phone match, and the app has no phone verification | OPEN — see `docs/SECURITY-OPEN-RISKS.md` |
| TEST-001 | P2 | Playwright suite showed timing flakes under long runs | Mitigated; not re-verified today |

SEC-009 is recorded in the security risk register at
`docs/SECURITY-OPEN-RISKS.md`. Commit `f171dd0` protects account-linked
requests; the phone fallback for legacy rows stays open until S-2b (OTP-based
ownership verification) is approved and built.

## 6. Environment and release status

- **Production:** NO-GO. `main` is 6 commits behind this branch; the Render
  service deploys `main` (`render.yaml`, branch `main`). Production env values
  were not read or changed.
- **Staging:** `STAGING_SAFE_MODE` exists in code and is tested, but no staging
  deployment was verified. `docs/STAGING-VERIFICATION-CHECKLIST.md` lists the
  owner steps.
- **PR #4:** still open and draft. Not merged, as instructed.
- **Infrastructure:** no Render, Vercel, MongoDB Atlas or GitHub setting was
  changed.

## 7. Remaining work (priority order)

1. Merge/consolidate the draft PRs into one reviewed branch (PR #7 already
   contains this work; PR #4/#5/#6 overlap and must not be merged blindly).
2. Owner-side verification of Render production: deploy the checkpoint commit,
   check `/health`, and confirm public product endpoints return no internal
   fields (SEC-001, SEC-002).
3. Prove staging/production database isolation (SEC-003) and record the
   evidence in `docs/STAGING-VERIFICATION-CHECKLIST.md`.
4. Decide and set Vercel `JWT_SECRET` and Preview `NEXT_PUBLIC_SITE_URL`.
5. Run one staging pass of Razorpay sandbox payment + webhook, Brevo email,
   Cloudinary upload, Google sign-in and WhatsApp template send.
6. Customer/admin UAT sign-off, then merge and release with explicit approval.

## Push status

`git push` was **not** run. The branch has **no configured upstream**, and
`origin` has no branch with this name. Pushing would create a new remote branch
that nobody reviewed and that is not linked to a PR. The checkpoint stays local
at `4c163b8`. To publish it, the owner can run:

```sh
git push -u origin fix/backend-dependency-security-dec-2026
```
