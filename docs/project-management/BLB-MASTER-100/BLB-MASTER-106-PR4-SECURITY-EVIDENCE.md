# BLB-MASTER-106 — PR #4 Security Evidence

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers (bakery-ecommerce)  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Branch:** `fix/public-product-api-security`  
**HEAD:** `3a94d876eebae3147510558d3b8ded32f32c4075`  
**Report date:** 2026-12-03  
**Maintained by:** Security Engineer / Delivery Lead  
**Source:** GitHub API (PR #4 metadata, CI runs), local source inspection — read-only

---

## 1. Preflight

| Item | Value |
|------|-------|
| Repository path | `C:\Users\Admin\Documents\bakery-ecommerce` |
| Branch | `fix/public-product-api-security` |
| HEAD commit | `3a94d876eebae3147510558d3b8ded32f32c4075` |
| Working tree status | 3 modified test files + untracked docs/ + test-results/ |
| All worktrees | Preserved (6 worktrees) |

No source code, tests, lockfiles, or Git history were modified. No deployment was performed. No secret values were exposed.

---

## 2. PR #4 Metadata (from GitHub API)

| Field | Value |
|-------|-------|
| Number | 4 |
| Title | Security: restrict public product data and fix custom cake detail auth |
| URL | https://github.com/vishnukarthick2507/bakery-ecommerce/pull/4 |
| State | open |
| Draft | true |
| Merged | false |
| Mergeable | true (mergeable_state: clean) |
| Head branch | `fix/api-product-data-access` |
| Head SHA | `02b14f8237bbc9eccafecbfb75c29f24b880428b` |
| Base branch | `main` @ `06b8475ba2be467c7fb5622f64b91fe2952d392f` |
| Created | 2026-11-26T17:26:36Z |
| Updated | 2026-12-02T04:37:37Z |
| Commits | 63 |
| Changed files | 94 |
| Comments | 2 |
| Review comments | 0 |
| Requested reviewers | none |
| Assignees | none |
| Labels | none |
| Milestone | none |

---

## 3. CI Evidence (Run #46811157353, run 60)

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

### Job-level results (4 jobs, all success)

| Job | Conclusion | Started | Completed | Duration |
|-----|-----------|---------|-----------|----------|
| TypeScript typecheck | success | 04:37:13 | 04:37:47 | ~34s |
| Frontend production build | success | 04:37:47 | 04:38:28 | ~41s |
| Backend unit & integration tests | success | 04:37:47 | 04:41:06 | ~3m19s |
| Playwright end-to-end tests | success | 04:37:47 | 04:39:06 | ~1m19s |

---

## 4. Vercel Evidence (from GitHub statuses API)

| Context | State | Description | Created |
|---------|-------|-------------|---------|
| Vercel | **success** | Deployment has completed | 2026-12-02T04:37:37Z |
| Vercel | pending | Vercel is deploying your app | 2026-12-02T04:37:09Z |

Deployment URL: https://vercel.com/vishnukarthick2507-4760/bakery-ecommerce/9cwgoKE3P6YxZKXFM2ZYMLgUju6p

**PR #4 is the only PR with a successful Vercel deployment.** PR #5 and PR #6 both fail with the missing `backend-internal-url` secret error.

---

## 5. Source-Level Evidence (VERIFIED)

### 5.1 `PUBLIC_PRODUCT_FIELDS` Projection

**File:** `backend/src/controllers/productController.ts`, lines 69-70

```typescript
const PUBLIC_PRODUCT_FIELDS =
  "name slug description price category images availability preparationTime";
```

**Fields EXCLUDED (internal inventory/cost fields):**
- `stock` — internal inventory quantity
- `cost` — internal cost basis for profitability reporting
- `reorderLevel` — internal reorder threshold
- `leadTimeDays` — internal lead time for restocking

**Fields INCLUDED (customer-facing):**
- `name`, `slug`, `description`, `price`, `category`, `images`, `availability`, `preparationTime`

### 5.2 Application of Public Fields Projection

| Endpoint | Controller Method | Line Range | Applies `PUBLIC_PRODUCT_FIELDS`? | Filters `{ active: true }`? |
|----------|------------------|------------|----------------------------------|------------------------------|
| `GET /api/products` | `getProducts` | 133-137 | Yes (when `includeInactive !== "true"`) | Yes (when `includeInactive !== "true"`) |
| `GET /api/products/slug/:slug` | `getProductBySlug` | 202 | Yes | Yes (always) |
| `GET /api/products/:id` | `getProductById` | 251 | Yes | Yes (always) |

### 5.3 `includeInactive` Authorization

**File:** `backend/src/routes/productRoutes.ts`, lines 23-32

```typescript
router.get(
  "/",
  (req, res, next) => {
    if (req.query.includeInactive === "true") {
      return authenticateAdmin(req as AuthRequest, res, next);
    }
    next();
  },
  getProducts,
);
```

- `includeInactive === "true"` → requires `authenticateAdmin` middleware (admin JWT verification)
- Otherwise → public access, no auth required, filters `{ active: true }`

### 5.4 Backend Test Evidence

**File:** `backend/tests/productController.test.ts`

The test suite `Public product API security` includes 7 tests:

| Test | Line Range | What It Verifies | CI Status |
|------|------------|-----------------|-----------|
| Public product list excludes internal inventory fields | 269-280 | `GET /api/products` omits `stock`, `cost`, `reorderLevel`, `leadTimeDays` | PASS (CI #46811157353) |
| Paginated public product list excludes internal inventory fields | 282-292 | `GET /api/products?page=1&limit=10` omits internal fields | PASS (CI #46811157353) |
| Public slug endpoint excludes internal inventory fields | 294-302 | `GET /api/products/slug/:slug` omits internal fields | PASS (CI #46811157353) |
| Public ID endpoint excludes internal inventory fields | 304-312 | `GET /api/products/:id` omits internal fields | PASS (CI #46811157353) |
| Unauthenticated `includeInactive=true` returns 401 | 314-320 | Admin auth required for inactive products | PASS (CI #46811157353) |
| Authenticated admin `includeInactive=true` retains inventory fields | 322-339 | Admin sees full fields including `stock`, `cost`, `reorderLevel`, `leadTimeDays` | PASS (CI #46811157353) |
| Existing admin product operations continue working | 341-377 | Admin CRUD (create, update, delete) works | PASS (CI #46811157353) |

---

## 6. Source vs. Deployed Evidence Classification

### Source-Level Evidence (VERIFIED)

| Evidence Item | Status | Location |
|--------------|--------|----------|
| `PUBLIC_PRODUCT_FIELDS` excludes `stock`, `cost`, `reorderLevel`, `leadTimeDays` | ✅ VERIFIED | `productController.ts:69-70` |
| Applied to `getProducts` | ✅ VERIFIED | `productController.ts:133-137` |
| Applied to `getProductBySlug` | ✅ VERIFIED | `productController.ts:202` |
| Applied to `getProductById` | ✅ VERIFIED | `productController.ts:251` |
| `includeInactive=true` requires `authenticateAdmin` | ✅ VERIFIED | `productRoutes.ts:23-32` |
| Admin `includeInactive=true` retains full fields | ✅ VERIFIED | `productController.test.ts:322-339` |
| 7 security tests pass in CI | ✅ VERIFIED | CI run #46811157353 |

### Deployed Evidence (NOT VERIFIED)

| Evidence Item | Status | Reason |
|--------------|--------|--------|
| Live `/api/products` omits internal fields | ❌ NOT VERIFIED | No live HTTP check performed against staging/production |
| Live `/api/products/slug/:slug` omits internal fields | ❌ NOT VERIFIED | No live HTTP check performed |
| Live `/api/products/:id` omits internal fields | ❌ NOT VERIFIED | No live HTTP check performed |
| Unauthenticated `includeInactive=true` returns 401 | ❌ NOT VERIFIED | No live HTTP check performed |
| Backend deployment SHA confirmed as PR #4 source | ❌ NOT VERIFIED | No Render connector available |

### Critical Finding

The PR #4 body itself documents that the **deployed Render origin still returns `stock`** on public endpoints (based on rechecks from November 2026). The source code fix is correct, but the deployed backend is NOT running the PR #4 source revision. The exact Render service and deployed backend SHA remain unidentified.

**Conclusion:** Source-code security is verified, but deployed security is NOT verified. A source-code fix alone does not prove deployed API security.

---

## 7. Documents Created

This document is part of BLB-MASTER-106. Related documents:
- `BLB-MASTER-106-PR5-INDEPENDENT-VERIFICATION.md` — PR #5 failure analysis
- `BLB-MASTER-106-PR6-INDEPENDENT-VERIFICATION.md` — PR #6 verification
- `BLB-MASTER-106-LOCAL-CHANGES-PRESERVATION.md` — Local vs PR #6 comparison
- `BLB-MASTER-106-VERCEL-VARIABLE-DEPENDENCY-REVIEW.md` — Vercel configuration analysis
- `BLB-MASTER-106-CORRECTED-DEPENDENCY-MAP.md` — Corrected dependency map
- `BLB-MASTER-106-OWNER-DECISION-REGISTER.md` — Owner decision table
- `BLB-MASTER-106-FINAL-REPORT.md` — Final report
