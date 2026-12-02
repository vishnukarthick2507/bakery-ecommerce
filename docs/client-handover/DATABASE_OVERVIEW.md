# Bluebell Bakehouse — Database Overview

**Database:** MongoDB Atlas (Cluster: `BluebellBakehouse`; local tests use `MongoMemoryReplSet` for transaction support)

## Core Mongoose Models (`backend/src/models/`)
1. **`Product`:** Storefront catalog (`name`, `slug`, `description`, `price`, `category`, `images`, `availability`, `preparationTime`, `active`) and admin-only internal fields (`stock`, `cost`, `reorderLevel`, `leadTimeDays`).
2. **`Order`:** Customer snapshot (`userId`, `customer`, `customerName`, `phone`), `items` (with price & cost snapshots), `fulfillmentType` (`DELIVERY`/`PICKUP`), `address`, `scheduledDate`/`scheduledTime`, `requestedSlot`/`confirmedSlot`/`proposedSlot`, `rescheduleProposals[]`, `slotHistory[]`, `paymentMethod` (`COD`/`ONLINE`/`PAY_AT_STORE`), `paymentStatus`, `orderStatus`, `inventoryStatus`, `reconciliationStatus`, `idempotencyKey`/`idempotencyHash`, `isArchived`.
3. **`InventoryMovement`:** Immutable ledger entries linking product stock adjustments, reservations, commits, and releases to orders/admins.
4. **`User` & `Admin`:** Customer accounts (`name`, `email`, `phone`, `passwordHash`, `googleId`, `emailVerified`, `active`, `tokenVersion`) and admin accounts (`username`, `password`, `role`, `tokenVersion`).
5. **`PendingRegistration` & `OtpSession`:** Short-lived registration & OTP verification state with TTL `expiresAt` indexes (plus explicit expired-record cleanup on re-registration).
6. **`CustomCakeRequest` & `CustomCakeSubmissionIdempotency`:** Custom cake inquiries, `userId`, admin quotes (`proposedPrice`, `proposedDeliveryDate`, `proposedDeliveryTime`), `customerConfirmed`, `convertedOrderId`.
7. **`Settings`:** Singleton store configuration (`onlineOrdersEnabled`, `deliveryEnabled`, `pickupEnabled`, `closedMessage`, `reopenAt`, `codMaxAmount`).
8. **`NotificationOutbox`, `WhatsAppMessage`, `WhatsAppConsent`, `WhatsAppNotificationPreference`:** Outbox jobs with lease/retry state, Meta webhook correlation, and opt-in/opt-out consent tracking.
9. **`CustomerMetrics`:** Aggregated customer spend and order counts.
