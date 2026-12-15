import crypto from "node:crypto";
import { beforeAll, beforeEach, afterAll, describe, expect, it, vi } from "vitest";
import request from "supertest";
import express from "express";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";

// Test environment variables must be set before modules that read them load.
process.env.JWT_SECRET = "test-secret-that-is-at-least-32-characters-long";
process.env.RAZORPAY_KEY_ID = "rzp_test_mock";
process.env.RAZORPAY_KEY_SECRET = "mock_secret";
process.env.RAZORPAY_WEBHOOK_SECRET = "mock_webhook_secret";

// Mock Razorpay client before importing payment controller.
const mockOrdersCreate = vi.fn();
const mockPaymentsFetch = vi.fn();
const customerNotificationMock = vi.fn();
vi.mock("../src/services/customerOrderNotifications.js", () => ({
  notifyCustomerOrder: (...args: unknown[]) => customerNotificationMock(...args),
  orderEmailDetails: () => "mock order details",
}));
vi.mock("../src/services/razorpay.js", () => ({
  getRazorpayClient: vi.fn(() => ({
    orders: { create: mockOrdersCreate },
    payments: { fetch: mockPaymentsFetch },
  })),
  getRazorpayKeyId: vi.fn().mockReturnValue("rzp_test_mock"),
  getRazorpayKeySecret: vi.fn().mockReturnValue("mock_secret"),
}));

import { Order } from "../src/models/Order.js";
import { Product } from "../src/models/Product.js";
import { User } from "../src/models/User.js";
import { RazorpayWebhookEvent } from "../src/models/RazorpayWebhookEvent.js";
import { InventoryMovement } from "../src/models/InventoryMovement.js";
import {
  markRazorpayWebhookEventFailed,
  markRazorpayWebhookEventProcessed,
} from "../src/controllers/paymentController.js";
import {
  markRazorpayWebhookIndexNotReady,
  refreshRazorpayWebhookIndexStatus,
} from "../src/config/razorpayWebhookIndexReadiness.js";
import paymentRoutes from "../src/routes/paymentRoutes.js";
import orderRoutes from "../src/routes/orderRoutes.js";
import { expireOnlineReservations } from "../src/services/inventoryExpiry.js";
import {
  clearTestDB,
  disconnectTestDB,
} from "./testDatabase.js";

let mongoServer: MongoMemoryServer;

function createTestApp() {
  const app = express();

  // Raw body parser for webhook MUST run before express.json() so req.body
  // stays a Buffer for signature verification.
  app.use(
    "/api/payments/webhook",
    express.raw({ type: "application/json" }),
  );

  app.use(express.json());

  app.use("/api/payments", paymentRoutes);
  app.use("/api/orders", orderRoutes);

  return app;
}

const app = createTestApp();

function makeCustomerToken(
  customerId: string | mongoose.Types.ObjectId,
  tokenVersion = 0,
): string {
  return jwt.sign(
    { customerId, accountType: "CUSTOMER", tokenVersion },
    process.env.JWT_SECRET!,
    { expiresIn: "7d" },
  );
}

let userCounter = 0;

async function createTestUser(overrides: Record<string, unknown> = {}) {
  userCounter += 1;
  return User.create({
    name: "Test User",
    email: `test${userCounter}-${Date.now()}@example.com`,
    phone: `9${String(userCounter).padStart(9, "0")}`,
    passwordHash: await bcrypt.hash("Password123", 10),
    active: true,
    tokenVersion: 0,
    ...overrides,
  });
}

async function createTestProduct(overrides: Record<string, unknown> = {}) {
  return Product.create({
    name: "Test Product",
    slug: `test-product-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    description: "A test product",
    price: 100,
    category: "Test",
    stock: 50,
    availability: "AVAILABLE",
    preparationTime: 30,
    active: true,
    ...overrides,
  });
}

function makeOrderNumber(): string {
  return `SV-TEST-${Date.now()}-${Math.floor(Math.random() * 9000 + 1000)}`;
}

async function createTestOrder(
  overrides: Record<string, unknown> = {},
  userId?: mongoose.Types.ObjectId,
) {
  const product = await createTestProduct();
  const order = await Order.create({
    orderNumber: makeOrderNumber(),
    idempotencyKey: `idem-${Date.now()}`,
    idempotencyHash: "test-hash",
    userId,
    customer: {
      name: "Test Customer",
      email: "customer@example.com",
      phone: "9876543210",
    },
    customerName: "Test Customer",
    phone: "9876543210",
    fulfillmentType: "PICKUP",
    scheduledDate: "2026-11-01",
    scheduledTime: "10:00 AM - 12:00 PM",
    paymentMethod: "ONLINE",
    paymentStatus: "PENDING",
    inventoryStatus: "RESERVED",
    orderStatus: "PLACED",
    items: [
      {
        productId: product._id,
        productName: product.name,
        variantId: "default",
        quantity: 1,
        unitPrice: product.price,
        itemTotal: product.price,
        totalPrice: product.price,
      },
    ],
    subtotal: product.price,
    deliveryFee: 0,
    totalAmount: product.price,
    ...overrides,
  } as any);

  // Reduce product stock to simulate reservation
  await Product.findByIdAndUpdate(product._id, {
    $inc: { stock: -1 },
  });

  return { order, product };
}

function makeRazorpaySignature(
  orderId: string,
  paymentId: string,
  secret = "mock_secret",
): string {
  return crypto
    .createHmac("sha256", secret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
}

function makeWebhookSignature(
  payload: string,
  secret = "mock_webhook_secret",
): string {
  return crypto.createHmac("sha256", secret).update(payload).digest("hex");
}

function postCapturedWebhook(
  razorpayOrderId: string,
  razorpayPaymentId: string,
  eventId: string,
  amountPaise: number,
) {
  const payload = JSON.stringify({
    event: "payment.captured",
    payload: {
      payment: {
        entity: {
          order_id: razorpayOrderId,
          id: razorpayPaymentId,
          amount: amountPaise,
          currency: "INR",
        },
      },
    },
  });
  return request(app)
    .post("/api/payments/webhook")
    .set("Content-Type", "application/json")
    .set("x-razorpay-signature", makeWebhookSignature(payload))
    .set("x-razorpay-event-id", eventId)
    .send(payload);
}

describe("Payments API", () => {
  beforeAll(
    async () => {
      mongoServer = await MongoMemoryServer.create({
        instance: {
          launchTimeout: 60000,
          args: ["--replSet", "testrs"],
        },
      });
      const uri = mongoServer.getUri();

      // Connect with directConnection to reach the uninitiated replica-set node.
      await mongoose.connect(uri, { directConnection: true });

      // Initiate replica set so transactions work (with retries).
      const db = mongoose.connection.db;
      if (!db) throw new Error("Database connection not established");
      const adminDb = db.admin();
      let lastError: unknown;
      for (let i = 0; i < 10; i++) {
        try {
          await adminDb.command({ replSetInitiate: {} });
          break;
        } catch (error) {
          lastError = error;
          await new Promise((resolve) => setTimeout(resolve, 2000));
        }
      }

      // Wait for replica set to elect a primary.
      await new Promise((resolve) => setTimeout(resolve, 10000));

      // Ensure webhook ledger unique index exists in isolated test DB and mark readiness.
      await RazorpayWebhookEvent.createIndexes();
      await refreshRazorpayWebhookIndexStatus();
    },
    120000,
  );

  beforeEach(async () => {
    customerNotificationMock.mockClear();
    await clearTestDB();
    mockOrdersCreate.mockReset();
    mockPaymentsFetch.mockReset();
    mockPaymentsFetch.mockResolvedValue({
      id: "rzp_payment_test_456",
      order_id: "rzp_order_test_123",
      status: "captured",
      amount: 10000,
      currency: "INR",
    });
    vi.restoreAllMocks();
    // Default: index verified (isolated test DB). Individual tests may override.
    await refreshRazorpayWebhookIndexStatus();
  });

  afterAll(
    async () => {
      await mongoose.disconnect();
      if (mongoServer) {
        await mongoServer.stop();
      }
    },
    120000,
  );

  describe("guest online checkout", () => {
    it("creates a guest order and marks it PAID only after valid signature verification", async () => {
      const product = await createTestProduct();
      const scheduledDate = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10);
      const orderResponse = await request(app)
        .post("/api/orders")
        .set("Idempotency-Key", crypto.randomUUID())
        .send({
          customerName: "Guest Customer",
          email: "guest@example.com",
          phone: "9876543210",
          fulfillmentType: "PICKUP",
          scheduledDate,
          scheduledTime: "10:00 AM - 12:00 PM",
          paymentMethod: "ONLINE",
          items: [{
            productId: product._id.toString(),
            productName: product.name,
            variantId: "default",
            quantity: 1,
          }],
        });

      expect(orderResponse.status).toBe(201);
      const orderNumber = orderResponse.body.order.orderNumber as string;
      const guestOrder = await Order.findOne({ orderNumber }).lean();
      expect(guestOrder?.userId).toBeUndefined();
      expect(guestOrder?.customer).toEqual({
        name: "Guest Customer",
        email: "guest@example.com",
        phone: "9876543210",
      });

      mockOrdersCreate.mockResolvedValue({ id: "rzp_guest_order_123" });
      const paymentOrderResponse = await request(app)
        .post("/api/payments/create-order")
        .send({ orderNumber });

      expect(paymentOrderResponse.status).toBe(200);
      expect(mockOrdersCreate).toHaveBeenCalledWith(expect.objectContaining({
        amount: 10000,
        currency: "INR",
        receipt: orderNumber,
      }));

      const invalidVerification = await request(app)
        .post("/api/payments/verify")
        .send({
          razorpay_order_id: "rzp_guest_order_123",
          razorpay_payment_id: "rzp_guest_payment_123",
          razorpay_signature: "invalid_signature",
        });

      expect(invalidVerification.status).toBe(400);
      expect((await Order.findOne({ orderNumber }).lean())?.paymentStatus).toBe("PENDING");

      mockPaymentsFetch.mockResolvedValue({
        id: "rzp_guest_payment_123",
        order_id: "rzp_guest_order_123",
        status: "captured",
        amount: 10000,
        currency: "INR",
      });
      const validVerification = await request(app)
        .post("/api/payments/verify")
        .send({
          razorpay_order_id: "rzp_guest_order_123",
          razorpay_payment_id: "rzp_guest_payment_123",
          razorpay_signature: makeRazorpaySignature(
            "rzp_guest_order_123",
            "rzp_guest_payment_123",
          ),
        });

      expect(validVerification.status).toBe(200);
      expect((await Order.findOne({ orderNumber }).lean())?.paymentStatus).toBe("PAID");
      expect(customerNotificationMock).toHaveBeenCalledTimes(2);
      expect(customerNotificationMock.mock.calls[1]?.[1]).toBe("PAYMENT_CONFIRMED");
    });
  });

  describe("POST /api/payments/verify", () => {
    it("verifies a valid payment signature and marks the order PAID", async () => {
      const user = await createTestUser();
      const token = makeCustomerToken(user._id);
      const { order } = await createTestOrder({}, user._id);

      mockOrdersCreate.mockResolvedValue({ id: "rzp_order_test_123" });

      const razorpayOrderId = "rzp_order_test_123";
      const razorpayPaymentId = "rzp_payment_test_456";
      const signature = makeRazorpaySignature(razorpayOrderId, razorpayPaymentId);

      // First create the Razorpay attempt on the order
      await Order.findByIdAndUpdate(order._id, {
        razorpayOrderId,
        razorpayOrderIds: [razorpayOrderId],
      });

      const response = await request(app)
        .post("/api/payments/verify")
        .set("Authorization", `Bearer ${token}`)
        .send({
          razorpay_order_id: razorpayOrderId,
          razorpay_payment_id: razorpayPaymentId,
          razorpay_signature: signature,
        });

      expect(response.status).toBe(200);
      expect(response.body.message).toBe("Payment verified successfully");

      const updated = await Order.findById(order._id).lean();
      expect(updated?.paymentStatus).toBe("PAID");
      expect(updated?.razorpayPaymentId).toBe(razorpayPaymentId);
      expect(customerNotificationMock).toHaveBeenCalledTimes(1);
      expect(customerNotificationMock.mock.calls[0]?.[1]).toBe("PAYMENT_CONFIRMED");
      expect(customerNotificationMock.mock.calls[0]?.[2]).toBe(`paid:${razorpayPaymentId}`);
    });

    it("rejects an invalid Razorpay signature", async () => {
      const user = await createTestUser();
      const token = makeCustomerToken(user._id);
      const { order } = await createTestOrder({}, user._id);

      await Order.findByIdAndUpdate(order._id, {
        razorpayOrderId: "rzp_order_test_123",
        razorpayOrderIds: ["rzp_order_test_123"],
      });

      const response = await request(app)
        .post("/api/payments/verify")
        .set("Authorization", `Bearer ${token}`)
        .send({
          razorpay_order_id: "rzp_order_test_123",
          razorpay_payment_id: "rzp_payment_test_456",
          razorpay_signature: "invalid_signature",
        });

      expect(response.status).toBe(400);
      expect(response.body.message).toContain("Payment verification failed");
      expect(customerNotificationMock).not.toHaveBeenCalled();

      const updated = await Order.findById(order._id).lean();
      expect(updated?.paymentStatus).toBe("PENDING");
    });

    it("rejects an invalid signature even for an already-paid payment", async () => {
      const user = await createTestUser();
      const token = makeCustomerToken(user._id);
      const { order } = await createTestOrder({}, user._id);
      await Order.findByIdAndUpdate(order._id, {
        paymentStatus: "PAID",
        razorpayOrderId: "rzp_order_test_123",
        razorpayPaymentId: "rzp_payment_test_456",
        razorpayPaymentIds: ["rzp_payment_test_456"],
        orderStatus: "PAYMENT_CONFIRMED",
        inventoryStatus: "COMMITTED",
      });

      const response = await request(app)
        .post("/api/payments/verify")
        .set("Authorization", `Bearer ${token}`)
        .send({
          razorpay_order_id: "rzp_order_test_123",
          razorpay_payment_id: "rzp_payment_test_456",
          razorpay_signature: "invalid_signature",
        });

      expect(response.status).toBe(400);
      expect(mockPaymentsFetch).not.toHaveBeenCalled();
    });

    it("rejects payment data whose authoritative order ID differs", async () => {
      const user = await createTestUser();
      const token = makeCustomerToken(user._id);
      const { order } = await createTestOrder({}, user._id);
      await Order.findByIdAndUpdate(order._id, {
        razorpayOrderId: "rzp_order_test_123",
        razorpayOrderIds: ["rzp_order_test_123"],
      });
      mockPaymentsFetch.mockResolvedValue({
        id: "rzp_payment_test_456",
        order_id: "rzp_order_different",
        status: "captured",
        amount: 10000,
        currency: "INR",
      });

      const signature = makeRazorpaySignature(
        "rzp_order_test_123",
        "rzp_payment_test_456",
      );
      const response = await request(app)
        .post("/api/payments/verify")
        .set("Authorization", `Bearer ${token}`)
        .send({
          razorpay_order_id: "rzp_order_test_123",
          razorpay_payment_id: "rzp_payment_test_456",
          razorpay_signature: signature,
        });

      expect(response.status).toBe(400);
      expect((await Order.findById(order._id).lean())?.paymentStatus).toBe("PENDING");
    });

    it("rejects a provider payment that is not captured", async () => {
      const user = await createTestUser();
      const token = makeCustomerToken(user._id);
      const { order } = await createTestOrder({}, user._id);
      await Order.findByIdAndUpdate(order._id, {
        razorpayOrderId: "rzp_order_test_123",
        razorpayOrderIds: ["rzp_order_test_123"],
      });
      mockPaymentsFetch.mockResolvedValue({
        id: "rzp_payment_test_456",
        order_id: "rzp_order_test_123",
        status: "authorized",
        amount: 10000,
        currency: "INR",
      });

      const signature = makeRazorpaySignature(
        "rzp_order_test_123",
        "rzp_payment_test_456",
      );
      const response = await request(app)
        .post("/api/payments/verify")
        .set("Authorization", `Bearer ${token}`)
        .send({
          razorpay_order_id: "rzp_order_test_123",
          razorpay_payment_id: "rzp_payment_test_456",
          razorpay_signature: signature,
        });

      expect(response.status).toBe(409);
      expect(response.body.message).toContain("has not been captured");
      expect((await Order.findById(order._id).lean())?.paymentStatus).toBe("PENDING");
    });

    it("routes authoritative amount mismatch to manual reconciliation", async () => {
      const user = await createTestUser();
      const token = makeCustomerToken(user._id);
      const { order } = await createTestOrder({}, user._id);
      await Order.findByIdAndUpdate(order._id, {
        razorpayOrderId: "rzp_order_test_123",
        razorpayOrderIds: ["rzp_order_test_123"],
      });
      mockPaymentsFetch.mockResolvedValue({
        id: "rzp_payment_test_456",
        order_id: "rzp_order_test_123",
        status: "captured",
        amount: 9999,
        currency: "INR",
      });

      const signature = makeRazorpaySignature(
        "rzp_order_test_123",
        "rzp_payment_test_456",
      );
      const response = await request(app)
        .post("/api/payments/verify")
        .set("Authorization", `Bearer ${token}`)
        .send({
          razorpay_order_id: "rzp_order_test_123",
          razorpay_payment_id: "rzp_payment_test_456",
          razorpay_signature: signature,
        });

      expect(response.status).toBe(409);
      expect(response.body.message).toContain("Unable to confirm payment state");
      const updated = await Order.findById(order._id).lean();
      expect(updated?.paymentStatus).toBe("PENDING");
      expect(updated?.orderStatus).toBe("PLACED");
      expect(updated?.inventoryStatus).toBe("RESERVED");
      expect(updated?.reconciliationStatus).toBe("REVIEW_REQUIRED");
      expect(updated?.reconciliationReason).toContain("amount/currency missing or mismatched");
      expect((await Product.findById(order.items[0]!.productId).lean())?.stock).toBe(49);
    });

    it("routes authoritative currency mismatch to manual reconciliation", async () => {
      const user = await createTestUser();
      const token = makeCustomerToken(user._id);
      const { order } = await createTestOrder({}, user._id);
      await Order.findByIdAndUpdate(order._id, {
        razorpayOrderId: "rzp_order_test_123",
        razorpayOrderIds: ["rzp_order_test_123"],
      });
      mockPaymentsFetch.mockResolvedValue({
        id: "rzp_payment_test_456",
        order_id: "rzp_order_test_123",
        status: "captured",
        amount: 10000,
        currency: "USD",
      });

      const signature = makeRazorpaySignature(
        "rzp_order_test_123",
        "rzp_payment_test_456",
      );
      const response = await request(app)
        .post("/api/payments/verify")
        .set("Authorization", `Bearer ${token}`)
        .send({
          razorpay_order_id: "rzp_order_test_123",
          razorpay_payment_id: "rzp_payment_test_456",
          razorpay_signature: signature,
        });

      expect(response.status).toBe(409);
      expect(response.body.message).toContain("Unable to confirm payment state");
      const updated = await Order.findById(order._id).lean();
      expect(updated?.paymentStatus).toBe("PENDING");
      expect(updated?.reconciliationStatus).toBe("REVIEW_REQUIRED");
      expect(updated?.reconciliationReason).toContain("amount/currency missing or mismatched");
    });

    it("treats duplicate verification of the same payment as a no-op success", async () => {
      const user = await createTestUser();
      const token = makeCustomerToken(user._id);
      const { order } = await createTestOrder({}, user._id);

      const razorpayOrderId = "rzp_order_test_123";
      const razorpayPaymentId = "rzp_payment_test_456";
      const signature = makeRazorpaySignature(razorpayOrderId, razorpayPaymentId);

      await Order.findByIdAndUpdate(order._id, {
        paymentStatus: "PAID",
        razorpayOrderId,
        razorpayPaymentId,
        razorpayPaymentIds: [razorpayPaymentId],
        orderStatus: "PAYMENT_CONFIRMED",
        inventoryStatus: "COMMITTED",
      });

      // First verification
      const response1 = await request(app)
        .post("/api/payments/verify")
        .set("Authorization", `Bearer ${token}`)
        .send({
          razorpay_order_id: razorpayOrderId,
          razorpay_payment_id: razorpayPaymentId,
          razorpay_signature: signature,
        });

      expect(response1.status).toBe(200);
      expect(response1.body.message).toBe("Payment already verified");

      // Second verification with same payment - still a no-op success
      const response2 = await request(app)
        .post("/api/payments/verify")
        .set("Authorization", `Bearer ${token}`)
        .send({
          razorpay_order_id: razorpayOrderId,
          razorpay_payment_id: razorpayPaymentId,
          razorpay_signature: signature,
        });

      expect(response2.status).toBe(200);
      expect(response2.body.message).toBe("Payment already verified");
    });

    it("returns 404 for a different customer's order", async () => {
      const owner = await createTestUser();
      const attacker = await createTestUser();
      const token = makeCustomerToken(attacker._id);
      const { order } = await createTestOrder({}, owner._id);

      await Order.findByIdAndUpdate(order._id, {
        razorpayOrderId: "rzp_order_test_123",
        razorpayOrderIds: ["rzp_order_test_123"],
      });

      const signature = makeRazorpaySignature(
        "rzp_order_test_123",
        "rzp_payment_test_456",
      );

      const response = await request(app)
        .post("/api/payments/verify")
        .set("Authorization", `Bearer ${token}`)
        .send({
          razorpay_order_id: "rzp_order_test_123",
          razorpay_payment_id: "rzp_payment_test_456",
          razorpay_signature: signature,
        });

      expect(response.status).toBe(404);
    });
  });

  describe("POST /api/payments/webhook", () => {
    it("does not mark an order PAID when a signed capture webhook omits amount", async () => {
      const { order } = await createTestOrder();
      const razorpayOrderId = "rzp_order_missing_capture_amount";
      await Order.findByIdAndUpdate(order._id, {
        razorpayOrderId,
        razorpayOrderIds: [razorpayOrderId],
      });
      const payload = JSON.stringify({
        event: "payment.captured",
        payload: { payment: { entity: { order_id: razorpayOrderId, id: "pay_missing_amount", currency: "INR" } } },
      });

      const response = await request(app)
        .post("/api/payments/webhook")
        .set("Content-Type", "application/json")
        .set("x-razorpay-signature", makeWebhookSignature(payload))
        .set("x-razorpay-event-id", "evt_missing_capture_amount")
        .send(payload);

      expect(response.status).toBe(200);
      expect((await Order.findById(order._id).lean())?.paymentStatus).toBe("PENDING");
      expect((await RazorpayWebhookEvent.findOne({ eventId: "evt_missing_capture_amount" }).lean())?.processingStatus).toBe("PROCESSED");
    });

    it("does not mark an order PAID when a signed capture webhook omits currency", async () => {
      const { order } = await createTestOrder();
      const razorpayOrderId = "rzp_order_missing_capture_currency";
      await Order.findByIdAndUpdate(order._id, {
        razorpayOrderId,
        razorpayOrderIds: [razorpayOrderId],
      });
      const payload = JSON.stringify({
        event: "payment.captured",
        payload: { payment: { entity: { order_id: razorpayOrderId, id: "pay_missing_currency", amount: 10000 } } },
      });

      const response = await request(app)
        .post("/api/payments/webhook")
        .set("Content-Type", "application/json")
        .set("x-razorpay-signature", makeWebhookSignature(payload))
        .set("x-razorpay-event-id", "evt_missing_capture_currency")
        .send(payload);

      expect(response.status).toBe(200);
      expect((await Order.findById(order._id).lean())?.paymentStatus).toBe("PENDING");
      expect((await RazorpayWebhookEvent.findOne({ eventId: "evt_missing_capture_currency" }).lean())?.processingStatus).toBe("PROCESSED");
    });

    it("handles payment.captured and marks the order PAID", async () => {
      const user = await createTestUser();
      const { order } = await createTestOrder({}, user._id);

      const razorpayOrderId = "rzp_order_webhook_123";
      const razorpayPaymentId = "rzp_payment_webhook_456";

      await Order.findByIdAndUpdate(order._id, {
        razorpayOrderId,
        razorpayOrderIds: [razorpayOrderId],
      });

      const payload = JSON.stringify({
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              order_id: razorpayOrderId,
              id: razorpayPaymentId,
              amount: Math.round(order.totalAmount * 100),
              currency: "INR",
            },
          },
        },
      });

      const signature = makeWebhookSignature(payload);

      const response = await request(app)
        .post("/api/payments/webhook")
        .set("Content-Type", "application/json")
        .set("x-razorpay-signature", signature)
        .send(payload);

      expect(response.status).toBe(200);
      expect(response.body.received).toBe(true);

      const updated = await Order.findById(order._id).lean();
      expect(updated?.paymentStatus).toBe("PAID");
      expect(customerNotificationMock).toHaveBeenCalledTimes(1);
    });

    it("handles payment.failed and marks the order FAILED", async () => {
      const user = await createTestUser();
      const { order, product } = await createTestOrder({}, user._id);
      const stockBefore = (await Product.findById(product._id))!.stock; // 49 after reservation

      const razorpayOrderId = "rzp_order_webhook_fail";

      await Order.findByIdAndUpdate(order._id, {
        razorpayOrderId,
        razorpayOrderIds: [razorpayOrderId],
      });

      const payload = JSON.stringify({
        event: "payment.failed",
        payload: {
          payment: {
            entity: {
              order_id: razorpayOrderId,
            },
          },
        },
      });

      const signature = makeWebhookSignature(payload);

      const response = await request(app)
        .post("/api/payments/webhook")
        .set("Content-Type", "application/json")
        .set("x-razorpay-signature", signature)
        .send(payload);

      expect(response.status).toBe(200);

      const updated = await Order.findById(order._id).lean();
      expect(updated?.paymentStatus).toBe("FAILED");
      expect(updated?.inventoryStatus).toBe("RELEASED");
      expect(customerNotificationMock).toHaveBeenCalledTimes(1);
      expect(customerNotificationMock).toHaveBeenCalledWith(
        expect.objectContaining({ _id: order._id }),
        "PAYMENT_FAILED",
        `payment-failed:${razorpayOrderId}`,
        expect.any(String),
        "FAILED",
      );

      // Stock should be restored by one unit
      const restoredProduct = await Product.findById(product._id).lean();
      expect(restoredProduct?.stock).toBe(stockBefore + 1);
    });

    it("records a later captured payment after a failure for manual reconciliation", async () => {
      const user = await createTestUser();
      const { order } = await createTestOrder({}, user._id);
      const razorpayOrderId = "rzp_order_interrupted_then_captured";
      const razorpayPaymentId = "rzp_payment_interrupted_then_captured";
      await Order.findByIdAndUpdate(order._id, {
        razorpayOrderId,
        razorpayOrderIds: [razorpayOrderId],
      });

      const failedPayload = JSON.stringify({
        event: "payment.failed",
        payload: { payment: { entity: { order_id: razorpayOrderId } } },
      });
      await request(app)
        .post("/api/payments/webhook")
        .set("Content-Type", "application/json")
        .set("x-razorpay-signature", makeWebhookSignature(failedPayload))
        .send(failedPayload);

      const capturedPayload = JSON.stringify({
        event: "payment.captured",
        payload: { payment: { entity: { order_id: razorpayOrderId, id: razorpayPaymentId, amount: Math.round(order.totalAmount * 100), currency: "INR" } } },
      });
      const response = await request(app)
        .post("/api/payments/webhook")
        .set("Content-Type", "application/json")
        .set("x-razorpay-signature", makeWebhookSignature(capturedPayload))
        .send(capturedPayload);

      expect(response.status).toBe(200);
      const updated = await Order.findById(order._id).lean();
      expect(updated?.paymentStatus).toBe("PAID");
      expect(updated?.reconciliationStatus).toBe("REVIEW_REQUIRED");
      expect(updated?.reconciliationReason).toContain("inventory was released");
      expect(customerNotificationMock).not.toHaveBeenCalledWith(
        expect.anything(),
        "PAYMENT_CONFIRMED",
        expect.anything(),
        expect.anything(),
      );
    });

    it("rejects invalid webhook signature", async () => {
      const payload = JSON.stringify({ event: "payment.failed" });

      const response = await request(app)
        .post("/api/payments/webhook")
        .set("Content-Type", "application/json")
        .set("x-razorpay-signature", "bad_signature")
        .send(payload);

      expect(response.status).toBe(400);
      expect(response.body.message).toBe("Invalid webhook signature");
    });

    it("ignores superseded failed-payment webhooks", async () => {
      const user = await createTestUser();
      const { order } = await createTestOrder({}, user._id);

      const oldRazorpayOrderId = "rzp_order_old";
      const newRazorpayOrderId = "rzp_order_new";

      // Order currently points to the new Razorpay attempt (superseded the old)
      await Order.findByIdAndUpdate(order._id, {
        razorpayOrderId: newRazorpayOrderId,
        razorpayOrderIds: [oldRazorpayOrderId, newRazorpayOrderId],
        paymentStatus: "PENDING",
        inventoryStatus: "RESERVED",
      });
      customerNotificationMock.mockClear();

      const payload = JSON.stringify({
        event: "payment.failed",
        payload: {
          payment: {
            entity: {
              order_id: oldRazorpayOrderId,
            },
          },
        },
      });

      const signature = makeWebhookSignature(payload);

      const response = await request(app)
        .post("/api/payments/webhook")
        .set("Content-Type", "application/json")
        .set("x-razorpay-signature", signature)
        .send(payload);

      expect(response.status).toBe(200);

      // Order should remain PENDING (old attempt webhook ignored)
      const updated = await Order.findById(order._id).lean();
      expect(updated?.paymentStatus).toBe("PENDING");
      expect(updated?.inventoryStatus).toBe("RESERVED");
      expect(customerNotificationMock).not.toHaveBeenCalled();
    });

    it("is safe when called twice (duplicate webhook events)", async () => {
      const user = await createTestUser();
      const { order } = await createTestOrder({}, user._id);

      const razorpayOrderId = "rzp_order_dup_webhook";
      const razorpayPaymentId = "rzp_payment_dup_webhook";

      await Order.findByIdAndUpdate(order._id, {
        razorpayOrderId,
        razorpayOrderIds: [razorpayOrderId],
      });

      const payload = JSON.stringify({
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              order_id: razorpayOrderId,
              id: razorpayPaymentId,
              amount: Math.round(order.totalAmount * 100),
              currency: "INR",
            },
          },
        },
      });

      const signature = makeWebhookSignature(payload);

      // First webhook
      const response1 = await request(app)
        .post("/api/payments/webhook")
        .set("Content-Type", "application/json")
        .set("x-razorpay-signature", signature)
        .send(payload);

      expect(response1.status).toBe(200);

      // Second webhook (duplicate)
      const response2 = await request(app)
        .post("/api/payments/webhook")
        .set("Content-Type", "application/json")
        .set("x-razorpay-signature", signature)
        .send(payload);

      expect(response2.status).toBe(200);

      const updated = await Order.findById(order._id).lean();
      expect(updated?.paymentStatus).toBe("PAID");
      expect(updated?.inventoryStatus).toBe("COMMITTED");
      expect(updated?.razorpayPaymentIds).toEqual([razorpayPaymentId]);
      expect(customerNotificationMock).toHaveBeenCalledTimes(1);
    });

    it("handles duplicate payment.failed webhooks idempotently (restore/notify once)", async () => {
      const user = await createTestUser();
      const { order, product } = await createTestOrder({}, user._id);
      const stockBefore = (await Product.findById(product._id))!.stock; // reserved

      const razorpayOrderId = "rzp_order_dup_failed_webhook";
      await Order.findByIdAndUpdate(order._id, {
        razorpayOrderId,
        razorpayOrderIds: [razorpayOrderId],
      });

      const payload = JSON.stringify({
        event: "payment.failed",
        payload: {
          payment: {
            entity: {
              order_id: razorpayOrderId,
            },
          },
        },
      });
      const signature = makeWebhookSignature(payload);

      const response1 = await request(app)
        .post("/api/payments/webhook")
        .set("Content-Type", "application/json")
        .set("x-razorpay-signature", signature)
        .send(payload);
      const response2 = await request(app)
        .post("/api/payments/webhook")
        .set("Content-Type", "application/json")
        .set("x-razorpay-signature", signature)
        .send(payload);

      expect(response1.status).toBe(200);
      expect(response2.status).toBe(200);

      const updated = await Order.findById(order._id).lean();
      expect(updated?.paymentStatus).toBe("FAILED");
      expect(updated?.inventoryStatus).toBe("RELEASED");
      expect(updated?.reservationExpiresAt).toBeUndefined();

      // Inventory restored only once.
      const restoredProduct = await Product.findById(product._id).lean();
      expect(restoredProduct?.stock).toBe(stockBefore + 1);

      // Failure notification not duplicated.
      expect(customerNotificationMock).toHaveBeenCalledTimes(1);
      expect(customerNotificationMock).toHaveBeenCalledWith(
        expect.objectContaining({ _id: order._id }),
        "PAYMENT_FAILED",
        `payment-failed:${razorpayOrderId}`,
        expect.any(String),
        "FAILED",
      );
    });

    it("records different captured payment ID on already-PAID order as REVIEW_REQUIRED without duplicates/notifications", async () => {
      const user = await createTestUser();
      const { order } = await createTestOrder({}, user._id);

      const razorpayOrderId = "rzp_order_paid_diff_id";
      const firstPaymentId = "rzp_payment_paid_first";
      const differentPaymentId = "rzp_payment_paid_different";

      await Order.findByIdAndUpdate(order._id, {
        paymentStatus: "PAID",
        orderStatus: "PAYMENT_CONFIRMED",
        inventoryStatus: "COMMITTED",
        razorpayOrderId,
        razorpayOrderIds: [razorpayOrderId],
        razorpayPaymentId: firstPaymentId,
        razorpayPaymentIds: [firstPaymentId],
      });

      const existing = (await Order.findById(order._id).lean())!;
      const payload = JSON.stringify({
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              order_id: razorpayOrderId,
              id: differentPaymentId,
              amount: Math.round(existing.totalAmount * 100),
              currency: "INR",
            },
          },
        },
      });
      const signature = makeWebhookSignature(payload);

      const response1 = await request(app)
        .post("/api/payments/webhook")
        .set("Content-Type", "application/json")
        .set("x-razorpay-signature", signature)
        .send(payload);
      const response2 = await request(app)
        .post("/api/payments/webhook")
        .set("Content-Type", "application/json")
        .set("x-razorpay-signature", signature)
        .send(payload);

      expect(response1.status).toBe(200);
      expect(response2.status).toBe(200);

      const updated = await Order.findById(order._id).lean();
      expect(updated?.paymentStatus).toBe("PAID");
      expect(updated?.reconciliationStatus).toBe("REVIEW_REQUIRED");
      expect(updated?.razorpayPaymentId).toBe(firstPaymentId);
      expect(updated?.razorpayPaymentIds).toEqual([firstPaymentId, differentPaymentId]);
      expect(customerNotificationMock).not.toHaveBeenCalled();
    });

    it("routes captured webhook amount mismatch to REVIEW_REQUIRED (not cleanly confirmed)", async () => {
      const user = await createTestUser();
      const { order } = await createTestOrder({}, user._id);

      const razorpayOrderId = "rzp_order_amount_mismatch";
      const razorpayPaymentId = "rzp_payment_amount_mismatch";
      await Order.findByIdAndUpdate(order._id, {
        razorpayOrderId,
        razorpayOrderIds: [razorpayOrderId],
      });

      const payload = JSON.stringify({
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              order_id: razorpayOrderId,
              id: razorpayPaymentId,
              amount: Math.round(order.totalAmount * 100) - 100, // wrong amount (paise)
              currency: "INR",
            },
          },
        },
      });

      const response = await request(app)
        .post("/api/payments/webhook")
        .set("Content-Type", "application/json")
        .set("x-razorpay-signature", makeWebhookSignature(payload))
        .send(payload);

      expect(response.status).toBe(200);
      const updated = await Order.findById(order._id).lean();
      expect(updated?.paymentStatus).toBe("PENDING");
      expect(updated?.orderStatus).toBe("PLACED");
      expect(updated?.inventoryStatus).toBe("RESERVED");
      expect(updated?.reconciliationStatus).toBe("REVIEW_REQUIRED");
      expect(updated?.reconciliationReason).toContain("amount/currency missing or mismatched");
      expect(updated?.razorpayPaymentId).toBeUndefined();
      expect(customerNotificationMock).not.toHaveBeenCalled();
      expect(customerNotificationMock).not.toHaveBeenCalledWith(
        expect.anything(),
        "PAYMENT_CONFIRMED",
        expect.anything(),
        expect.anything(),
      );
    });

    it("routes captured webhook currency mismatch to REVIEW_REQUIRED (not cleanly confirmed)", async () => {
      const user = await createTestUser();
      const { order } = await createTestOrder({}, user._id);

      const razorpayOrderId = "rzp_order_currency_mismatch";
      const razorpayPaymentId = "rzp_payment_currency_mismatch";
      await Order.findByIdAndUpdate(order._id, {
        razorpayOrderId,
        razorpayOrderIds: [razorpayOrderId],
      });

      const payload = JSON.stringify({
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              order_id: razorpayOrderId,
              id: razorpayPaymentId,
              amount: Math.round(order.totalAmount * 100),
              currency: "USD",
            },
          },
        },
      });

      const response = await request(app)
        .post("/api/payments/webhook")
        .set("Content-Type", "application/json")
        .set("x-razorpay-signature", makeWebhookSignature(payload))
        .send(payload);

      expect(response.status).toBe(200);
      const updated = await Order.findById(order._id).lean();
      expect(updated?.paymentStatus).toBe("PENDING");
      expect(updated?.orderStatus).toBe("PLACED");
      expect(updated?.inventoryStatus).toBe("RESERVED");
      expect(updated?.reconciliationStatus).toBe("REVIEW_REQUIRED");
      expect(updated?.reconciliationReason).toContain("amount/currency missing or mismatched");
      expect(updated?.razorpayPaymentId).toBeUndefined();
      expect(customerNotificationMock).not.toHaveBeenCalled();
      expect(customerNotificationMock).not.toHaveBeenCalledWith(
        expect.anything(),
        "PAYMENT_CONFIRMED",
        expect.anything(),
        expect.anything(),
      );
    });

    it("does not mark an order PAID when payment creation is interrupted", async () => {
      const user = await createTestUser();
      const token = makeCustomerToken(user._id);
      const { order } = await createTestOrder({}, user._id);
      mockOrdersCreate.mockRejectedValueOnce(new Error("mock gateway unavailable"));

      const response = await request(app)
        .post("/api/payments/create-order")
        .set("Authorization", `Bearer ${token}`)
        .send({ orderNumber: order.orderNumber });

      expect(response.status).toBe(502);
      const unchanged = await Order.findById(order._id).lean();
      expect(unchanged?.paymentStatus).toBe("PENDING");
      expect(unchanged?.razorpayPaymentId).toBeUndefined();
      expect(customerNotificationMock).not.toHaveBeenCalled();
    });

    it("returns 409 and does not attach orphan remote Razorpay order when DB attachment fails", async () => {
      const user = await createTestUser();
      const token = makeCustomerToken(user._id);
      const { order } = await createTestOrder({}, user._id);

      mockOrdersCreate.mockImplementationOnce(async () => {
        // Simulate state changing after remote Razorpay order creation but before local attach.
        await Order.findByIdAndUpdate(order._id, { $set: { orderStatus: "CANCELLED" } });
        return { id: "rzp_order_orphan_attach_fail" };
      });

      const response = await request(app)
        .post("/api/payments/create-order")
        .set("Authorization", `Bearer ${token}`)
        .send({ orderNumber: order.orderNumber });

      expect(response.status).toBe(409);
      expect(response.body.message).toBe("Order is no longer available for payment");

      const updated = await Order.findById(order._id).lean();
      expect(updated?.razorpayOrderId).toBeUndefined();
      expect(updated?.razorpayOrderIds ?? []).not.toContain("rzp_order_orphan_attach_fail");
      expect(updated?.paymentStatus).toBe("PENDING");
      expect(customerNotificationMock).not.toHaveBeenCalled();
    });
  });

  describe("POST /api/payments/retry", () => {
    it("reuses the same order and creates a new Razorpay attempt", async () => {
      const user = await createTestUser();
      const token = makeCustomerToken(user._id);
      const { order } = await createTestOrder({}, user._id);

      // Simulate a failed payment state
      await Order.findByIdAndUpdate(order._id, {
        paymentStatus: "FAILED",
        inventoryStatus: "RELEASED",
        razorpayOrderId: "rzp_order_old",
        razorpayOrderIds: ["rzp_order_old"],
      });

      mockOrdersCreate.mockResolvedValue({ id: "rzp_order_new_attempt" });

      const response = await request(app)
        .post("/api/payments/retry")
        .set("Authorization", `Bearer ${token}`)
        .send({ orderNumber: order.orderNumber });

      expect(response.status).toBe(200);
      expect(response.body.razorpayOrderId).toBe("rzp_order_new_attempt");
      expect(response.body.orderNumber).toBe(order.orderNumber);

      // Same order reused (not duplicated)
      const orders = await Order.find({ orderNumber: order.orderNumber });
      expect(orders).toHaveLength(1);

      // New Razorpay attempt appended
      const updated = await Order.findById(order._id).lean();
      expect(updated?.razorpayOrderIds).toContain("rzp_order_new_attempt");
      expect(updated?.paymentStatus).toBe("PENDING");
      expect(updated?.inventoryStatus).toBe("RESERVED");
    });

    it("re-reserves released inventory on retry", async () => {
      const user = await createTestUser();
      const token = makeCustomerToken(user._id);
      const { order, product } = await createTestOrder({}, user._id);

      const stockBeforeFailure = (await Product.findById(product._id))!.stock; // 49 after reservation

      // Simulate failure: inventory released (stock restored to 50)
      await Product.findByIdAndUpdate(product._id, {
        $inc: { stock: 1 },
      });

      await Order.findByIdAndUpdate(order._id, {
        paymentStatus: "FAILED",
        inventoryStatus: "RELEASED",
      });

      mockOrdersCreate.mockResolvedValue({ id: "rzp_order_retry" });

      await request(app)
        .post("/api/payments/retry")
        .set("Authorization", `Bearer ${token}`)
        .send({ orderNumber: order.orderNumber });

      // Inventory should be re-reserved (stock decremented again back to 49)
      const stockAfterRetry = (await Product.findById(product._id))!.stock;
      expect(stockAfterRetry).toBe(stockBeforeFailure);
    });

    it("rejects cancelled orders", async () => {
      const user = await createTestUser();
      const token = makeCustomerToken(user._id);
      const { order } = await createTestOrder({}, user._id);

      await Order.findByIdAndUpdate(order._id, {
        orderStatus: "CANCELLED",
      });

      const response = await request(app)
        .post("/api/payments/retry")
        .set("Authorization", `Bearer ${token}`)
        .send({ orderNumber: order.orderNumber });

      expect(response.status).toBe(400);
      expect(response.body.message).toBe("This order has been cancelled");
    });

    it("rejects already-paid orders", async () => {
      const user = await createTestUser();
      const token = makeCustomerToken(user._id);
      const { order } = await createTestOrder({}, user._id);

      await Order.findByIdAndUpdate(order._id, {
        paymentStatus: "PAID",
      });

      const response = await request(app)
        .post("/api/payments/retry")
        .set("Authorization", `Bearer ${token}`)
        .send({ orderNumber: order.orderNumber });

      expect(response.status).toBe(400);
      expect(response.body.message).toBe("This order has already been paid");
    });

    it("rejects non-ONLINE payment orders", async () => {
      const user = await createTestUser();
      const token = makeCustomerToken(user._id);
      const { order } = await createTestOrder(
        { paymentMethod: "COD" },
        user._id,
      );

      const response = await request(app)
        .post("/api/payments/retry")
        .set("Authorization", `Bearer ${token}`)
        .send({ orderNumber: order.orderNumber });

      expect(response.status).toBe(400);
      expect(response.body.message).toBe("This order is not an online payment order");
    });

    it("cannot be used by another customer", async () => {
      const owner = await createTestUser();
      const attacker = await createTestUser();
      const token = makeCustomerToken(attacker._id);
      const { order } = await createTestOrder({}, owner._id);

      await Order.findByIdAndUpdate(order._id, {
        paymentStatus: "FAILED",
        inventoryStatus: "RELEASED",
      });

      mockOrdersCreate.mockResolvedValue({ id: "rzp_order_retry" });

      const response = await request(app)
        .post("/api/payments/retry")
        .set("Authorization", `Bearer ${token}`)
        .send({ orderNumber: order.orderNumber });

      expect(response.status).toBe(404);
    });

    it("returns 404 for a non-existent order", async () => {
      const user = await createTestUser();
      const token = makeCustomerToken(user._id);

      const response = await request(app)
        .post("/api/payments/retry")
        .set("Authorization", `Bearer ${token}`)
        .send({ orderNumber: "SV-NONEXISTENT-0000" });

      expect(response.status).toBe(404);
    });

    it("returns 400 for invalid request body", async () => {
      const user = await createTestUser();
      const token = makeCustomerToken(user._id);

      const response = await request(app)
        .post("/api/payments/retry")
        .set("Authorization", `Bearer ${token}`)
        .send({});

      expect(response.status).toBe(400);
    });
  });

  describe("Inventory release on failed payment", () => {
    it("releases inventory exactly once for a failed payment", async () => {
      const user = await createTestUser();
      const { order, product } = await createTestOrder({}, user._id);
      const stockBefore = (await Product.findById(product._id))!.stock; // 49 after reservation

      const razorpayOrderId = "rzp_order_release_test";

      await Order.findByIdAndUpdate(order._id, {
        razorpayOrderId,
        razorpayOrderIds: [razorpayOrderId],
      });

      const payload = JSON.stringify({
        event: "payment.failed",
        payload: {
          payment: {
            entity: {
              order_id: razorpayOrderId,
            },
          },
        },
      });

      const signature = makeWebhookSignature(payload);

      // Call webhook twice - inventory should only be restored once
      await request(app)
        .post("/api/payments/webhook")
        .set("Content-Type", "application/json")
        .set("x-razorpay-signature", signature)
        .send(payload);

      await request(app)
        .post("/api/payments/webhook")
        .set("Content-Type", "application/json")
        .set("x-razorpay-signature", signature)
        .send(payload);

      const updated = await Order.findById(order._id).lean();
      expect(updated?.paymentStatus).toBe("FAILED");
      expect(updated?.inventoryStatus).toBe("RELEASED");
      expect(customerNotificationMock).toHaveBeenCalledTimes(1);
      expect(customerNotificationMock).toHaveBeenCalledWith(
        expect.objectContaining({ _id: order._id }),
        "PAYMENT_FAILED",
        `payment-failed:${razorpayOrderId}`,
        expect.any(String),
        "FAILED",
      );

      const restoredProduct = await Product.findById(product._id).lean();
      expect(restoredProduct?.stock).toBe(stockBefore + 1);
    });
  });

  describe("Razorpay webhook event ledger (Stage 2)", () => {
    it("first delivery with event ID creates and processes a ledger entry", async () => {
      const user = await createTestUser();
      const { order } = await createTestOrder({}, user._id);
      const razorpayOrderId = "rzp_order_ledger_first";
      const razorpayPaymentId = "rzp_payment_ledger_first";
      await Order.findByIdAndUpdate(order._id, { razorpayOrderId, razorpayOrderIds: [razorpayOrderId] });

      const payload = JSON.stringify({
        event: "payment.captured",
        payload: { payment: { entity: { order_id: razorpayOrderId, id: razorpayPaymentId, amount: Math.round(order.totalAmount * 100), currency: "INR" } } },
      });

      const response = await request(app)
        .post("/api/payments/webhook")
        .set("Content-Type", "application/json")
        .set("x-razorpay-signature", makeWebhookSignature(payload))
        .set("x-razorpay-event-id", "evt_first_delivery_1")
        .send(payload);

      expect(response.status).toBe(200);
      const updated = await Order.findById(order._id).lean();
      expect(updated?.paymentStatus).toBe("PAID");

      const ledger = await RazorpayWebhookEvent.findOne({ eventId: "evt_first_delivery_1" }).lean();
      expect(ledger?.processingStatus).toBe("PROCESSED");
      expect(ledger?.eventType).toBe("payment.captured");
      expect(ledger?.razorpayOrderId).toBe(razorpayOrderId);
      expect(ledger?.razorpayPaymentId).toBe(razorpayPaymentId);
      expect(ledger?.attemptCount).toBe(1);
      expect(ledger?.processedAt).toBeTruthy();
    });

    it("duplicate PROCESSED event ID returns 200 without repeating processing", async () => {
      const user = await createTestUser();
      const { order } = await createTestOrder({}, user._id);
      const razorpayOrderId = "rzp_order_ledger_dup_processed";
      const razorpayPaymentId = "rzp_payment_ledger_dup_processed";
      await Order.findByIdAndUpdate(order._id, { razorpayOrderId, razorpayOrderIds: [razorpayOrderId] });

      const payload = JSON.stringify({
        event: "payment.captured",
        payload: { payment: { entity: { order_id: razorpayOrderId, id: razorpayPaymentId, amount: Math.round(order.totalAmount * 100), currency: "INR" } } },
      });
      const headers = {
        "Content-Type": "application/json",
        "x-razorpay-signature": makeWebhookSignature(payload),
        "x-razorpay-event-id": "evt_dup_processed_1",
      };

      const first = await request(app).post("/api/payments/webhook").set(headers).send(payload);
      const second = await request(app).post("/api/payments/webhook").set(headers).send(payload);

      expect(first.status).toBe(200);
      expect(second.status).toBe(200);
      expect(second.body).toMatchObject({ received: true, duplicate: true });

      const ledger = await RazorpayWebhookEvent.findOne({ eventId: "evt_dup_processed_1" }).lean();
      expect(ledger?.processingStatus).toBe("PROCESSED");
      expect(ledger?.attemptCount).toBe(1);
      expect(customerNotificationMock).toHaveBeenCalledTimes(1);
    });

    it("concurrent duplicate delivery cannot process the same event twice", async () => {
      const user = await createTestUser();
      const { order } = await createTestOrder({}, user._id);
      const razorpayOrderId = "rzp_order_ledger_concurrent";
      const razorpayPaymentId = "rzp_payment_ledger_concurrent";
      await Order.findByIdAndUpdate(order._id, { razorpayOrderId, razorpayOrderIds: [razorpayOrderId] });

      const payload = JSON.stringify({
        event: "payment.captured",
        payload: { payment: { entity: { order_id: razorpayOrderId, id: razorpayPaymentId, amount: Math.round(order.totalAmount * 100), currency: "INR" } } },
      });
      const signature = makeWebhookSignature(payload);

      const [r1, r2] = await Promise.all([
        request(app).post("/api/payments/webhook").set("Content-Type", "application/json").set("x-razorpay-signature", signature).set("x-razorpay-event-id", "evt_concurrent_1").send(payload),
        request(app).post("/api/payments/webhook").set("Content-Type", "application/json").set("x-razorpay-signature", signature).set("x-razorpay-event-id", "evt_concurrent_1").send(payload),
      ]);

      const statuses = [r1.status, r2.status].sort((a, b) => a - b);
      // One request must win processing. The other may see an active lease (409 retryable)
      // or, if the winner finished first, a PROCESSED duplicate (200). Neither outcome
      // may produce duplicate business side effects.
      expect([[200, 200], [200, 409]]).toContainEqual(statuses);
      const updated = await Order.findById(order._id).lean();
      expect(updated?.paymentStatus).toBe("PAID");
      expect(customerNotificationMock).toHaveBeenCalledTimes(1);
      const ledger = await RazorpayWebhookEvent.findOne({ eventId: "evt_concurrent_1" }).lean();
      expect(ledger?.processingStatus).toBe("PROCESSED");
      expect(ledger?.attemptCount).toBe(1);
    });

    it("active PROCESSING duplicate does not falsely acknowledge unprocessed work", async () => {
      const now = new Date();
      await RazorpayWebhookEvent.create({
        eventId: "evt_active_processing",
        eventType: "payment.captured",
        processingStatus: "PROCESSING",
        attemptCount: 1,
        receivedAt: now,
        processingStartedAt: now,
        leaseExpiresAt: new Date(now.getTime() + 60_000),
      });

      const payload = JSON.stringify({
        event: "payment.captured",
        payload: { payment: { entity: { order_id: "rzp_order_active", id: "rzp_pay_active" } } },
      });

      const response = await request(app)
        .post("/api/payments/webhook")
        .set("Content-Type", "application/json")
        .set("x-razorpay-signature", makeWebhookSignature(payload))
        .set("x-razorpay-event-id", "evt_active_processing")
        .send(payload);

      expect(response.status).toBe(409);
      expect(response.body.code).toBe("WEBHOOK_EVENT_PROCESSING");
      const ledger = await RazorpayWebhookEvent.findOne({ eventId: "evt_active_processing" }).lean();
      expect(ledger?.processingStatus).toBe("PROCESSING");
      expect(ledger?.attemptCount).toBe(1);
    });

    it("FAILED event can be reclaimed and processed successfully", async () => {
      const user = await createTestUser();
      const { order } = await createTestOrder({}, user._id);
      const razorpayOrderId = "rzp_order_ledger_failed_reclaim";
      const razorpayPaymentId = "rzp_payment_ledger_failed_reclaim";
      await Order.findByIdAndUpdate(order._id, { razorpayOrderId, razorpayOrderIds: [razorpayOrderId] });
      await RazorpayWebhookEvent.create({
        eventId: "evt_failed_reclaim",
        eventType: "payment.captured",
        razorpayOrderId,
        razorpayPaymentId,
        processingStatus: "FAILED",
        attemptCount: 1,
        receivedAt: new Date(),
        lastError: "previous failure",
      });

      const payload = JSON.stringify({
        event: "payment.captured",
        payload: { payment: { entity: { order_id: razorpayOrderId, id: razorpayPaymentId, amount: Math.round(order.totalAmount * 100), currency: "INR" } } },
      });

      const response = await request(app)
        .post("/api/payments/webhook")
        .set("Content-Type", "application/json")
        .set("x-razorpay-signature", makeWebhookSignature(payload))
        .set("x-razorpay-event-id", "evt_failed_reclaim")
        .send(payload);

      expect(response.status).toBe(200);
      const updated = await Order.findById(order._id).lean();
      expect(updated?.paymentStatus).toBe("PAID");
      const ledger = await RazorpayWebhookEvent.findOne({ eventId: "evt_failed_reclaim" }).lean();
      expect(ledger?.processingStatus).toBe("PROCESSED");
      expect(ledger?.attemptCount).toBe(2);
      expect(ledger?.lastError).toBeUndefined();
    });

    it("expired PROCESSING event can be reclaimed", async () => {
      const user = await createTestUser();
      const { order } = await createTestOrder({}, user._id);
      const razorpayOrderId = "rzp_order_ledger_expired_reclaim";
      const razorpayPaymentId = "rzp_payment_ledger_expired_reclaim";
      await Order.findByIdAndUpdate(order._id, { razorpayOrderId, razorpayOrderIds: [razorpayOrderId] });
      const old = new Date(Date.now() - 10 * 60 * 1000);
      await RazorpayWebhookEvent.create({
        eventId: "evt_expired_reclaim",
        eventType: "payment.captured",
        razorpayOrderId,
        razorpayPaymentId,
        processingStatus: "PROCESSING",
        attemptCount: 1,
        receivedAt: old,
        processingStartedAt: old,
        leaseExpiresAt: new Date(Date.now() - 60_000),
      });

      const payload = JSON.stringify({
        event: "payment.captured",
        payload: { payment: { entity: { order_id: razorpayOrderId, id: razorpayPaymentId, amount: Math.round(order.totalAmount * 100), currency: "INR" } } },
      });

      const response = await request(app)
        .post("/api/payments/webhook")
        .set("Content-Type", "application/json")
        .set("x-razorpay-signature", makeWebhookSignature(payload))
        .set("x-razorpay-event-id", "evt_expired_reclaim")
        .send(payload);

      expect(response.status).toBe(200);
      const updated = await Order.findById(order._id).lean();
      expect(updated?.paymentStatus).toBe("PAID");
      const ledger = await RazorpayWebhookEvent.findOne({ eventId: "evt_expired_reclaim" }).lean();
      expect(ledger?.processingStatus).toBe("PROCESSED");
      expect(ledger?.attemptCount).toBe(2);
    });

    it("same payment with different event IDs can represent different events", async () => {
      const user = await createTestUser();
      const { order } = await createTestOrder({}, user._id);
      const razorpayOrderId = "rzp_order_same_payment_diff_events";
      const razorpayPaymentId = "rzp_payment_same_payment_diff_events";
      await Order.findByIdAndUpdate(order._id, { razorpayOrderId, razorpayOrderIds: [razorpayOrderId] });

      const failedPayload = JSON.stringify({
        event: "payment.failed",
        payload: { payment: { entity: { order_id: razorpayOrderId, id: razorpayPaymentId } } },
      });
      const capturedPayload = JSON.stringify({
        event: "payment.captured",
        payload: { payment: { entity: { order_id: razorpayOrderId, id: razorpayPaymentId, amount: Math.round(order.totalAmount * 100), currency: "INR" } } },
      });

      const failedRes = await request(app)
        .post("/api/payments/webhook")
        .set("Content-Type", "application/json")
        .set("x-razorpay-signature", makeWebhookSignature(failedPayload))
        .set("x-razorpay-event-id", "evt_same_payment_failed")
        .send(failedPayload);
      const capturedRes = await request(app)
        .post("/api/payments/webhook")
        .set("Content-Type", "application/json")
        .set("x-razorpay-signature", makeWebhookSignature(capturedPayload))
        .set("x-razorpay-event-id", "evt_same_payment_captured")
        .send(capturedPayload);

      expect(failedRes.status).toBe(200);
      expect(capturedRes.status).toBe(200);

      const ledgers = await RazorpayWebhookEvent.find({ eventId: { $in: ["evt_same_payment_failed", "evt_same_payment_captured"] } }).lean();
      expect(ledgers).toHaveLength(2);
      expect(ledgers.every((l) => l.processingStatus === "PROCESSED")).toBe(true);

      const updated = await Order.findById(order._id).lean();
      expect(updated?.paymentStatus).toBe("PAID");
      expect(updated?.reconciliationStatus).toBe("REVIEW_REQUIRED"); // captured after failed = reconciliation path
    });

    it("missing event ID uses existing state-based idempotency and creates no ledger entry", async () => {
      const user = await createTestUser();
      const { order } = await createTestOrder({}, user._id);
      const razorpayOrderId = "rzp_order_missing_event_id";
      const razorpayPaymentId = "rzp_payment_missing_event_id";
      await Order.findByIdAndUpdate(order._id, { razorpayOrderId, razorpayOrderIds: [razorpayOrderId] });

      const payload = JSON.stringify({
        event: "payment.captured",
        payload: { payment: { entity: { order_id: razorpayOrderId, id: razorpayPaymentId, amount: Math.round(order.totalAmount * 100), currency: "INR" } } },
      });
      const signature = makeWebhookSignature(payload);

      const r1 = await request(app).post("/api/payments/webhook").set("Content-Type", "application/json").set("x-razorpay-signature", signature).send(payload);
      const r2 = await request(app).post("/api/payments/webhook").set("Content-Type", "application/json").set("x-razorpay-signature", signature).send(payload);

      expect(r1.status).toBe(200);
      expect(r2.status).toBe(200);
      expect(await RazorpayWebhookEvent.countDocuments()).toBe(0);
      const updated = await Order.findById(order._id).lean();
      expect(updated?.paymentStatus).toBe("PAID");
      expect(customerNotificationMock).toHaveBeenCalledTimes(1); // state-based idempotency preserved
    });

    it("invalid signature creates no ledger entry", async () => {
      const payload = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { order_id: "x", id: "y" } } } });

      const response = await request(app)
        .post("/api/payments/webhook")
        .set("Content-Type", "application/json")
        .set("x-razorpay-signature", "invalid")
        .set("x-razorpay-event-id", "evt_invalid_sig")
        .send(payload);

      expect(response.status).toBe(400);
      expect(await RazorpayWebhookEvent.countDocuments()).toBe(0);
    });

    it("existing duplicate captured/failed payment protections remain intact with event IDs", async () => {
      const user = await createTestUser();
      const { order, product } = await createTestOrder({}, user._id);
      const stockBefore = (await Product.findById(product._id))!.stock;
      const razorpayOrderId = "rzp_order_ledger_existing_protections";
      await Order.findByIdAndUpdate(order._id, { razorpayOrderId, razorpayOrderIds: [razorpayOrderId] });

      const failedPayload = JSON.stringify({ event: "payment.failed", payload: { payment: { entity: { order_id: razorpayOrderId } } } });
      const failedSig = makeWebhookSignature(failedPayload);
      await request(app).post("/api/payments/webhook").set("Content-Type", "application/json").set("x-razorpay-signature", failedSig).set("x-razorpay-event-id", "evt_existing_fail_1").send(failedPayload);
      await request(app).post("/api/payments/webhook").set("Content-Type", "application/json").set("x-razorpay-signature", failedSig).set("x-razorpay-event-id", "evt_existing_fail_2").send(failedPayload);

      const updated = await Order.findById(order._id).lean();
      expect(updated?.paymentStatus).toBe("FAILED");
      expect((await Product.findById(product._id).lean())?.stock).toBe(stockBefore + 1);
      expect(customerNotificationMock).toHaveBeenCalledTimes(1);
    });

    it("unsupported event type is marked PROCESSED only after durable receipt handling", async () => {
      const payload = JSON.stringify({ event: "payment.authorized", payload: { payment: { entity: { order_id: "rzp_order_unsupported", id: "pay_unsupported" } } } });

      const response = await request(app)
        .post("/api/payments/webhook")
        .set("Content-Type", "application/json")
        .set("x-razorpay-signature", makeWebhookSignature(payload))
        .set("x-razorpay-event-id", "evt_unsupported_1")
        .send(payload);

      expect(response.status).toBe(200);
      const ledger = await RazorpayWebhookEvent.findOne({ eventId: "evt_unsupported_1" }).lean();
      expect(ledger?.processingStatus).toBe("PROCESSED");
      expect(ledger?.eventType).toBe("payment.authorized");
      expect(ledger?.attemptCount).toBe(1);
    });

    it("stale worker cannot overwrite a reclaimed newer claim (A late PROCESSED loses to B)", async () => {
      const now = new Date();
      await RazorpayWebhookEvent.create({
        eventId: "evt_stale_race_1",
        eventType: "payment.captured",
        processingStatus: "PROCESSING",
        attemptCount: 1,
        receivedAt: new Date(now.getTime() - 5 * 60_000),
        processingStartedAt: new Date(now.getTime() - 5 * 60_000),
        leaseExpiresAt: new Date(now.getTime() - 60_000), // A's expired lease
      });

      // Simulate B reclaiming after lease expiry (same atomic shape as controller).
      const reclaimed = await RazorpayWebhookEvent.findOneAndUpdate(
        {
          eventId: "evt_stale_race_1",
          $or: [
            { processingStatus: { $in: ["RECEIVED", "FAILED"] } },
            { processingStatus: "PROCESSING", leaseExpiresAt: { $lte: now } },
            { processingStatus: "PROCESSING", leaseExpiresAt: { $exists: false } },
          ],
        },
        {
          $set: {
            eventType: "payment.captured",
            processingStatus: "PROCESSING",
            processingStartedAt: now,
            leaseExpiresAt: new Date(now.getTime() + 2 * 60_000),
          },
          $inc: { attemptCount: 1 },
          $unset: { processedAt: 1, lastError: 1 },
        },
        { returnDocument: "after" },
      ).lean();
      expect(reclaimed?.attemptCount).toBe(2);

      // Worker A finishes late and tries to mark PROCESSED for attempt 1.
      const staleMarked = await markRazorpayWebhookEventProcessed({ eventId: "evt_stale_race_1", attemptCount: 1 });
      expect(staleMarked).toBe(false);

      const afterStale = await RazorpayWebhookEvent.findOne({ eventId: "evt_stale_race_1" }).lean();
      expect(afterStale?.processingStatus).toBe("PROCESSING");
      expect(afterStale?.attemptCount).toBe(2);

      // Worker B completes successfully.
      const ownerMarked = await markRazorpayWebhookEventProcessed({ eventId: "evt_stale_race_1", attemptCount: 2 });
      expect(ownerMarked).toBe(true);

      const final = await RazorpayWebhookEvent.findOne({ eventId: "evt_stale_race_1" }).lean();
      expect(final?.processingStatus).toBe("PROCESSED");
      expect(final?.attemptCount).toBe(2);
    });

    it("webhook is blocked with retryable 503 when index readiness is unavailable (no ledger claim/business processing)", async () => {
      const user = await createTestUser();
      const { order } = await createTestOrder({}, user._id);
      const razorpayOrderId = "rzp_order_index_not_ready";
      const razorpayPaymentId = "rzp_payment_index_not_ready";
      await Order.findByIdAndUpdate(order._id, { razorpayOrderId, razorpayOrderIds: [razorpayOrderId] });
      markRazorpayWebhookIndexNotReady("missing_unique_eventid_index");

      const payload = JSON.stringify({
        event: "payment.captured",
        payload: { payment: { entity: { order_id: razorpayOrderId, id: razorpayPaymentId, amount: Math.round(order.totalAmount * 100), currency: "INR" } } },
      });

      const response = await request(app)
        .post("/api/payments/webhook")
        .set("Content-Type", "application/json")
        .set("x-razorpay-signature", makeWebhookSignature(payload))
        .set("x-razorpay-event-id", "evt_blocked_index_missing")
        .send(payload);

      expect(response.status).toBe(503);
      expect(response.body.code).toBe("RAZORPAY_WEBHOOK_INDEX_NOT_READY");
      expect(await RazorpayWebhookEvent.countDocuments()).toBe(0);
      const unchanged = await Order.findById(order._id).lean();
      expect(unchanged?.paymentStatus).toBe("PENDING");
      expect(customerNotificationMock).not.toHaveBeenCalled();
    });

    it("webhook proceeds normally when index readiness is verified", async () => {
      const user = await createTestUser();
      const { order } = await createTestOrder({}, user._id);
      const razorpayOrderId = "rzp_order_index_ready";
      const razorpayPaymentId = "rzp_payment_index_ready";
      await Order.findByIdAndUpdate(order._id, { razorpayOrderId, razorpayOrderIds: [razorpayOrderId] });
      await refreshRazorpayWebhookIndexStatus();

      const payload = JSON.stringify({
        event: "payment.captured",
        payload: { payment: { entity: { order_id: razorpayOrderId, id: razorpayPaymentId, amount: Math.round(order.totalAmount * 100), currency: "INR" } } },
      });

      const response = await request(app)
        .post("/api/payments/webhook")
        .set("Content-Type", "application/json")
        .set("x-razorpay-signature", makeWebhookSignature(payload))
        .set("x-razorpay-event-id", "evt_index_ready_ok")
        .send(payload);

      expect(response.status).toBe(200);
      expect((await Order.findById(order._id).lean())?.paymentStatus).toBe("PAID");
      expect((await RazorpayWebhookEvent.findOne({ eventId: "evt_index_ready_ok" }).lean())?.processingStatus).toBe("PROCESSED");
    });

    it("stale FAILED update cannot overwrite a newer PROCESSED state", async () => {
      await RazorpayWebhookEvent.create({
        eventId: "evt_stale_failed_1",
        eventType: "payment.failed",
        processingStatus: "PROCESSED",
        attemptCount: 2,
        receivedAt: new Date(),
        processedAt: new Date(),
      });

      const staleFailed = await markRazorpayWebhookEventFailed({
        eventId: "evt_stale_failed_1",
        attemptCount: 1,
        error: new Error("late failure from stale worker"),
      });
      expect(staleFailed).toBe(false);

      const ledger = await RazorpayWebhookEvent.findOne({ eventId: "evt_stale_failed_1" }).lean();
      expect(ledger?.processingStatus).toBe("PROCESSED");
      expect(ledger?.attemptCount).toBe(2);
      expect(ledger?.lastError).toBeUndefined();
    });
  });

  describe("Inventory transition concurrency", () => {
    async function restoreMovementsFor(order: { _id: mongoose.Types.ObjectId }) {
      return InventoryMovement.find({
        relatedOrderId: order._id,
        reason: "ORDER_RESTORE",
      }).sort({ createdAt: 1 }).lean();
    }

    it("serializes concurrent valid capture and cancellation without double release", async () => {
      const user = await createTestUser();
      const { order, product } = await createTestOrder({}, user._id);
      const razorpayOrderId = `rzp-race-cancel-${Date.now()}`;
      const paymentId = `pay-race-cancel-${Date.now()}`;
      await Order.findByIdAndUpdate(order._id, {
        razorpayOrderId,
        razorpayOrderIds: [razorpayOrderId],
      });
      const stockBefore = (await Product.findById(product._id).lean())!.stock;

      const [capture, cancellation] = await Promise.all([
        postCapturedWebhook(razorpayOrderId, paymentId, "evt_race_capture_cancel", 10_000),
        request(app)
          .post(`/api/orders/${order.orderNumber}/cancel`)
          .set("Authorization", `Bearer ${makeCustomerToken(user._id)}`),
      ]);

      expect(capture.status).toBe(200);
      expect(cancellation.status).toBe(200);
      const finalOrder = await Order.findById(order._id).lean();
      expect(finalOrder?.paymentStatus).toBe("PAID");
      expect(finalOrder?.orderStatus).toBe("CANCELLED");
      expect(finalOrder?.reconciliationStatus).toBe("REVIEW_REQUIRED");
      expect(["COMMITTED", "RELEASED"]).toContain(finalOrder?.inventoryStatus);

      const restoreMovements = await restoreMovementsFor(order);
      const finalStock = (await Product.findById(product._id).lean())!.stock;
      if (finalOrder?.inventoryStatus === "COMMITTED") {
        expect(finalStock).toBe(stockBefore);
        expect(restoreMovements).toHaveLength(0);
      } else {
        expect(finalStock).toBe(stockBefore + 1);
        expect(restoreMovements).toHaveLength(1);
        expect(restoreMovements[0]).toMatchObject({
          quantityChange: 1,
          previousStock: stockBefore,
          newStock: stockBefore + 1,
        });
      }
      expect((await RazorpayWebhookEvent.findOne({ eventId: "evt_race_capture_cancel" }).lean())?.processingStatus).toBe("PROCESSED");
    });

    it("serializes valid capture and expiry; capture after release is reconciled without re-reserving", async () => {
      const user = await createTestUser();
      const { order, product } = await createTestOrder({}, user._id);
      const razorpayOrderId = `rzp-race-expiry-${Date.now()}`;
      await Order.findByIdAndUpdate(order._id, {
        razorpayOrderId,
        razorpayOrderIds: [razorpayOrderId],
        reservationExpiresAt: new Date(Date.now() - 60_000),
      });
      const stockBefore = (await Product.findById(product._id).lean())!.stock;

      const [capture, expiredCount] = await Promise.all([
        postCapturedWebhook(razorpayOrderId, `pay-race-expiry-${Date.now()}`, "evt_race_capture_expiry", 10_000),
        expireOnlineReservations(new Date()),
      ]);

      expect(capture.status).toBe(200);
      expect([0, 1]).toContain(expiredCount);
      const finalOrder = await Order.findById(order._id).lean();
      expect(finalOrder?.paymentStatus).toBe("PAID");
      if (expiredCount === 0) {
        expect(finalOrder?.orderStatus).toBe("PAYMENT_CONFIRMED");
        expect(finalOrder?.inventoryStatus).toBe("COMMITTED");
        expect((await Product.findById(product._id).lean())?.stock).toBe(stockBefore);
        expect(await restoreMovementsFor(order)).toHaveLength(0);
      } else {
        expect(finalOrder?.orderStatus).toBe("CANCELLED");
        expect(finalOrder?.inventoryStatus).toBe("RELEASED");
        expect(finalOrder?.reconciliationStatus).toBe("REVIEW_REQUIRED");
        expect((await Product.findById(product._id).lean())?.stock).toBe(stockBefore + 1);
        expect(await restoreMovementsFor(order)).toHaveLength(1);
      }
      expect((await RazorpayWebhookEvent.findOne({ eventId: "evt_race_capture_expiry" }).lean())?.processingStatus).toBe("PROCESSED");
    });

    it("serializes cancellation and expiry into one stock restoration", async () => {
      const user = await createTestUser();
      const { order, product } = await createTestOrder({}, user._id);
      await Order.findByIdAndUpdate(order._id, {
        reservationExpiresAt: new Date(Date.now() - 60_000),
      });
      const stockBefore = (await Product.findById(product._id).lean())!.stock;

      const [cancellation, expiredCount] = await Promise.all([
        request(app)
          .post(`/api/orders/${order.orderNumber}/cancel`)
          .set("Authorization", `Bearer ${makeCustomerToken(user._id)}`),
        expireOnlineReservations(new Date()),
      ]);

      expect([200, 409]).toContain(cancellation.status);
      expect([0, 1]).toContain(expiredCount);
      const finalOrder = await Order.findById(order._id).lean();
      expect(finalOrder?.paymentStatus).toBe("FAILED");
      expect(finalOrder?.orderStatus).toBe("CANCELLED");
      expect(finalOrder?.inventoryStatus).toBe("RELEASED");
      expect((await Product.findById(product._id).lean())?.stock).toBe(stockBefore + 1);
      const movements = await restoreMovementsFor(order);
      expect(movements).toHaveLength(1);
      expect(movements[0]).toMatchObject({
        quantityChange: 1,
        previousStock: stockBefore,
        newStock: stockBefore + 1,
      });
    });

    it("keeps simultaneous expiry sweeps idempotent", async () => {
      const user = await createTestUser();
      const { order, product } = await createTestOrder({}, user._id);
      await Order.findByIdAndUpdate(order._id, {
        reservationExpiresAt: new Date(Date.now() - 60_000),
      });
      const stockBefore = (await Product.findById(product._id).lean())!.stock;

      const results = await Promise.all([
        expireOnlineReservations(new Date()),
        expireOnlineReservations(new Date()),
      ]);

      expect(results.reduce((sum, count) => sum + count, 0)).toBe(1);
      const finalOrder = await Order.findById(order._id).lean();
      expect(finalOrder?.paymentStatus).toBe("FAILED");
      expect(finalOrder?.orderStatus).toBe("CANCELLED");
      expect(finalOrder?.inventoryStatus).toBe("RELEASED");
      expect((await Product.findById(product._id).lean())?.stock).toBe(stockBefore + 1);
      expect(await restoreMovementsFor(order)).toHaveLength(1);
    });

    it("keeps simultaneous cancellation attempts from restoring stock twice", async () => {
      const user = await createTestUser();
      const { order, product } = await createTestOrder({}, user._id);
      const stockBefore = (await Product.findById(product._id).lean())!.stock;
      const cancel = () => request(app)
        .post(`/api/orders/${order.orderNumber}/cancel`)
        .set("Authorization", `Bearer ${makeCustomerToken(user._id)}`);

      const responses = await Promise.all([cancel(), cancel()]);

      expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
      const finalOrder = await Order.findById(order._id).lean();
      expect(finalOrder?.paymentStatus).toBe("PENDING");
      expect(finalOrder?.orderStatus).toBe("CANCELLED");
      expect(finalOrder?.inventoryStatus).toBe("RELEASED");
      expect((await Product.findById(product._id).lean())?.stock).toBe(stockBefore + 1);
      expect(await restoreMovementsFor(order)).toHaveLength(1);
    });

    it("reconciles delayed and replayed capture after expiry without another inventory mutation", async () => {
      const user = await createTestUser();
      const { order, product } = await createTestOrder({}, user._id);
      const razorpayOrderId = `rzp-delayed-expiry-${Date.now()}`;
      const paymentId = `pay-delayed-expiry-${Date.now()}`;
      await Order.findByIdAndUpdate(order._id, {
        razorpayOrderId,
        razorpayOrderIds: [razorpayOrderId],
        reservationExpiresAt: new Date(Date.now() - 60_000),
      });
      const stockBefore = (await Product.findById(product._id).lean())!.stock;
      expect(await expireOnlineReservations(new Date())).toBe(1);

      const first = await postCapturedWebhook(razorpayOrderId, paymentId, "evt_delayed_capture_after_expiry", 10_000);
      const replay = await postCapturedWebhook(razorpayOrderId, paymentId, "evt_delayed_capture_after_expiry", 10_000);

      expect(first.status).toBe(200);
      expect(replay.status).toBe(200);
      expect(replay.body.duplicate).toBe(true);
      const finalOrder = await Order.findById(order._id).lean();
      expect(finalOrder?.paymentStatus).toBe("PAID");
      expect(finalOrder?.orderStatus).toBe("CANCELLED");
      expect(finalOrder?.inventoryStatus).toBe("RELEASED");
      expect(finalOrder?.reconciliationStatus).toBe("REVIEW_REQUIRED");
      expect((await Product.findById(product._id).lean())?.stock).toBe(stockBefore + 1);
      const movements = await restoreMovementsFor(order);
      expect(movements).toHaveLength(1);
      expect(movements[0]?.quantityChange).toBe(1);
      expect((await RazorpayWebhookEvent.findOne({ eventId: "evt_delayed_capture_after_expiry" }).lean())?.attemptCount).toBe(1);
    });
  });
});
