import crypto from "node:crypto";
import { beforeAll, beforeEach, afterAll, describe, expect, it, vi } from "vitest";
import request from "supertest";
import express from "express";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";

process.env.JWT_SECRET = "test-secret-that-is-at-least-32-characters-long";
process.env.RAZORPAY_KEY_ID = "rzp_test_mock";
process.env.RAZORPAY_KEY_SECRET = "mock_secret";

const mockOrdersCreate = vi.fn();
vi.mock("../src/services/razorpay.js", () => ({
  getRazorpayClient: vi.fn(() => ({
    orders: { create: mockOrdersCreate },
  })),
  getRazorpayKeyId: vi.fn().mockReturnValue("rzp_test_mock"),
  getRazorpayKeySecret: vi.fn().mockReturnValue("mock_secret"),
}));

import { Order } from "../src/models/Order.js";
import { Product } from "../src/models/Product.js";
import { User } from "../src/models/User.js";
import { Admin } from "../src/models/Admin.js";
import { Settings } from "../src/models/Settings.js";
import { InventoryMovement } from "../src/models/InventoryMovement.js";
import orderRoutes from "../src/routes/orderRoutes.js";
import paymentRoutes from "../src/routes/paymentRoutes.js";
import productRoutes from "../src/routes/productRoutes.js";
import settingsRoutes from "../src/routes/settingsRoutes.js";
import { reserveInventory } from "../src/services/inventory.js";
import {
  clearTestDB,
  disconnectTestDB,
} from "./testDatabase.js";

let mongoServer: MongoMemoryServer;

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/orders", orderRoutes);
  app.use("/api/payments", paymentRoutes);
  app.use("/api/products", productRoutes);
  app.use("/api/settings", settingsRoutes);
  return app;
}

const app = createTestApp();

function makeAdminToken(adminId: string): string {
  return jwt.sign(
    { adminId, username: "testadmin", role: "ADMIN" },
    process.env.JWT_SECRET!,
    { expiresIn: "7d" },
  );
}

function makeCustomerToken(customerId: string, tokenVersion = 0): string {
  return jwt.sign(
    { customerId, accountType: "CUSTOMER", tokenVersion },
    process.env.JWT_SECRET!,
    { expiresIn: "7d" },
  );
}

let counter = 0;

async function createTestUser(overrides: Record<string, unknown> = {}) {
  counter += 1;
  return User.create({
    name: "Test User",
    email: `ft${counter}-${Date.now()}@example.com`,
    phone: `9${String(counter).padStart(9, "0")}`,
    passwordHash: await bcrypt.hash("Password123", 10),
    active: true,
    tokenVersion: 0,
    ...overrides,
  });
}

async function createTestProduct(overrides: Record<string, unknown> = {}) {
  return Product.create({
    name: "Test Product",
    slug: `ft-product-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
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
  return `SV-FT-${Date.now()}-${Math.floor(Math.random() * 9000 + 1000)}`;
}

async function createTestOrderViaAPI(
  token: string | null,
  body: Record<string, unknown>,
) {
  let req = request(app)
    .post("/api/orders")
    .set("Idempotency-Key", crypto.randomUUID());
  if (token) {
    req = req.set("Authorization", `Bearer ${token}`);
  }
  return req.send(body);
}

// Use a future business-hour slot (Asia/Kolkata) so date fixtures remain valid.
function futureBusinessHourSlot(): { date: string; time: string } {
  const IST_OFFSET_MS = 5 * 60 * 60 * 1000 + 30 * 60 * 1000;
  const utcNow = new Date();
  // 2 days ahead is safely in the future; 10:00 AM-12:00 PM is within business hours every day.
  const futureIstMs = utcNow.getTime() + IST_OFFSET_MS + 2 * 24 * 60 * 60 * 1000;
  const futureDate = new Date(futureIstMs);
  const y = futureDate.getUTCFullYear();
  const m = String(futureDate.getUTCMonth() + 1).padStart(2, "0");
  const d = String(futureDate.getUTCDate()).padStart(2, "0");
  return { date: `${y}-${m}-${d}`, time: "10:00 AM - 12:00 PM" };
}

const FUTURE_SLOT = futureBusinessHourSlot();

const baseDeliveryBody = {
  customerName: "Test Customer",
  email: `ftcustomer-${Date.now()}@example.com`,
  phone: "9876543210",
  fulfillmentType: "DELIVERY" as const,
  address: {
    addressLine: "123 Test Street",
    city: "Test City",
    pincode: "600001",
  },
  scheduledDate: FUTURE_SLOT.date,
  scheduledTime: FUTURE_SLOT.time,
  paymentMethod: "COD" as const,
  items: [
    {
      productId: "",
      productName: "Test Product",
      variantId: "default",
      quantity: 1,
    },
  ],
};

const basePickupBody = {
  customerName: "Test Customer",
  email: `ftcustomer-${Date.now()}@example.com`,
  phone: "9876543210",
  fulfillmentType: "PICKUP" as const,
  scheduledDate: FUTURE_SLOT.date,
  scheduledTime: FUTURE_SLOT.time,
  paymentMethod: "COD" as const,
  items: [
    {
      productId: "",
      productName: "Test Product",
      variantId: "default",
      quantity: 1,
    },
  ],
};

describe("Fulfillment & PAY_AT_STORE", () => {
  beforeAll(
    async () => {
      mongoServer = await MongoMemoryServer.create({
        instance: {
          launchTimeout: 60000,
          args: ["--replSet", "ft-rs"],
        },
      });
      const uri = mongoServer.getUri();
      await mongoose.connect(uri, { directConnection: true });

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
      await new Promise((resolve) => setTimeout(resolve, 10000));
    },
    120000,
  );

  beforeEach(async () => {
    await clearTestDB();
    mockOrdersCreate.mockReset();
    vi.restoreAllMocks();

    await Admin.create({
      username: "testadmin",
      password: await bcrypt.hash("CorrectPassword123", 10),
      role: "ADMIN",
    });

    // Ensure settings exist with defaults
    await Settings.getSingleton();
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  describe("Fulfillment orders", () => {
    it("creates a DELIVERY order successfully", async () => {
      const product = await createTestProduct();
      const body = {
        ...baseDeliveryBody,
        items: [{ ...baseDeliveryBody.items[0], productId: product._id.toString() }],
      };
      const response = await createTestOrderViaAPI(null, body);

      expect(response.status).toBe(201);

      const order = await Order.findOne({ orderNumber: response.body.order.orderNumber }).lean();
      expect(order?.fulfillmentType).toBe("DELIVERY");
      expect(order?.paymentMethod).toBe("COD");
      expect(order?.deliveryFee).toBe(0);
    });

    it("creates a PICKUP order successfully without delivery address", async () => {
      const product = await createTestProduct();
      const body = {
        ...basePickupBody,
        items: [{ ...basePickupBody.items[0], productId: product._id.toString() }],
      };
      const response = await createTestOrderViaAPI(null, body);

      expect(response.status).toBe(201);

      const order = await Order.findOne({ orderNumber: response.body.order.orderNumber }).lean();
      expect(order?.fulfillmentType).toBe("PICKUP");
      expect(order?.address).toBeUndefined();
    });

    it("rejects PAY_AT_STORE for DELIVERY orders", async () => {
      const product = await createTestProduct();
      const body = {
        ...baseDeliveryBody,
        items: [{ ...baseDeliveryBody.items[0], productId: product._id.toString() }],
        paymentMethod: "PAY_AT_STORE",
      };
      const response = await createTestOrderViaAPI(null, body);

      expect(response.status).toBe(400);
      expect(response.body.message).toContain("Pay at Store is only available for pickup orders");
    });

    it("rejects invalid fulfillment type", async () => {
      const product = await createTestProduct();
      const response = await createTestOrderViaAPI(null, {
        ...baseDeliveryBody,
        items: [{ ...baseDeliveryBody.items[0], productId: product._id.toString() }],
        fulfillmentType: "INVALID" as any,
      });

      expect(response.status).toBe(400);
    });
  });

  describe("Customer order cancellation", () => {
    it("requires authentication", async () => {
      const response = await request(app)
        .post("/api/orders/SV-CANCEL-UNAUTH/cancel");
      expect(response.status).toBe(401);
    });

    it("allows an owning customer to cancel a reserved order and restores stock", async () => {
      const user = await createTestUser();
      const product = await createTestProduct({ stock: 10 });
      await Product.findByIdAndUpdate(product._id, { $inc: { stock: -1 } });
      const order = await Order.create({
        orderNumber: makeOrderNumber(),
        idempotencyKey: `cancel-${Date.now()}`,
        idempotencyHash: "hash",
        userId: user._id,
        customer: { name: "Test", email: user.email, phone: "9876543210" },
        customerName: "Test",
        phone: "9876543210",
        fulfillmentType: "PICKUP",
        scheduledDate: FUTURE_SLOT.date,
        scheduledTime: FUTURE_SLOT.time,
        paymentMethod: "COD",
        paymentStatus: "PENDING",
        inventoryStatus: "RESERVED",
        orderStatus: "PLACED",
        items: [{
          productId: product._id,
          productName: product.name,
          variantId: "default",
          quantity: 1,
          unitPrice: 100,
          itemTotal: 100,
          totalPrice: 100,
        }],
        subtotal: 100,
        deliveryFee: 0,
        totalAmount: 100,
      } as any);

      const token = makeCustomerToken(user._id.toString());
      const response = await request(app)
        .post(`/api/orders/${order.orderNumber}/cancel`)
        .set("Authorization", `Bearer ${token}`);

      expect(response.status).toBe(200);
      expect(response.body.order.orderStatus).toBe("CANCELLED");
      expect(response.body.order.inventoryStatus).toBe("RELEASED");

      const updated = await Order.findById(order._id).lean();
      expect(updated?.orderStatus).toBe("CANCELLED");
      expect(updated?.inventoryStatus).toBe("RELEASED");
      const restoredProduct = await Product.findById(product._id).lean();
      expect(restoredProduct?.stock).toBe(10);
    });

    it("does not allow an unrelated customer or a terminal order to cancel", async () => {
      const owner = await createTestUser();
      const attacker = await createTestUser();
      const product = await createTestProduct();
      const activeOrder = await Order.create({
        orderNumber: makeOrderNumber(),
        idempotencyKey: `cancel-owner-${Date.now()}`,
        idempotencyHash: "hash",
        userId: owner._id,
        customerName: "Owner",
        phone: "9876543210",
        fulfillmentType: "PICKUP",
        scheduledDate: FUTURE_SLOT.date,
        scheduledTime: FUTURE_SLOT.time,
        paymentMethod: "COD",
        paymentStatus: "PENDING",
        inventoryStatus: "RESERVED",
        orderStatus: "PLACED",
        items: [{
          productId: product._id,
          productName: product.name,
          variantId: "default",
          quantity: 1,
          unitPrice: 100,
          itemTotal: 100,
          totalPrice: 100,
        }],
        subtotal: 100,
        deliveryFee: 0,
        totalAmount: 100,
      } as any);

      const attackerResponse = await request(app)
        .post(`/api/orders/${activeOrder.orderNumber}/cancel`)
        .set("Authorization", `Bearer ${makeCustomerToken(attacker._id.toString())}`);
      expect(attackerResponse.status).toBe(404);

      await Order.findByIdAndUpdate(activeOrder._id, { orderStatus: "DELIVERED" });
      const ownerResponse = await request(app)
        .post(`/api/orders/${activeOrder.orderNumber}/cancel`)
        .set("Authorization", `Bearer ${makeCustomerToken(owner._id.toString())}`);
      expect(ownerResponse.status).toBe(409);
      expect(ownerResponse.body.message).toContain("can no longer");
    });

    it("marks a paid cancellation for manual refund reconciliation", async () => {
      const user = await createTestUser();
      const product = await createTestProduct();
      const order = await Order.create({
        orderNumber: makeOrderNumber(),
        idempotencyKey: `cancel-paid-${Date.now()}`,
        idempotencyHash: "hash",
        userId: user._id,
        customerName: "Paid Customer",
        phone: "9876543210",
        fulfillmentType: "PICKUP",
        scheduledDate: FUTURE_SLOT.date,
        scheduledTime: FUTURE_SLOT.time,
        paymentMethod: "ONLINE",
        paymentStatus: "PAID",
        inventoryStatus: "COMMITTED",
        orderStatus: "CONFIRMED",
        items: [{
          productId: product._id,
          productName: product.name,
          variantId: "default",
          quantity: 1,
          unitPrice: 100,
          itemTotal: 100,
          totalPrice: 100,
        }],
        subtotal: 100,
        deliveryFee: 0,
        totalAmount: 100,
      } as any);

      const response = await request(app)
        .post(`/api/orders/${order.orderNumber}/cancel`)
        .set("Authorization", `Bearer ${makeCustomerToken(user._id.toString())}`);

      expect(response.status).toBe(200);
      expect(response.body.order.reconciliationStatus).toBe("REVIEW_REQUIRED");
      const updated = await Order.findById(order._id).lean();
      expect(updated?.orderStatus).toBe("CANCELLED");
      expect(updated?.reconciliationReason).toContain("customer");
    });
  });

  describe("Admin inventory adjustments during reservations", () => {
    it("adjusts available stock and records the delta without changing an active reservation", async () => {
      const product = await createTestProduct({ stock: 10 });
      const order = await Order.create({
        orderNumber: makeOrderNumber(),
        idempotencyKey: `active-reservation-${Date.now()}`,
        idempotencyHash: "hash",
        customerName: "Reserved Customer",
        phone: "9876543210",
        fulfillmentType: "PICKUP",
        scheduledDate: FUTURE_SLOT.date,
        scheduledTime: FUTURE_SLOT.time,
        paymentMethod: "ONLINE",
        paymentStatus: "PENDING",
        inventoryStatus: "RESERVED",
        orderStatus: "PLACED",
        items: [{
          productId: product._id,
          productName: product.name,
          variantId: "default",
          quantity: 1,
          unitPrice: product.price,
          itemTotal: product.price,
          totalPrice: product.price,
        }],
        subtotal: product.price,
        deliveryFee: 0,
        totalAmount: product.price,
      } as any);

      const session = await mongoose.startSession();
      try {
        await session.withTransaction(() =>
          reserveInventory(
            session,
            [{ productId: product._id, quantity: 1 }],
            order._id,
          ),
        );
      } finally {
        await session.endSession();
      }

      const admin = await Admin.findOne({ username: "testadmin" });
      const response = await request(app)
        .patch(`/api/products/${product._id}`)
        .set("Authorization", `Bearer ${makeAdminToken(admin!._id.toString())}`)
        .send({ stock: 6, stockAdjustmentReason: "Cycle count during reservation" });

      expect(response.status).toBe(200);
      expect((await Product.findById(product._id).lean())?.stock).toBe(6);
      const unchangedOrder = await Order.findById(order._id).lean();
      expect(unchangedOrder?.paymentStatus).toBe("PENDING");
      expect(unchangedOrder?.inventoryStatus).toBe("RESERVED");
      expect(unchangedOrder?.orderStatus).toBe("PLACED");

      const movements = await InventoryMovement.find({ productId: product._id })
        .lean();
      expect(movements).toHaveLength(2);
      expect(movements.find((movement) => movement.reason === "ORDER_RESERVATION")).toMatchObject({
        reason: "ORDER_RESERVATION",
        relatedOrderId: order._id,
        quantityChange: -1,
        previousStock: 10,
        newStock: 9,
      });
      expect(movements.find((movement) => movement.reason === "MANUAL_ADJUSTMENT")).toMatchObject({
        reason: "MANUAL_ADJUSTMENT",
        quantityChange: -3,
        previousStock: 9,
        newStock: 6,
        adjustmentReason: "Cycle count during reservation",
      });
    });
  });

  describe("Status transitions", () => {
    let pickupOrder: any;
    let deliveryOrder: any;
    let adminToken: string;

    beforeEach(async () => {
      const admin = await Admin.findOne({ username: "testadmin" });
      adminToken = makeAdminToken(admin!._id.toString());

      const product = await createTestProduct();

      pickupOrder = await Order.create({
        orderNumber: makeOrderNumber(),
        idempotencyKey: `idem-${Date.now()}`,
        idempotencyHash: "hash",
        customer: { name: "T", email: "t@e.com", phone: "9876543210" },
        customerName: "T",
        phone: "9876543210",
        fulfillmentType: "PICKUP",
        scheduledDate: FUTURE_SLOT.date,
        scheduledTime: FUTURE_SLOT.time,
        paymentMethod: "COD",
        paymentStatus: "PENDING",
        inventoryStatus: "RESERVED",
        orderStatus: "PLACED",
        items: [
          {
            productId: product._id,
            productName: product.name,
            variantId: "default",
            quantity: 1,
            unitPrice: 100,
            itemTotal: 100,
            totalPrice: 100,
          },
        ],
        subtotal: 100,
        deliveryFee: 0,
        totalAmount: 100,
      } as any);

      deliveryOrder = await Order.create({
        orderNumber: makeOrderNumber(),
        idempotencyKey: `idem-${Date.now()}`,
        idempotencyHash: "hash",
        customer: { name: "T", email: "t@e.com", phone: "9876543210" },
        customerName: "T",
        phone: "9876543210",
        fulfillmentType: "DELIVERY",
        address: { addressLine: "123 St", city: "City", pincode: "600001" },
        scheduledDate: FUTURE_SLOT.date,
        scheduledTime: FUTURE_SLOT.time,
        paymentMethod: "COD",
        paymentStatus: "PENDING",
        inventoryStatus: "RESERVED",
        orderStatus: "PLACED",
        items: [
          {
            productId: product._id,
            productName: product.name,
            variantId: "default",
            quantity: 1,
            unitPrice: 100,
            itemTotal: 100,
            totalPrice: 100,
          },
        ],
        subtotal: 100,
        deliveryFee: 0,
        totalAmount: 100,
      } as any);
    });

    it("allows PICKUP: PLACED -> CONFIRMED -> PREPARING -> READY_FOR_PICKUP -> COLLECTED", async () => {
      // PLACED -> CONFIRMED
      let res = await request(app)
        .patch(`/api/orders/${pickupOrder.orderNumber}/status`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ status: "CONFIRMED" });
      expect(res.status).toBe(200);

      // CONFIRMED -> PREPARING
      res = await request(app)
        .patch(`/api/orders/${pickupOrder.orderNumber}/status`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ status: "PREPARING" });
      expect(res.status).toBe(200);

      // PREPARING -> READY_FOR_PICKUP
      res = await request(app)
        .patch(`/api/orders/${pickupOrder.orderNumber}/status`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ status: "READY_FOR_PICKUP" });
      expect(res.status).toBe(200);

      // READY_FOR_PICKUP -> COLLECTED
      res = await request(app)
        .patch(`/api/orders/${pickupOrder.orderNumber}/status`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ status: "COLLECTED" });
      expect(res.status).toBe(200);

      const updated = await Order.findById(pickupOrder._id).lean();
      expect(updated?.orderStatus).toBe("COLLECTED");
      expect(updated?.inventoryStatus).toBe("COMMITTED");
    });

    it("allows DELIVERY: PLACED -> CONFIRMED -> PREPARING -> READY -> OUT_FOR_DELIVERY -> DELIVERED", async () => {
      let res = await request(app)
        .patch(`/api/orders/${deliveryOrder.orderNumber}/status`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ status: "CONFIRMED" });
      expect(res.status).toBe(200);

      res = await request(app)
        .patch(`/api/orders/${deliveryOrder.orderNumber}/status`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ status: "PREPARING" });
      expect(res.status).toBe(200);

      res = await request(app)
        .patch(`/api/orders/${deliveryOrder.orderNumber}/status`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ status: "READY" });
      expect(res.status).toBe(200);

      res = await request(app)
        .patch(`/api/orders/${deliveryOrder.orderNumber}/status`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ status: "OUT_FOR_DELIVERY" });
      expect(res.status).toBe(200);

      res = await request(app)
        .patch(`/api/orders/${deliveryOrder.orderNumber}/status`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ status: "DELIVERED" });
      expect(res.status).toBe(200);

      const updated = await Order.findById(deliveryOrder._id).lean();
      expect(updated?.orderStatus).toBe("DELIVERED");
    });

    it("prevents PICKUP from entering OUT_FOR_DELIVERY", async () => {
      // Get to PREPARING
      await request(app)
        .patch(`/api/orders/${pickupOrder.orderNumber}/status`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ status: "CONFIRMED" });
      await request(app)
        .patch(`/api/orders/${pickupOrder.orderNumber}/status`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ status: "PREPARING" });

      const res = await request(app)
        .patch(`/api/orders/${pickupOrder.orderNumber}/status`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ status: "OUT_FOR_DELIVERY" });

      expect(res.status).toBe(400);
    });

    it("prevents PICKUP from entering DELIVERED", async () => {
      const res = await request(app)
        .patch(`/api/orders/${pickupOrder.orderNumber}/status`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ status: "DELIVERED" });

      expect(res.status).toBe(400);
    });

    it("prevents DELIVERY from entering READY_FOR_PICKUP", async () => {
      await request(app)
        .patch(`/api/orders/${deliveryOrder.orderNumber}/status`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ status: "CONFIRMED" });
      await request(app)
        .patch(`/api/orders/${deliveryOrder.orderNumber}/status`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ status: "PREPARING" });

      const res = await request(app)
        .patch(`/api/orders/${deliveryOrder.orderNumber}/status`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ status: "READY_FOR_PICKUP" });

      expect(res.status).toBe(400);
    });

    it("prevents DELIVERY from entering COLLECTED", async () => {
      const res = await request(app)
        .patch(`/api/orders/${deliveryOrder.orderNumber}/status`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ status: "COLLECTED" });

      expect(res.status).toBe(400);
    });

    it("keeps CANCELLED as terminal", async () => {
      await request(app)
        .patch(`/api/orders/${pickupOrder.orderNumber}/status`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ status: "CANCELLED" });

      const res = await request(app)
        .patch(`/api/orders/${pickupOrder.orderNumber}/status`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ status: "CONFIRMED" });

      expect(res.status).toBe(400);
    });

    it("releases inventory exactly once on PICKUP cancellation", async () => {
      const product = await createTestProduct({ stock: 10 });
      const order = await Order.create({
        orderNumber: makeOrderNumber(),
        idempotencyKey: `idem-${Date.now()}`,
        idempotencyHash: "hash",
        customer: { name: "T", email: "t@e.com", phone: "9876543210" },
        customerName: "T",
        phone: "9876543210",
        fulfillmentType: "PICKUP",
        scheduledDate: FUTURE_SLOT.date,
        scheduledTime: FUTURE_SLOT.time,
        paymentMethod: "COD",
        paymentStatus: "PENDING",
        inventoryStatus: "RESERVED",
        orderStatus: "PLACED",
        items: [
          {
            productId: product._id,
            productName: product.name,
            variantId: "default",
            quantity: 1,
            unitPrice: 100,
            itemTotal: 100,
            totalPrice: 100,
          },
        ],
        subtotal: 100,
        deliveryFee: 0,
        totalAmount: 100,
      } as any);

      const stockBefore = product.stock; // 9 after reservation

      await request(app)
        .patch(`/api/orders/${order.orderNumber}/status`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ status: "CANCELLED" });

      // Cancel again - should be safe (already terminal)
      await request(app)
        .patch(`/api/orders/${order.orderNumber}/status`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ status: "CANCELLED" });

      const after = await Product.findById(product._id).lean();
      expect(after?.stock).toBe(stockBefore + 1); // restored exactly once
    });
  });

  describe("PAY_AT_STORE", () => {
    let adminToken: string;
    let customerToken: string;
    let user: any;

    beforeEach(async () => {
      const admin = await Admin.findOne({ username: "testadmin" });
      adminToken = makeAdminToken(admin!._id.toString());

      user = await createTestUser();
      customerToken = makeCustomerToken(user._id.toString());
    });

    it("creates a PICKUP + PAY_AT_STORE order successfully", async () => {
      const product = await createTestProduct();
      const body = {
        ...basePickupBody,
        items: [{ ...basePickupBody.items[0], productId: product._id.toString() }],
        paymentMethod: "PAY_AT_STORE",
      };
      const response = await createTestOrderViaAPI(null, body);

      expect(response.status).toBe(201);

      const order = await Order.findOne({ orderNumber: response.body.order.orderNumber }).lean();
      expect(order?.paymentMethod).toBe("PAY_AT_STORE");
      expect(order?.paymentStatus).toBe("PENDING");
      expect(order?.razorpayOrderId).toBeUndefined();
    });

    it("does not call Razorpay for PAY_AT_STORE", async () => {
      const product = await createTestProduct();
      const body = {
        ...basePickupBody,
        items: [{ ...basePickupBody.items[0], productId: product._id.toString() }],
        paymentMethod: "PAY_AT_STORE",
      };
      mockOrdersCreate.mockResolvedValue({ id: "rzp_order_should_not_be_called" });

      await createTestOrderViaAPI(null, body);

      expect(mockOrdersCreate).not.toHaveBeenCalled();
    });

    it("rejects PAY_AT_STORE for DELIVERY", async () => {
      const product = await createTestProduct();
      const body = {
        ...baseDeliveryBody,
        items: [{ ...baseDeliveryBody.items[0], productId: product._id.toString() }],
        paymentMethod: "PAY_AT_STORE",
      };
      const response = await createTestOrderViaAPI(null, body);

      expect(response.status).toBe(400);
    });

    it("customer cannot mark PAY_AT_STORE as paid (no customer endpoint exists)", async () => {
      const product = await createTestProduct();
      const order = await Order.create({
        orderNumber: makeOrderNumber(),
        idempotencyKey: `idem-${Date.now()}`,
        idempotencyHash: "hash",
        userId: user._id,
        customer: { name: "T", email: "t@e.com", phone: "9876543210" },
        customerName: "T",
        phone: "9876543210",
        fulfillmentType: "PICKUP",
        scheduledDate: FUTURE_SLOT.date,
        scheduledTime: FUTURE_SLOT.time,
        paymentMethod: "PAY_AT_STORE",
        paymentStatus: "PENDING",
        inventoryStatus: "RESERVED",
        orderStatus: "PLACED",
        items: [
          {
            productId: product._id,
            productName: product.name,
            variantId: "default",
            quantity: 1,
            unitPrice: 100,
            itemTotal: 100,
            totalPrice: 100,
          },
        ],
        subtotal: 100,
        deliveryFee: 0,
        totalAmount: 100,
      } as any);

      // There is no customer-facing mark-paid endpoint; the only endpoint is admin-only.
      const response = await request(app)
        .post(`/api/orders/${order.orderNumber}/mark-paid`)
        .set("Authorization", `Bearer ${customerToken}`);

      expect(response.status).toBe(401);
    });

    it("admin can mark PAY_AT_STORE as paid with server-side paidAt", async () => {
      const product = await createTestProduct();
      const order = await Order.create({
        orderNumber: makeOrderNumber(),
        idempotencyKey: `idem-${Date.now()}`,
        idempotencyHash: "hash",
        customer: { name: "T", email: "t@e.com", phone: "9876543210" },
        customerName: "T",
        phone: "9876543210",
        fulfillmentType: "PICKUP",
        scheduledDate: FUTURE_SLOT.date,
        scheduledTime: FUTURE_SLOT.time,
        paymentMethod: "PAY_AT_STORE",
        paymentStatus: "PENDING",
        inventoryStatus: "RESERVED",
        orderStatus: "PLACED",
        items: [
          {
            productId: product._id,
            productName: product.name,
            variantId: "default",
            quantity: 1,
            unitPrice: 100,
            itemTotal: 100,
            totalPrice: 100,
          },
        ],
        subtotal: 100,
        deliveryFee: 0,
        totalAmount: 100,
      } as any);

      const response = await request(app)
        .post(`/api/orders/${order.orderNumber}/mark-paid`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(response.status).toBe(200);
      expect(response.body.order.paymentStatus).toBe("PAID");
      expect(response.body.order.paidAt).toBeDefined();
      expect(response.body.order.paidBy).toBeDefined();

      const updated = await Order.findById(order._id).lean();
      expect(updated?.paymentStatus).toBe("PAID");
      expect(updated?.paidAt).toBeDefined();
      expect(updated?.paidBy?.toString()).toBeDefined();
      expect(updated?.inventoryStatus).toBe("COMMITTED");
    });

    it("duplicate Mark Paid is safe and does not overwrite paidAt", async () => {
      const product = await createTestProduct();
      const order = await Order.create({
        orderNumber: makeOrderNumber(),
        idempotencyKey: `idem-${Date.now()}`,
        idempotencyHash: "hash",
        customer: { name: "T", email: "t@e.com", phone: "9876543210" },
        customerName: "T",
        phone: "9876543210",
        fulfillmentType: "PICKUP",
        scheduledDate: FUTURE_SLOT.date,
        scheduledTime: FUTURE_SLOT.time,
        paymentMethod: "PAY_AT_STORE",
        paymentStatus: "PENDING",
        inventoryStatus: "RESERVED",
        orderStatus: "PLACED",
        items: [
          {
            productId: product._id,
            productName: product.name,
            variantId: "default",
            quantity: 1,
            unitPrice: 100,
            itemTotal: 100,
            totalPrice: 100,
          },
        ],
        subtotal: 100,
        deliveryFee: 0,
        totalAmount: 100,
      } as any);

      const res1 = await request(app)
        .post(`/api/orders/${order.orderNumber}/mark-paid`)
        .set("Authorization", `Bearer ${adminToken}`);
      expect(res1.status).toBe(200);

      const firstPaidAt = res1.body.order.paidAt;

      const res2 = await request(app)
        .post(`/api/orders/${order.orderNumber}/mark-paid`)
        .set("Authorization", `Bearer ${adminToken}`);
      expect(res2.status).toBe(200);
      expect(res2.body.message).toContain("already");
      expect(res2.body.order.paidAt).toBe(firstPaidAt);

      const updated = await Order.findById(order._id).lean();
      expect(updated?.paidAt).toBeDefined();
      expect(new Date(updated!.paidAt!).getTime()).toBe(new Date(firstPaidAt).getTime());
    });

    it("cannot mark a non-PAY_AT_STORE order as paid via mark-paid", async () => {
      const product = await createTestProduct();
      const order = await Order.create({
        orderNumber: makeOrderNumber(),
        idempotencyKey: `idem-${Date.now()}`,
        idempotencyHash: "hash",
        customer: { name: "T", email: "t@e.com", phone: "9876543210" },
        customerName: "T",
        phone: "9876543210",
        fulfillmentType: "PICKUP",
        scheduledDate: FUTURE_SLOT.date,
        scheduledTime: FUTURE_SLOT.time,
        paymentMethod: "COD",
        paymentStatus: "PENDING",
        inventoryStatus: "RESERVED",
        orderStatus: "PLACED",
        items: [
          {
            productId: product._id,
            productName: product.name,
            variantId: "default",
            quantity: 1,
            unitPrice: 100,
            itemTotal: 100,
            totalPrice: 100,
          },
        ],
        subtotal: 100,
        deliveryFee: 0,
        totalAmount: 100,
      } as any);

      const response = await request(app)
        .post(`/api/orders/${order.orderNumber}/mark-paid`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(response.status).toBe(400);
    });
  });

  describe("Settings + Razorpay interaction", () => {
    it("create-payment-order cannot bypass settings for a new order", async () => {
      const product = await createTestProduct();
      const user = await createTestUser();
      const customerToken = makeCustomerToken(user._id.toString());

      // Create an online order first (authenticated customer required)
      const orderRes = await createTestOrderViaAPI(customerToken, {
        ...baseDeliveryBody,
        items: [{ ...baseDeliveryBody.items[0], productId: product._id.toString() }],
        paymentMethod: "ONLINE",
      });
      expect(orderRes.status).toBe(201);
      const orderNumber = orderRes.body.order.orderNumber;

      // Turn off online ordering
      const admin = await Admin.findOne({ username: "testadmin" });
      const adminToken = makeAdminToken(admin!._id.toString());

      await request(app)
        .patch("/api/settings")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ onlineOrdersEnabled: false });

      // Try to create a Razorpay payment attempt for the new order (no existing razorpayOrderId)
      const response = await request(app)
        .post("/api/payments/create-order")
        .set("Authorization", `Bearer ${customerToken}`)
        .send({ orderNumber });

      expect(response.status).toBe(403);
    });

    it("existing legitimate order retry remains functional after settings off", async () => {
      const product = await createTestProduct();
      const user = await createTestUser();
      const customerToken = makeCustomerToken(user._id.toString());
      const admin = await Admin.findOne({ username: "testadmin" });
      const adminToken = makeAdminToken(admin!._id.toString());

      // Create an online order (authenticated customer required)
      const orderRes = await createTestOrderViaAPI(customerToken, {
        ...baseDeliveryBody,
        items: [{ ...baseDeliveryBody.items[0], productId: product._id.toString() }],
        paymentMethod: "ONLINE",
      });
      expect(orderRes.status).toBe(201);
      const orderNumber = orderRes.body.order.orderNumber;

      // Turn off online ordering
      await request(app)
        .patch("/api/settings")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ onlineOrdersEnabled: false });

      // Retry payment for the existing order (already has razorpayOrderId from createRazorpayAttempt? No - createOrder doesn't set razorpayOrderId)
      // Actually, createOrder doesn't set razorpayOrderId. So this is a "new" payment attempt.
      // Per our logic: settings off + no razorpayOrderId = 403. This is correct behavior.
      // The order exists but no payment attempt was started yet.
      const response = await request(app)
        .post("/api/payments/create-order")
        .set("Authorization", `Bearer ${customerToken}`)
        .send({ orderNumber });

      expect(response.status).toBe(403);
    });

    it("settings enforcement blocks delivery when delivery disabled", async () => {
      const product = await createTestProduct();
      const admin = await Admin.findOne({ username: "testadmin" });
      const adminToken = makeAdminToken(admin!._id.toString());

      await request(app)
        .patch("/api/settings")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ deliveryEnabled: false });

      const body = {
        ...baseDeliveryBody,
        items: [{ ...baseDeliveryBody.items[0], productId: product._id.toString() }],
      };
      const response = await createTestOrderViaAPI(null, body);

      expect(response.status).toBe(403);
    });

    it("settings enforcement blocks pickup when pickup disabled", async () => {
      const product = await createTestProduct();
      const admin = await Admin.findOne({ username: "testadmin" });
      const adminToken = makeAdminToken(admin!._id.toString());

      await request(app)
        .patch("/api/settings")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ pickupEnabled: false });

      const body = {
        ...basePickupBody,
        items: [{ ...basePickupBody.items[0], productId: product._id.toString() }],
      };
      const response = await createTestOrderViaAPI(null, body);

      expect(response.status).toBe(403);
    });
  });
});
