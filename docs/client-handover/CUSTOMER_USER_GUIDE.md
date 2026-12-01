# Bluebell Bakehouse — Customer User Guide

## 1. Browsing & Adding to Cart
1. Visit `/products` to browse cakes, pastries, breads, cookies, and seasonal items.
2. Use the search bar, category checkboxes, availability filters, price slider, or sort dropdown (`Newest`, `Price: low to high`, `Price: high to low`).
3. Click any item to view details, preparation time, and availability, select quantity, and click **Add to cart**.

## 2. Checking Out (Guest or Signed-In)
1. Open `/cart` to review quantities or remove items, then click **Proceed to Checkout**.
2. **Step 1 — Your details:** Enter your full name, email address (required for guest checkout), and 10-digit Indian mobile number, then click **Continue**.
3. **Step 2 — Delivery or pickup:** Choose Delivery (enter address, city, and 6-digit pincode) or Store Pickup.
4. **Step 3 — Date & time:** Pick today or a future date and an available bakery time slot (IST).
5. **Step 4 — Payment:** Select **Cash on Delivery** (subject to configured COD limit), **Pay at Store** (for pickup), or **Online Payment** (Razorpay). Optionally opt in to WhatsApp updates.
6. **Step 5 — Confirm:** Review your summary and click **Place Order** (or **Place Order & Pay Online**). Save your generated `SV-...` order number.

## 3. Tracking Orders & Responding to Reschedules
- **Guests:** Go to `/track`, enter your order number and phone number used at checkout to view live status and payment method.
- **Signed-in customers:** Go to `/account/orders` to view all linked orders. If the bakery proposes a new delivery/pickup slot, you can **Accept**, **Decline**, or **Request Alternative Time** directly from the order detail page.

## 4. Custom Cake Requests & Account Management
- Visit `/custom-cake` to submit flavour, weight, theme, event date, budget, and optional inspiration image.
- Sign in at `/account/login` (email/password or Google) to view custom cake proposals at `/account/custom-cake-requests` and accept or decline quotes.
- Manage your profile (`/account/edit-profile`), password (`/account/change-password`, which signs you out to log in again cleanly), or recover access via `/account/forgot-password`.
