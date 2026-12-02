# Bluebell Bakehouse — Troubleshooting Guide

1. **Next.js build fails with `Missing backend URL configuration`:**
   - Cause: Neither `BACKEND_INTERNAL_URL` nor `NEXT_PUBLIC_API_URL` is set in `NODE_ENV=production` (`next.config.mjs`).
   - Fix: Set `BACKEND_INTERNAL_URL` and `NEXT_PUBLIC_API_URL` in Vercel (remove any broken `backend-internal-url` secret reference) and rebuild.
2. **API calls return `403 CSRF protection` on mutations:**
   - Cause: Request `Origin` is not in backend `CORS_ORIGIN` (`getTrustedOrigins()`).
   - Fix: Add the exact HTTPS Vercel origin to Render `CORS_ORIGIN` and restart/redeploy backend.
3. **Customers see `Account is deactivated` or `401` after password change:**
   - Expected behavior: Deactivated users (`active: false`) are blocked from password and Google OAuth login; changing password increments `tokenVersion` and redirects to `/account/login` to issue a fresh session.
4. **Online payment created order, customer closed Razorpay modal:**
   - Expected behavior: Order stays `PENDING` with reserved stock until paid (or inventory reservation expires); customer can retry via `/api/payments/retry`, or admin can inspect `REVIEW_REQUIRED` reconciliation flags in `/admin/orders`.
5. **WhatsApp messages are not sent externally:**
   - Expected behavior: Templates default to `NOT_SUBMITTED` / `enabled: false` until Meta Business verification, template approval, and explicit owner activation.
6. **MongoDB transactions fail locally in dev:**
   - Cause: Standalone `mongod` without replica set. Use MongoDB Atlas or `MongoMemoryReplSet` (already configured in `backend/tests/testDatabase.ts`).
