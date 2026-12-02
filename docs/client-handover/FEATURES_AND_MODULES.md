# Bluebell Bakehouse — Features and Modules

## 1. Customer Storefront (`app/`, `components/`)
- **Homepage & Navigation (`app/page.tsx`, `components/layout/`):** Brand showcase, featured categories, navigation header with cart badge and account links.
- **Catalog & Product Detail (`app/products/page.tsx`, `app/products/[slug]/page.tsx`, `components/products/products-browser.tsx`, `components/product/product-detail-client.tsx`):** Live search, category/availability/price filters, sort options, and stock/availability states (`AVAILABLE`, `OUT_OF_STOCK`, `DISCONTINUED`, plus safe handling for unknown/sanitized public stock).
- **Cart (`app/cart/page.tsx`, `components/cart/cart-provider.tsx`):** Persistent client cart reconciled against live `/api/products` catalog data so removed/unavailable products do not create phantom totals.
- **Checkout (`app/checkout/page.tsx`):** Multi-step flow (`Your details` -> `Delivery or pickup` -> `Date & time` -> `Payment` -> `Confirm`), guest or authenticated checkout, COD max-amount enforcement, Pay at Store (`PAY_AT_STORE`), Razorpay online checkout with retry support, and optional WhatsApp opt-in consent.
- **Order Tracking (`app/track/page.tsx`, `app/account/orders/`):** Public guest tracking by order number + phone, plus authenticated customer order history and reschedule proposal accept/decline/alternative-slot responses.
- **Custom Cakes (`app/custom-cake/page.tsx`, `components/custom-cake/custom-cake-form.tsx`):** Multi-step bespoke cake inquiry with optional Cloudinary image upload (authenticated) or URL, guest/account tracking, and customer quote acceptance/decline.

## 2. Customer Authentication (`app/account/`, `backend/src/controllers/customerAuthController.ts`)
- Email/password registration with OTP verification (`PendingRegistration`), login, logout, Google OAuth sign-in, profile edit, forgot/reset password via OTP, and password change (invalidating prior sessions via `tokenVersion`).
- Deactivated (`active: false`) accounts are blocked from both password and Google OAuth sign-in.

## 3. Admin Portal (`app/admin/`, `backend/src/routes/`)
- **Dashboard & Analytics (`app/admin/page.tsx`, `app/admin/analytics/*`):** Sales, revenue, payment breakdown, fulfillment breakdown, top products/customers, low-stock alerts, and financial/inventory/customer reports.
- **Products & Inventory (`app/admin/products/page.tsx`, `app/admin/inventory/page.tsx`):** Product CRUD, Cloudinary image upload/cleanup, stock adjustments with `InventoryMovement` audit ledger.
- **Orders & Payments (`app/admin/orders/page.tsx`, `app/admin/payments/page.tsx`):** Order search/filters (IST dates, status, fulfillment, payment method/status), status transitions, `PAY_AT_STORE` mark-paid, slot reschedule proposals, archive/restore, and Razorpay reconciliation flags.
- **Custom Cakes (`app/admin/custom-cakes/page.tsx`):** Debounced search, status management, price/date/time proposals, and idempotent conversion of accepted requests to `PAY_AT_STORE` orders.
- **Customers, Settings & WhatsApp (`app/admin/customers/page.tsx`, `app/admin/settings/page.tsx`, `app/admin/whatsapp/page.tsx`):** Customer activation toggle, store open/closed/delivery/pickup/reopenAt/codMaxAmount settings, and WhatsApp outbox/consent/template monitoring.
