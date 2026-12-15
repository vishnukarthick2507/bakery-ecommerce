# Staging Verification Checklist (Bluebell Bakehouse)

**Status:** PREPARED — not executed (requires authorized staging env/credentials).  
**Rule:** no production DB, no real customer messages/payments, no secrets in logs.

## 0) Preconditions (owner)
- [ ] Staging Vercel preview/project identified (correct repo/branch/commit).
- [ ] Staging Render backend identified (service name/SHA) and isolated from production.
- [ ] Staging MongoDB database/credentials positively identified (separate from prod).
- [ ] Test-only sandbox/provider credentials available (Razorpay test, Brevo test/sandbox sender, Cloudinary test folder, Google OAuth test client, WhatsApp test/safe mode).

## 1) Public API security (must pass)
- [ ] `GET /api/products` returns 200 and **no** `stock,cost,reorderLevel,leadTimeDays`.
- [ ] `GET /api/products/slug/{slug}` returns 200 and **no** internal fields.
- [ ] `GET /api/products/:id` returns 200 and **no** internal fields.
- [ ] Unauthenticated `includeInactive=true` is rejected (401/403 as designed).

## 2) Auth/admin
- [ ] Customer register/login/logout works.
- [ ] Forgot-password OTP reset flow works (staging mail/OTP).
- [ ] Admin login works; invalid creds rejected.
- [ ] Admin prefetch/backend-verification unavailable fails closed (no unverified admin access).
- [ ] Customer token cannot access admin routes.

## 3) Customer journeys (synthetic data)
- [ ] Browse/search/filter/detail/cart persistence.
- [ ] Checkout (delivery/pickup) with valid/invalid address cases.
- [ ] Razorpay sandbox success/failure/cancel/webhook idempotency.
- [ ] Order confirmation/history/tracking.

## 4) Admin journeys
- [ ] Product create/edit/deactivate; inventory update.
- [ ] Order status updates reflected to customer.
- [ ] Payment/reconciliation view matches sandbox events.

## 5) Integrations (sandbox/safe mode only)
- [ ] Razorpay: signature verify, duplicate webhook ignored, failed payment handled.
- [ ] Brevo/SMTP: OTP/reset/order emails delivered to test inbox; failures logged safely.
- [ ] Cloudinary: upload valid image, reject invalid type/oversize/unauthorized; retrieval OK.
- [ ] Google OAuth: login/callback/state validation; approved redirect only.
- [ ] WhatsApp: remains fail-closed unless explicitly approved; test-mode template only when authorized.

## 6) Ops checks
- [ ] `/health` or backend health endpoint OK.
- [ ] Logs show no secrets/payment PII leakage.
- [ ] Backup/restore/rollback procedure documented and owner-confirmed.
- [ ] Monitoring/alerts owner-confirmed.

## Evidence to record
- Date/time, environment URLs (no secrets), deployed commit/SHAs, test account IDs (synthetic), command/output summaries, screenshots, pass/fail, blocker owner.