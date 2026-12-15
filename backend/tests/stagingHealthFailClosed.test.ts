import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";

/**
 * STAGING_SAFE_MODE health contract:
 *  - database not connected  -> 503 unavailable (the instance cannot serve)
 *  - database connected      -> 200, ok when the webhook index is also ready
 *
 * UAT and email safety are mocked off so staging alone drives the result.
 */
const mocks = vi.hoisted(() => {
  const pass = (_req: unknown, _res: unknown, next: () => void) => next();
  return {
    pass,
    connectDB: vi.fn(),
    getJwtSecret: vi.fn(() => "x".repeat(40)),
    assertEmailDeliverySafetyConfig: vi.fn(),
    isExternalEmailDeliveryBlocked: vi.fn(() => false),
    isUatSafeModeEnabled: vi.fn(() => false),
    assertUatSafeModeConfig: vi.fn(),
    getIndexStatus: vi.fn(),
    markIndexNotReady: vi.fn(),
    refreshIndexStatus: vi.fn(),
    loggerInfo: vi.fn(),
    loggerWarn: vi.fn(),
    loggerError: vi.fn(),
    OrderInit: vi.fn(),
  };
});

vi.mock("dotenv", () => ({ default: { config: vi.fn() } }));
vi.mock("../src/config/db.js", () => ({ connectDB: mocks.connectDB }));
vi.mock("../src/config/jwt.js", () => ({ getJwtSecret: mocks.getJwtSecret }));
vi.mock("../src/config/emailDeliverySafety.js", () => ({
  assertEmailDeliverySafetyConfig: mocks.assertEmailDeliverySafetyConfig,
  isExternalEmailDeliveryBlocked: mocks.isExternalEmailDeliveryBlocked,
}));
vi.mock("../src/config/uatSafeMode.js", () => ({
  isUatSafeModeEnabled: mocks.isUatSafeModeEnabled,
  assertUatSafeModeConfig: mocks.assertUatSafeModeConfig,
  assertUatSafeModeMongoTarget: vi.fn(),
  getUatSafeModeStartupErrorMessage: (error: unknown) =>
    error instanceof Error ? error.message : String(error),
}));
vi.mock("../src/config/razorpayWebhookIndexReadiness.js", () => ({
  getRazorpayWebhookIndexStatus: mocks.getIndexStatus,
  markRazorpayWebhookIndexNotReady: mocks.markIndexNotReady,
  refreshRazorpayWebhookIndexStatus: mocks.refreshIndexStatus,
}));
vi.mock("../src/services/inventoryExpiry.js", () => ({
  startInventoryExpiryWorker: vi.fn(),
  stopInventoryExpiryWorker: vi.fn(),
}));
vi.mock("../src/services/proposalExpiry.js", () => ({
  startProposalExpiryWorker: vi.fn(),
  stopProposalExpiryWorker: vi.fn(),
}));
vi.mock("../src/services/notificationOutboxWorker.js", () => ({
  startNotificationOutboxWorker: vi.fn(),
  stopNotificationOutboxWorker: vi.fn(),
}));
vi.mock("../src/models/Order.js", () => ({ Order: { init: mocks.OrderInit } }));
vi.mock("../src/lib/logger.js", () => ({
  logger: { info: mocks.loggerInfo, warn: mocks.loggerWarn, error: mocks.loggerError, debug: vi.fn() },
}));
vi.mock("../src/lib/origin.js", () => ({
  getTrustedOrigins: () => ["http://localhost:3000"],
  normalizeOrigin: (origin: string) => origin,
}));
vi.mock("../src/middleware/csrf.js", () => ({ csrfProtection: mocks.pass }));
vi.mock("../src/middleware/requestId.js", () => ({ requestIdMiddleware: mocks.pass }));

vi.mock("../src/routes/productRoutes.js", () => ({ default: mocks.pass }));
vi.mock("../src/routes/orderRoutes.js", () => ({ default: mocks.pass }));
vi.mock("../src/routes/customCakeRoutes.js", () => ({ default: mocks.pass }));
vi.mock("../src/routes/paymentRoutes.js", () => ({ default: mocks.pass }));
vi.mock("../src/routes/authRoutes.js", () => ({ default: mocks.pass }));
vi.mock("../src/routes/analyticsRoutes.js", () => ({ default: mocks.pass }));
vi.mock("../src/routes/settingsRoutes.js", () => ({ default: mocks.pass }));
vi.mock("../src/routes/adminOrderRoutes.js", () => ({ default: mocks.pass }));
vi.mock("../src/routes/adminCustomerRoutes.js", () => ({ default: mocks.pass }));
vi.mock("../src/routes/adminInventoryRoutes.js", () => ({ default: mocks.pass }));
vi.mock("../src/routes/uploadRoutes.js", () => ({ default: mocks.pass }));
vi.mock("../src/routes/customerUploadRoutes.js", () => ({ default: mocks.pass }));
vi.mock("../src/routes/whatsappRoutes.js", () => ({ default: mocks.pass }));
vi.mock("../src/routes/whatsappWebhookRoutes.js", () => ({ default: mocks.pass }));
vi.mock("../src/routes/adminWhatsAppRoutes.js", () => ({ default: mocks.pass }));

type ListenLike = (port: unknown, cb?: () => void) => { close: (done?: () => void) => void };

function fakeListen(app: { listen: ListenLike }) {
  return vi.spyOn(app, "listen").mockImplementation(((port: unknown, cb?: () => void) => {
    void port;
    cb?.();
    return { close: (done?: () => void) => done?.() };
  }) as ListenLike);
}

describe("STAGING_SAFE_MODE /health", () => {
  const originalMongoUri = process.env.MONGODB_URI;

  afterEach(() => {
    if (originalMongoUri === undefined) {
      delete process.env.MONGODB_URI;
    } else {
      process.env.MONGODB_URI = originalMongoUri;
    }
  });

  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    process.env.STAGING_SAFE_MODE = "true";
    // Shape-only test target: the startup validator checks the URI form before
    // any network call, and connectDB is mocked in this file.
    process.env.MONGODB_URI =
      "mongodb+srv://staging_user:staging_pass@cluster0.example.mongodb.net/bakery_staging?retryWrites=true&w=majority";
    mocks.getJwtSecret.mockReturnValue("x".repeat(40));
    mocks.isUatSafeModeEnabled.mockReturnValue(false);
    mocks.isExternalEmailDeliveryBlocked.mockReturnValue(false);
    mocks.assertEmailDeliverySafetyConfig.mockImplementation(() => undefined);
    mocks.OrderInit.mockResolvedValue(undefined);
    mocks.getIndexStatus.mockReturnValue({ ready: false, reason: "not_checked", checkedAt: null });
    mocks.markIndexNotReady.mockReturnValue({ ready: false, reason: "database_not_connected", checkedAt: null });
    mocks.refreshIndexStatus.mockResolvedValue({ ready: true, reason: "verified", checkedAt: null });
  });

  it("returns 503 when the database is not connected", async () => {
    mocks.connectDB.mockResolvedValue(false);
    const mod = await import("../src/server.js");
    const listenSpy = fakeListen(mod.app as unknown as { listen: ListenLike });

    try {
      await mod.startServer();
      const res = await request(mod.app).get("/health");

      expect(res.status).toBe(503);
      expect(res.body).toEqual({
        status: "unavailable",
        service: "bakery-api",
        database: "disconnected",
      });
    } finally {
      listenSpy.mockRestore();
      delete process.env.STAGING_SAFE_MODE;
    }
  });

  it("returns 200 when the database and webhook index are ready", async () => {
    mocks.connectDB.mockResolvedValue(true);
    mocks.refreshIndexStatus.mockResolvedValue({ ready: true, reason: "verified", checkedAt: null });
    mocks.getIndexStatus.mockReturnValue({ ready: true, reason: "verified", checkedAt: null });
    const mod = await import("../src/server.js");
    const listenSpy = fakeListen(mod.app as unknown as { listen: ListenLike });

    try {
      await mod.startServer();
      const res = await request(mod.app).get("/health");

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ status: "ok", database: "connected" });
    } finally {
      listenSpy.mockRestore();
      delete process.env.STAGING_SAFE_MODE;
    }
  });

  it("keeps the normal-mode 200 degraded response when staging is off", async () => {
    delete process.env.STAGING_SAFE_MODE;
    mocks.connectDB.mockResolvedValue(false);
    const mod = await import("../src/server.js");
    const listenSpy = fakeListen(mod.app as unknown as { listen: ListenLike });

    try {
      await mod.startServer();
      const res = await request(mod.app).get("/health");

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ status: "degraded", database: "disconnected" });
    } finally {
      listenSpy.mockRestore();
    }
  });
});
