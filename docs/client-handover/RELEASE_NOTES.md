# Bluebell Bakehouse — Release Notes

**Release Candidate Branch:** `fix/pr4-unknown-product-stock`  
**Local Commits Included Beyond PR #4 Head (`9640af5`):**
- `b862320` — `fix(backend): harden customer/order auth, regex escaping, and date validation`
- `9268d65` — `fix(frontend): repair checkout, password toggle, admin filters, and robots rules`

## Summary of Changes
- **Security & Auth Hardening:** Closed guest-order reschedule IDOR (`acceptProposal`, `declineProposal`, `requestAlternativeSlot`), blocked deactivated users from Google OAuth sign-in, escaped MongoDB `$regex` search inputs across 5 controllers via `backend/src/lib/regex.ts`, added `mongoose.isValidObjectId` `400` guards across custom cake & WhatsApp endpoints, and replaced ESM-incompatible `require("mongoose")` in `adminCustomerController.ts`.
- **Checkout, Registration & Date Reliability:** Preserved validated checkout phone/email fallback for authenticated Google/phone-missing customers, cleaned expired `PendingRegistration` records on re-registration, standardized IST (`Asia/Kolkata`) date validation/filtering, and allowed clearing `reopenAt` / `codMaxAmount` in store settings.
- **Frontend & SEO Fixes:** Fixed password visibility icons & post-change redirect in `/account/change-password`, reset custom-cake search pagination to page 1 with 250ms debounce, validated Step 1 details in checkout, added `Pay at Store` labels in `/track` & `/admin/payments`, fixed mojibake characters, removed duplicate checkout footer text, and disallowed `/admin` & `/api/` in `robots.ts`.
- **Regression Coverage:** Added `backend/tests/auditDefectsRegression.test.ts` (7 tests) and updated `backend/tests/settings.test.ts` order-ownership fixture (`740/740` backend tests, `50/50` Playwright safe-CI tests passing).
