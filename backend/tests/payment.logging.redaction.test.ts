import crypto from "node:crypto";
import { beforeAll, beforeEach, afterAll, describe, expect, it, vi } from "vitest";
import request from "supertest";
import express from "express";
import jwt from "jsonwebtoken";

process.env.JWT_SECRET = "test-secret-that-is-at-least-32-characters-long";
process.env.RAZORPAY_KEY_ID = "rzp_test_mock";
process.env.RAZORPAY_KEY_SECRET = "mock_secret";
process.env.RAZORPAY_WEBHOOK_SECRET = "mock_webhook_secret";

const mockOrdersCreate = vi.fn();
const mockPaymentsFetch = vi.fn();
const customerNotificationMock = vi.fn();
const recalcMock = vi.fn();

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
vi.mock("../src/services/customerMetrics.js", () => ({
  recalculateCustomerMetrics: (...args: unknown[]) => recalcMock(...args),
}));

import { Order } from "../src/models/Order.js";
import { Product } from "../src/models/Product.js";
import { User } from "../src/models/User.js";
import {
  markRazorpayWebhookIndexNotReady,
  refreshRazorpayWebhookIndexStatus,
} from "../src/config/razorpayWebhookIndexReadiness.js";
import paymentRoutes from "../src/routes/paymentRoutes.js";
import { clearTestDB, connectTestDB, disconnectTestDB } from "./testDatabase.js";

function createTestApp() {
  const app = express();
  app.use("/api/payments/webhook", express.raw({ type: "application/json" }));
  app.use(express.json());
  app.use("/api/payments", paymentRoutes);
  return app;
}

const app = createTestApp();

function signPayment(orderId: string, paymentId: string): string {
  return crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET!)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
}

describe("BLB-SEC-019 payment logging redaction", () => {
  beforeAll(async () => {
    await connectTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();
    vi.clearAllMocks();
    recalcMock.mockResolvedValue(undefined);
    mockOrdersCreate.mockResolvedValue({ id: "order_test_1", amount: 10000, currency: "INR" });
    mockPaymentsFetch.mockResolvedValue({
      id: "pay_test_1",
      order_id: "order_test_1",
      status: "captured",
      amount: 10000,
      currency: "INR",
    });
    markRazorpayWebhookIndexNotReady("test_setup");
    try { await refreshRazorpayWebhookIndexStatus(); } catch { /* test db has no index */ }
  });

  afterAll(async () => {
    await disconnectTestDB();
  });

  it("does not log userId or full error object when metrics recalculation fails (verify path)", async () => {
    const user = await User.create({
      name: "Log Test User",
      email: "logtest@example.com",
      phone: "9000000099",
      passwordHash: "x",
    });
    const token = jwt.sign(
      { customerId: user._id.toString(), accountType: "CUSTOMER", tokenVersion: 0 },
      process.env.JWT_SECRET!,
      { expiresIn: "7d" },
    );
    const product = await Product.create({
      name: "Cake",
      slug: "cake-log-test",
      description: "d",
      price: 100,
      category: "Cakes",
      stock: 10,
      preparationTime: 1,
      images: [],
      active: true,
      availability: "AVAILABLE",
    });

    await Order.create({
      orderNumber: "SV-LOG-001",
      userId: user._id,
      customer: { name: "Log Test User", phone: "9000000099", email: "logtest@example.com" },
      customerName: "Log Test User",
      phone: "9000000099",
      fulfillmentType: "PICKUP",
      scheduledDate: "2026-12-10",
      scheduledTime: "10:00 AM - 12:00 PM",
      items: [{
        productId: product._id,
        productName: "Cake",
        variantId: "default",
        quantity: 1,
        unitPrice: 100,
        itemTotal: 100,
        totalPrice: 100,
      }],
      subtotal: 100,
      deliveryFee: 0,
      totalAmount: 100,
      paymentMethod: "ONLINE",
      paymentStatus: "PENDING",
      orderStatus: "PLACED",
      razorpayOrderId: "order_test_1",
      razorpayOrderIds: ["order_test_1"],
      inventoryStatus: "RESERVED",
    } as any);

    const sensitiveUserId = user._id.toString();
    const secretLike = "SECRET_SHOULD_NOT_LEAK";
    recalcMock.mockRejectedValueOnce(new Error(secretLike));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await request(app)
      .post("/api/payments/verify")
      .set("Authorization", `Bearer ${token}`)
      .send({
        razorpay_order_id: "order_test_1",
        razorpay_payment_id: "pay_test_1",
        razorpay_signature: signPayment("order_test_1", "pay_test_1"),
      });

    expect(res.status, JSON.stringify(res.body)).toBe(200);

    const logged = errorSpy.mock.calls.map((args) => args.map((a) => String(a)).join(" ")).join("\n");
    expect(logged).toContain("Customer metrics recalculation failed");
    expect(logged).not.toContain(sensitiveUserId);
    expect(logged).not.toContain(secretLike);

    errorSpy.mockRestore();
  });
});
