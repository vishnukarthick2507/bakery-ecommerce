import crypto from "node:crypto";
import type { Request, Response } from "express";
import mongoose from "mongoose";
import { z } from "zod";

import { Order, type IOrder } from "../models/Order.js";
import type { AuthRequest } from "../middleware/auth.js";
import { Settings } from "../models/Settings.js";
import {
  InventoryUnavailableError,
  reserveInventory,
  restoreInventory,
} from "../services/inventory.js";
import { ONLINE_RESERVATION_TTL_MS } from "../services/inventoryExpiry.js";
import { recalculateCustomerMetrics } from "../services/customerMetrics.js";
import { notifyCustomerOrder, orderEmailDetails } from "../services/customerOrderNotifications.js";
import {
  getRazorpayClient,
  getRazorpayKeyId,
  getRazorpayKeySecret,
} from "../services/razorpay.js";
import { isUatExternalSideEffectsBlocked } from "../config/uatSafeMode.js";
import { isStagingExternalSideEffectsBlocked } from "../config/stagingSafeMode.js";
import { logUatSuppressed } from "../services/uatSafetyLog.js";
import { logger } from "../lib/logger.js";
import { RazorpayWebhookEvent } from "../models/RazorpayWebhookEvent.js";
import {
  getRazorpayWebhookIndexStatus,
} from "../config/razorpayWebhookIndexReadiness.js";

const RAZORPAY_WEBHOOK_PROCESSING_LEASE_MS = 2 * 60 * 1000;
const RAZORPAY_WEBHOOK_EVENT_ID_MAX_LENGTH = 256;

function sanitizeWebhookError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.replace(/\s+/g, " ").trim().slice(0, 500) || "Webhook processing failed";
}

function getRazorpayWebhookEventId(req: Request): string | undefined {
  const raw = req.get("x-razorpay-event-id");
  if (typeof raw !== "string") return undefined;
  const value = raw.trim();
  if (!value || value.length > RAZORPAY_WEBHOOK_EVENT_ID_MAX_LENGTH) return undefined;
  return value;
}

/*
|--------------------------------------------------------------------------
| VALIDATION SCHEMAS
|--------------------------------------------------------------------------
| The browser only ever sends identifiers and the Razorpay signature.
| The payable amount is ALWAYS read from MongoDB — never from the request.
|--------------------------------------------------------------------------
*/

const createPaymentOrderSchema = z.object({
  orderNumber: z.string().trim().min(1),
});

const verifyPaymentSchema = z.object({
  razorpay_order_id: z.string().trim().min(1),
  razorpay_payment_id: z.string().trim().min(1),
  razorpay_signature: z.string().trim().min(1),
});

function toPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

function verifySignature(
  payload: string,
  signature: string,
  secret: string,
): boolean {
  const expected = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("hex");

  const expectedBuffer = Buffer.from(expected, "utf8");
  const signatureBuffer = Buffer.from(signature, "utf8");

  if (expectedBuffer.length !== signatureBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(
    expectedBuffer,
    signatureBuffer,
  );
}

export async function markOrderPaid(
  razorpayOrderId: string,
  razorpayPaymentId: string,
  capturedAmountPaise?: number,
  capturedCurrency?: string,
): Promise<void> {
  const session = await mongoose.startSession();
  let notificationOrder: IOrder | undefined;
  let notificationEventId: string | undefined;
  try {
    const transactionResult = await session.withTransaction(async () => {
      const order = await Order.findOne({
        paymentMethod: "ONLINE",
        $or: [{ razorpayOrderId }, { razorpayOrderIds: razorpayOrderId }],
      }).session(session);
      if (!order) return null;

      const capturedPaymentIds = order.razorpayPaymentIds ?? [];
      const wasPending = order.paymentStatus === "PENDING";
      const previouslyFailed = order.paymentStatus === "FAILED";

      // Defensive capture validation (webhook payload fields only when supplied).
      // Never invent missing values: absence is documented limitation, not a mismatch.
      const expectedAmountPaise = toPaise(order.totalAmount);
      const hasAmount = typeof capturedAmountPaise === "number" && Number.isSafeInteger(capturedAmountPaise) && capturedAmountPaise > 0;
      const hasCurrency = typeof capturedCurrency === "string" && capturedCurrency.trim().length > 0;
      const amountMismatch = !hasAmount || capturedAmountPaise !== expectedAmountPaise;
      const currencyMismatch = !hasCurrency || capturedCurrency.trim().toUpperCase() !== "INR";
      const captureMismatch = amountMismatch || currencyMismatch;
      const captureMismatchReason = captureMismatch
        ? `Captured payment amount/currency missing or mismatched (expected ${expectedAmountPaise} INR${hasAmount ? `, received ${capturedAmountPaise}` : ", amount missing or invalid"}${hasCurrency ? ` ${capturedCurrency.trim().toUpperCase()}` : ", currency missing"}); manual reconciliation required.`
        : undefined;

      if (order.paymentStatus === "PAID") {
        const existingIds = [...new Set(capturedPaymentIds)];
        if (
          order.razorpayPaymentId === razorpayPaymentId ||
          existingIds.includes(razorpayPaymentId)
        ) {
          // Same captured payment id: no-op. If capture metadata is present and mismatched,
          // route to reconciliation without marking a clean success.
          if (captureMismatch && order.reconciliationStatus !== "REVIEW_REQUIRED") {
            order.razorpayPaymentIds = existingIds;
            order.reconciliationStatus = "REVIEW_REQUIRED";
            order.reconciliationReason = captureMismatchReason;
            await order.save({ session });
          }
          return null;
        }

        const nextIds = [...new Set([...existingIds, razorpayPaymentId])];
        const nextReason = captureMismatchReason
          ?? "Multiple Razorpay payment IDs were captured for this order; verify the duplicate charge and arrange a refund manually.";
        const stateChanged =
          nextIds.length !== capturedPaymentIds.length ||
          order.reconciliationStatus !== "REVIEW_REQUIRED" ||
          order.reconciliationReason !== nextReason;

        if (!stateChanged) {
          return null;
        }

        order.razorpayPaymentIds = nextIds;
        order.reconciliationStatus = "REVIEW_REQUIRED";
        order.reconciliationReason = nextReason;
        await order.save({ session });
        return null;
      }

      if (!wasPending && !previouslyFailed) return null;

      const supersededAttempt = Boolean(
        order.razorpayOrderId && order.razorpayOrderId !== razorpayOrderId,
      );

      order.razorpayPaymentIds = [...new Set([...capturedPaymentIds, razorpayPaymentId])];

      // Record server-side paid timestamp when first marked PAID.
      if (!order.paidAt) {
        order.paidAt = new Date();
      }

      if (!captureMismatch) {
        order.paymentStatus = "PAID";
        order.razorpayPaymentId = razorpayPaymentId;
      }

      const inventoryUnavailable =
        order.inventoryStatus === "RELEASED" ||
        order.orderStatus === "CANCELLED" ||
        !order.inventoryStatus;

      if (captureMismatch) {
        order.reconciliationStatus = "REVIEW_REQUIRED";
        order.reconciliationReason = captureMismatchReason;
      } else if (previouslyFailed) {
        order.reconciliationStatus = "REVIEW_REQUIRED";
        order.reconciliationReason = "Payment was captured after the attempt had already failed and inventory was released; verify the charge and arrange fulfillment or refund manually.";
      } else if (inventoryUnavailable) {
        order.reconciliationStatus = "REVIEW_REQUIRED";
        order.reconciliationReason = supersededAttempt
          ? "A superseded Razorpay attempt was captured after inventory was released; review stock and arrange fulfillment or refund manually."
          : "Payment captured after inventory was released or could not be verified; review stock and arrange fulfillment or refund manually.";
      } else if (supersededAttempt) {
        order.reconciliationStatus = "REVIEW_REQUIRED";
        order.reconciliationReason =
          "A superseded Razorpay attempt was captured; verify duplicate payments and arrange a refund manually if needed.";
      }

      if (!captureMismatch && !inventoryUnavailable && order.inventoryStatus === "RESERVED") {
        order.inventoryStatus = "COMMITTED";
      }
      if (!captureMismatch && order.orderStatus === "PLACED" && order.inventoryStatus === "COMMITTED") {
        if (order.reconciliationStatus !== "REVIEW_REQUIRED") {
          order.orderStatus = "PAYMENT_CONFIRMED";
        }
      }
      order.reservationExpiresAt = undefined;
      await order.save({ session });
      // Recalculate customer metrics after successful payment confirmation.
      // Best-effort: metrics failure must not invalidate a confirmed payment.
      if (order.userId) {
        try {
          await recalculateCustomerMetrics(order.userId);
        } catch (metricsError) {
          console.error("Customer metrics recalculation failed", {
            reason: metricsError instanceof Error ? metricsError.name : "unknown",
          });
        }
      }
      return wasPending && !inventoryUnavailable && !supersededAttempt && !captureMismatch
        ? { order, paymentId: razorpayPaymentId }
        : null;
    });
    if (transactionResult) {
      notificationOrder = transactionResult.order;
      notificationEventId = `paid:${transactionResult.paymentId}`;
    }
  } finally {
    await session.endSession();
  }
  if (notificationOrder && notificationEventId) {
    void notifyCustomerOrder(
      notificationOrder,
      "PAYMENT_CONFIRMED",
      notificationEventId,
      orderEmailDetails(notificationOrder),
    );
  }
}

export async function markOrderPaymentFailed(
  razorpayOrderId: string,
): Promise<void> {
  const session = await mongoose.startSession();
  let transitionedOrder: IOrder | null = null;

  try {
    transitionedOrder = await session.withTransaction(async () => {
      const order = await Order.findOne({
        paymentMethod: "ONLINE",
        $or: [{ razorpayOrderId }, { razorpayOrderIds: razorpayOrderId }],
        paymentStatus: "PENDING",
      }).session(session);
      if (!order) return null;
      if (order.razorpayOrderId !== razorpayOrderId) return null;

      if (order.inventoryStatus === "RESERVED") {
        await restoreInventory(session, order.items.filter((i) => i.productId) as any);
        order.inventoryStatus = "RELEASED";
      }
      order.reservationExpiresAt = undefined;
      order.paymentStatus = "FAILED";
      await order.save({ session });

      if (order.userId) {
        try {
          await recalculateCustomerMetrics(order.userId);
        } catch (metricsError) {
          console.error("Customer metrics recalculation failed", {
            reason: metricsError instanceof Error ? metricsError.name : "unknown",
          });
        }
      }

      return order;
    });
  } finally {
    await session.endSession();
  }

  if (transitionedOrder) {
    // Distinct transactional WhatsApp event: genuine current-attempt PENDING -> FAILED only.
    // Idempotent by stable payment-attempt identifier; best-effort and non-blocking.
    void notifyCustomerOrder(
      transitionedOrder,
      "PAYMENT_FAILED",
      `payment-failed:${razorpayOrderId}`,
      orderEmailDetails(transitionedOrder),
      transitionedOrder.paymentStatus,
    );
  }
}

/*
|--------------------------------------------------------------------------
| SHARED RAZORPAY ATTEMPT
|--------------------------------------------------------------------------
| Creates a new Razorpay order attempt for an already-validated order.
| Re-reserves inventory if it was released (e.g. after a failed payment),
| resets payment state to PENDING, refreshes the reservation TTL, creates a
| Razorpay order, and records the attempt on the order.
*/

async function createRazorpayAttempt(
  order: IOrder,
): Promise<{
  razorpayOrderId: string;
  amount: number;
  currency: string;
  keyId: string | null;
  orderNumber: string;
  totalAmount: number;
}> {
  // If inventory was released (e.g. after a failed payment), re-reserve it
  // and reset the payment state so a new Razorpay attempt can be made.
  if (
    order.inventoryStatus !== "RESERVED" &&
    order.inventoryStatus !== "COMMITTED"
  ) {
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const retryOrder = await Order.findById(order._id).session(session);
        if (!retryOrder || retryOrder.paymentStatus === "PAID") {
          throw new Error("Order payment state changed; refresh and try again");
        }
        if (retryOrder.inventoryStatus === "RELEASED") {
          await reserveInventory(session, retryOrder.items.filter((i: any) => i.productId) as any);
          retryOrder.inventoryStatus = "RESERVED";
          retryOrder.reconciliationStatus = "NONE";
          retryOrder.reconciliationReason = undefined;
        }
        retryOrder.paymentStatus = "PENDING";
        retryOrder.reservationExpiresAt = new Date(
          Date.now() + ONLINE_RESERVATION_TTL_MS,
        );
        await retryOrder.save({ session });
        order = retryOrder;
      });
    } catch (error) {
      if (error instanceof InventoryUnavailableError) {
        throw error;
      }
      throw error;
    } finally {
      await session.endSession();
    }
  } else {
    // Already reserved/committed — reset payment state and refresh TTL
    // for a fresh payment attempt.
    order.paymentStatus = "PENDING";
    order.reservationExpiresAt = new Date(
      Date.now() + ONLINE_RESERVATION_TTL_MS,
    );
    await order.save();
  }

  // Amount comes from MongoDB only — never from the browser.
  if (order.paymentMethod !== "ONLINE") {
    throw new Error("Only online orders can create a Razorpay payment");
  }
    const amount = toPaise(order.totalAmount);

  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error("Order amount is invalid");
  }

  let razorpayOrder;
  try {
    razorpayOrder = await getRazorpayClient().orders.create({
      amount,
      currency: "INR",
      receipt: order.orderNumber,
      notes: {
        orderNumber: order.orderNumber,
      },
    });
  } catch (razorpayError) {
    console.error("Razorpay order creation failed:", razorpayError);

    throw new Error(
      "Unable to start online payment right now. Please try again or choose Cash on Delivery.",
    );
  }

  const updatedOrder = await Order.findOneAndUpdate(
    {
      _id: order._id,
      paymentStatus: "PENDING",
      paymentMethod: "ONLINE",
      inventoryStatus: "RESERVED",
      orderStatus: { $ne: "CANCELLED" },
    },
    {
      $set: {
        razorpayOrderId: razorpayOrder.id,
        reservationExpiresAt: new Date(Date.now() + ONLINE_RESERVATION_TTL_MS),
      },
      $addToSet: {
        razorpayOrderIds: razorpayOrder.id,
      },
    },
    { returnDocument: "after", runValidators: true },
  );

  if (!updatedOrder) {
    // Remote Razorpay order was created but could not be attached to the local order.
    // Log only non-secret identifiers for manual reconciliation; do not claim attachment success.
    logger.error("Razorpay order created remotely but local order attachment failed", {
      orderNumber: order.orderNumber,
      razorpayOrderId: razorpayOrder.id,
      reason: "local_order_state_not_attachable",
    });
    throw new Error("Order is no longer available for payment");
  }

  const keyId = getRazorpayKeyId();
  return {
    razorpayOrderId: razorpayOrder.id,
    amount,
    currency: "INR",
    keyId,
    orderNumber: updatedOrder.orderNumber,
    totalAmount: updatedOrder.totalAmount,
  };
};

/*
|--------------------------------------------------------------------------
| CREATE RAZORPAY ORDER
|--------------------------------------------------------------------------
| POST /api/payments/create-order
| Body: { "orderNumber": "SV-12345678-1234" }
|--------------------------------------------------------------------------
*/

export const createPaymentOrder = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    if (isUatExternalSideEffectsBlocked() || isStagingExternalSideEffectsBlocked()) {
      logUatSuppressed("razorpay.create_payment_order");
      if (isStagingExternalSideEffectsBlocked()) console.info("[STAGING_SAFE_MODE] Suppressed external side effect: razorpay.create_payment_order");
      res.status(403).json({
        message: isStagingExternalSideEffectsBlocked()
          ? "Live Razorpay payment operations are blocked in STAGING_SAFE_MODE."
          : "Live Razorpay payment operations are blocked in UAT_SAFE_MODE.",
        code: isStagingExternalSideEffectsBlocked()
          ? "STAGING_SAFE_MODE_EXTERNAL_BLOCKED"
          : "UAT_SAFE_MODE_EXTERNAL_BLOCKED",
      });
      return;
    }
    const parsed =
      createPaymentOrderSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        message: "Invalid payment request",
      });
      return;
    }

    const keyId = getRazorpayKeyId();

    if (!keyId || !getRazorpayKeySecret()) {
      res.status(503).json({
        message:
          "Online payments are not configured yet. Please choose Cash on Delivery.",
      });
      return;
    }

    let order = await Order.findOne({
      orderNumber: parsed.data.orderNumber
        .trim()
        .toUpperCase(),
    });

    if (!order) {
      res.status(404).json({
        message: "Order not found",
      });
      return;
    }

    if (order.userId && order.userId.toString() !== req.customer?.id) {
      res.status(404).json({ message: "Order not found" });
      return;
    }

    /*
    |--------------------------------------------------------------------------
    | ONLINE ORDERING SETTINGS ENFORCEMENT (Feature 3 + Phase 3)
    |--------------------------------------------------------------------------
    | A customer must not bypass the ordering switch via the payment endpoint.
    | If online ordering is OFF, reject starting a NEW payment attempt.
    | But an order that already has a Razorpay attempt (created while ordering
    | was ON) can still be retried/completed — do not strand it.
    |--------------------------------------------------------------------------
    */

    const settings = await Settings.getSingleton();
    if (!settings.onlineOrdersEnabled && !order.razorpayOrderId) {
      res.status(403).json({
        message:
          settings.closedMessage || "Online ordering is currently disabled.",
      });
      return;
    }

    if (order.paymentMethod !== "ONLINE") {
      res.status(400).json({
        message:
          "This order is not an online payment order",
      });
      return;
    }

    if (order.orderStatus === "CANCELLED") {
      res.status(400).json({
        message: "This order has been cancelled",
      });
      return;
    }

    if (order.paymentStatus === "PAID") {
      res.status(400).json({
        message: "This order has already been paid",
      });
      return;
    }

    let result;
    try {
      result = await createRazorpayAttempt(order);
    } catch (error) {
      if (error instanceof InventoryUnavailableError) {
        res.status(400).json({ message: "This order can no longer reserve its items" });
        return;
      }
      const err = error as Error;
      if (err.message === "Order is no longer available for payment") {
        res.status(409).json({ message: "Order is no longer available for payment" });
        return;
      }
      if (
        err.message ===
        "Unable to start online payment right now. Please try again or choose Cash on Delivery."
      ) {
        res.status(502).json({ message: err.message });
        return;
      }
      throw error;
    }

    res.status(200).json(result);
  } catch (error) {
    console.error("Create payment order failed:", error);

    res.status(500).json({
      message: "Unable to start payment",
    });
  }
};

/*
|--------------------------------------------------------------------------
| RETRY PAYMENT
|--------------------------------------------------------------------------
| POST /api/payments/retry
| Body: { "orderNumber": "SV-12345678-1234" }
|--------------------------------------------------------------------------
| Creates a new Razorpay attempt for an existing failed/pending online order
| without creating a duplicate customer order.
*/

export const retryPayment = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    if (isUatExternalSideEffectsBlocked() || isStagingExternalSideEffectsBlocked()) {
      logUatSuppressed("razorpay.retry_payment");
      if (isStagingExternalSideEffectsBlocked()) console.info("[STAGING_SAFE_MODE] Suppressed external side effect: razorpay.retry_payment");
      res.status(403).json({
        message: isStagingExternalSideEffectsBlocked()
          ? "Live Razorpay payment operations are blocked in STAGING_SAFE_MODE."
          : "Live Razorpay payment operations are blocked in UAT_SAFE_MODE.",
        code: isStagingExternalSideEffectsBlocked()
          ? "STAGING_SAFE_MODE_EXTERNAL_BLOCKED"
          : "UAT_SAFE_MODE_EXTERNAL_BLOCKED",
      });
      return;
    }
    const parsed =
      createPaymentOrderSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        message: "Invalid payment request",
      });
      return;
    }

    const keyId = getRazorpayKeyId();

    if (!keyId || !getRazorpayKeySecret()) {
      res.status(503).json({
        message:
          "Online payments are not configured yet. Please choose Cash on Delivery.",
      });
      return;
    }

    let order = await Order.findOne({
      orderNumber: parsed.data.orderNumber
        .trim()
        .toUpperCase(),
    });

    if (!order) {
      res.status(404).json({
        message: "Order not found",
      });
      return;
    }

    if (order.userId && order.userId.toString() !== req.customer?.id) {
      res.status(404).json({ message: "Order not found" });
      return;
    }

    if (order.paymentMethod !== "ONLINE") {
      res.status(400).json({
        message:
          "This order is not an online payment order",
      });
      return;
    }

    if (order.orderStatus === "CANCELLED") {
      res.status(400).json({
        message: "This order has been cancelled",
      });
      return;
    }

    if (order.paymentStatus === "PAID") {
      res.status(400).json({
        message: "This order has already been paid",
      });
      return;
    }

    let result;
    try {
      result = await createRazorpayAttempt(order);
    } catch (error) {
      if (error instanceof InventoryUnavailableError) {
        res.status(400).json({ message: "This order can no longer reserve its items" });
        return;
      }
      const err = error as Error;
      if (err.message === "Order is no longer available for payment") {
        res.status(409).json({ message: "Order is no longer available for payment" });
        return;
      }
      if (
        err.message ===
        "Unable to start online payment right now. Please try again or choose Cash on Delivery."
      ) {
        res.status(502).json({ message: err.message });
        return;
      }
      throw error;
    }

    res.status(200).json(result);
  } catch (error) {
    console.error("Retry payment failed:", error);

    res.status(500).json({
      message: "Unable to retry payment",
    });
  }
};

/*
|--------------------------------------------------------------------------
| VERIFY PAYMENT
|--------------------------------------------------------------------------
| POST /api/payments/verify
| Body: Razorpay Checkout handler response
|--------------------------------------------------------------------------
*/

export const verifyPayment = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    if (isUatExternalSideEffectsBlocked() || isStagingExternalSideEffectsBlocked()) {
      logUatSuppressed("razorpay.verify_payment");
      if (isStagingExternalSideEffectsBlocked()) console.info("[STAGING_SAFE_MODE] Suppressed external side effect: razorpay.verify_payment");
      res.status(403).json({
        message: isStagingExternalSideEffectsBlocked()
          ? "Live Razorpay payment verification is blocked in STAGING_SAFE_MODE."
          : "Live Razorpay payment verification is blocked in UAT_SAFE_MODE.",
        code: isStagingExternalSideEffectsBlocked()
          ? "STAGING_SAFE_MODE_EXTERNAL_BLOCKED"
          : "UAT_SAFE_MODE_EXTERNAL_BLOCKED",
      });
      return;
    }
    const parsed =
      verifyPaymentSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        message: "Invalid payment data",
      });
      return;
    }

    const keySecret = getRazorpayKeySecret();

    if (!keySecret) {
      res.status(503).json({
        message: "Online payments are not configured yet.",
      });
      return;
    }

    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    } = parsed.data;

    const order = await Order.findOne({
      $or: [
        { razorpayOrderId: razorpay_order_id },
        { razorpayOrderIds: razorpay_order_id },
      ],
    });

    if (!order) {
      res.status(400).json({
        message: "Payment verification failed",
      });
      return;
    }

    if (order.userId && order.userId.toString() !== req.customer?.id) {
      res.status(404).json({ message: "Order not found" });
      return;
    }

    const isValidSignature = verifySignature(
      `${razorpay_order_id}|${razorpay_payment_id}`,
      razorpay_signature,
      keySecret,
    );

    if (!isValidSignature) {
      console.warn(
        `Payment signature mismatch for order ${order.orderNumber}`,
      );

      res.status(400).json({
        message:
          "Payment verification failed. If any money was deducted, it will be refunded automatically.",
      });
      return;
    }

    if (order.paymentMethod !== "ONLINE") {
      res.status(400).json({ message: "This order is not an online payment order" });
      return;
    }

    let authoritativePayment: {
      id?: unknown;
      order_id?: unknown;
      status?: unknown;
      amount?: unknown;
      currency?: unknown;
    };
    try {
      authoritativePayment = await getRazorpayClient().payments.fetch(
        razorpay_payment_id,
      ) as typeof authoritativePayment;
    } catch (error) {
      logger.warn("Razorpay payment fetch failed during verification", {
        errorName: error instanceof Error ? error.name : "Error",
      });
      res.status(502).json({
        message: "Unable to verify payment with the payment provider",
      });
      return;
    }

    if (authoritativePayment.id !== razorpay_payment_id) {
      res.status(400).json({ message: "Payment verification failed" });
      return;
    }

    if (authoritativePayment.order_id !== razorpay_order_id) {
      res.status(400).json({ message: "Payment verification failed" });
      return;
    }

    if (authoritativePayment.status !== "captured") {
      res.status(409).json({
        message: "Payment has not been captured",
      });
      return;
    }

    if (
      typeof authoritativePayment.amount !== "number" ||
      !Number.isFinite(authoritativePayment.amount) ||
      typeof authoritativePayment.currency !== "string"
    ) {
      res.status(502).json({
        message: "Unable to verify authoritative payment details",
      });
      return;
    }

    // Duplicate verification with the same already-captured payment is a no-op.
    // It is still reached only after signature and authoritative fetch checks.
    if (order.paymentStatus === "PAID") {
      if (
        order.razorpayPaymentId === razorpay_payment_id ||
        order.razorpayPaymentIds?.includes(razorpay_payment_id)
      ) {
        const expectedAmountPaise = toPaise(order.totalAmount);
        const amountMatches = authoritativePayment.amount === expectedAmountPaise;
        const currencyMatches =
          authoritativePayment.currency.trim().toUpperCase() === "INR";
        if (amountMatches && currencyMatches) {
          res.status(200).json({
            message: "Payment already verified",
            order: {
              orderNumber: order.orderNumber,
              paymentStatus: order.paymentStatus,
              orderStatus: order.orderStatus,
            },
          });
          return;
        }
      }
    }

    await markOrderPaid(
      razorpay_order_id,
      razorpay_payment_id,
      authoritativePayment.amount,
      authoritativePayment.currency,
    );
    const updated = await Order.findById(order._id).lean();
    if (!updated || updated.paymentStatus !== "PAID") {
      res.status(409).json({ message: "Unable to confirm payment state" });
      return;
    }

    res.status(200).json({
      message: updated.reconciliationStatus === "REVIEW_REQUIRED"
        ? "Payment was recorded; this order requires manual reconciliation"
        : "Payment verified successfully",
      order: {
        orderNumber: updated.orderNumber,
        paymentStatus: updated.paymentStatus,
        orderStatus: updated.orderStatus,
        reconciliationStatus: updated.reconciliationStatus,
      },
    });
  } catch (error) {
    console.error("Payment verification failed:", error);

    res.status(500).json({
      message: "Unable to verify payment",
    });
  }
};

type WebhookLedgerClaimResult =
  | { action: "process"; attemptCount: number }
  | { action: "skip"; status: number; body: Record<string, unknown> }
  | { action: "retry_later"; status: number; body: Record<string, unknown> };

async function claimRazorpayWebhookEvent(input: {
  eventId: string;
  eventType: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
}): Promise<WebhookLedgerClaimResult> {
  const now = new Date();
  const leaseExpiresAt = new Date(now.getTime() + RAZORPAY_WEBHOOK_PROCESSING_LEASE_MS);
  const baseSet: Record<string, unknown> = {
    eventType: input.eventType,
    processingStatus: "PROCESSING",
    processingStartedAt: now,
    leaseExpiresAt,
  };
  if (input.razorpayOrderId) baseSet.razorpayOrderId = input.razorpayOrderId;
  if (input.razorpayPaymentId) baseSet.razorpayPaymentId = input.razorpayPaymentId;

  const existing = await RazorpayWebhookEvent.findOne({ eventId: input.eventId }).lean();

  if (existing) {
    if (existing.processingStatus === "PROCESSED") {
      return { action: "skip", status: 200, body: { received: true, duplicate: true } };
    }

    if (existing.processingStatus === "PROCESSING") {
      const leaseActive =
        existing.leaseExpiresAt instanceof Date && existing.leaseExpiresAt.getTime() > now.getTime();
      if (leaseActive) {
        // Active in-flight claim: do not falsely acknowledge as processed.
        // Return retryable non-2xx so Razorpay can retry if the original worker crashes.
        return {
          action: "retry_later",
          status: 409,
          body: { message: "Webhook event is already processing", code: "WEBHOOK_EVENT_PROCESSING" },
        };
      }
    }

    const reclaimableStatuses: Array<"RECEIVED" | "FAILED" | "PROCESSING"> = ["RECEIVED", "FAILED", "PROCESSING"];
    const reclaimed = await RazorpayWebhookEvent.findOneAndUpdate(
      {
        _id: existing._id,
        $or: [
          { processingStatus: { $in: ["RECEIVED", "FAILED"] } },
          { processingStatus: "PROCESSING", leaseExpiresAt: { $lte: now } },
          { processingStatus: "PROCESSING", leaseExpiresAt: { $exists: false } },
        ],
      },
      {
        $set: baseSet,
        $inc: { attemptCount: 1 },
        $unset: { processedAt: 1 },
      },
      { returnDocument: "after" },
    ).lean();

    if (reclaimed) {
      return { action: "process", attemptCount: reclaimed.attemptCount ?? (existing.attemptCount ?? 0) + 1 };
    }

    // Lost race / state changed; re-read once.
    const latest = await RazorpayWebhookEvent.findOne({ eventId: input.eventId }).lean();
    if (latest?.processingStatus === "PROCESSED") {
      return { action: "skip", status: 200, body: { received: true, duplicate: true } };
    }
    if (
      latest?.processingStatus === "PROCESSING" &&
      latest.leaseExpiresAt instanceof Date &&
      latest.leaseExpiresAt.getTime() > now.getTime()
    ) {
      return {
        action: "retry_later",
        status: 409,
        body: { message: "Webhook event is already processing", code: "WEBHOOK_EVENT_PROCESSING" },
      };
    }
    // If it became reclaimable/failed between reads, ask caller to retry later safely.
    return {
      action: "retry_later",
      status: 503,
      body: { message: "Webhook event state changed; retry", code: "WEBHOOK_EVENT_RETRY" },
    };
  }

  try {
    const createData: Record<string, unknown> = {
      eventId: input.eventId,
      eventType: input.eventType,
      processingStatus: "PROCESSING",
      attemptCount: 1,
      receivedAt: now,
      processingStartedAt: now,
      leaseExpiresAt,
    };
    if (input.razorpayOrderId) createData.razorpayOrderId = input.razorpayOrderId;
    if (input.razorpayPaymentId) createData.razorpayPaymentId = input.razorpayPaymentId;

    await RazorpayWebhookEvent.create(createData);
    return { action: "process", attemptCount: 1 };
  } catch (error) {
    const code = (error as { code?: unknown } | null)?.code;
    if (code !== 11000) {
      throw error;
    }
  }

  // Duplicate-key race: re-read and apply the same rules.
  const raced = await RazorpayWebhookEvent.findOne({ eventId: input.eventId }).lean();
  if (!raced) {
    return {
      action: "retry_later",
      status: 503,
      body: { message: "Webhook event claim race; retry", code: "WEBHOOK_EVENT_RETRY" },
    };
  }
  if (raced.processingStatus === "PROCESSED") {
    return { action: "skip", status: 200, body: { received: true, duplicate: true } };
  }
  if (raced.processingStatus === "PROCESSING") {
    const leaseActive =
      raced.leaseExpiresAt instanceof Date && raced.leaseExpiresAt.getTime() > now.getTime();
    if (leaseActive) {
      return {
        action: "retry_later",
        status: 409,
        body: { message: "Webhook event is already processing", code: "WEBHOOK_EVENT_PROCESSING" },
      };
    }
    const reclaimed = await RazorpayWebhookEvent.findOneAndUpdate(
      {
        _id: raced._id,
        $or: [
          { processingStatus: "PROCESSING", leaseExpiresAt: { $lte: now } },
          { processingStatus: "PROCESSING", leaseExpiresAt: { $exists: false } },
        ],
      },
      {
        $set: baseSet,
        $inc: { attemptCount: 1 },
        $unset: { processedAt: 1 },
      },
      { returnDocument: "after" },
    ).lean();
    if (reclaimed) {
      return { action: "process", attemptCount: reclaimed.attemptCount ?? (raced.attemptCount ?? 0) + 1 };
    }
  }
  if (raced.processingStatus === "FAILED" || raced.processingStatus === "RECEIVED") {
    const reclaimed = await RazorpayWebhookEvent.findOneAndUpdate(
      { _id: raced._id, processingStatus: raced.processingStatus },
      { $set: baseSet, $inc: { attemptCount: 1 }, $unset: { processedAt: 1 } },
      { returnDocument: "after" },
    ).lean();
    if (reclaimed) {
      return { action: "process", attemptCount: reclaimed.attemptCount ?? (raced.attemptCount ?? 0) + 1 };
    }
  }
  return {
    action: "retry_later",
    status: 503,
    body: { message: "Webhook event state changed; retry", code: "WEBHOOK_EVENT_RETRY" },
  };
}

export async function markRazorpayWebhookEventProcessed(input: {
  eventId: string;
  attemptCount: number;
}): Promise<boolean> {
  const result = await RazorpayWebhookEvent.updateOne(
    { eventId: input.eventId, processingStatus: "PROCESSING", attemptCount: input.attemptCount },
    {
      $set: {
        processingStatus: "PROCESSED",
        processedAt: new Date(),
      },
      $unset: {
        processingStartedAt: 1,
        leaseExpiresAt: 1,
        lastError: 1,
      },
    },
  );
  return result.matchedCount === 1;
}

export async function markRazorpayWebhookEventFailed(input: {
  eventId: string;
  attemptCount: number;
  error: unknown;
}): Promise<boolean> {
  const result = await RazorpayWebhookEvent.updateOne(
    { eventId: input.eventId, processingStatus: "PROCESSING", attemptCount: input.attemptCount },
    {
      $set: {
        processingStatus: "FAILED",
        lastError: sanitizeWebhookError(input.error),
      },
      $unset: {
        processingStartedAt: 1,
        leaseExpiresAt: 1,
      },
    },
  );
  return result.matchedCount === 1;
}

/*
|--------------------------------------------------------------------------
| WEBHOOK
|--------------------------------------------------------------------------
| POST /api/payments/webhook
| Body arrives RAW (express.raw mounted in server.ts) so the signature
| can be verified against the exact bytes Razorpay sent.
|--------------------------------------------------------------------------
*/

export const handleWebhook = async (
  req: Request,
  res: Response,
): Promise<void> => {
  if (isUatExternalSideEffectsBlocked() || isStagingExternalSideEffectsBlocked()) {
    logUatSuppressed("razorpay.webhook");
    if (isStagingExternalSideEffectsBlocked()) console.info("[STAGING_SAFE_MODE] Suppressed external side effect: razorpay.webhook");
    res.status(403).json({
      message: isStagingExternalSideEffectsBlocked()
          ? "Live Razorpay webhook processing is blocked in STAGING_SAFE_MODE."
          : "Live Razorpay webhook processing is blocked in UAT_SAFE_MODE.",
      code: isStagingExternalSideEffectsBlocked()
        ? "STAGING_SAFE_MODE_EXTERNAL_BLOCKED"
        : "UAT_SAFE_MODE_EXTERNAL_BLOCKED",
    });
    return;
  }

  const webhookSecret =
    process.env.RAZORPAY_WEBHOOK_SECRET?.trim();

  if (!webhookSecret) {
    res.status(503).json({
      message: "Webhook is not configured",
    });
    return;
  }

  const signature = req.get("x-razorpay-signature");

  const rawBody = Buffer.isBuffer(req.body)
    ? req.body.toString("utf8")
    : "";

  if (
    !signature ||
    !rawBody ||
    !verifySignature(rawBody, signature, webhookSecret)
  ) {
    res.status(400).json({
      message: "Invalid webhook signature",
    });
    return;
  }

  const indexStatus = getRazorpayWebhookIndexStatus();
  if (!indexStatus.ready) {
    logger.warn("Razorpay webhook blocked: required eventId unique index not verified", {
      reason: indexStatus.reason,
    });
    res.status(503).json({
      message: "Webhook processing temporarily unavailable",
      code: "RAZORPAY_WEBHOOK_INDEX_NOT_READY",
    });
    return;
  }

  let claimedEventId: string | undefined;
  let claimedAttemptCount: number | undefined;

  try {
    const event = JSON.parse(rawBody);
    const eventType = typeof event?.event === "string" ? event.event : "unknown";
    const entity = event?.payload?.payment?.entity;
    const razorpayOrderId = typeof entity?.order_id === "string" ? entity.order_id : undefined;
    const razorpayPaymentId = typeof entity?.id === "string" ? entity.id : undefined;
    const eventId = getRazorpayWebhookEventId(req);

    if (!eventId) {
      // Missing/unusable event id: retain existing state-based idempotency behavior.
      logger.warn("Razorpay webhook missing x-razorpay-event-id; using state-based idempotency fallback", {
        eventType,
        hasOrderId: Boolean(razorpayOrderId),
        hasPaymentId: Boolean(razorpayPaymentId),
      });
    } else {
      const claim = await claimRazorpayWebhookEvent({
        eventId,
        eventType,
        ...(razorpayOrderId ? { razorpayOrderId } : {}),
        ...(razorpayPaymentId ? { razorpayPaymentId } : {}),
      });
      if (claim.action === "skip") {
        res.status(claim.status).json(claim.body);
        return;
      }
      if (claim.action === "retry_later") {
        res.status(claim.status).json(claim.body);
        return;
      }
      claimedEventId = eventId;
      claimedAttemptCount = claim.attemptCount;
    }

    if (eventType === "payment.captured") {
      if (razorpayOrderId && razorpayPaymentId) {
        const capturedAmountPaise =
          typeof entity?.amount === "number"
            ? entity.amount
            : undefined;
        const capturedCurrency =
          typeof entity?.currency === "string" ? entity.currency : undefined;

        await markOrderPaid(
          razorpayOrderId,
          razorpayPaymentId,
          capturedAmountPaise,
          capturedCurrency,
        );
      }
    } else if (eventType === "payment.failed") {
      if (razorpayOrderId) {
        await markOrderPaymentFailed(razorpayOrderId);
      }
    }
    // Unsupported/unknown event types: no business side effects; durable receipt is
    // acknowledged below (when eventId is present) by marking the ledger PROCESSED.

    if (claimedEventId && claimedAttemptCount !== undefined) {
      const marked = await markRazorpayWebhookEventProcessed({
        eventId: claimedEventId,
        attemptCount: claimedAttemptCount,
      });
      if (!marked) {
        // Stale worker lost ownership (e.g. lease expired and another worker reclaimed).
        // Do not overwrite newer claim state; return retryable non-2xx.
        logger.warn("Razorpay webhook event claim lost before PROCESSED update", {
          eventId: claimedEventId,
          attemptCount: claimedAttemptCount,
        });
        res.status(409).json({
          message: "Webhook event claim lost; retry",
          code: "WEBHOOK_EVENT_CLAIM_LOST",
        });
        return;
      }
    }

    res.status(200).json({ received: true });
  } catch (error) {
    if (claimedEventId && claimedAttemptCount !== undefined) {
      try {
        const markedFailed = await markRazorpayWebhookEventFailed({
          eventId: claimedEventId,
          attemptCount: claimedAttemptCount,
          error,
        });
        if (!markedFailed) {
          logger.warn("Razorpay webhook event claim lost before FAILED update", {
            eventId: claimedEventId,
            attemptCount: claimedAttemptCount,
          });
        }
      } catch (markError) {
        logger.error("Failed to mark Razorpay webhook event as FAILED", {
          eventId: claimedEventId,
          error: sanitizeWebhookError(markError),
        });
      }
    }

    console.error("Razorpay webhook handling failed:", error);

    res.status(500).json({
      message: "Webhook processing failed",
    });
  }
};
