import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Request, Response } from "express";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { Product } from "../src/models/Product.js";
import {
  getProductById,
  getProductBySlug,
  getProducts,
  pickPublicProduct,
  PUBLIC_PRODUCT_ALLOWED_KEYS,
} from "../src/controllers/productController.js";

let mongo: MongoMemoryReplSet;

function mockRes() {
  const res: any = {
    statusCode: 200,
    body: undefined as unknown,
  };
  res.status = (code: number) => {
    res.statusCode = code;
    return res;
  };
  res.json = (body: unknown) => {
    res.body = body;
    return res;
  };
  return res as Response & { statusCode: number; body: any };
}

const INTERNAL_FIELDS = ["stock", "cost", "reorderLevel", "leadTimeDays"];

function expectNoInternalFields(obj: any) {
  for (const field of INTERNAL_FIELDS) {
    expect(obj).not.toHaveProperty(field);
  }
}

beforeAll(async () => {
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(mongo.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

beforeEach(async () => {
  await Product.deleteMany({});
  await Product.create([
    {
      name: "Glazed Donut",
      slug: "glazed-donut",
      description: "Sweet",
      price: 50,
      category: "donuts",
      images: ["https://example.com/donut.jpg"],
      stock: 12,
      cost: 10,
      reorderLevel: 3,
      leadTimeDays: 1,
      availability: "AVAILABLE",
      preparationTime: 2,
      active: true,
    },
    {
      name: "Chocolate Cake",
      slug: "chocolate-cake",
      description: "Rich",
      price: 500,
      category: "cakes",
      images: [],
      stock: 4,
      cost: 120,
      reorderLevel: 2,
      leadTimeDays: 2,
      availability: "AVAILABLE",
      preparationTime: 24,
      active: true,
    },
  ] as any[]);
});

describe("Public product API field allowlist", () => {
  it("pickPublicProduct strips internal fields and keeps allowed fields", () => {
    const picked = pickPublicProduct({
      _id: "1",
      name: "A",
      slug: "a",
      description: "d",
      price: 1,
      category: "c",
      images: [],
      availability: "AVAILABLE",
      preparationTime: 1,
      stock: 99,
      cost: 5,
      reorderLevel: 1,
      leadTimeDays: 2,
    });
    expect(picked).toHaveProperty("_id", "1");
    expect(picked).toHaveProperty("name", "A");
    expectNoInternalFields(picked);
  });

  it("GET /api/products list does not expose internal fields", async () => {
    const req = { query: {} } as unknown as Request;
    const res = mockRes();
    await getProducts(req, res);
    expect(res.statusCode).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThan(0);
    for (const item of res.body) {
      expectNoInternalFields(item);
      for (const key of PUBLIC_PRODUCT_ALLOWED_KEYS) {
        expect(item).toHaveProperty(key);
      }
    }
  });

  it("GET /api/products search results do not expose internal fields", async () => {
    const req = { query: { search: "donut" } } as unknown as Request;
    const res = mockRes();
    await getProducts(req, res);
    expect(res.statusCode).toBe(200);
    expect(res.body.length).toBe(1);
    expectNoInternalFields(res.body[0]);
    expect(res.body[0].slug).toBe("glazed-donut");
  });

  it("GET /api/products paginated response does not expose internal fields", async () => {
    const req = { query: { page: "1", limit: "10" } } as unknown as Request;
    const res = mockRes();
    await getProducts(req, res);
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty("products");
    for (const item of res.body.products) {
      expectNoInternalFields(item);
    }
  });

  it("GET /api/products/slug/:slug does not expose internal fields", async () => {
    const req = { params: { slug: "glazed-donut" } } as unknown as Request;
    const res = mockRes();
    await getProductBySlug(req, res);
    expect(res.statusCode).toBe(200);
    expectNoInternalFields(res.body);
    expect(res.body.slug).toBe("glazed-donut");
  });

  it("GET /api/products/:id does not expose internal fields", async () => {
    const product = await Product.findOne({ slug: "glazed-donut" }).lean();
    const req = { params: { id: String(product!._id) } } as unknown as Request;
    const res = mockRes();
    await getProductById(req, res);
    expect(res.statusCode).toBe(200);
    expectNoInternalFields(res.body);
    expect(res.body.slug).toBe("glazed-donut");
  });

  it("admin includeInactive list returns full fields including stock", async () => {
    const req = { query: { includeInactive: "true" } } as unknown as Request;
    const res = mockRes();
    await getProducts(req, res);
    expect(res.statusCode).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    // Admin path should retain internal fields needed for management.
    expect(res.body[0]).toHaveProperty("stock");
  });
});
