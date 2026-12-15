# BLB-MASTER-100 — Integration Status

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers (bakery-ecommerce)  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Report date:** 2026-12-03  
**Maintained by:** Integration / Delivery Lead  
**Rule:** No real customer data uploaded. No provider settings changed. No real credentials used. No real messages/payments sent. WhatsApp remains disabled/fail-closed.

---

## Provider inventory

| Provider | Purpose | Configured (names only in `.env.example`) | Status | Real operations performed? |
|----------|---------|-------------------------------------------|--------|---------------------------|
| Razorpay | Payments (order creation, verification, webhook) | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Source implemented (HMAC, idempotency, webhook signature); **test-mode not verified**; live blocked in UAT | NO |
| Brevo / SMTP | Email (OTP, order confirmation, password reset, admin alerts) | `BREVO_API_KEY`, `BREVO_FROM_EMAIL`, `BREVO_FROM_NAME`, `ADMIN_NOTIFICATION_EMAIL` | Source implemented; external delivery blocked in staging (`EMAIL_EXTERNAL_DELIVERY_BLOCKED=true`, `UAT_SAFE_MODE`) | NO |
| Cloudinary | Media (product image upload/delete) | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Source implemented (`isCloudinaryConfigured()`, guarded cleanup); **not real-upload verified** | NO |
| Google OAuth | Customer social login | `NEXT_PUBLIC_GOOGLE_CLIENT_ID` (+ backend `google-auth-library`) | Source present; origins/callbacks unconfirmed; blocked in UAT | NO |
| WhatsApp Business (Meta) | Notifications/consent (DISABLED) | `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_API_VERSION`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN` | Code present but **fail-closed/disabled**; W01 not received; D-19 NO-GO; Meta templates not submitted/approved | NO |

---

## Vercel (frontend)

| Item | Detail | Status |
|------|--------|--------|
| Project identity | `bakery-ecommerce`; frontend `https://bakery-ecommerce-topaz.vercel.app` | Identified (no secret values exposed) |
| Git integration | GitHub repo connected; preview deployments historically READY | Historically ready |
| Build config | `vercel.json` (version 2, Next.js, region bom1) | Present |
| Known failure | `env.NEXT_PUBLIC_API_URL = "@backend-internal-url"` — Secret `backend-internal-url` does not exist | OPEN BLOCKER (GATE 5) |
| Env var metadata | `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, `BACKEND_INTERNAL_URL`, `JWT_SECRET` (all `@secret` references) | Configured as secret refs |
| Deployed commit SHA / preview history | Not accessible (no Vercel connector in tools) | UNVERIFIED |
| Vercel env/secret modification | NOT AUTHORIZED without separate explicit approval | GATED |

---

## Render (backend / staging)

| Item | Detail | Status |
|------|--------|--------|
| Service identity | `bakery-ecommerce-backend`, region oregon, branch `main` | Identified (from `render.yaml`) |
| Backend URL | `https://bakery-ecommerce-txuz.onrender.com` (README) | Identified |
| Build command | `cd backend && pnpm install --frozen-lockfile` | Present |
| Start command | `cd backend && npx tsx src/server.ts` | Present |
| Secrets handling | `sync: false` (dashboard-managed) for MONGODB_URI, JWT_SECRET, Razorpay, Brevo, Cloudinary | Present |
| Staging DB | Intended name `bakery_staging` (config name only) | NOT VERIFIED |
| Staging safety controls | `STAGING_SAFE_MODE=true`, `EMAIL_EXTERNAL_DELIVERY_BLOCKED=true` (config names only) | NOT VERIFIED as set |
| Deployed backend SHA / DB isolation / external side-effect blocking | Not accessible (no Render connector) | UNVERIFIED |
| Render production render.yaml change for feature branch | PROHIBITED | GATED |

---

## Integration readiness summary

| Integration | Code present | Config present | Tested in approved env | Real provider ops | Release-ready? |
|-------------|-------------|----------------|------------------------|-------------------|----------------|
| Razorpay | Yes | Names only | NO | NO | NO (test-mode verification required) |
| Brevo/SMTP | Yes | Names only | NO (blocked in staging) | NO | NO (staging delivery blocked by design) |
| Cloudinary | Yes | Names only | NO | NO | NO |
| Google OAuth | Yes | Partial (client ID only) | NO | NO | NO |
| WhatsApp Business | Yes | Names only | NO (disabled/fail-closed) | NO | NO (blocked until W01/Meta/D-19) |
| Vercel frontend | Yes | Yes (secret refs) | NO (build not re-run) | N/A | BLOCKED (missing secret `backend-internal-url`) |
| Render backend | Yes | Yes (dashboard secrets) | NO | N/A | NO (deployed SHA/DB unverified) |

---

## Integration release gate (GATE 4)

All required provider integrations must be verified in their approved environments before GATE 4 can be satisfied. Currently **NOT SATISFIED** — no real provider operations performed; staging verification pending; WhatsApp blocked.
