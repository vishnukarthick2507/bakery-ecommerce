# Bluebell Bakehouse — Admin User Guide

## 1. Signing In
- Navigate to `/admin/login` and sign in with your administrator credentials.
- Admin sessions use an HTTP-only `admin-token` cookie separate from customer accounts.

## 2. Managing Products & Stock (`/admin/products`, `/admin/inventory`)
- Create or edit products with name, slug, description, category, price, internal cost, stock, reorder level, preparation time, active toggle, and Cloudinary images.
- Internal inventory fields (`stock`, `cost`, `reorderLevel`, `leadTimeDays`) are visible to admins only and automatically stripped from public catalog APIs.
- Use `/admin/inventory` to review `InventoryMovement` ledger entries (`RESERVED`, `COMMITTED`, `RELEASED`, `MANUAL_ADJUSTMENT`).

## 3. Managing Orders & Payments (`/admin/orders`, `/admin/payments`)
- Filter orders by search term (order number, customer name, phone), status, fulfillment type, payment method/status, date range (IST), or **Active / Archived** tab.
- Advance order statuses along valid transitions (`PLACED` -> `CONFIRMED` -> `PREPARING` -> `READY` / `READY_FOR_PICKUP` -> `OUT_FOR_DELIVERY` / `COLLECTED` -> `DELIVERED`, or `CANCELLED`).
- For `PAY_AT_STORE` orders with `PENDING` payment, click **Mark Paid** once payment is collected in-store.
- Use **Reschedule Order** to propose a new slot with a reason and customer response window; if the customer requests an alternative slot, an alert banner lets you respond directly.
- Review Razorpay order/payment IDs and any `REVIEW_REQUIRED` reconciliation alerts in `/admin/payments` and `/admin/orders`.

## 4. Custom Cakes, Customers, Settings & WhatsApp
- **`/admin/custom-cakes`:** Search requests (250ms auto-refresh, resets to page 1), propose a price + delivery date/time + notes, update status, and convert customer-confirmed requests into `PAY_AT_STORE` orders.
- **`/admin/customers`:** Review customer order metrics and activate/deactivate customer accounts.
- **`/admin/settings`:** Toggle `onlineOrdersEnabled`, `deliveryEnabled`, `pickupEnabled`, update `closedMessage`, schedule or clear `reopenAt`, and set or clear `codMaxAmount`.
- **`/admin/whatsapp`:** Inspect outbox delivery status (`PENDING`, `SENT`, `RETRYING`, `DEAD_LETTER`, `RECONCILIATION_REQUIRED`), consent records, and retry eligible failed jobs. *(Note: Meta templates must be approved and enabled before live sending.)*
