# Bluebell Bakehouse — Client UAT Checklist

> **Status:** Prepared for client/staging execution. **Client approval has NOT yet been granted.** Do not mark staging UAT as passed until executed on the isolated staging deployment with real screenshots/evidence.
>
> **Staging safety prerequisite:** For Atlas staging, enable `STAGING_SAFE_MODE=true` (not `UAT_SAFE_MODE`). Confirm staging uses `bakery_staging` DB, not production `test`. Expect external side effects to be fail-closed: real emails/WhatsApp blocked, live Razorpay keys rejected (test keys required), and Google/Cloudinary/external integrations may be unavailable unless safe sandbox credentials are explicitly approved.

## 1. Customer Storefront & Auth (Desktop + Mobile)
- [ ] Homepage renders cleanly on desktop & mobile without horizontal overflow.
- [ ] `/products` search (including special characters like `(1kg)`), category/availability/price filters, and sort work accurately.
- [ ] `/products/[slug]` displays price, preparation time, availability, and adds selected quantity to cart.
- [ ] Customer registration (`/account/register`) sends OTP email, verifies OTP, and creates account.
- [ ] Login (`/account/login`), Google OAuth, Forgot/Reset Password, Edit Profile, and Change Password (redirects to `/account/login`) work cleanly.
- [ ] Deactivated customer account is blocked from both email/password login and Google OAuth.

## 2. Checkout, Payments & Orders
- [ ] Guest checkout validates name, email, and 10-digit phone on Step 1 Continue before advancing.
- [ ] Delivery checkout validates address, city, and 6-digit pincode; Pickup skips address fields.
- [ ] `COD` order creates with `SV-...` number (blocked above configured `codMaxAmount`).
- [ ] `PAY_AT_STORE` pickup order creates and displays **Pay at Store** on `/track` and `/admin/payments`.
- [ ] `ONLINE` Razorpay test-mode payment completes checkout, verifies signature, and marks order `PAID`; cancelled/failed payment supports retry without duplicate orders.
- [ ] Guest order tracking (`/track`) requires matching order number + phone.
- [ ] Authenticated customer accepts/declines/requests-alternative on an admin slot reschedule proposal.

## 3. Custom Cakes & Admin Operations
- [ ] `/custom-cake` submits inquiry (with optional image upload/URL) and returns `CCR-...` reference.
- [ ] `/admin/custom-cakes` search resets to page 1 and filters requests cleanly; admin quote proposal updates status to `CONTACTED`; customer accepts quote; admin converts to `PAY_AT_STORE` order.
- [ ] `/admin/orders` transitions statuses, marks `PAY_AT_STORE` as paid, proposes slots, and archives/restores orders.
- [ ] `/admin/products` & `/admin/inventory` create/edit products, upload/delete Cloudinary images, and log `InventoryMovement` entries.
- [ ] `/admin/settings` toggles store open/closed, delivery/pickup, and clears `reopenAt` / `codMaxAmount` to `null`.
- [ ] `/admin/analytics` displays KPIs and charts accurately; `/admin/whatsapp` remains fail-closed unless Meta templates are approved.

**Client Sign-Off:** *(Pending Staging Execution)*  
- Reviewer Name: `____________________` | Date: `____________` | Decision: `[ ] Approved  [ ] Rejected`
