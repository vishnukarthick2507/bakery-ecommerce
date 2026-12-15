import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Server startup guard for the isolated normal-mode UAT service.
 * Only when the database name is exactly bakery_uat, the server must refuse
 * to start unless RAZORPAY_KEY_ID starts with rzp_test_.
 */
const mocks = vi.hoisted(() => {
  const pass = (_req: unknown, _res: unknown, next: () => void) => next();
  return {
    pass,
    connectDB: vi.fn(),
    getJwtSecret: vi.fn(() => "x".repeat(40)),
    assertEmailDeliverySafetyConfig: vi.fn(),
    isExternalEmailDeliveryBlocked: vi.fn(() => false),
    loggerInfo: vi.fn(),
    loggerWarn: vi.fn(),
    loggerError: vi.fn(),
    OrderInit: vi.fn(),
    startWorker: vi.fn(),
    stopWorker: vi.fn(),
    mongooseConnectionOn: vi.fn(),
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
  isUatSafeModeEnabled: () => false,
  assertUatSafeModeConfig: vi.fn(),
  assertUatSafeModeMongoTarget: vi.fn(),
  getUatSafeModeStartupErrorMessage: (error: unknown) =>
    error instanceof Error ? error.message : String(error),
}));
vi.mock("../src/config/razorpayWebhookIndexReadiness.js", () => ({
  getRazorpayWebhookIndexStatus: () => ({ ready: false, reason: "not_checked", checkedAt: null }),
  markRazorpayWebhookIndexNotReady: vi.fn(),
  refreshRazorpayWebhookIndexStatus: vi.fn(),
}));
vi.mock("../src/services/inventoryExpiry.js", () => ({
  startInventoryExpiryWorker: mocks.startWorker,
  stopInventoryExpiryWorker: mocks.stopWorker,
}));
vi.mock("../src/services/proposalExpiry.js", () => ({
  startProposalExpiryWorker: mocks.startWorker,
  stopProposalExpiryWorker: mocks.stopWorker,
}));
vi.mock("../src/services/notificationOutboxWorker.js", () => ({
  startNotificationOutboxWorker: mocks.startWorker,
  stopNotificationOutboxWorker: mocks.stopWorker,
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
vi.mock("mongoose", () => {
  const connection = { on: mocks.mongooseConnectionOn };
  const mongooseMock = { connection, disconnect: vi.fn() };
  return { default: mongooseMock, ...mongooseMock };
});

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

const ATLAS_BAKERY_UAT =
  "mongodb+srv://uatuser:SUPERSECRETPW@cluster0.example.mongodb.net/bakery_uat?retryWrites=true&w=majority";

function mockListen(mod: typeof import("../src/server.js")) {
  return vi.spyOn(mod.app, "listen").mockImplementation(((_port: unknown, cb?: () => void) => {
    cb?.();
    return { close: (done?: () => void) => done?.() } as any;
  }) as any);
}

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  delete process.env.STAGING_SAFE_MODE;
  delete process.env.UAT_SAFE_MODE;
  delete process.env.MONGODB_URI;
  delete process.env.RAZORPAY_KEY_ID;
  mocks.connectDB.mockResolvedValue(false);
  mocks.OrderInit.mockResolvedValue(undefined);
});

afterEach(() => {
  delete process.env.STAGING_SAFE_MODE;
  delete process.env.UAT_SAFE_MODE;
  delete process.env.MONGODB_URI;
  delete process.env.RAZORPAY_KEY_ID;
  vi.restoreAllMocks();
});

describe("server startup UAT Razorpay guard", () => {
  it("refuses to start with a live Razorpay key when the DB name is bakery_uat", async () => {
    process.env.MONGODB_URI = ATLAS_BAKERY_UAT;
    process.env.RAZORPAY_KEY_ID = "rzp_live_SECRETKEY123";
    const exitSpy = vi.spyOn(process, "exit").mockImplementation((() => undefined) as never);
    const mod = await import("../src/server.js");
    const listenSpy = mockListen(mod);

    await mod.startServer();

    expect(exitSpy).toHaveBeenCalledWith(1);
    expect(listenSpy).not.toHaveBeenCalled();
    expect(mocks.connectDB).not.toHaveBeenCalled();
    const errorCall = mocks.loggerError.mock.calls.find((call: unknown[]) =>
      String(call[0]).includes("Startup blocked"),
    );
    expect(errorCall).toBeTruthy();
    expect(String(errorCall?.[0])).toMatch(/rzp_test_/);
    expect(String(errorCall?.[0])).not.toContain("rzp_live_SECRETKEY123");
    expect(String(errorCall?.[0])).not.toContain("SUPERSECRETPW");
  });

  it("refuses to start when the Razorpay key is missing and the DB name is bakery_uat", async () => {
    process.env.MONGODB_URI = ATLAS_BAKERY_UAT;
    const exitSpy = vi.spyOn(process, "exit").mockImplementation((() => undefined) as never);
    const mod = await import("../src/server.js");
    const listenSpy = mockListen(mod);

    await mod.startServer();

    expect(exitSpy).toHaveBeenCalledWith(1);
    expect(listenSpy).not.toHaveBeenCalled();
    expect(mocks.connectDB).not.toHaveBeenCalled();
    const errorCall = mocks.loggerError.mock.calls.find((call: unknown[]) =>
      String(call[0]).includes("Startup blocked"),
    );
    expect(errorCall).toBeTruthy();
    expect(String(errorCall?.[0])).toMatch(/RAZORPAY_KEY_ID is missing/);
  });

  it("starts normally with a rzp_test_ key when the DB name is bakery_uat", async () => {
    process.env.MONGODB_URI = ATLAS_BAKERY_UAT;
    process.env.RAZORPAY_KEY_ID = "rzp_test_ABC123";
    const exitSpy = vi.spyOn(process, "exit").mockImplementation((() => undefined) as never);
    const mod = await import("../src/server.js");
    const listenSpy = mockListen(mod);

    await mod.startServer();

    expect(exitSpy).not.toHaveBeenCalled();
    expect(listenSpy).toHaveBeenCalledTimes(1);
    expect(mocks.connectDB).toHaveBeenCalledTimes(1);
  });

  it("does nothing for other database names even with a live or missing key", async () => {
    for (const uri of [
      "mongodb+srv://u:p@cluster.example/bakery_staging",
      "mongodb+srv://u:p@cluster.example/test",
      "mongodb+srv://u:p@cluster.example/bakery_uat_x",
      "mongodb+srv://u:p@cluster.example/",
    ]) {
      vi.resetModules();
      vi.clearAllMocks();
      mocks.connectDB.mockResolvedValue(false);
      mocks.OrderInit.mockResolvedValue(undefined);
      process.env.MONGODB_URI = uri;
      process.env.RAZORPAY_KEY_ID = "rzp_live_SECRETKEY123";
      const exitSpy = vi.spyOn(process, "exit").mockImplementation((() => undefined) as never);
      const mod = await import("../src/server.js");
      const listenSpy = mockListen(mod);

      await mod.startServer();

      expect(exitSpy).not.toHaveBeenCalled();
      expect(listenSpy).toHaveBeenCalledTimes(1);
      listenSpy.mockRestore();
      exitSpy.mockRestore();
    }
  });
});
