# Bluebell Bakehouse — API Documentation

All backend routes are mounted under `/api` in `backend/src/server.ts`, plus `GET /health`.

## 1. Health & Settings
- `GET /health` — Backend liveness and MongoDB readiness check.
- `GET /api/settings` — Public store settings (`onlineOrdersEnabled`, `deliveryEnabled`, `pickupEnabled`, `closedMessage`, `reopenAt`, `codMaxAmount`).
- `PATCH /api/settings` *(Admin)* — Update store settings (`reopenAt` and `codMaxAmount` accept `null` to clear).

## 2. Authentication (`/api/auth`, `/api/admin`)
- `POST /api/auth/register` — Start customer registration (`PendingRegistration` + OTP email).
- `POST /api/auth/otp/send` & `POST /api/auth/otp/verify` — Send/verify registration or password-reset OTP.
- `POST /api/auth/complete-registration` — Finalize verified account creation.
- `POST /api/auth/customer/login` — Customer email/password login (`customer-token` HTTP-only cookie).
- `POST /api/auth/google` — Google OAuth ID token login (rejects inactive `active: false` accounts with `401`).
- `POST /api/auth/forgot-password` & `POST /api/auth/reset-password` — OTP password reset.
- `POST /api/auth/change-password` *(Customer)* — Change password & increment `tokenVersion`.
- `PATCH /api/auth/profile` *(Customer)* — Update name/phone.
- `GET /api/auth/me` — Session introspection (`customer` or `admin`).
- `POST /api/auth/logout` — Clear session cookie and increment `tokenVersion`.
- `POST /api/admin/login` & `GET /api/admin/verify` — Admin login & verification.

## 3. Products (`/api/products`)
- `GET /api/products` — Public active products (`PUBLIC_PRODUCT_FIELDS`: `name slug description price category images availability preparationTime`; supports `search` with `escapeRegex`, `page`, `limit`). `includeInactive=true` requires `authenticateAdmin`.
- `GET /api/products/slug/:slug` & `GET /api/products/:id` — Public single product (`PUBLIC_PRODUCT_FIELDS`).
- `POST /api/products`, `PATCH /api/products/:id`, `DELETE /api/products/:id` *(Admin)* — Product management and Cloudinary asset cleanup.

## 4. Orders & Payments (`/api/orders`, `/api/payments`, `/api/admin/orders`)
- `POST /api/orders` *(Optional Customer Auth + `Idempotency-Key`)* — Create order (`DELIVERY`/`PICKUP`, `COD`/`PAY_AT_STORE`/`ONLINE`). Falls back to validated checkout phone/email if authenticated profile lacks them.
- `GET /api/orders/track/:orderNumber?phone=...` — Guest tracking requiring matching order number and phone.
- `GET /api/orders/me` & `GET /api/orders/me/:orderNumber` *(Customer)* — Customer's own orders.
- `GET /api/orders` *(Admin)* — Paginated/filtered order list (`search`, `orderStatus`, `fulfillmentType`, `paymentMethod`, `paymentStatus`, IST `startDate`/`endDate`, `archived`).
- `PATCH /api/orders/:orderNumber/status` & `POST /api/orders/:orderNumber/mark-paid` *(Admin)* — Order status & store-payment updates.
- `POST /api/admin/orders/:id/propose-slot` *(Admin)* — Propose reschedule slot.
- `POST /api/orders/:id/proposal/accept`, `/decline`, `/request-alternative` *(Customer)* — Requires `order.userId` matching authenticated customer (returns `404` for unowned/guest orders).
- `POST /api/orders/:orderNumber/archive` & `/restore` *(Admin)* — Archive/restore orders.
- `POST /api/payments/create-order`, `/retry`, `/verify` — Razorpay order creation, retry, and `timingSafeEqual` HMAC verification.
- `POST /api/payments/webhook` — Raw-body Razorpay webhook (signature verified; CSRF-exempt).

## 5. Custom Cakes, Uploads, Customers, Analytics & WhatsApp
- `POST /api/custom-cake-requests` *(Optional Customer Auth)* — Submit custom cake inquiry (honeypot + idempotency).
- `GET /api/custom-cake-requests/my` & `GET /api/custom-cake-requests/:id` *(Customer/Admin)* — Account-scoped request lookup.
- `GET /api/custom-cake-requests`, `PATCH /:id/status`, `PATCH /:id/propose`, `PATCH /:id/convert` *(Admin)* — Admin workflow (`ObjectId` validated, IST proposal dates).
- `PATCH /api/custom-cake-requests/:id/respond` *(Customer)* — Accept/decline quote.
- `POST /api/upload`, `DELETE /api/upload` *(Admin)* & `POST /api/customer/upload` *(Customer)* — Cloudinary uploads.
- `GET /api/admin/customers`, `PATCH /api/admin/customers/:id/active` *(Admin)* — Customer directory & activation toggle.
- `GET /api/analytics/*` & `GET /api/admin/inventory/movements` *(Admin)* — Reporting & inventory ledger.
- `GET /api/admin/whatsapp/*`, `POST /api/admin/whatsapp/messages/:id/retry`, `POST/GET /api/whatsapp/webhook` — WhatsApp ops & webhook.
