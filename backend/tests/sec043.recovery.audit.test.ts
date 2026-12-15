import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import crypto from "node:crypto";
import request from "supertest";

import { connectTestDB, clearTestDB, disconnectTestDB } from "./testDatabase.js";
import { NotificationOutbox } from "../src/models/NotificationOutbox.js";
import { Order } from "../src/models/Order.js";
import { Product } from "../src/models/Product.js";
import { RazorpayWebhookEvent } from "../src/models/RazorpayWebhookEvent.js";
import { setRazorpayWebhookIndexReady } from "../src/config/razorpayWebhookIndexReadiness.js";
import paymentRoutes from "../src/routes/paymentRoutes.js";
import {
  claimJob,
  enqueueNotification,
  markFailed,
  processJob,
} from "../src/services/notificationOutboxService.js";
import * as emailService from "../src/services/emailService.js";

function createWebhookTestApp() {
  const app = express();
  app.use(
    "/api/payments/webhook",
    express.raw({ type: "application/json" }),
    (req, _res, next) => {
      if (Buffer.isBuffer(req.body)) {
        (req as unknown as { rawBody?: string }).rawBody = req.body.toString("utf8");
      }
      next();
    },
  );
  app.use(express.json());
  app.use("/api/payments", paymentRoutes);
  return app;
}

function signWebhookPayload(rawBody: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
}

describe("SEC-043 outbox and webhook failure-recovery audit tests", () => {
  const app = createWebhookTestApp();

  beforeAll(async () => {
    process.env.JWT_SECRET = "test-jwt-secret-that-is-at-least-32-chars-long";
    process.env.OTP_SECRET = "test-otp-secret-that-is-at-least-16-chars";
    process.env.OUTBOX_PAYLOAD_KEY = "test-outbox-payload-key-at-least-32-chars";
    process.env.RAZORPAY_WEBHOOK_SECRET = "test_webhook_secret_sec043";
    setRazorpayWebhookIndexReady(true);
    await connectTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();
    vi.restoreAllMocks();
    setRazorpayWebhookIndexReady(true);
  });

  afterAll(async () => {
    await disconnectTestDB();
  });

  it("clears encrypted OTP params when PASSWORD_RESET_OTP transitions to DEAD_LETTER", async () => {
    const enqueued = await enqueueNotification({
      idempotencyKey: "sec043:deadletter-otp",
      channel: "EMAIL",
      recipient: "dl-reset@example.com",
      eventType: "PASSWORD_RESET_OTP",
      params: ["secret-otp-payload"],
      maxAttempts: 1,
    });
    expect(enqueued.enqueued).toBe(true);

    const job = await claimJob("worker-dl-1");
    expect(job).toBeTruthy();

    const outcome = await markFailed(job!._id, "worker-dl-1", "Permanent rejection");
    expect(outcome).toBe("dead_letter");

    const stored = await NotificationOutbox.findById(job!._id).lean();
    expect(stored?.status).toBe("DEAD_LETTER");
    expect(stored?.params ?? []).toEqual([]);
  });

  it("marks non-OTP ORDER_PLACED email job RECONCILIATION_REQUIRED when provider accepted but markSent fails", async () => {
    await enqueueNotification({
      idempotencyKey: "sec043:order-email-reconcile",
      channel: "EMAIL",
      recipient: "order-email@example.com",
      eventType: "ORDER_PLACED",
      params: [
        "order-email@example.com",
        "Customer Name",
        "SV-SEC043-1",
        "ORDER_PLACED",
        "PLACED",
        "Order details",
        "evt-sec043-order-1",
      ],
      orderNumber: "SV-SEC043-1",
    });

    const job = await claimJob("worker-order-email");
    expect(job).toBeTruthy();

    vi.spyOn(emailService, "sendCustomerOrderEmailOnce").mockResolvedValue(true);
    // Simulate stale ownership / concurrent claim right before markSent persists SENT
    const origUpdateOne = NotificationOutbox.updateOne.bind(NotificationOutbox);
    const updateSpy = vi
      .spyOn(NotificationOutbox, "updateOne")
      .mockImplementationOnce((async () => ({ matchedCount: 0, modifiedCount: 0 })) as any)
      .mockImplementation(origUpdateOne as any);

    await processJob(job!);
    updateSpy.mockRestore();

    const stored = await NotificationOutbox.findById(job!._id).lean();
    expect(stored?.status).toBe("RECONCILIATION_REQUIRED");
    expect(stored?.reconciliationCode).toBe("EMAIL_PROVIDER_ACCEPTED_SENT_PERSISTENCE_FAILED");
  });

  it("marks Razorpay webhook event FAILED on processing error and allows clean reclaim on retry", async () => {
    const product = await Product.create({
      name: "Webhook Recovery Cake",
      slug: `webhook-recovery-cake-${Date.now()}`,
      description: "Test",
      price: 500,
      cost: 200,
      category: "Cakes",
      stock: 5,
      preparationTime: 60,
      availability: "AVAILABLE",
      active: true,
    });

    const order = await Order.create({
      orderNumber: `SV-WH-${Date.now()}`,
      customer: { name: "Test", email: "wh@example.com", phone: "9876543210" },
      customerName: "Test",
      phone: "9876543210",
      fulfillmentType: "PICKUP",
      scheduledDate: "2027-01-15",
      scheduledTime: "10:00 AM - 12:00 PM",
      paymentMethod: "ONLINE",
      paymentStatus: "PENDING",
      orderStatus: "PLACED",
      inventoryStatus: "RESERVED",
      razorpayOrderId: "order_sec043_wh_1",
      razorpayOrderIds: ["order_sec043_wh_1"],
      items: [
        {
          productId: product._id,
          productName: product.name,
          variantId: "default",
          quantity: 1,
          unitPrice: 500,
          itemTotal: 500,
          totalPrice: 500,
        },
      ],
      subtotal: 500,
      deliveryFee: 0,
      totalAmount: 500,
    } as any);

    const payload = JSON.stringify({
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_sec043_wh_1",
            order_id: "order_sec043_wh_1",
            amount: 50000,
            currency: "INR",
          },
        },
      },
    });
    const sig = signWebhookPayload(payload, process.env.RAZORPAY_WEBHOOK_SECRET!);

    // Inject transient DB error during Order.findOne inside markOrderPaid
    const origFindOne = Order.findOne.bind(Order);
    const findSpy = vi
      .spyOn(Order, "findOne")
      .mockImplementationOnce(() => {
        throw new Error("Transient   DB\nfailure   during   capture");
      })
      .mockImplementation(origFindOne as any);

    const firstRes = await request(app)
      .post("/api/payments/webhook")
      .set("Content-Type", "application/json")
      .set("x-razorpay-signature", sig)
      .set("x-razorpay-event-id", "evt_sec043_retry_1")
      .send(payload);

    findSpy.mockRestore();
    expect(firstRes.status).toBe(500);

    const failedLedger = await RazorpayWebhookEvent.findOne({ eventId: "evt_sec043_retry_1" }).lean();
    expect(failedLedger?.processingStatus).toBe("FAILED");
    expect(failedLedger?.lastError).toBe("Transient DB failure during capture");

    // Retry same webhook event: FAILED ledger entry should be reclaimed and succeed
    const retryRes = await request(app)
      .post("/api/payments/webhook")
      .set("Content-Type", "application/json")
      .set("x-razorpay-signature", sig)
      .set("x-razorpay-event-id", "evt_sec043_retry_1")
      .send(payload);

    expect(retryRes.status).toBe(200);
    expect(retryRes.body).toEqual({ received: true });

    const processedLedger = await RazorpayWebhookEvent.findOne({ eventId: "evt_sec043_retry_1" }).lean();
    expect(processedLedger?.processingStatus).toBe("PROCESSED");
    expect(processedLedger?.attemptCount).toBe(2);

    const updatedOrder = await Order.findById(order._id).lean();
    expect(updatedOrder?.paymentStatus).toBe("PAID");
    expect(updatedOrder?.orderStatus).toBe("PAYMENT_CONFIRMED");
  });
});
