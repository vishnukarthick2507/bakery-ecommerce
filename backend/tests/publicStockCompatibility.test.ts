import { describe, expect, it } from "vitest";

import { mapBackendProduct } from "../../lib/api/map-backend-product.js";

describe("public product stock compatibility", () => {
  it("represents missing public stock as unknown, not zero", () => {
    const product = mapBackendProduct({
      _id: "507f1f77bcf86cd799439011",
      name: "Test Cake",
      slug: "test-cake",
      description: "Cake",
      price: 250,
      category: "Cakes",
      images: ["https://example.com/cake.jpg"],
      availability: "AVAILABLE",
      preparationTime: 30,
    });

    expect(product.stock).toBeNull();
    expect(product.availability).toBe("AVAILABLE_NOW");
  });

  it("preserves real stock values when returned by admin/inventory APIs", () => {
    const product = mapBackendProduct({
      _id: "507f1f77bcf86cd799439011",
      name: "Test Cake",
      slug: "test-cake",
      description: "Cake",
      price: 250,
      category: "Cakes",
      images: ["https://example.com/cake.jpg"],
      stock: 7,
      availability: "AVAILABLE",
      preparationTime: 30,
    });

    expect(product.stock).toBe(7);
    expect(product.availability).toBe("AVAILABLE_NOW");
  });

  it("keeps genuine out-of-stock products unavailable", () => {
    const outOfStock = mapBackendProduct({
      _id: "507f1f77bcf86cd799439011",
      name: "Test Cake",
      slug: "test-cake",
      description: "Cake",
      price: 250,
      category: "Cakes",
      images: ["https://example.com/cake.jpg"],
      availability: "OUT_OF_STOCK",
    });

    expect(outOfStock.stock).toBeNull();
    expect(outOfStock.availability).toBe("SOLD_OUT");

    const knownZero = mapBackendProduct({
      _id: "507f1f77bcf86cd799439012",
      name: "Test Cake 2",
      slug: "test-cake-2",
      description: "Cake",
      price: 250,
      category: "Cakes",
      images: ["https://example.com/cake.jpg"],
      stock: 0,
      availability: "AVAILABLE",
    });

    expect(knownZero.stock).toBe(0);
    expect(knownZero.availability).toBe("SOLD_OUT");
  });
});
