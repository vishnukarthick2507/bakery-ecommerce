# BLB-MASTER-105 — PR #4 Security Verification Plan

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers (bakery-ecommerce)  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Branch:** `fix/public-product-api-security`  
**HEAD:** `3a94d876eebae3147510558d3b8ded32f32c4075`  
**Report date:** 2026-12-03  
**Maintained by:** Security Engineer / Delivery Lead  
**Source:** Source inspection, PR #4 GitHub API data, backend tests — read-only

---

## 1. Preflight

| Item | Value |
|------|-------|
| Repository | `C:\Users\Admin\Documents\bakery-ecommerce` |
| Branch | `fix/public-product-api-security` |
| HEAD | `3a94d876eebae3147510558d3b8ded32f32c4075` |
| Working tree | 3 modified test files + untracked docs/ + test-results/ |
| All worktrees | Preserved (6 worktrees) |

No source code, tests, lockfiles, or Git history were modified. No deployment was performed. No secret values were exposed.

---

## 2. PR #4 Overview

| Field | Value |
|-------|-------|
| Number | 4 |
| Title | Security: restrict public product data and fix custom cake detail auth |
| State | Open, Draft, Not Merged |
| Head branch | `fix/api-product-data-access` |
| Head SHA | `02b14f8237bbc9eccafecbfb75c29f24b880428b` |
| Base branch | `main` @ `06b8475ba2be467c7fb5622f64b91fe2952d392f` |
| CI run | #46811157353 — all 4 jobs success |
| Vercel status | success (deployment completed) |
| Changed files | 94 |

---

## 3. Public Product API Security — Source-Level Verification

### 3.1 `PUBLIC_PRODUCT_FIELDS` Projection

**File:** `backend/src/controllers/productController.ts`, line 69-70

```typescript
const PUBLIC_PRODUCT_FIELDS =
  "name slug description price category images availability preparationTime";
```

**Fields EXCLUDED (internal inventory/cost fields):**
- `stock` — internal inventory quantity
- `cost` — internal cost basis for profitability
- `reorderLevel` — internal reorder threshold
- `leadTimeDays` — internal lead time for restocking

**Fields INCLUDED (customer-facing):**
- `name`, `slug`, `description`, `price`, `category`, `images`, `availability`, `preparationTime`

### 3.2 Application of Public Fields Projection

| Endpoint | Controller Method | Line | Applies `PUBLIC_PRODUCT_FIELDS`? | Filters `{ active: true }`? |
|----------|------------------|------|----------------------------------|------------------------------|
| `GET /api/products` | `getProducts` | 133-137 | Yes (when `includeInactive !== "true"`) | Yes (when `includeInactive !== "true"`) |
| `GET /api/products/slug/:slug` | `getProductBySlug` | 202 | Yes | Yes (always) |
| `GET /api/products/:id` | `getProductById` | 251 | Yes | Yes (always) |

### 3.3 `includeInactive` Authorization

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

---

## 4. Backend Test Evidence

**File:** `backend/tests/productController.test.ts`

### Test Suite: "Public product API security" (lines 214-378)

| Test | What It Verifies | Line | Status |
|------|-----------------|------|--------|
| Public product list excludes internal inventory fields | `GET /api/products` omits `stock`, `cost`, `reorderLevel`, `leadTimeDays` | 269-280 | PASS (part of CI) |
| Paginated public product list excludes internal inventory fields | `GET /api/products?page=1&limit=10` omits internal fields | 282-292 | PASS (part of CI) |
| Public slug endpoint excludes internal inventory fields | `GET /api/products/slug/:slug` omits internal fields | 294-302 | PASS (part of CI) |
| Public ID endpoint excludes internal inventory fields | `GET /api/products/:id` omits internal fields | 304-312 | PASS (part of CI) |
| Unauthenticated `includeInactive=true` returns 401 | Admin auth required for inactive products | 314-320 | PASS (part of CI) |
| Authenticated admin `includeInactive=true` retains inventory fields | Admin sees full fields including `stock`, `cost`, `reorderLevel`, `leadTimeDays` | 322-339 | PASS (part of CI) |
| Existing admin product operations continue working | Admin CRUD (create, update, delete) works | 341-377 | PASS (part of CI) |

### 3.4 `INTERNAL_FIELDS` Constant (line 261)

```typescript
const INTERNAL_FIELDS = ["stock", "cost", "reorderLevel", "leadTimeDays"] as const;
```

### 3.4 `expectNoInternalFields` Helper (lines 263-267)

```typescript
function expectNoInternalFields(obj: Record<string, unknown>) {
  for (const field of INTERNAL_FIELDS) {
    expect(obj).not.toHaveProperty(field);
  }
}
```

---

## 5. Safe HTTP Verification Plan

### 5.1 Objective

Verify via actual HTTP calls that public product API responses exclude `stock`, `cost`, `reorderLevel`, and `leadTimeDays`.

**Rule:** Source-code inspection alone does NOT prove deployed API security. Live HTTP verification against the correct deployment is required.

### 5.2 Prerequisites (Approval-Gated)

| Prerequisite | Blocker ID | Status |
|-------------|------------|--------|
| Isolated staging backend deployed from PR #4 source | BLK-02 (Render access) | Not approved |
| Staging database `bakery_staging` isolated from production | BLK-02, BLK-03 | Not approved |
| `STAGING_SAFE_MODE=true` enforced | BLK-03 | Not approved |
| `EMAIL_EXTERNAL_DELIVERY_BLOCKED=true` enforced | BLK-03 | Not approved |

### 5.3 HTTP Checks to Perform

| # | Endpoint | Method | Auth | Expected Status | Expected Fields Present | Expected Fields ABSENT |
|---|----------|--------|------|-----------------|------------------------|------------------------|
| 1 | `/api/products` | GET | None | 200 | `name`, `slug`, `description`, `price`, `category`, `images`, `availability`, `preparationTime` | `stock`, `cost`, `reorderLevel`, `leadTimeDays` |
| 2 | `/api/products?page=1&limit=10` | GET | None | 200 | Same as #1 (in `products[]` array) | `stock`, `cost`, `reorderLevel`, `leadTimeDays` |
| 3 | `/api/products/slug/{slug}` | GET | None | 200 | Same as #1 | `stock`, `cost`, `reorderLevel`, `leadTimeDays` |
| 4 | `/api/products/:id` | GET | None | 200 | Same as #1 | `stock`, `cost`, `reorderLevel`, `leadTimeDays` |
| 5 | `/api/products?includeInactive=true` | GET | None | 401 | — | — |
| 6 | `/api/products?includeInactive=true` | GET | Admin JWT | 200 | All fields INCLUDING `stock`, `cost`, `reorderLevel`, `leadTimeDays` | — |

### 5.4 Validation Commands (to be run after staging approval)

```bash
# Example — to be executed against approved staging backend only
curl -s https://staging-bakery-api.example.com/api/products | \
  jq '.[] | {has_stock: has("stock"), has_cost: has("cost"), has_reorderLevel: has("reorderLevel"), has_leadTimeDays: has("leadTimeDays")}'

# All should return false
```

### 5.5 Evidence Required to Close

| Evidence Type | Description |
|--------------|-------------|
| HTTP response bodies | Sanitized responses showing internal fields absent |
| HTTP status codes | 200 for public endpoints, 401 for unauthenticated `includeInactive=true` |
| Backend deployment SHA | Confirmation that deployed code matches PR #4 source `02b14f82` |
| Staging database isolation | Confirmation that tests ran against `bakery_staging`, not production |

---

## 6. Source vs. Deployed Evidence

| Aspect | Source-Level Evidence | Live Deployment Evidence |
|--------|----------------------|--------------------------|
| `PUBLIC_PRODUCT_FIELDS` excludes internal fields | ✅ Verified in source (line 69-70) | ❌ Not verified — Render origin still returns `stock` (per PR #4 body rechecks) |
| Applied to all 3 public read endpoints | ✅ Verified in source (lines 135-137, 202, 251) | ❌ Not verified |
| `includeInactive` requires admin auth | ✅ Verified in source (productRoutes.ts lines 23-32) | ❌ Not verified |
| Admin `includeInactive` retains full fields | ✅ Verified in source and tests | ❌ Not verified |

**Critical finding:** The source code fix is correct and tested, but the deployed Render origin is NOT serving the fixed code. Per PR #4 body rechecks (Nov 2026), all three public endpoints still return `stock`. The backend deployment target/revision remains unidentified.

---

## 7. Closure Criteria

All of the following must be satisfied before PR #4's public product API security can be considered verified:

- [ ] Isolated staging backend deployed from PR #4 source (`02b14f82`)
- [ ] Staging database = `bakery_staging`, isolated from production
- [ ] `STAGING_SAFE_MODE=true` and `EMAIL_EXTERNAL_DELIVERY_BLOCKED=true` confirmed at runtime
- [ ] HTTP check #1 passes: public product list omits internal fields
- [ ] HTTP check #2 passes: paginated product list omits internal fields
- [ ] HTTP check #3 passes: public slug endpoint omits internal fields
- [ ] HTTP check #4 passes: public ID endpoint omits internal fields
- [ ] HTTP check #5 passes: unauthenticated `includeInactive=true` returns 401
- [ ] HTTP check #6 passes: admin `includeInactive=true` returns 200 with full fields
- [ ] Backend deployment SHA confirmed as `02b14f82`
- [ ] No production data accessed or modified

---

## 8. Documents Created

This document is part of BLB-MASTER-105. Related documents:
- `BLB-MASTER-105-PR5-FAILURE-ANALYSIS.md` — PR #5 CI failure diagnosis
- `BLB-MASTER-105-PR6-LOCAL-DIFF-REVIEW.md` — PR #6 vs local changes comparison
- `BLB-MASTER-105-VERCEL-CONFIG-REVIEW.md` — Vercel configuration diagnosis
- `BLB-MASTER-105-EXECUTION-AND-APPROVAL-PLAN.md` — Prioritized execution plan
- `BLB-MASTER-105-FINAL-REPORT.md` — Final report
