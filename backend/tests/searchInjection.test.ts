import { beforeAll, beforeEach, afterAll, describe, expect, it } from "vitest";
import request from "supertest";
import express from "express";
import cookieParser from "cookie-parser";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";

process.env.JWT_SECRET =
  process.env.JWT_SECRET || "test-jwt-secret-that-is-at-least-32-chars-long";
process.env.CORS_ORIGIN = process.env.CORS_ORIGIN || "http://localhost:3000";

import productRoutes from "../src/routes/productRoutes.js";
import orderRoutes from "../src/routes/orderRoutes.js";
import customCakeRoutes from "../src/routes/customCakeRoutes.js";
import adminCustomerRoutes from "../src/routes/adminCustomerRoutes.js";
import adminWhatsAppRoutes from "../src/routes/adminWhatsAppRoutes.js";

import { Admin } from "../src/models/Admin.js";
import { Product } from "../src/models/Product.js";
import { User } from "../src/models/User.js";
import { CustomCakeRequest } from "../src/models/CustomCakeRequest.js";
import { NotificationOutbox } from "../src/models/NotificationOutbox.js";
import { WhatsAppConsent } from "../src/models/WhatsAppConsent.js";
import { MAX_SEARCH_TERM_LENGTH } from "../src/lib/regex.js";

let mongoServer: MongoMemoryServer | undefined;

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use("/api/products", productRoutes);
  app.use("/api/orders", orderRoutes);
  app.use("/api/custom-cake-requests", customCakeRoutes);
  app.use("/api/admin/customers", adminCustomerRoutes);
  app.use("/api/admin/whatsapp", adminWhatsAppRoutes);
  return app;
}

const app = createTestApp();

function makeAdminToken(adminId: string): string {
  return jwt.sign(
    { adminId, username: "searchadmin", role: "ADMIN", tokenVersion: 0 },
    process.env.JWT_SECRET!,
    { expiresIn: "1h" },
  );
}

async function seedAdmin(): Promise<string> {
  const admin = await Admin.create({
    username: "searchadmin",
    password: await bcrypt.hash("CorrectPassword123", 10),
    role: "ADMIN",
  });
  return makeAdminToken(admin._id.toString());
}

async function seedProduct(name: string) {
  return Product.create({
    name,
    slug: `search-product-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    description: "Seed product for search tests",
    price: 250,
    category: "Cakes",
    images: ["https://example.com/cake.jpg"],
    stock: 5,
    cost: 100,
    reorderLevel: 2,
    leadTimeDays: 1,
    availability: "AVAILABLE",
    preparationTime: 45,
    active: true,
  });
}

const OVER_LIMIT_TERM = "a".repeat(MAX_SEARCH_TERM_LENGTH + 1);

describe("Search input safety across all search endpoints (SEC-010)", () => {
  let adminToken: string;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create({
      instance: { launchTimeout: 60000 },
    });
    await mongoose.connect(mongoServer.getUri());
  }, 120000);

  beforeEach(async () => {
    const collections = mongoose.connection.collections;
    for (const collection of Object.values(collections)) {
      await collection.deleteMany({});
    }
    adminToken = await seedAdmin();
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
      mongoServer = undefined;
    }
  });

  describe("S1 GET /api/products (public)", () => {
    it("returns 200 for a lone opening parenthesis instead of a 500", async () => {
      await seedProduct("Plain Cake");

      const res = await request(app).get("/api/products").query({ search: "(" });

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body).toHaveLength(0);
    });

    it("returns 200 for bracket, backslash and quantifier input", async () => {
      await seedProduct("Plain Cake");

      for (const search of ["[", "\\", "{2}", "a+", "^$", "|"]) {
        const res = await request(app).get("/api/products").query({ search });
        expect(res.status).toBe(200);
      }
    });

    it("matches a special character literally", async () => {
      await seedProduct("Choco (Special)");

      const res = await request(app)
        .get("/api/products")
        .query({ search: "(Special" });

      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(1);
      expect(res.body[0].name).toBe("Choco (Special)");
    });

    it("does not treat .* as a wildcard", async () => {
      await seedProduct("Plain Cake");
      await seedProduct("Choco (Special)");

      const res = await request(app).get("/api/products").query({ search: ".*" });

      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(0);
    });

    it("returns every product for a whitespace-only search", async () => {
      await seedProduct("Plain Cake");
      await seedProduct("Choco (Special)");

      const res = await request(app)
        .get("/api/products")
        .query({ search: "   " });

      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(2);
    });

    it("accepts exactly the maximum length", async () => {
      const res = await request(app)
        .get("/api/products")
        .query({ search: "a".repeat(MAX_SEARCH_TERM_LENGTH) });

      expect(res.status).toBe(200);
    });

    it("rejects a term over the maximum with 400 and no truncation", async () => {
      const res = await request(app)
        .get("/api/products")
        .query({ search: OVER_LIMIT_TERM });

      expect(res.status).toBe(400);
      expect(JSON.stringify(res.body)).toContain("100 characters or fewer");
    });

    it("keeps pagination and filtering working with an escaped search", async () => {
      await seedProduct("Choco (Special)");
      await seedProduct("Choco Plain");

      const res = await request(app)
        .get("/api/products")
        .query({ search: "Choco", page: 1, limit: 1 });

      expect(res.status).toBe(200);
      expect(res.body.products).toHaveLength(1);
      expect(res.body.pagination).toMatchObject({ page: 1, limit: 1, total: 2 });
    });
  });

  describe("S2 GET /api/orders (admin)", () => {
    it("returns 200 for a parenthesis and does not crash", async () => {
      const res = await request(app)
        .get("/api/orders")
        .query({ search: "(" })
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.orders)).toBe(true);
      expect(res.body.orders).toHaveLength(0);
    });

    it("does not treat .* as a wildcard", async () => {
      const res = await request(app)
        .get("/api/orders")
        .query({ search: ".*" })
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.orders).toHaveLength(0);
    });

    it("rejects a term over the maximum with 400", async () => {
      const res = await request(app)
        .get("/api/orders")
        .query({ search: OVER_LIMIT_TERM })
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(400);
    });
  });

  describe("S3 GET /api/custom-cake-requests (admin)", () => {
    it("matches a special character literally", async () => {
      await CustomCakeRequest.create({
        referenceNumber: `CC-SEARCH-${Date.now()}`,
        name: "Cake (Special)",
        phone: "9840912345",
        flavour: "Chocolate",
        weight: "1 kg",
        theme: "Birthday",
      });

      const res = await request(app)
        .get("/api/custom-cake-requests")
        .query({ search: "(Special" })
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.requests).toHaveLength(1);
      expect(res.body.requests[0].name).toBe("Cake (Special)");
    });

    it("does not treat .* as a wildcard", async () => {
      await CustomCakeRequest.create({
        referenceNumber: `CC-WILD-${Date.now()}`,
        name: "Cake Plain",
        phone: "9840912346",
        flavour: "Vanilla",
        weight: "1 kg",
        theme: "Birthday",
      });

      const res = await request(app)
        .get("/api/custom-cake-requests")
        .query({ search: ".*" })
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.requests).toHaveLength(0);
    });

    it("rejects a term over the maximum with 400", async () => {
      const res = await request(app)
        .get("/api/custom-cake-requests")
        .query({ search: OVER_LIMIT_TERM })
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(400);
    });
  });

  describe("S4 GET /api/admin/customers (admin)", () => {
    it("matches a special character literally", async () => {
      await User.create({
        name: "Pat (Special)",
        email: "pat-special@example.com",
        phone: "9840912347",
        active: true,
      });

      const res = await request(app)
        .get("/api/admin/customers")
        .query({ search: "(Special" })
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.customers).toHaveLength(1);
      expect(res.body.customers[0].name).toBe("Pat (Special)");
    });

    it("does not treat .* as a wildcard", async () => {
      await User.create({
        name: "Pat Plain",
        email: "pat-plain@example.com",
        phone: "9840912348",
        active: true,
      });

      const res = await request(app)
        .get("/api/admin/customers")
        .query({ search: ".*" })
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.customers).toHaveLength(0);
    });

    it("rejects a term over the maximum with 400", async () => {
      const res = await request(app)
        .get("/api/admin/customers")
        .query({ search: OVER_LIMIT_TERM })
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(400);
    });
  });

  describe("S5 GET /api/admin/whatsapp/messages (admin)", () => {
    async function seedOutbox(orderNumber: string) {
      await NotificationOutbox.create({
        idempotencyKey: `idem-${Date.now()}-${Math.random().toString(16).slice(2)}`,
        channel: "WHATSAPP",
        status: "SENT",
        recipient: "919000000001",
        params: [],
        eventType: "ORDER_PLACED",
        attemptCount: 1,
        maxAttempts: 5,
        nextRetryAt: new Date(),
        orderNumber,
      });
    }

    it("matches a special character literally", async () => {
      await seedOutbox("SV-(TEST)");

      const res = await request(app)
        .get("/api/admin/whatsapp/messages")
        .query({ search: "(TEST" })
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.messages).toHaveLength(1);
    });

    it("does not treat .* as a wildcard", async () => {
      await seedOutbox("SV-PLAIN");

      const res = await request(app)
        .get("/api/admin/whatsapp/messages")
        .query({ search: ".*" })
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.messages).toHaveLength(0);
    });

    it("rejects a term over the maximum with 400", async () => {
      const res = await request(app)
        .get("/api/admin/whatsapp/messages")
        .query({ search: OVER_LIMIT_TERM })
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(400);
    });
  });

  describe("S6 GET /api/admin/whatsapp/consents (admin)", () => {
    async function seedConsent(phone: string) {
      await WhatsAppConsent.create({
        phone,
        status: "GRANTED",
        source: "CHECKOUT",
        consentTimestamp: new Date(),
        marketingStatus: "DENIED",
        withdrawalHistory: [],
        marketingWithdrawalHistory: [],
        consentHistory: [],
      });
    }

    it("keeps substring phone search working", async () => {
      await seedConsent("919111111111");
      await seedConsent("919222222222");

      const res = await request(app)
        .get("/api/admin/whatsapp/consents")
        .query({ search: "919111" })
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.consents).toHaveLength(1);
      expect(res.body.consents[0].phone).toBe("919111111111");
    });

    it("returns 200 for a parenthesis instead of a 500", async () => {
      await seedConsent("919111111111");

      const res = await request(app)
        .get("/api/admin/whatsapp/consents")
        .query({ search: "(" })
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.consents).toHaveLength(0);
    });

    it("does not treat .* as a wildcard", async () => {
      await seedConsent("919111111111");

      const res = await request(app)
        .get("/api/admin/whatsapp/consents")
        .query({ search: ".*" })
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.consents).toHaveLength(0);
    });

    it("rejects a term over the maximum with 400", async () => {
      const res = await request(app)
        .get("/api/admin/whatsapp/consents")
        .query({ search: OVER_LIMIT_TERM })
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.status).toBe(400);
    });
  });
});
