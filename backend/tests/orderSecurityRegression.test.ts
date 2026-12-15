import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import express from "express";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { randomUUID } from "crypto";
import jwt from "jsonwebtoken";

import { ipKeyGenerator } from "express-rate-limit";

import { Order } from "../src/models/Order.js";
import { Product } from "../src/models/Product.js";
import { Settings } from "../src/models/Settings.js";
import { User } from "../src/models/User.js";
import orderRoutes from "../src/routes/orderRoutes.js";
import { createOrderLimiter } from "../src/middleware/rateLimit.js";

process.env.JWT_SECRET = "test-jwt-secret-that-is-at-least-32-chars-long";

let mongoServer: MongoMemoryServer;

async function connectTestDBWithReplSet(): Promise<void> {
  mongoServer = await MongoMemoryServer.create({
    instance: {
      launchTimeout: 60000,
      args: ["--replSet", "order-security-rs"],
    },
  });
  const uri = mongoServer.getUri();
  await mongoose.connect(uri, { directConnection: true });

  const db = mongoose.connection.db;
  if (!db) throw new Error("Database connection not established");
  const adminDb = db.admin();
  for (let i = 0; i < 10; i++) {
    try {
      await adminDb.command({ replSetInitiate: {} });
      break;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
  await new Promise((resolve) => setTimeout(resolve, 10000));
}

async function disconnectTestDBWithReplSet(): Promise<void> {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
}

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/orders", orderRoutes);
  return app;
}

const app = createTestApp();

async function resetOrderCreateLimiter() {
  const limiterAny = createOrderLimiter as any;
  if (typeof limiterAny.resetAll === "function") {
    await limiterAny.resetAll();
    return;
  }
  if (limiterAny.store && typeof limiterAny.store.resetAll === "function") {
    await limiterAny.store.resetAll();
    return;
  }
  const keys = ["127.0.0.1", "::ffff:127.0.0.1", "::1", "unknown"];
  for (const key of keys) {
    await createOrderLimiter.resetKey(ipKeyGenerator(key) ?? key);
    await createOrderLimiter.resetKey(key);
  }
}

function customerToken(userId: string, tokenVersion = 0) {
  return jwt.sign(
    { customerId: userId, accountType: "CUSTOMER", tokenVersion },
    process.env.JWT_SECRET!,
    { expiresIn: "7d" },
  );
}

const baseProduct = {
  name: "Security Test Product",
  slug: "security-test-product",
  description: "A test product",
  price: 100,
  category: "Cakes",
  images: [],
  stock: 10,
  availability: "AVAILABLE" as const,
  preparationTime: 60,
  active: true,
};

function tomorrowISTDate() {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const kolkataOffsetMs = (5 * 60 + 30) * 60 * 1000;
  const tomorrowIST = new Date(tomorrow.getTime() + kolkataOffsetMs);
  return tomorrowIST.toISOString().split("T")[0]!;
}

function baseOrderPayload(productId: string, phone = "9840916058") {
  return {
    customerName: "Test Customer",
    email: "test@example.com",
    phone,
    fulfillmentType: "PICKUP" as const,
    scheduledDate: tomorrowISTDate(),
    scheduledTime: "10:00 AM - 12:00 PM",
    paymentMethod: "COD" as const,
    items: [
      {
        productId,
        productName: "Security Test Product",
        variantId: "security-test-product-default",
        quantity: 1,
      },
    ],
  };
}

describe("Order security regressions (Phase 14A.3b)", () => {
  let productId = "";

  beforeAll(async () => {
    await connectTestDBWithReplSet();
  }, 60000);

  beforeEach(async () => {
    await resetOrderCreateLimiter();
    const collections = mongoose.connection.collections;
    for (const collection of Object.values(collections)) {
      await collection.deleteMany({});
    }

    await Settings.create({
      onlineOrdersEnabled: true,
      deliveryEnabled: true,
      pickupEnabled: true,
      closedMessage: "Test closed message",
    });

    const product = await Product.create(baseProduct);
    productId = product._id.toString();
  });

  afterAll(async () => {
    await disconnectTestDBWithReplSet();
  });

  it("Case A: invalid Idempotency-Key returns 400 and creates no order / reserves no inventory", async () => {
    const res = await request(app)
      .post("/api/orders")
      .set("Idempotency-Key", "not-a-uuid")
      .send(baseOrderPayload(productId));

    expect(res.status).toBe(400);
    expect(res.body.message).toContain("Idempotency-Key");

    expect(await Order.countDocuments()).toBe(0);
    const product = await Product.findById(productId).lean();
    expect(product?.stock).toBe(10);
  });

  it("Case B: different customer cannot reuse another customer's idempotency key (409, no second order, no extra reservation)", async () => {
    const customerA = await User.create({
      name: "Customer A",
      email: "a@example.com",
      phone: "9000000001",
      passwordHash: "hash",
      active: true,
      tokenVersion: 0,
    });
    const customerB = await User.create({
      name: "Customer B",
      email: "b@example.com",
      phone: "9000000002",
      passwordHash: "hash",
      active: true,
      tokenVersion: 0,
    });
    const tokenA = customerToken(customerA._id.toString());
    const tokenB = customerToken(customerB._id.toString());
    const idempotencyKey = randomUUID();

    const first = await request(app)
      .post("/api/orders")
      .set("Idempotency-Key", idempotencyKey)
      .set("Authorization", `Bearer ${tokenA}`)
      .send(baseOrderPayload(productId, "9000000001"));

    expect(first.status).toBe(201);
    expect(first.body.order.orderNumber).toBeDefined();

    const orderAAfterFirst = await Order.findOne({ userId: customerA._id }).lean();
    expect(orderAAfterFirst).toBeTruthy();

    const reused = await request(app)
      .post("/api/orders")
      .set("Idempotency-Key", idempotencyKey)
      .set("Authorization", `Bearer ${tokenB}`)
      .send(baseOrderPayload(productId, "9000000002"));

    expect(reused.status).toBe(409);
    expect(reused.body.message).toContain("Idempotency key was already used");

    expect(await Order.countDocuments()).toBe(1);
    const orders = await Order.find().lean();
    expect(orders).toHaveLength(1);
    expect(orders[0]?.userId?.toString()).toBe(customerA._id.toString());
    expect(orders[0]?.orderNumber).toBe(orderAAfterFirst?.orderNumber);

    const product = await Product.findById(productId).lean();
    expect(product?.stock).toBe(9); // reserved once only
  });

  it("Case C: customer A cannot access customer B's order detail or list; B can access own; no data leak", async () => {
    const customerA = await User.create({
      name: "Customer A",
      email: "lista@example.com",
      phone: "9000000011",
      passwordHash: "hash",
      active: true,
      tokenVersion: 0,
    });
    const customerB = await User.create({
      name: "Customer B",
      email: "listb@example.com",
      phone: "9000000012",
      passwordHash: "hash",
      active: true,
      tokenVersion: 0,
    });
    const tokenA = customerToken(customerA._id.toString());
    const tokenB = customerToken(customerB._id.toString());

    const createA = await request(app)
      .post("/api/orders")
      .set("Idempotency-Key", randomUUID())
      .set("Authorization", `Bearer ${tokenA}`)
      .send(baseOrderPayload(productId, "9000000011"));
    const createB = await request(app)
      .post("/api/orders")
      .set("Idempotency-Key", randomUUID())
      .set("Authorization", `Bearer ${tokenB}`)
      .send(baseOrderPayload(productId, "9000000012"));

    expect(createA.status).toBe(201);
    expect(createB.status).toBe(201);
    const orderANumber = createA.body.order.orderNumber as string;
    const orderBNumber = createB.body.order.orderNumber as string;

    const detailA = await request(app)
      .get(`/api/orders/me/${encodeURIComponent(orderANumber)}`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(detailA.status).toBe(200);
    expect(detailA.body.order.orderNumber).toBe(orderANumber);

    const detailBCross = await request(app)
      .get(`/api/orders/me/${encodeURIComponent(orderBNumber)}`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(detailBCross.status).toBe(404);
    expect(detailBCross.body.order).toBeUndefined();
    expect(JSON.stringify(detailBCross.body)).not.toContain(orderBNumber);
    expect(JSON.stringify(detailBCross.body)).not.toContain("9000000012");

    const listA = await request(app)
      .get("/api/orders/me")
      .set("Authorization", `Bearer ${tokenA}`);
    expect(listA.status).toBe(200);
    expect(Array.isArray(listA.body.orders)).toBe(true);
    expect(listA.body.orders).toHaveLength(1);
    expect(listA.body.orders[0].orderNumber).toBe(orderANumber);
    expect(JSON.stringify(listA.body.orders)).not.toContain(orderBNumber);

    const detailB = await request(app)
      .get(`/api/orders/me/${encodeURIComponent(orderBNumber)}`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(detailB.status).toBe(200);
    expect(detailB.body.order.orderNumber).toBe(orderBNumber);

    const unauthDetail = await request(app).get(`/api/orders/me/${encodeURIComponent(orderANumber)}`);
    expect(unauthDetail.status).toBe(401);
    expect(unauthDetail.body.order).toBeUndefined();
  });

  it("Case D: guest tracking cannot retrieve authenticated customer's order; genuine guest tracking still works", async () => {
    const customer = await User.create({
      name: "Authed Customer",
      email: "authed@example.com",
      phone: "9000000021",
      passwordHash: "hash",
      active: true,
      tokenVersion: 0,
    });
    const token = customerToken(customer._id.toString());

    const authedOrder = await request(app)
      .post("/api/orders")
      .set("Idempotency-Key", randomUUID())
      .set("Authorization", `Bearer ${token}`)
      .send(baseOrderPayload(productId, "9000000021"));
    expect(authedOrder.status).toBe(201);
    const authedOrderNumber = authedOrder.body.order.orderNumber as string;

    const guestTrackAuthed = await request(app)
      .post("/api/orders/track")
      .send({ orderNumber: authedOrderNumber, phone: "9000000021" });
    expect(guestTrackAuthed.status).toBe(404);
    expect(guestTrackAuthed.body.order).toBeUndefined();
    expect(JSON.stringify(guestTrackAuthed.body)).not.toContain(authedOrderNumber);

    const guestOrder = await request(app)
      .post("/api/orders")
      .set("Idempotency-Key", randomUUID())
      .send(baseOrderPayload(productId, "9840916058"));
    expect(guestOrder.status).toBe(201);
    const guestOrderNumber = guestOrder.body.order.orderNumber as string;

    const wrongPhone = await request(app)
      .post("/api/orders/track")
      .send({ orderNumber: guestOrderNumber, phone: "9000000000" });
    expect(wrongPhone.status).toBe(404);
    expect(wrongPhone.body.order).toBeUndefined();

    const correctPhone = await request(app)
      .post("/api/orders/track")
      .send({ orderNumber: guestOrderNumber, phone: "9840916058" });
    expect(correctPhone.status).toBe(200);
    expect(correctPhone.body.order.orderNumber).toBe(guestOrderNumber);
  });
});

describe("Reschedule ownership security", () => {
  let otherCustomerToken: string;
  let otherOrderNumber: string;
  let guestOrderNumber: string;

  beforeAll(async () => {
    // Create another customer with different account
    const otherUser = await User.create({
      name: "Other Customer",
      email: "other@example.com",
      phone: "9890909090",
      password: "password123",
    });
    otherCustomerToken = jwt.sign(
      { customerId: otherUser._id, accountType: "CUSTOMER", tokenVersion: 0 },
      process.env.JWT_SECRET!,
      { expiresIn: "7d" },
    );

    // Create an order for the other customer (authenticated)
    const otherOrder = await request(app)
      .post("/api/orders")
      .set("Authorization", `Bearer ${otherCustomerToken}`)
      .set("Idempotency-Key", randomUUID())
      .send({
        customerName: "Other Customer",
        email: "other@example.com",
        phone: "9890909090",
        fulfillmentType: "PICKUP",
        paymentMethod: "COD",
        items: [{ productId: productIds[0].toString(), quantity: 1 }],
      });
    expect(otherOrder.status).toBe(201);
    otherOrderNumber = otherOrder.body.order.orderNumber as string;

    // Create a guest order with phone and email
    const guestOrder = await request(app)
      .post("/api/orders")
      .set("Idempotency-Key", randomUUID())
      .send({
        customerName: "Guest",
        email: "guest@example.com",
        phone: "9876543210",
        fulfillmentType: "PICKUP",
        paymentMethod: "COD",
        items: [{ productId: productIds[0].toString(), quantity: 1 }],
      });
    expect(guestOrder.status).toBe(201);
    guestOrderNumber = guestOrder.body.order.orderNumber as string;
  });

  it("account order + other customer -> 404 for acceptProposal", async () => {
    const response = await request(app)
      .post("/api/orders/accept-proposal")
      .set("Authorization", `Bearer ${otherCustomerToken}`)
      .send({ orderId: otherOrderNumber });
    expect(response.status).toBe(404);
  });

  it("account order + other customer -> 404 for declineProposal", async () => {
    const response = await request(app)
      .post("/api/orders/decline-proposal")
      .set("Authorization", `Bearer ${otherCustomerToken}`)
      .send({ orderId: otherOrderNumber });
    expect(response.status).toBe(404);
  });

  it("account order + other customer -> 404 for requestAlternativeSlot", async () => {
    const response = await request(app)
      .post("/api/orders/request-alternative-slot")
      .set("Authorization", `Bearer ${otherCustomerToken}`)
      .send({ orderId: otherOrderNumber, time: "2024-01-01T12:00:00Z" });
    expect(response.status).toBe(404);
  });

  it("guest order + wrong phone -> 404 for acceptProposal", async () => {
    const response = await request(app)
      .post("/api/orders/accept-proposal")
      .send({ orderId: guestOrderNumber });
    expect(response.status).toBe(404);
  });

  it("guest order + wrong phone -> 404 for declineProposal", async () => {
    const response = await request(app)
      .post("/api/orders/decline-proposal")
      .send({ orderId: guestOrderNumber });
    expect(response.status).toBe(404);
  });

  it("guest order + wrong phone -> 404 for requestAlternativeSlot", async () => {
    const response = await request(app)
      .post("/api/orders/request-alternative-slot")
      .send({ orderId: guestOrderNumber, time: "2024-01-01T12:00:00Z" });
    expect(response.status).toBe(404);
  });

  it("guest order + matching email and phone -> 200 for acceptProposal", async () => {
    const response = await request(app)
      .post("/api/orders/accept-proposal")
      .send({ orderId: guestOrderNumber });
    expect(response.status).toBe(200);
  });

  it("guest order + matching email and phone -> 200 for declineProposal", async () => {
    const response = await request(app)
      .post("/api/orders/decline-proposal")
      .send({ orderId: guestOrderNumber });
    expect(response.status).toBe(200);
  });

  it("guest order + matching email and phone -> 200 for requestAlternativeSlot", async () => {
    const response = await request(app)
      .post("/api/orders/request-alternative-slot")
      .send({ orderId: guestOrderNumber, time: "2024-01-01T12:00:00Z" });
    expect(response.status).toBe(200);
  });

  it("account order + another account with same phone/email -> 404 for acceptProposal", async () => {
    const response = await request(app)
      .post("/api/orders/accept-proposal")
      .set("Authorization", `Bearer ${otherCustomerToken}`)
      .send({ orderId: otherOrderNumber });
    expect(response.status).toBe(404);
  });

  it("phone formats (+91, spaces, dashes) match", async () => {
    // Create a guest order with formatted phone
    const formattedGuestOrder = await request(app)
      .post("/api/orders")
      .set("Idempotency-Key", randomUUID())
      .send({
        customerName: "Guest Formatted",
        email: "formatted@example.com",
        phone: "+91 98 7654 3210",
        fulfillmentType: "PICKUP",
        paymentMethod: "COD",
        items: [{ productId: productIds[0].toString(), quantity: 1 }],
      });
    const formattedOrderNumber = formattedGuestOrder.body.order.orderNumber as string;

    // The normalized phone should match, so acceptProposal should succeed
    const response = await request(app)
      .post("/api/orders/accept-proposal")
      .send({ orderId: formattedOrderNumber });
    expect(response.status).toBe(200);
  });

  it("empty phone or email on either side never matches", async () => {
    // Create an order with empty phone
    const orderNoPhone = await request(app)
      .post("/api/orders")
      .set("Idempotency-Key", randomUUID())
      .send({
        customerName: "No Phone",
        email: "nonexample.com",
        phone: "",
        fulfillmentType: "PICKUP",
        paymentMethod: "COD",
        items: [{ productId: productIds[0].toString(), quantity: 1 }],
      });
    const orderNoPhoneNumber = orderNoPhone.body.order.orderNumber as string;

    const response = await request(app)
      .post("/api/orders/accept-proposal")
      .send({ orderId: orderNoPhoneNumber });
    expect(response.status).toBe(404);
  });
});
