import { describe, expect, it } from "vitest";
import type { Response } from "express";
import type { AuthRequest } from "../src/middleware/auth.js";
import {
  exportAnalytics,
  getAnalytics,
} from "../src/controllers/analyticsController.js";

function responseHarness() {
  const response = {
    statusCode: 200,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(body: unknown) {
      this.body = body;
      return this;
    },
  };
  return response;
}

describe("admin analytics custom date range validation", () => {
  it.each([
    ["missing dates", { range: "custom" }],
    ["missing end date", { range: "custom", startDate: "2026-01-01" }],
    ["invalid date", { range: "custom", startDate: "not-a-date", endDate: "2026-01-02" }],
    ["reversed dates", { range: "custom", startDate: "2026-02-02", endDate: "2026-02-01" }],
  ])("rejects %s instead of returning all-time data", async (_name, query) => {
    for (const handler of [getAnalytics, exportAnalytics]) {
      const response = responseHarness();
      await handler(
        { query } as unknown as AuthRequest,
        response as unknown as Response,
      );
      expect(response.statusCode).toBe(400);
      expect(response.body).toEqual({ message: "Invalid date range" });
    }
  });
});
