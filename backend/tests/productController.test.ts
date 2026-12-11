import { beforeAll, beforeEach, afterAll, describe, expect, it, vi } from "vitest";
import request from "supertest";
import express from "express";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";

process.env.JWT_SECRET = "test-secret-that-is-at-least-32-characters-long";
process.env.CLOUDINARY_CLOUD_NAME = "testcloud";
process.env.CLOUDINARY_API_KEY = "testkey123";
process.env.CLOUDINARY_API_SECRET = "testsecret456";

import { Admin } from "../src/models/Admin.js";
import { Product } from "../src/models/Product.js";
import productRoutes from "../src/routes/productRoutes.js";
import {
  deleteAsset,
  extractPublicId,
} from "../src/services/cloudinary.js";
import {
  clearTestDB,
  connectTestDB,
  disconnectTestDB,
} from "./testDatabase.js";

// Mock Cloudinary deleteAsset so we can assert whether deletion is called,
// and control failure behaviour, without touching real Cloudinary.
vi.mock("../src/services/cloudinary.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/services/cloudinary.js")>();
  return {
    ...actual,
    deleteAsset: vi.fn(),
  };
});

let mongoServer: MongoMemoryServer;

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/products", productRoutes);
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

async function seedAdmin(): Promise<string> {
  const admin = await Admin.create({
    username: "testadmin",
    password: await bcrypt.hash("CorrectPassword123", 10),
    role: "ADMIN",
  });
  return admin._id.toString();
}

async function createProduct(adminToken: string, images: string[]) {
  return request(app)
    .post("/api/products")
    .set("Authorization", `Bearer ${adminToken}`)
    .send({
      name: "Test Product",
      slug: `test-product-${Date.now()}`,
      description: "A test product",
      price: 100,
      category: "Cakes",
      stock: 10,
      preparationTime: 60,
      availability: "AVAILABLE",
      images,
    });
}

const UNIQUE_URL_1 =
  "https://res.cloudinary.com/testcloud/image/upload/v1/sv-bakery/products/unique-img";
const SHARED_URL =
  "https://res.cloudinary.com/testcloud/image/upload/v1/sv-bakery/products/shared-img";
const UNIQUE_URL_2 =
  "https://res.cloudinary.com/testcloud/image/upload/v1/sv-bakery/products/unique-img-2";

describe("Product image cleanup — cross-product reference safety", () => {
  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create({ instance: { launchTimeout: 60000 } });
    await mongoose.connect(mongoServer.getUri());
  });

  beforeEach(async () => {
    await clearTestDB();
    vi.clearAllMocks();
    await seedAdmin();
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  async function adminToken(): Promise<string> {
    const admin = await Admin.findOne({ username: "testadmin" });
    return makeAdminToken(admin!._id.toString());
  }

  describe("PATCH /api/products/:id image cleanup", () => {
    it("deletes a Cloudinary asset when the image is used by only one product", async () => {
      const token = await adminToken();
      const createRes = await createProduct(token, [UNIQUE_URL_1]);
      expect(createRes.status).toBe(201);
      const productId = createRes.body.product._id;

      const res = await request(app)
        .patch(`/api/products/${productId}`)
        .set("Authorization", `Bearer ${token}`)
        .send({ images: [] });

      expect(res.status).toBe(200);
      expect(deleteAsset).toHaveBeenCalledTimes(1);
      const publicId = extractPublicId(UNIQUE_URL_1);
      expect(publicId).not.toBeNull();
      expect(deleteAsset).toHaveBeenCalledWith(publicId, { expectedFolder: "sv-bakery/products" });
    });

    it("does NOT delete a Cloudinary asset shared by two products", async () => {
      const token = await adminToken();

      const productA = await createProduct(token, [SHARED_URL]);
      expect(productA.status).toBe(201);
      const productAId = productA.body.product._id;

      const productB = await createProduct(token, [SHARED_URL]);
      expect(productB.status).toBe(201);
      const productBId = productB.body.product._id;

      // Remove the shared image from product A only.
      const res = await request(app)
        .patch(`/api/products/${productAId}`)
        .set("Authorization", `Bearer ${token}`)
        .send({ images: [] });

      expect(res.status).toBe(200);

      // Product B still references SHARED_URL, so Cloudinary must not delete it.
      expect(deleteAsset).not.toHaveBeenCalled();

      // Product B's images must still contain SHARED_URL.
      const productBAfter = await Product.findById(productBId).lean();
      expect(productBAfter!.images).toContain(SHARED_URL);
    });

    it("removes an image from one product while another still uses it — deletes only the unshared image", async () => {
      const token = await adminToken();

      const productA = await createProduct(token, [UNIQUE_URL_1, SHARED_URL]);
      expect(productA.status).toBe(201);
      const productAId = productA.body.product._id;

      const productB = await createProduct(token, [SHARED_URL]);
      expect(productB.status).toBe(201);

      // Remove both images from product A. UNIQUE_URL_1 is unshared
      // (should be deleted); SHARED_URL is shared (should NOT be deleted).
      const res = await request(app)
        .patch(`/api/products/${productAId}`)
        .set("Authorization", `Bearer ${token}`)
        .send({ images: [] });

      expect(res.status).toBe(200);

      // deleteAsset called once, only for the unshared image's public ID.
      expect(deleteAsset).toHaveBeenCalledTimes(1);
      const uniquePublicId = extractPublicId(UNIQUE_URL_1);
      expect(uniquePublicId).not.toBeNull();
      expect(deleteAsset).toHaveBeenCalledWith(uniquePublicId, { expectedFolder: "sv-bakery/products" });

      // Product B still has SHARED_URL.
      const productBAfter = await Product.findById(
        productB.body.product._id,
      ).lean();
      expect(productBAfter!.images).toContain(SHARED_URL);
    });

    it("succeeds with the product update when Cloudinary deletion fails", async () => {
      const token = await adminToken();
      const createRes = await createProduct(token, [UNIQUE_URL_2]);
      expect(createRes.status).toBe(201);
      const productId = createRes.body.product._id;

      // Force deleteAsset to throw.
      (deleteAsset as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
        new Error("Cloudinary delete failed"),
      );

      const res = await request(app)
        .patch(`/api/products/${productId}`)
        .set("Authorization", `Bearer ${token}`)
        .send({ images: [] });

      // Product update still succeeds despite cleanup failure.
      expect(res.status).toBe(200);
      expect(res.body.product.images).toEqual([]);
    });
  });
});

describe("Public product API security", () => {
  let securityMongoServer: MongoMemoryServer;

  beforeAll(async () => {
    securityMongoServer = await MongoMemoryServer.create({
      instance: { launchTimeout: 60000 },
    });
    await mongoose.disconnect();
    await mongoose.connect(securityMongoServer.getUri());
  });

  beforeEach(async () => {
    await clearTestDB();
    await seedAdmin();
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (securityMongoServer) {
      await securityMongoServer.stop();
    }
  });

  async function adminToken(): Promise<string> {
    const admin = await Admin.findOne({ username: "testadmin" });
    return makeAdminToken(admin!._id.toString());
  }

  async function seedProduct(overrides: Record<string, unknown> = {}) {
    return Product.create({
      name: "Security Cake",
      slug: `security-cake-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      description: "A secure cake",
      price: 250,
      category: "Cakes",
      images: ["https://example.com/cake.jpg"],
      stock: 7,
      cost: 120,
      reorderLevel: 3,
      leadTimeDays: 2,
      availability: "AVAILABLE",
      preparationTime: 45,
      active: true,
      ...overrides,
    });
  }

  const INTERNAL_FIELDS = ["stock", "cost", "reorderLevel", "leadTimeDays"] as const;

  function expectNoInternalFields(obj: Record<string, unknown>) {
    for (const field of INTERNAL_FIELDS) {
      expect(obj).not.toHaveProperty(field);
    }
  }

  it("public product list excludes internal inventory fields", async () => {
    await seedProduct();

    const res = await request(app).get("/api/products");

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThan(0);
    expectNoInternalFields(res.body[0]);
    expect(res.body[0]).toHaveProperty("name", "Security Cake");
    expect(res.body[0]).toHaveProperty("price", 250);
  });

  it("paginated public product list excludes internal inventory fields", async () => {
    await seedProduct();

    const res = await request(app).get("/api/products?page=1&limit=10");

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.products)).toBe(true);
    expect(res.body.products.length).toBeGreaterThan(0);
    expect(res.body.pagination).toMatchObject({ page: 1, limit: 10 });
    expectNoInternalFields(res.body.products[0]);
  });

  it("public slug endpoint excludes internal inventory fields", async () => {
    const product = await seedProduct({ slug: "glazed-donut" });

    const res = await request(app).get(`/api/products/slug/${product.slug}`);

    expect(res.status).toBe(200);
    expect(res.body.slug).toBe("glazed-donut");
    expectNoInternalFields(res.body);
  });

  it("public ID endpoint excludes internal inventory fields", async () => {
    const product = await seedProduct();

    const res = await request(app).get(`/api/products/${product._id.toString()}`);

    expect(res.status).toBe(200);
    expect(res.body._id?.toString() ?? res.body.id).toBe(product._id.toString());
    expectNoInternalFields(res.body);
  });

  it("unauthenticated includeInactive=true returns 401", async () => {
    await seedProduct({ active: false, slug: "inactive-cake" });

    const res = await request(app).get("/api/products?includeInactive=true");

    expect(res.status).toBe(401);
  });

  it("authenticated admin includeInactive=true retains inventory fields", async () => {
    const token = await adminToken();
    await seedProduct({ active: false, slug: "inactive-admin-cake" });

    const res = await request(app)
      .get("/api/products?includeInactive=true")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThan(0);
    const product = res.body[0];
    expect(product).toHaveProperty("stock");
    expect(product).toHaveProperty("cost");
    expect(product).toHaveProperty("reorderLevel");
    expect(product).toHaveProperty("leadTimeDays");
    expect(product).toHaveProperty("active", false);
  });

  it("public search results exclude internal inventory fields", async () => {
    await seedProduct({ name: "Searchable Velvet Cake", slug: "searchable-velvet-cake" });

    const res = await request(app).get("/api/products?search=Searchable");

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThan(0);
    expectNoInternalFields(res.body[0]);
    expect(res.body[0]).toHaveProperty("name", "Searchable Velvet Cake");
  });

  it("includeInactive=false remains public and sanitized", async () => {
    await seedProduct({ active: true, slug: "public-flag-false-cake" });

    const res = await request(app).get("/api/products?includeInactive=false");

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThan(0);
    expectNoInternalFields(res.body[0]);
  });

  it("existing admin product operations continue working", async () => {
    const token = await adminToken();

    const createRes = await request(app)
      .post("/api/products")
      .set("Authorization", `Bearer ${token}`)
      .send({
        name: "Admin Ops Cake",
        slug: "admin-ops-cake",
        description: "Created by admin",
        price: 300,
        category: "Cakes",
        stock: 5,
        preparationTime: 30,
        availability: "AVAILABLE",
        images: [],
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.product).toHaveProperty("slug", "admin-ops-cake");

    const productId = createRes.body.product._id;

    const updateRes = await request(app)
      .patch(`/api/products/${productId}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ price: 350 });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.product).toHaveProperty("price", 350);

    const deleteRes = await request(app)
      .delete(`/api/products/${productId}`)
      .set("Authorization", `Bearer ${token}`);

    expect(deleteRes.status).toBe(200);
  });

  describe("Product image URL validation (H-002) and deletion scope (M-001)", () => {
  it("accepts valid configured-cloud product image URL", async () => {
    const token = await adminToken();
    const res = await request(app)
      .post("/api/products")
      .set("Authorization", `Bearer ${token}`)
      .send({
        name: "Valid Image Cake",
        slug: "valid-image-cake",
        description: "Valid image",
        price: 300,
        category: "Cakes",
        stock: 5,
        preparationTime: 30,
        images: ["https://res.cloudinary.com/testcloud/image/upload/v123/sv-bakery/products/photo.jpg"],
      });

    expect(res.status).toBe(201);
  });

  it("rejects external host, wrong cloud, wrong folder, and malformed URLs", async () => {
    const token = await adminToken();
    const badUrls = [
      "https://example.com/image.jpg",
      "https://res.cloudinary.com/othercloud/image/upload/v1/sv-bakery/products/photo.jpg",
      "https://res.cloudinary.com/testcloud/image/upload/v1/sv-bakery/custom-cakes/photo.jpg",
      "https://res.cloudinary.com/testcloud/image/upload/v1/other-folder/photo.jpg",
      "not-a-url",
    ];

    for (const badUrl of badUrls) {
      const res = await request(app)
        .post("/api/products")
        .set("Authorization", `Bearer ${token}`)
        .send({
          name: "Bad Image Cake",
          slug: `bad-image-cake-${Math.random()}`,
          description: "Bad image",
          price: 300,
          category: "Cakes",
          stock: 5,
          preparationTime: 30,
          images: [badUrl],
        });

      expect(res.status).toBe(400);
      expect(JSON.stringify(res.body)).toMatch(/Cloudinary product asset URL|Invalid request/i);
    }
  });

  it("rejects non-default ports and accepts canonical Cloudinary URLs (CD-002)", async () => {
    const token = await adminToken();
    const badUrls = [
      "https://res.cloudinary.com:8443/testcloud/image/upload/v1/sv-bakery/products/photo.jpg",
      "https://res.cloudinary.com:4433/testcloud/image/upload/v1/sv-bakery/products/photo.jpg",
    ];

    for (const badUrl of badUrls) {
      const res = await request(app)
        .post("/api/products")
        .set("Authorization", `Bearer ${token}`)
        .send({
          name: "Bad Port Image Cake",
          slug: `bad-port-cake-${Math.random()}`,
          description: "Bad port image",
          price: 300,
          category: "Cakes",
          stock: 5,
          preparationTime: 30,
          images: [badUrl],
        });

      expect(res.status, `expected rejection for ${badUrl}`).toBe(400);
    }

    // Explicit default port is normalized by URL parser and remains canonical/acceptable.
    const okRes = await request(app)
      .post("/api/products")
      .set("Authorization", `Bearer ${token}`)
      .send({
        name: "Default Port Image Cake",
        slug: `default-port-cake-${Math.random()}`,
        description: "Default port normalized",
        price: 300,
        category: "Cakes",
        stock: 5,
        preparationTime: 30,
        images: ["https://res.cloudinary.com:443/testcloud/image/upload/v1/sv-bakery/products/photo.jpg"],
      });
    expect(okRes.status).toBe(201);
  });

  it("rejects encoded dot-segment traversal/path-manipulation variants (CD-001)", async () => {
    const token = await adminToken();
    const badUrls = [
      // encoded single/double dot segments
      "https://res.cloudinary.com/testcloud/image/upload/v1/sv-bakery/products/%2e/secret.jpg",
      "https://res.cloudinary.com/testcloud/image/upload/v1/sv-bakery/products/%2E/secret.jpg",
      "https://res.cloudinary.com/testcloud/image/upload/v1/sv-bakery/products/%2e%2e/secret.jpg",
      "https://res.cloudinary.com/testcloud/image/upload/v1/sv-bakery/products/%2E%2e/secret.jpg",
      // mixed encoded/literal dot segments
      "https://res.cloudinary.com/testcloud/image/upload/v1/sv-bakery/products/.%2e/secret.jpg",
      "https://res.cloudinary.com/testcloud/image/upload/v1/sv-bakery/products/%2e./secret.jpg",
      // encoded traversal combined with slash separators / encoded slash
      "https://res.cloudinary.com/testcloud/image/upload/v1/sv-bakery/products/..%2fsecret.jpg",
      "https://res.cloudinary.com/testcloud/image/upload/v1/sv-bakery/products/%2e%2e%2fsecret.jpg",
      "https://res.cloudinary.com/testcloud/image/upload/v1/sv-bakery/products/%2e%2e%2f..%2fsecret.jpg",
      // double-encoded dot segments
      "https://res.cloudinary.com/testcloud/image/upload/v1/sv-bakery/products/%252e/secret.jpg",
      "https://res.cloudinary.com/testcloud/image/upload/v1/sv-bakery/products/%252e%252e/secret.jpg",
      // triple/quadruple/deeply nested encoded dot segments (must fail closed)
      "https://res.cloudinary.com/testcloud/image/upload/v1/sv-bakery/products/%25252e/secret.jpg",
      "https://res.cloudinary.com/testcloud/image/upload/v1/sv-bakery/products/%25252e%25252e/secret.jpg",
      "https://res.cloudinary.com/testcloud/image/upload/v1/sv-bakery/products/%2525252e%2525252e/secret.jpg",
      "https://res.cloudinary.com/testcloud/image/upload/v1/sv-bakery/products/%252525252e%252525252e/secret.jpg",
      // malformed percent-encoding
      "https://res.cloudinary.com/testcloud/image/upload/v1/sv-bakery/products/%2/secret.jpg",
      "https://res.cloudinary.com/testcloud/image/upload/v1/sv-bakery/products/%zz/secret.jpg",
    ];

    for (const badUrl of badUrls) {
      const res = await request(app)
        .post("/api/products")
        .set("Authorization", `Bearer ${token}`)
        .send({
          name: "Bad Traversal Image Cake",
          slug: `bad-traversal-cake-${Math.random()}`,
          description: "Bad traversal image",
          price: 300,
          category: "Cakes",
          stock: 5,
          preparationTime: 30,
          images: [badUrl],
        });

      expect(res.status, `expected rejection for ${badUrl}`).toBe(400);
      expect(JSON.stringify(res.body)).toMatch(/Cloudinary product asset URL|Invalid request/i);
    }
  });

  it("does not delete assets outside the permitted product folder", async () => {
    const token = await adminToken();

    // Seed a product directly with an out-of-scope Cloudinary URL to simulate legacy/bad data.
    const seeded = await Product.create({
      name: "Legacy Bad URL",
      slug: "legacy-bad-url",
      description: "Legacy",
      price: 100,
      category: "Cakes",
      stock: 1,
      preparationTime: 10,
      images: ["https://res.cloudinary.com/testcloud/image/upload/v1/sv-bakery/custom-cakes/foreign.jpg"],
      active: true,
      availability: "AVAILABLE",
    });

    vi.mocked(deleteAsset).mockClear();

    const res = await request(app)
      .patch(`/api/products/${seeded._id.toString()}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ images: [] });

    expect(res.status).toBe(200);
    expect(deleteAsset).not.toHaveBeenCalled();
  });

  it("keeps UAT safe mode deletion suppression behavior (service-level)", async () => {
    process.env.UAT_SAFE_MODE = "true";
    process.env.MONGODB_URI = "mongodb://127.0.0.1:27018/bluebell_whatsapp_uat";
    const real = await vi.importActual<typeof import("../src/services/cloudinary.js")>("../src/services/cloudinary.js");
    const result = await real.deleteAsset("sv-bakery/products/some-image", { expectedFolder: "sv-bakery/products" });
    expect(result).toEqual({ result: "suppressed_uat_safe_mode", deleted: false });
    delete process.env.UAT_SAFE_MODE;
  });
});
});
