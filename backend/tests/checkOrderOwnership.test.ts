import { describe, expect, it } from "vitest";

import { checkOrderOwnership } from "../src/controllers/orderController.js";

describe("checkOrderOwnership", () => {
  it("account order + same customer -> owner", () => {
    const order = { userId: "123", customer: { name: "Test", email: "test@example.com", phone: "9876543210" } } as any;
    const customer = { id: "123", name: "Test", email: "test@example.com", phone: "9876543210" } as any;
    expect(checkOrderOwnership(order, customer)).toBe(true);
  });

  it("account order + other customer -> not owner", () => {
    const order = { userId: "123", customer: { name: "Test", email: "test@example.com", phone: "9876543210" } } as any;
    const customer = { id: "456", name: "Other", email: "other@example.com", phone: "9890909090" } as any;
    expect(checkOrderOwnership(order, customer)).toBe(false);
  });

  it("guest order + matching email and phone -> owner", () => {
    const order = { customer: { name: "Guest", email: "guest@example.com", phone: "9876543210" } } as any;
    const customer = { id: "guest", name: "Guest", email: "guest@example.com", phone: "9876543210" } as any;
    expect(checkOrderOwnership(order, customer)).toBe(true);
  });

  it("guest order + wrong phone -> not owner", () => {
    const order = { customer: { name: "Guest", email: "guest@example.com", phone: "9876543210" } } as any;
    const customer = { id: "guest", name: "Guest", email: "guest@example.com", phone: "9890909090" } as any;
    expect(checkOrderOwnership(order, customer)).toBe(false);
  });

  it("guest order + wrong email -> not owner", () => {
    const order = { customer: { name: "Guest", email: "guest@example.com", phone: "9876543210" } } as any;
    const customer = { id: "guest", name: "Guest", email: "other@example.com", phone: "9876543210" } as any;
    expect(checkOrderOwnership(order, customer)).toBe(false);
  });

  it("phone formats +91, spaces, dashes match", () => {
    const order = { customer: { name: "Guest", email: "guest@example.com", phone: "+91 98 7654 3210" } } as any;
    const customer = { id: "guest", name: "Guest", email: "guest@example.com", phone: "9876543210" } as any;
    expect(checkOrderOwnership(order, customer)).toBe(true);
  });

  it("empty phone on order -> never owner", () => {
    const order = { customer: { name: "Guest", email: "guest@example.com", phone: "" } } as any;
    const customer = { id: "guest", name: "Guest", email: "guest@example.com", phone: "9876543210" } as any;
    expect(checkOrderOwnership(order, customer)).toBe(false);
  });

  it("empty email on order -> never owner", () => {
    const order = { customer: { name: "Guest", email: "", phone: "9876543210" } } as any;
    const customer = { id: "guest", name: "Guest", email: "guest@example.com", phone: "9876543210" } as any;
    expect(checkOrderOwnership(order, customer)).toBe(false);
  });

  it("empty phone on customer -> never owner", () => {
    const order = { customer: { name: "Guest", email: "guest@example.com", phone: "9876543210" } } as any;
    const customer = { id: "guest", name: "Guest", email: "guest@example.com", phone: "" } as any;
    expect(checkOrderOwnership(order, customer)).toBe(false);
  });

  it("empty email on customer -> never owner", () => {
    const order = { customer: { name: "Guest", email: "guest@example.com", phone: "9876543210" } } as any;
    const customer = { id: "guest", name: "Guest", email: "", phone: "9876543210" } as any;
    expect(checkOrderOwnership(order, customer)).toBe(false);
  });

  it("account order + another account with same phone and email -> not owner", () => {
    const order = { userId: "123", customer: { name: "Test", email: "test@example.com", phone: "9876543210" } } as any;
    const customer = { id: "456", name: "Other", email: "test@example.com", phone: "9876543210" } as any;
    expect(checkOrderOwnership(order, customer)).toBe(false);
  });
});