# Bluebell Bakehouse — System Architecture

## 1. High-Level Topology
```text
Browser (Customer / Admin)
   │
   ▼ HTTPS
Next.js 16 App Router (Vercel: https://bakery-ecommerce-topaz.vercel.app)
   ├── App Pages (/products, /cart, /checkout, /custom-cake, /track, /account/*, /admin/*)
   └── Next.js Rewrites (/api/:path* -> ${BACKEND_INTERNAL_URL || NEXT_PUBLIC_API_URL}/api/:path*)
          │
          ▼ HTTPS + Origin/Cookies
Express 5 Backend API (Render: staging / production)
   ├── Security Middleware: helmet, cookieParser, requestIdMiddleware, csrfProtection, cors, rateLimit
   ├── REST API Routes (/api/auth, /api/products, /api/orders, /api/payments, /api/custom-cake-requests, /api/settings, /api/upload, /api/analytics, /api/admin/*)
   ├── Background Workers: Notification Outbox Worker, Inventory Reservation Expiry, Proposal Expiry
   ├── MongoDB Atlas (Mongoose ODM)
   └── External Providers: Razorpay, Brevo, Cloudinary, Google OAuth, Meta WhatsApp Cloud API
```

## 2. Proxy & Session Architecture
- Frontend browser requests call same-origin `/api/*` paths.
- `next.config.mjs` proxies `/api/:path*` to `BACKEND_INTERNAL_URL` (or `NEXT_PUBLIC_API_URL`), failing fast in `NODE_ENV=production` if neither is configured.
- Authentication uses HTTP-only cookies (`customer-token`, `admin-token`) plus `tokenVersion` revocation checks against MongoDB on authenticated requests.
- `csrfProtection` (`backend/src/middleware/csrf.ts`) validates `Origin` against `getTrustedOrigins()` on state-changing requests carrying auth cookies (exempting signed webhooks `/api/payments/webhook` and `/api/whatsapp/webhook`).

## 3. Timezone & Concurrency Design
- All operating hours (`7:00 AM–9:00 PM` Mon–Fri, `7:00 AM–10:00 PM` Sat, `8:00 AM–8:00 PM` Sun) and date filters use `Asia/Kolkata` (UTC+5:30).
- Order creation, stock reservation/restoration, reschedule accept/decline, and custom-cake-to-order conversion use Mongoose transactions (`session.withTransaction`) and idempotency keys (`Idempotency-Key` header) to prevent duplicate orders or race-condition overselling.
