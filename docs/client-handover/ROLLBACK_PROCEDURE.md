# Bluebell Bakehouse — Rollback Procedure

## 1. Frontend Rollback (Vercel)
1. Open the Vercel Project Dashboard -> **Deployments**.
2. Locate the last known healthy Production deployment.
3. Click **Promote to Production** (instant edge rollback without rebuilding).
4. If environment variables caused the outage, restore the prior `BACKEND_INTERNAL_URL` / `NEXT_PUBLIC_API_URL` values and trigger a redeploy.

## 2. Backend Rollback (Render)
1. Open the Render Service Dashboard (`bakery-ecommerce-txuz` for production, `bakery-ecommerce-staging` for staging) -> **Events / Deploys**.
2. Click **Rollback to this deploy** on the last verified healthy commit SHA.
3. Confirm `GET <backend-url>/health` returns HTTP `200` and test `GET /api/products` and `GET /api/settings`.

## 3. Database & Feature Emergency Controls
- **Immediate Storefront Order Freeze:** If a checkout/payment/inventory defect occurs in production, sign in to `/admin/settings` and toggle `onlineOrdersEnabled` to `false` with a clear `closedMessage`.
- **Emergency Email/WhatsApp Suppression:** Set `EMAIL_EXTERNAL_DELIVERY_BLOCKED=true` or `UAT_SAFE_MODE=true` in Render environment variables and redeploy to halt external notifications immediately without dropping outbox jobs.
- **Database Rollback:** Restore from the pre-deployment MongoDB Atlas snapshot only if incompatible data mutations occurred (coordinate with downtime/maintenance window).
