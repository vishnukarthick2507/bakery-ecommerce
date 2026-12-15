import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";

type Handler = (...args: unknown[]) => unknown;

const {
  connectDBMock,
  getJwtSecretMock,
  assertEmailDeliverySafetyConfigMock,
  assertUatSafeModeConfigMock,
  isUatSafeModeEnabledMock,
  isExternalEmailDeliveryBlockedMock,
  getUatSafeModeStartupErrorMessageMock,
  getRazorpayWebhookIndexStatusMock,
  markRazorpayWebhookIndexNotReadyMock,
  refreshRazorpayWebhookIndexStatusMock,
  startInventoryExpiryWorkerMock,
  stopInventoryExpiryWorkerMock,
  startProposalExpiryWorkerMock,
  stopProposalExpiryWorkerMock,
  startNotificationOutboxWorkerMock,
  stopNotificationOutboxWorkerMock,
  orderInitMock,
  mongooseConnectionOnMock,
  mongooseDisconnectMock,
  loggerInfoMock,
  loggerWarnMock,
  loggerErrorMock,
} = vi.hoisted(() => ({
  connectDBMock: vi.fn(),
  getJwtSecretMock: vi.fn(),
  assertEmailDeliverySafetyConfigMock: vi.fn(),
  assertUatSafeModeConfigMock: vi.fn(),
  isUatSafeModeEnabledMock: vi.fn(),
  isExternalEmailDeliveryBlockedMock: vi.fn(),
  getUatSafeModeStartupErrorMessageMock: vi.fn((e: unknown) => (e instanceof Error ? e.message : String(e))),
  getRazorpayWebhookIndexStatusMock: vi.fn(),
  markRazorpayWebhookIndexNotReadyMock: vi.fn(),
  refreshRazorpayWebhookIndexStatusMock: vi.fn(),
  startInventoryExpiryWorkerMock: vi.fn(),
  stopInventoryExpiryWorkerMock: vi.fn(),
  startProposalExpiryWorkerMock: vi.fn(),
  stopProposalExpiryWorkerMock: vi.fn(),
  startNotificationOutboxWorkerMock: vi.fn(),
  stopNotificationOutboxWorkerMock: vi.fn(),
  orderInitMock: vi.fn(),
  mongooseConnectionOnMock: vi.fn(),
  mongooseDisconnectMock: vi.fn(),
  loggerInfoMock: vi.fn(),
  loggerWarnMock: vi.fn(),
  loggerErrorMock: vi.fn(),
}));

vi.mock("dotenv", () => ({ default: { config: vi.fn() } }));
vi.mock("../src/config/db.js", () => ({ connectDB: connectDBMock }));
vi.mock("../src/config/jwt.js", () => ({ getJwtSecret: getJwtSecretMock }));
vi.mock("../src/config/emailDeliverySafety.js", () => ({
  assertEmailDeliverySafetyConfig: assertEmailDeliverySafetyConfigMock,
  isExternalEmailDeliveryBlocked: isExternalEmailDeliveryBlockedMock,
}));
vi.mock("../src/config/uatSafeMode.js", () => ({
  assertUatSafeModeConfig: assertUatSafeModeConfigMock,
  assertUatSafeModeMongoTarget: vi.fn(),
  getUatSafeModeStartupErrorMessage: getUatSafeModeStartupErrorMessageMock,
  isUatSafeModeEnabled: isUatSafeModeEnabledMock,
}));
vi.mock("../src/config/razorpayWebhookIndexReadiness.js", () => ({
  getRazorpayWebhookIndexStatus: getRazorpayWebhookIndexStatusMock,
  markRazorpayWebhookIndexNotReady: markRazorpayWebhookIndexNotReadyMock,
  refreshRazorpayWebhookIndexStatus: refreshRazorpayWebhookIndexStatusMock,
}));
vi.mock("../src/services/inventoryExpiry.js", () => ({
  startInventoryExpiryWorker: startInventoryExpiryWorkerMock,
  stopInventoryExpiryWorker: stopInventoryExpiryWorkerMock,
}));
vi.mock("../src/services/proposalExpiry.js", () => ({
  startProposalExpiryWorker: startProposalExpiryWorkerMock,
  stopProposalExpiryWorker: stopProposalExpiryWorkerMock,
}));
vi.mock("../src/services/notificationOutboxWorker.js", () => ({
  startNotificationOutboxWorker: startNotificationOutboxWorkerMock,
  stopNotificationOutboxWorker: stopNotificationOutboxWorkerMock,
}));
vi.mock("../src/models/Order.js", () => ({ Order: { init: orderInitMock } }));
vi.mock("../src/lib/logger.js", () => ({
  logger: { info: loggerInfoMock, warn: loggerWarnMock, error: loggerErrorMock, debug: vi.fn() },
}));
vi.mock("../src/lib/origin.js", () => ({
  getTrustedOrigins: vi.fn(() => ["http://localhost:3000"]),
  normalizeOrigin: vi.fn((o: string) => o),
}));
vi.mock("../src/middleware/csrf.js", () => ({ csrfProtection: (_req: unknown, _res: unknown, next: () => void) => next() }));
vi.mock("../src/middleware/requestId.js", () => ({ requestIdMiddleware: (_req: unknown, _res: unknown, next: () => void) => next() }));

vi.mock("../src/routes/productRoutes.js", () => ({ default: (_req: unknown, _res: unknown, next: () => void) => next() }));
vi.mock("../src/routes/orderRoutes.js", () => ({ default: (_req: unknown, _res: unknown, next: () => void) => next() }));
vi.mock("../src/routes/customCakeRoutes.js", () => ({ default: (_req: unknown, _res: unknown, next: () => void) => next() }));
vi.mock("../src/routes/paymentRoutes.js", () => ({ default: (_req: unknown, _res: unknown, next: () => void) => next() }));
vi.mock("../src/routes/authRoutes.js", () => ({ default: (_req: unknown, _res: unknown, next: () => void) => next() }));
vi.mock("../src/routes/analyticsRoutes.js", () => ({ default: (_req: unknown, _res: unknown, next: () => void) => next() }));
vi.mock("../src/routes/settingsRoutes.js", () => ({ default: (_req: unknown, _res: unknown, next: () => void) => next() }));
vi.mock("../src/routes/adminOrderRoutes.js", () => ({ default: (_req: unknown, _res: unknown, next: () => void) => next() }));
vi.mock("../src/routes/adminCustomerRoutes.js", () => ({ default: (_req: unknown, _res: unknown, next: () => void) => next() }));
vi.mock("../src/routes/adminInventoryRoutes.js", () => ({ default: (_req: unknown, _res: unknown, next: () => void) => next() }));
vi.mock("../src/routes/uploadRoutes.js", () => ({ default: (_req: unknown, _res: unknown, next: () => void) => next() }));
vi.mock("../src/routes/customerUploadRoutes.js", () => ({ default: (_req: unknown, _res: unknown, next: () => void) => next() }));
vi.mock("../src/routes/whatsappRoutes.js", () => ({ default: (_req: unknown, _res: unknown, next: () => void) => next() }));
vi.mock("../src/routes/whatsappWebhookRoutes.js", () => ({ default: (_req: unknown, _res: unknown, next: () => void) => next() }));
vi.mock("../src/routes/adminWhatsAppRoutes.js", () => ({ default: (_req: unknown, _res: unknown, next: () => void) => next() }));

vi.mock("mongoose", () => {
  const connection = { on: mongooseConnectionOnMock };
  const mongooseMock = {
    connection,
    disconnect: mongooseDisconnectMock,
  };
  return {
    default: mongooseMock,
    ...mongooseMock,
  };
});

function getConnectionHandler(event: string): Handler {
  const call = mongooseConnectionOnMock.mock.calls.find((c: unknown[]) => c[0] === event);
  if (!call || typeof call[1] !== "function") {
    throw new Error(`Expected mongoose.connection.on handler for '${event}'`);
  }
  return call[1] as Handler;
}

describe("server webhook readiness wiring and /health", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();

    // Default: UAT off, email safety ok, JWT ok, DB disconnected.
    isUatSafeModeEnabledMock.mockReturnValue(false);
    isExternalEmailDeliveryBlockedMock.mockReturnValue(false);
    getJwtSecretMock.mockReturnValue("test-secret");
    assertEmailDeliverySafetyConfigMock.mockImplementation(() => undefined);
    assertUatSafeModeConfigMock.mockImplementation(() => undefined);
    connectDBMock.mockResolvedValue(false);
    orderInitMock.mockResolvedValue(undefined);
    mongooseDisconnectMock.mockResolvedValue(undefined);

    // Readiness defaults (disconnected/not checked).
    getRazorpayWebhookIndexStatusMock.mockReturnValue({
      ready: false,
      reason: "not_checked",
      checkedAt: null,
    });
    markRazorpayWebhookIndexNotReadyMock.mockImplementation((reason: string) => {
      const status = { ready: false, reason, checkedAt: "2026-01-01T00:00:00.000Z" };
      getRazorpayWebhookIndexStatusMock.mockReturnValue(status);
      return status;
    });
    refreshRazorpayWebhookIndexStatusMock.mockImplementation(async () => {
      const status = { ready: true, reason: "verified", checkedAt: "2026-01-01T00:00:00.000Z" };
      getRazorpayWebhookIndexStatusMock.mockReturnValue(status);
      return status;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("reports degraded /health when database is disconnected", async () => {
    connectDBMock.mockResolvedValue(false);
    getRazorpayWebhookIndexStatusMock.mockReturnValue({
      ready: false,
      reason: "database_not_connected",
      checkedAt: "2026-01-01T00:00:00.000Z",
    });

    const mod = await import("../src/server.js");
    const listenSpy = vi.spyOn(mod.app, "listen").mockImplementation(((_port: unknown, cb?: () => void) => {
      cb?.();
      return { close: (done?: () => void) => done?.() } as any;
    }) as any);

    await mod.startServer();

    const res = await request(mod.app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      status: "degraded",
      service: "bakery-api",
      database: "disconnected",
      razorpayWebhook: { indexReady: false, reason: "database_not_connected" },
    });
    expect(markRazorpayWebhookIndexNotReadyMock).toHaveBeenCalledWith("database_not_connected");
    expect(refreshRazorpayWebhookIndexStatusMock).not.toHaveBeenCalled();
    listenSpy.mockRestore();
  });

  it("reports degraded /health when DB connected but webhook index is not verified", async () => {
    connectDBMock.mockResolvedValue(true);
    refreshRazorpayWebhookIndexStatusMock.mockImplementation(async () => {
      const status = { ready: false, reason: "missing_unique_eventid_index", checkedAt: "2026-01-01T00:00:00.000Z" };
      getRazorpayWebhookIndexStatusMock.mockReturnValue(status);
      return status;
    });
    // initial getRazorpayWebhookIndexStatus before refresh not used for this assertion except by route; keep in sync
    getRazorpayWebhookIndexStatusMock.mockReturnValue({
      ready: false,
      reason: "missing_unique_eventid_index",
      checkedAt: "2026-01-01T00:00:00.000Z",
    });

    const mod = await import("../src/server.js");
    const listenSpy = vi.spyOn(mod.app, "listen").mockImplementation(((_port: unknown, cb?: () => void) => {
      cb?.();
      return { close: (done?: () => void) => done?.() } as any;
    }) as any);

    await mod.startServer();

    const res = await request(mod.app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      status: "degraded",
      service: "bakery-api",
      database: "connected",
      razorpayWebhook: { indexReady: false, reason: "missing_unique_eventid_index" },
    });
    expect(refreshRazorpayWebhookIndexStatusMock).toHaveBeenCalled();
    listenSpy.mockRestore();
  });

  it("reports ok /health when DB and webhook index are ready", async () => {
    connectDBMock.mockResolvedValue(true);
    refreshRazorpayWebhookIndexStatusMock.mockImplementation(async () => {
      const status = { ready: true, reason: "verified", checkedAt: "2026-01-01T00:00:00.000Z" };
      getRazorpayWebhookIndexStatusMock.mockReturnValue(status);
      return status;
    });
    getRazorpayWebhookIndexStatusMock.mockReturnValue({
      ready: true,
      reason: "verified",
      checkedAt: "2026-01-01T00:00:00.000Z",
    });

    const mod = await import("../src/server.js");
    const listenSpy = vi.spyOn(mod.app, "listen").mockImplementation(((_port: unknown, cb?: () => void) => {
      cb?.();
      return { close: (done?: () => void) => done?.() } as any;
    }) as any);

    await mod.startServer();

    const res = await request(mod.app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      status: "ok",
      service: "bakery-api",
      database: "connected",
      razorpayWebhook: { indexReady: true, reason: "verified" },
    });
    listenSpy.mockRestore();
  });

  it("invalidates readiness on disconnect and refreshes on reconnect (handlers wired)", async () => {
    connectDBMock.mockResolvedValue(true);
    // Start as ready.
    refreshRazorpayWebhookIndexStatusMock.mockImplementation(async () => {
      const status = { ready: true, reason: "verified", checkedAt: "2026-01-01T00:00:00.000Z" };
      getRazorpayWebhookIndexStatusMock.mockReturnValue(status);
      return status;
    });
    getRazorpayWebhookIndexStatusMock.mockReturnValue({
      ready: true,
      reason: "verified",
      checkedAt: "2026-01-01T00:00:00.000Z",
    });

    const mod = await import("../src/server.js");
    const listenSpy = vi.spyOn(mod.app, "listen").mockImplementation(((_port: unknown, cb?: () => void) => {
      cb?.();
      return { close: (done?: () => void) => done?.() } as any;
    }) as any);

    await mod.startServer();

    const onDisconnect = getConnectionHandler("disconnected");
    const onConnected = getConnectionHandler("connected");

    // Disconnect: should mark db not ready and invalidate webhook readiness.
    onDisconnect();
    expect(markRazorpayWebhookIndexNotReadyMock).toHaveBeenCalledWith("database_disconnected");

    const degraded = await request(mod.app).get("/health");
    expect(degraded.status).toBe(200);
    expect(degraded.body.status).toBe("degraded");
    expect(degraded.body.database).toBe("disconnected");
    expect(degraded.body.razorpayWebhook).toEqual({ indexReady: false, reason: "database_disconnected" });

    // Reconnect: should set db ready and trigger refresh (async).
    const refreshCallsBeforeReconnect = refreshRazorpayWebhookIndexStatusMock.mock.calls.length;
    refreshRazorpayWebhookIndexStatusMock.mockImplementation(async () => {
      const status = { ready: true, reason: "verified", checkedAt: "2026-01-01T00:00:05.000Z" };
      getRazorpayWebhookIndexStatusMock.mockReturnValue(status);
      return status;
    });

    onConnected();
    // allow the void refresh promise to settle
    await Promise.resolve();
    await Promise.resolve();

    expect(refreshRazorpayWebhookIndexStatusMock.mock.calls.length).toBe(refreshCallsBeforeReconnect + 1);

    const recovered = await request(mod.app).get("/health");
    expect(recovered.status).toBe(200);
    expect(recovered.body).toEqual({
      status: "ok",
      service: "bakery-api",
      database: "connected",
      razorpayWebhook: { indexReady: true, reason: "verified" },
    });

    listenSpy.mockRestore();
  });

  it("marks webhook readiness not ready on disconnect after being ready (health degraded, no stale ready report)", async () => {
    connectDBMock.mockResolvedValue(true);
    refreshRazorpayWebhookIndexStatusMock.mockImplementation(async () => {
      const status = { ready: true, reason: "verified", checkedAt: "2026-01-01T00:00:00.000Z" };
      getRazorpayWebhookIndexStatusMock.mockReturnValue(status);
      return status;
    });
    getRazorpayWebhookIndexStatusMock.mockReturnValue({
      ready: true,
      reason: "verified",
      checkedAt: "2026-01-01T00:00:00.000Z",
    });

    const mod = await import("../src/server.js");
    const listenSpy = vi.spyOn(mod.app, "listen").mockImplementation(((_port: unknown, cb?: () => void) => {
      cb?.();
      return { close: (done?: () => void) => done?.() } as any;
    }) as any);
    await mod.startServer();

    // Sanity: ready
    const readyRes = await request(mod.app).get("/health");
    expect(readyRes.status).toBe(200);
    expect(readyRes.body).toEqual({
      status: "ok",
      service: "bakery-api",
      database: "connected",
      razorpayWebhook: { indexReady: true, reason: "verified" },
    });

    const onDisconnect = getConnectionHandler("disconnected");
    onDisconnect();

    expect(markRazorpayWebhookIndexNotReadyMock).toHaveBeenCalledWith("database_disconnected");

    const res = await request(mod.app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      status: "degraded",
      service: "bakery-api",
      database: "disconnected",
      razorpayWebhook: { indexReady: false, reason: "database_disconnected" },
    });
    // must not report ready after disconnect
    expect(res.body.razorpayWebhook.indexReady).not.toBe(true);
    expect(res.body.status).not.toBe("ok");

    listenSpy.mockRestore();
  });
});
