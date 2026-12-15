import { beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";

const indexesMock = vi.fn();

vi.mock("../src/models/RazorpayWebhookEvent.js", () => ({
  RazorpayWebhookEvent: {
    collection: {
      indexes: (...args: unknown[]) => indexesMock(...args),
    },
  },
}));

import {
  getRazorpayWebhookIndexStatus,
  markRazorpayWebhookIndexNotReady,
  refreshRazorpayWebhookIndexStatus,
  setRazorpayWebhookIndexReady,
} from "../src/config/razorpayWebhookIndexReadiness.js";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("Razorpay webhook index readiness (read-only)", () => {
  beforeEach(() => {
    indexesMock.mockReset();
    // Default to connected; tests override as needed.
    Object.defineProperty(mongoose.connection, "readyState", { value: 1, configurable: true });
    markRazorpayWebhookIndexNotReady("not_checked");
  });

  it("reports ready when required unique eventId index exists", async () => {
    indexesMock.mockResolvedValueOnce([
      { key: { _id: 1 }, name: "_id_" },
      { key: { eventId: 1 }, name: "eventId_1", unique: true },
      { key: { processingStatus: 1, leaseExpiresAt: 1 }, name: "processingStatus_leaseExpiresAt_idx" },
    ]);

    const status = await refreshRazorpayWebhookIndexStatus();

    expect(status.ready).toBe(true);
    expect(status.reason).toBe("verified");
    expect(getRazorpayWebhookIndexStatus().ready).toBe(true);
    expect(indexesMock).toHaveBeenCalledTimes(1);
  });

  it("reports not ready when required index is missing", async () => {
    indexesMock.mockResolvedValueOnce([{ key: { _id: 1 }, name: "_id_" }]);

    const status = await refreshRazorpayWebhookIndexStatus();

    expect(status.ready).toBe(false);
    expect(status.reason).toBe("missing_unique_eventid_index");
  });

  it("reports not ready when eventId index exists but unique is false", async () => {
    indexesMock.mockResolvedValueOnce([
      { key: { eventId: 1 }, name: "eventId_1", unique: false },
    ]);

    const status = await refreshRazorpayWebhookIndexStatus();

    expect(status.ready).toBe(false);
    expect(status.reason).toBe("missing_unique_eventid_index");
  });

  it("reports not ready when index key definition is incorrect", async () => {
    indexesMock.mockResolvedValueOnce([
      { key: { eventId: -1 }, name: "eventId_-1", unique: true },
      { key: { eventId: 1, processingStatus: 1 }, name: "eventId_1_processingStatus_1", unique: true },
    ]);

    const status = await refreshRazorpayWebhookIndexStatus();

    expect(status.ready).toBe(false);
    expect(status.reason).toBe("missing_unique_eventid_index");
  });

  it("reports not ready when database connection is unavailable", async () => {
    Object.defineProperty(mongoose.connection, "readyState", { value: 0, configurable: true });

    const status = await refreshRazorpayWebhookIndexStatus();

    expect(status.ready).toBe(false);
    expect(status.reason).toBe("database_not_connected");
    expect(indexesMock).not.toHaveBeenCalled();
  });

  it("reports not ready when index inspection throws", async () => {
    indexesMock.mockRejectedValueOnce(new Error("inspect failed"));

    const status = await refreshRazorpayWebhookIndexStatus();

    expect(status.ready).toBe(false);
    expect(status.reason).toBe("index_inspection_failed");
  });

  it("remains unhealthy until a successful verification occurs", async () => {
    markRazorpayWebhookIndexNotReady("database_disconnected");
    expect(getRazorpayWebhookIndexStatus().ready).toBe(false);

    indexesMock.mockResolvedValueOnce([{ key: { _id: 1 }, name: "_id_" }]);
    await refreshRazorpayWebhookIndexStatus();
    expect(getRazorpayWebhookIndexStatus().ready).toBe(false);

    indexesMock.mockResolvedValueOnce([{ key: { eventId: 1 }, name: "eventId_1", unique: true }]);
    await refreshRazorpayWebhookIndexStatus();
    expect(getRazorpayWebhookIndexStatus().ready).toBe(true);
  });

  it("older successful refresh cannot override a newer disconnect (in-flight invalidation)", async () => {
    const pending = deferred<Array<Record<string, unknown>>>();
    indexesMock.mockImplementationOnce(() => pending.promise);

    const refreshPromise = refreshRazorpayWebhookIndexStatus();
    // Disconnect happens while index inspection is in-flight.
    markRazorpayWebhookIndexNotReady("database_disconnected");

    pending.resolve([{ key: { eventId: 1 }, name: "eventId_1", unique: true }]);
    await refreshPromise;

    const status = getRazorpayWebhookIndexStatus();
    expect(status.ready).toBe(false);
    expect(status.reason).toBe("database_disconnected");
  });

  it("post-await disconnect (no generation bump) cannot leave stale verified readiness active", async () => {
    // 1) Previously verified ready=true.
    indexesMock.mockResolvedValueOnce([{ key: { eventId: 1 }, name: "eventId_1", unique: true }]);
    await refreshRazorpayWebhookIndexStatus();
    expect(getRazorpayWebhookIndexStatus()).toMatchObject({ ready: true, reason: "verified" });

    // 2) Start refresh with deferred indexes promise.
    const pending = deferred<Array<Record<string, unknown>>>();
    indexesMock.mockImplementationOnce(() => pending.promise);
    const refreshPromise = refreshRazorpayWebhookIndexStatus();

    // 3) Connection becomes disconnected WITHOUT incrementing generation token.
    Object.defineProperty(mongoose.connection, "readyState", { value: 0, configurable: true });

    // 4) Resolve deferred indexes result (would previously have left stale verified state).
    pending.resolve([{ key: { eventId: 1 }, name: "eventId_1", unique: true }]);
    const result = await refreshPromise;

    // 5/6/7) Stale verified state must not remain active; fail closed as disconnected.
    expect(result).toMatchObject({ ready: false, reason: "database_not_connected" });
    expect(getRazorpayWebhookIndexStatus()).toMatchObject({ ready: false, reason: "database_not_connected" });
  });

  it("older failed refresh cannot override a newer successful refresh", async () => {
    const oldRefresh = deferred<Array<Record<string, unknown>>>();
    indexesMock.mockImplementationOnce(() => oldRefresh.promise);
    const oldPromise = refreshRazorpayWebhookIndexStatus();

    indexesMock.mockResolvedValueOnce([{ key: { eventId: 1 }, name: "eventId_1", unique: true }]);
    const newPromise = refreshRazorpayWebhookIndexStatus();

    await newPromise;
    expect(getRazorpayWebhookIndexStatus()).toMatchObject({ ready: true, reason: "verified" });

    oldRefresh.reject(new Error("stale failure"));
    await oldPromise;

    expect(getRazorpayWebhookIndexStatus()).toMatchObject({ ready: true, reason: "verified" });
  });

  it("older successful refresh cannot override a newer missing-index refresh (out-of-order completion)", async () => {
    const oldRefresh = deferred<Array<Record<string, unknown>>>();
    indexesMock.mockImplementationOnce(() => oldRefresh.promise);
    const oldPromise = refreshRazorpayWebhookIndexStatus();

    indexesMock.mockResolvedValueOnce([{ key: { _id: 1 }, name: "_id_" }]); // missing unique eventId index
    const newPromise = refreshRazorpayWebhookIndexStatus();
    await newPromise;

    oldRefresh.resolve([{ key: { eventId: 1 }, name: "eventId_1", unique: true }]);
    await oldPromise;

    expect(getRazorpayWebhookIndexStatus()).toMatchObject({ ready: false, reason: "missing_unique_eventid_index" });
  });

  it("concurrent refreshes resolve safely (latest completion wins by generation)", async () => {
    const first = deferred<Array<Record<string, unknown>>>();
    const second = deferred<Array<Record<string, unknown>>>();
    indexesMock.mockImplementationOnce(() => first.promise);
    indexesMock.mockImplementationOnce(() => second.promise);

    const p1 = refreshRazorpayWebhookIndexStatus();
    const p2 = refreshRazorpayWebhookIndexStatus();

    // Complete newer (second) first: verified.
    second.resolve([{ key: { eventId: 1 }, name: "eventId_1", unique: true }]);
    await p2;
    expect(getRazorpayWebhookIndexStatus()).toMatchObject({ ready: true, reason: "verified" });

    // Complete older (first) later: must not override.
    first.resolve([{ key: { _id: 1 }, name: "_id_" }]);
    await p1;
    expect(getRazorpayWebhookIndexStatus()).toMatchObject({ ready: true, reason: "verified" });
  });

  it("reconnection with missing index remains not ready", async () => {
    // Previous verified state.
    indexesMock.mockResolvedValueOnce([{ key: { eventId: 1 }, name: "eventId_1", unique: true }]);
    await refreshRazorpayWebhookIndexStatus();
    expect(getRazorpayWebhookIndexStatus().ready).toBe(true);

    // Disconnect then reconnect where index is missing.
    markRazorpayWebhookIndexNotReady("database_disconnected");
    Object.defineProperty(mongoose.connection, "readyState", { value: 1, configurable: true });
    indexesMock.mockResolvedValueOnce([{ key: { _id: 1 }, name: "_id_" }]);
    await refreshRazorpayWebhookIndexStatus();

    expect(getRazorpayWebhookIndexStatus()).toMatchObject({ ready: false, reason: "missing_unique_eventid_index" });
  });

  it("reconnection with correct unique index becomes ready", async () => {
    markRazorpayWebhookIndexNotReady("database_disconnected");
    expect(getRazorpayWebhookIndexStatus().ready).toBe(false);

    Object.defineProperty(mongoose.connection, "readyState", { value: 1, configurable: true });
    indexesMock.mockResolvedValueOnce([{ key: { eventId: 1 }, name: "eventId_1", unique: true }]);
    await refreshRazorpayWebhookIndexStatus();

    expect(getRazorpayWebhookIndexStatus()).toMatchObject({ ready: true, reason: "verified" });
  });

  it("test helper cannot force readiness in production (fail-closed)", async () => {
    const prev = process.env.NODE_ENV;
    try {
      // Simulate a previously verified state in a non-production test context.
      setRazorpayWebhookIndexReady(true);
      expect(getRazorpayWebhookIndexStatus()).toMatchObject({ ready: true, reason: "verified" });

      process.env.NODE_ENV = "production";
      const result = setRazorpayWebhookIndexReady(true);

      expect(result.ready).toBe(false);
      expect(result.reason).toBe("test_helper_blocked_in_production");
      expect(getRazorpayWebhookIndexStatus()).toMatchObject({
        ready: false,
        reason: "test_helper_blocked_in_production",
      });
      // Real verification path still required (no DB index inspection performed by helper).
      expect(indexesMock).not.toHaveBeenCalled();
    } finally {
      if (prev === undefined) {
        delete process.env.NODE_ENV;
      } else {
        process.env.NODE_ENV = prev;
      }
    }
  });
});
