# Bluebell Bakehouse — Maintenance and Support

## 1. Routine Operational Checks
- **Daily / Shift Start:** Check `/admin/orders` for pending reschedules or `REVIEW_REQUIRED` payment reconciliation flags; verify `/admin/inventory` low-stock alerts and `/admin/custom-cakes` pending inquiries.
- **Weekly:** Verify Render backend `/health` uptime, check `/admin/whatsapp` for `DEAD_LETTER` outbox jobs (if WhatsApp is enabled), and confirm MongoDB Atlas automated snapshots are green.
- **Monthly:** Rotate or review third-party API health (Razorpay webhooks, Brevo delivery quotas, Cloudinary storage usage) and run `pnpm audit` / dependency security checks in staging before updating lockfiles.

## 2. Store Closure & Maintenance Mode
- Admins can temporarily pause ordering at any time from `/admin/settings` without code changes by toggling `onlineOrdersEnabled` off, setting a custom `closedMessage`, and optionally setting `reopenAt` (which can later be cleared back to `null`).
