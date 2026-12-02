import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import cookieParser from "cookie-parser";
import request from "supertest";
import jwt from "jsonwebtoken";
import crypto from "node:crypto";

import { connectTestDB, clearTestDB, disconnectTestDB } from "./testDatabase.js";
import authRoutes from "../src/routes/authRoutes.js";
import orderRoutes from "../src/routes/orderRoutes.js";
import productRoutes from "../src/routes/productRoutes.js";
import customCakeRoutes from "../src/routes/customCakeRoutes.js";
import adminCustomerRoutes from "../src/routes/adminCustomerRoutes.js";
import adminWhatsAppRoutes from "../src/routes/adminWhatsAppRoutes.js";
import { Admin } from "../src/models/Admin.js";
import { CustomCakeRequest } from "../src/models/CustomCakeRequest.js";
import { Order } from "../src/models/Order.js";
import { PendingRegistration } from "../src/models/PendingRegistration.js";
import { Product } from "../src/models/Product.js";
import { User } from "../src/models/User.js";
import { formatSlotDate } from "../src/services/slotValidation.js";

const googleAuthMocks = vi.hoisted(() => ({
  verifyGoogleIdToken: vi.fn(),
  isGoogleConfigured: vi.fn(() => true),
}));

vi.mock("../src/services/emailService.js", () => ({
  sendOtpEmail: vi.fn().mockResolvedValue(true),
  isBrevoConfigured: vi.fn(() => true),
  getBrevoPresenceChecks: vi.fn(),
  sendAdminLoginAlertOnce: vi.fn().mockResolvedValue(true),
}));

vi.mock("../src/services/googleAuth.js", () => googleAuthMocks);

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use("/api/auth", authRoutes);
  app.use("/api/orders", orderRoutes);
  app.use("/api/products", productRoutes);
  app.use("/api/custom-cake-requests", customCakeRoutes);
  app.use("/api/admin/customers", adminCustomerRoutes);
  app.use("/api/admin/whatsapp", adminWhatsAppRoutes);
  return app;
}

function makeAdminToken(adminId: string) {
  return jwt.sign(
    { adminId, username: "testadmin", role: "ADMIN", tokenVersion: 0 },
    process.env.JWT_SECRET!,
    { expiresIn: "1d" },
  );
}

function makeCustomerToken(customerId: string, tokenVersion = 0) {
  return jwt.sign(
    { customerId, accountType: "CUSTOMER", tokenVersion },
    process.env.JWT_SECRET!,
    { expiresIn: "1d" },
  );
}

describe("Audit defects regression suite", () => {
  const app = createTestApp();
  let adminToken: string;

  beforeAll(async () => {
    process.env.JWT_SECRET = "test-jwt-secret-that-is-at-least-32-chars-long";
    process.env.OTP_SECRET = "test-otp-secret-that-is-at-least-16-chars";
    await connectTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();
    const admin = await Admin.create({
      username: "testadmin",
      password: "hashed-password",
      role: "ADMIN",
      tokenVersion: 0,
    });
    adminToken = makeAdminToken(admin._id.toString());
    googleAuthMocks.isGoogleConfigured.mockReturnValue(true);
    googleAuthMocks.verifyGoogleIdToken.mockResolvedValue({
      googleId: "google-test-id",
      email: "google-user@example.com",
      emailVerified: true,
      name: "Google User",
    });
  });

  afterAll(async () => {
    await disconnectTestDB();
  });

  it("allows authenticated customer without saved phone to place an order using checkout phone", async () => {
    const userWithoutPhone = await User.create({
      name: "Google OAuth User",
      email: "oauth-checkout@example.com",
      googleId: "google-checkout-1",
      emailVerified: true,
      active: true,
    });
    const token = makeCustomerToken(userWithoutPhone._id.toString());

    const product = await Product.create({
      name: "Truffle Cake (1kg)",
      slug: "truffle-cake-1kg",
      description: "Rich chocolate truffle",
      price: 900,
      cost: 400,
      category: "Cakes",
      stock: 5,
      preparationTime: 60,
      availability: "AVAILABLE",
      active: true,
    });

    const tomorrowDate = formatSlotDate(new Date(Date.now() + 24 * 60 * 60 * 1000));
    const res = await request(app)
      .post("/api/orders")
      .set("Authorization", `Bearer ${token}`)
      .set("Idempotency-Key", crypto.randomUUID())
      .send({
        customerName: "Google OAuth User",
        email: "oauth-checkout@example.com",
        phone: "9876543210",
        fulfillmentType: "PICKUP",
        scheduledDate: tomorrowDate,
        scheduledTime: "10:00 AM - 12:00 PM",
        paymentMethod: "COD",
        items: [
          {
            productId: product._id.toString(),
            productName: product.name,
            variantId: "default",
            quantity: 1,
          },
        ],
      });

    expect(res.status).toBe(201);
    const savedOrder = await Order.findById(res.body.order.id).lean();
    expect(savedOrder?.phone).toBe("9876543210");
    expect(savedOrder?.customer?.phone).toBe("9876543210");
  });

  it("blocks any logged-in customer from responding to a guest order reschedule proposal (IDOR)", async () => {
    const product = await Product.create({
      name: "Butter Croissant",
      slug: "butter-croissant",
      description: "Flaky croissant",
      price: 120,
      cost: 50,
      category: "Pastries",
      stock: 10,
      preparationTime: 30,
      availability: "AVAILABLE",
      active: true,
    });

    const attacker = await User.create({
      name: "Other Customer",
      email: "attacker@example.com",
      phone: "9111111111",
      active: true,
    });
    const attackerToken = makeCustomerToken(attacker._id.toString());

    const futureProposalTime = new Date(Date.now() + 48 * 60 * 60 * 1000);
    const guestOrder = await Order.create({
      orderNumber: `SV-GUEST-${Date.now()}`,
      customer: { name: "Guest", email: "guest@example.com", phone: "9876543210" },
      customerName: "Guest",
      phone: "9876543210",
      fulfillmentType: "PICKUP",
      scheduledDate: formatSlotDate(new Date(Date.now() + 24 * 60 * 60 * 1000)),
      scheduledTime: "10:00 AM - 12:00 PM",
      paymentMethod: "COD",
      paymentStatus: "PENDING",
      orderStatus: "PLACED",
      items: [
        {
          productId: product._id,
          productName: product.name,
          variantId: "default",
          quantity: 1,
          unitPrice: 120,
          itemTotal: 120,
          totalPrice: 120,
        },
      ],
      subtotal: 120,
      deliveryFee: 0,
      totalAmount: 120,
      proposedSlot: {
        time: futureProposalTime,
        note: "Later time",
        status: "PENDING",
        proposedAt: new Date(),
        expiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000),
      },
      rescheduleProposals: [
        {
          proposalId: crypto.randomUUID(),
          proposedSlot: futureProposalTime,
          reason: "Later time",
          proposedAt: new Date(),
          status: "PENDING",
          expiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000),
        },
      ],
    } as any);

    const acceptRes = await request(app)
      .post(`/api/orders/${guestOrder._id}/proposal/accept`)
      .set("Authorization", `Bearer ${attackerToken}`);
    expect(acceptRes.status).toBe(404);

    const declineRes = await request(app)
      .post(`/api/orders/${guestOrder._id}/proposal/decline`)
      .set("Authorization", `Bearer ${attackerToken}`);
    expect(declineRes.status).toBe(404);

    const altRes = await request(app)
      .post(`/api/orders/${guestOrder._id}/proposal/request-alternative`)
      .set("Authorization", `Bearer ${attackerToken}`)
      .send({ time: futureProposalTime.toISOString(), note: "Attempt hijack" });
    expect(altRes.status).toBe(404);
  });

  it("handles regex special characters safely in search endpoints", async () => {
    await Product.create({
      name: "Vanilla Cake (1kg) [Special]*",
      slug: "vanilla-cake-1kg",
      description: "Test",
      price: 500,
      cost: 200,
      category: "Cakes",
      stock: 5,
      preparationTime: 60,
      availability: "AVAILABLE",
      active: true,
    });

    await User.create({
      name: "Search (User) [Test]",
      email: "regex-user+1@example.com",
      phone: "9876543210",
      active: true,
    });

    const specialQuery = encodeURIComponent("(1kg) [");
    const prodRes = await request(app).get(`/api/products?search=${specialQuery}`);
    expect(prodRes.status).toBe(200);
    expect(prodRes.body).toHaveLength(1);

    const userRes = await request(app)
      .get(`/api/admin/customers?search=${encodeURIComponent("(User) [")}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(userRes.status).toBe(200);
    expect(userRes.body.customers).toHaveLength(1);

    const ordersRes = await request(app)
      .get(`/api/orders?search=${encodeURIComponent("[unclosed(")}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(ordersRes.status).toBe(200);

    const cakesRes = await request(app)
      .get(`/api/custom-cake-requests?search=${encodeURIComponent("[unclosed(")}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(cakesRes.status).toBe(200);

    const waRes = await request(app)
      .get(`/api/admin/whatsapp/messages?search=${encodeURIComponent("[unclosed(")}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(waRes.status).toBe(200);
  });

  it("toggles customer active status cleanly in ESM and rejects invalid ObjectId with 400", async () => {
    const customer = await User.create({
      name: "Toggle Target",
      email: "toggle@example.com",
      phone: "9812345678",
      active: true,
    });

    const invalidRes = await request(app)
      .patch("/api/admin/customers/not-an-id/active")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ active: false });
    expect(invalidRes.status).toBe(400);

    const deactivateRes = await request(app)
      .patch(`/api/admin/customers/${customer._id}/active`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ active: false });
    expect(deactivateRes.status).toBe(200);
    expect(deactivateRes.body.customer.active).toBe(false);
  });

  it("blocks deactivated customers from signing in with Google OAuth", async () => {
    await User.create({
      name: "Disabled Google User",
      email: "google-user@example.com",
      googleId: "google-test-id",
      active: false,
    });

    const res = await request(app)
      .post("/api/auth/google")
      .send({ idToken: "valid-google-token" });

    expect(res.status).toBe(401);
    const cookies = res.headers["set-cookie"] ?? [];
    expect(Array.isArray(cookies) ? cookies : [cookies]).not.toEqual(
      expect.arrayContaining([expect.stringContaining("customer-token=")]),
    );
  });

  it("replaces expired PendingRegistration records when re-registering", async () => {
    await PendingRegistration.create({
      email: "expired@example.com",
      name: "Old Attempt",
      phone: "9876500001",
      passwordHash: "old-hash",
      expiresAt: new Date(Date.now() - 60_000),
    });

    const res = await request(app).post("/api/auth/register").send({
      name: "Fresh Attempt",
      email: "expired@example.com",
      phone: "9876500001",
      password: "Secure1password",
    });

    expect(res.status).toBe(200);
    const updated = await PendingRegistration.findOne({ email: "expired@example.com" }).lean();
    expect(updated?.name).toBe("Fresh Attempt");
    expect(updated!.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it("returns 400 for malformed ObjectIds on custom cake and WhatsApp admin endpoints and validates IST proposal dates", async () => {
    const customer = await User.create({
      name: "Cake Customer",
      email: "cake@example.com",
      phone: "9876500002",
      active: true,
    });
    const custToken = makeCustomerToken(customer._id.toString());

    expect(
      (
        await request(app)
          .patch("/api/custom-cake-requests/not-valid-id/status")
          .set("Authorization", `Bearer ${adminToken}`)
          .send({ status: "CONTACTED" })
      ).status,
    ).toBe(400);

    expect(
      (
        await request(app)
          .patch("/api/custom-cake-requests/not-valid-id/propose")
          .set("Authorization", `Bearer ${adminToken}`)
          .send({
            proposedPrice: 1200,
            proposedDeliveryDate: formatSlotDate(new Date(Date.now() + 24 * 60 * 60 * 1000)),
            proposedDeliveryTime: "5:00 PM",
          })
      ).status,
    ).toBe(400);

    expect(
      (
        await request(app)
          .patch("/api/custom-cake-requests/not-valid-id/respond")
          .set("Authorization", `Bearer ${custToken}`)
          .send({ response: "CONFIRMED" })
      ).status,
    ).toBe(400);

    expect(
      (
        await request(app)
          .get("/api/admin/whatsapp/messages/not-valid-id")
          .set("Authorization", `Bearer ${adminToken}`)
      ).status,
    ).toBe(400);

    expect(
      (
        await request(app)
          .post("/api/admin/whatsapp/messages/not-valid-id/retry")
          .set("Authorization", `Bearer ${adminToken}`)
      ).status,
    ).toBe(400);

    const cakeReq = await CustomCakeRequest.create({
      referenceNumber: `CCR-AUDIT-${Date.now()}`,
      name: "Cake Customer",
      phone: "9876500002",
      flavour: "Chocolate",
      weight: "1 kg",
      theme: "Birthday",
    });

    // Calendar rollover date like 2026-02-30 should be rejected with 400
    const badDateRes = await request(app)
      .patch(`/api/custom-cake-requests/${cakeReq._id}/propose`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        proposedPrice: 1500,
        proposedDeliveryDate: "2026-02-30",
        proposedDeliveryTime: "4:00 PM",
      });
    expect(badDateRes.status).toBe(400);

    // Today in Asia/Kolkata should be accepted
    const todayIst = formatSlotDate(new Date());
    const todayRes = await request(app)
      .patch(`/api/custom-cake-requests/${cakeReq._id}/propose`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        proposedPrice: 1500,
        proposedDeliveryDate: todayIst,
        proposedDeliveryTime: "4:00 PM",
      });
    expect(todayRes.status).toBe(200);
  });
});
