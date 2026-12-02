# Bluebell Bakehouse — Client Handover Checklist

> **Current Handover Status:** `IMPLEMENTATION COMPLETE — RELEASE VERIFICATION PENDING`

## 1. Engineering & Documentation (Complete Locally)
- [x] Backend & frontend defect fixes committed locally (`b862320`, `9268d65`).
- [x] Backend TypeScript (`tsc --noEmit`), Root TypeScript (`tsc --noEmit`), full backend Vitest (**58/58 files, 740/740 tests**), Next.js production build (CI env), and Playwright safe-CI (**50/50**) verified passing.
- [x] Client handover documentation package created under `docs/client-handover/` (20 core documents + existing `BLB-*` handover packs preserved).

## 2. External & Approval-Gated Release Steps (Pending Owner / Client)
- [ ] **GitHub:** Owner approval to push `b862320` and `9268d65` to PR #4 (`fix/api-product-data-access`), confirm GitHub CI green, and merge PR #4.
- [ ] **Vercel & Render Staging:** Fix `BACKEND_INTERNAL_URL` / `NEXT_PUBLIC_API_URL` (remove missing `backend-internal-url` secret ref), configure isolated staging Render + MongoDB Atlas, and verify `/health` + `BLB-05A` 18 API security checks.
- [ ] **Third-Party Sandboxes:** Verify live Razorpay test-mode payments/webhooks, Brevo email delivery, Cloudinary uploads, and Google OAuth on staging.
- [ ] **Client UAT (`UAT_CHECKLIST.md`):** Execute all customer & admin scenarios on staging and record formal client sign-off.
- [ ] **Production Cutover & Credential Transfer:** Take pre-release MongoDB Atlas backup, deploy verified release commit to production, run smoke tests, and transfer admin/provider ownership credentials securely.

**Handover Acceptance:** *(Not yet signed — pending staging UAT & production cutover)*  
- Client Representative: `____________________` | Engineering Lead: `____________________` | Date: `____________`
