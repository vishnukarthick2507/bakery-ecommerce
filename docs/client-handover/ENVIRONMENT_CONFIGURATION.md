# Bluebell Bakehouse — Environment Configuration

> **Security Notice:** Never commit real credentials, tokens, or `.env` files to Git. Configure values in Vercel and Render dashboards only.

## 1. Frontend (Vercel / Root)
| Variable | Purpose | Notes |
|---|---|---|
| `BACKEND_INTERNAL_URL` | Server-side Next.js `/api/*` rewrite target | Required in production (`next.config.mjs` throws if both this and `NEXT_PUBLIC_API_URL` are unset). |
| `NEXT_PUBLIC_API_URL` | Public/fallback backend API URL | Must not reference a missing Vercel secret (`backend-internal-url`). |
| `NEXT_PUBLIC_SITE_URL` | Canonical URL for `robots.txt` & metadata | e.g., `https://bakery-ecommerce-topaz.vercel.app` |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | Google Identity Services client ID | Must match backend `GOOGLE_CLIENT_ID`. |

## 2. Backend (Render / `backend/`)
| Variable | Purpose | Notes |
|---|---|---|
| `NODE_ENV` | Runtime mode | `production` on staging/prod (or `test`/`development` locally). |
| `PORT` | Express listen port | `5000` default / Render-assigned. |
| `CORS_ORIGIN` | Allowed frontend origin(s) | Comma-separated exact HTTPS origins for CORS & CSRF checks. |
| `MONGODB_URI` | MongoDB Atlas connection string | Staging and production must use isolated databases. |
| `JWT_SECRET` | Signs `admin-token` and `customer-token` | Minimum 32 random characters; distinct per environment. |
| `OTP_SECRET` | HMAC-hashes OTP codes | Minimum 32 random characters; distinct per environment. |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Razorpay checkout & webhook verification | Use Test keys in staging; Live keys only in production. |
| `BREVO_API_KEY`, `BREVO_FROM_EMAIL`, `BREVO_FROM_NAME`, `ADMIN_NOTIFICATION_EMAIL` | Transactional email & admin login alerts | Required in non-test/non-dev environments for OTP/reset/alert delivery. |
| `GOOGLE_CLIENT_ID` | Verifies Google OAuth ID tokens | Matches `NEXT_PUBLIC_GOOGLE_CLIENT_ID`. |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Image upload & deletion | Required for product/custom-cake image uploads. |
| `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_API_VERSION`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN` | Meta WhatsApp Cloud API | Fail-closed until Meta business/template approval and explicit GO. |
| `UAT_SAFE_MODE` | Local-only UAT safety mode | `true`/`false`; invalid values fail startup. When `true`, requires local MongoDB `mongodb://localhost:27018/bluebell_whatsapp_uat` and blocks external side effects (email/WhatsApp/Razorpay/cloudinary/Google OAuth). Do **not** enable on Atlas staging. |
| `STAGING_SAFE_MODE` | Staging safety mode for dedicated Atlas staging DB | `true`/`false`; invalid values fail startup. When `true`, requires `MONGODB_URI` database name exactly `bakery_staging` and rejects production/unsafe DB targets (including `test`). Fail-closed: blocks real outgoing email/WhatsApp, blocks live Razorpay credentials (test `rzp_test_...` required), and prevents external side effects. `UAT_SAFE_MODE` and `STAGING_SAFE_MODE` cannot both be enabled. |
| `EMAIL_EXTERNAL_DELIVERY_BLOCKED` | Email external delivery block | `true`/`false`; invalid values fail startup. Missing defaults to `false` for production compatibility; staging safety mode forces blocking regardless. |
