import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Startup must fail closed when STAGING_SAFE_MODE and UAT_SAFE_MODE are both
 * true. The process must not listen and must not touch the database.
 *
 * UAT reading is mocked on; STAGING_SAFE_MODE uses the real parser via the env
 * variable.
 */
const mocks = vi.hoisted(() => {
  const pass = (_req: unknown, _res: unknown, next: () => void) => next();
  return {
    pass,
    connectDB: vi.fn(),
    getJwtSecret: vi.fn(() => "x".repeat(40)),
    assertEmailDeliverySafetyConfig: vi.fn(),
    isExternalEmailDeliveryBlocked: vi.fn(() => false),
    isUatSafeModeEnabled: vi.fn(() => true),
    assertUatSafeModeConfig: vi.fn(),
    assertUatSafeModeMongoTarget: vi.fn(),
    loggerInfo: vi.fn(),
    loggerWarn: vi.fn(),
    loggerError: vi.fn(),
    OrderInit: vi.fn(),
    startWorker: vi.fn(),
    stopWorker: vi.fn(),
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
  assertUatSafeModeMongoTarget: mocks.assertUatSafeModeMongoTarget,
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

describe("safety mode startup conflict", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    mocks.isUatSafeModeEnabled.mockReturnValue(true);
    mocks.connectDB.mockResolvedValue(true);
  });

  it("refuses to start when STAGING_SAFE_MODE and UAT_SAFE_MODE are both true", async () => {
    process.env.STAGING_SAFE_MODE = "true";
    const mod = await import("../src/server.js");
    const listenSpy = vi.spyOn(mod.app, "listen");

    try {
      await expect(mod.startServer()).rejects.toThrow(/cannot both be true/);
      expect(listenSpy).not.toHaveBeenCalled();
      expect(mocks.connectDB).not.toHaveBeenCalled();
      expect(mocks.startWorker).not.toHaveBeenCalled();
      expect(mocks.loggerError).toHaveBeenCalledWith(
        expect.stringContaining("STAGING_SAFE_MODE and UAT_SAFE_MODE cannot both be true"),
      );
    } finally {
      listenSpy.mockRestore();
      delete process.env.STAGING_SAFE_MODE;
    }
  });

  it("refuses the same conflict when the flags are written in different letter case", async () => {
    process.env.STAGING_SAFE_MODE = "TRUE";
    const mod = await import("../src/server.js");
    const listenSpy = vi.spyOn(mod.app, "listen");

    try {
      await expect(mod.startServer()).rejects.toThrow(/cannot both be true/);
      expect(listenSpy).not.toHaveBeenCalled();
      expect(mocks.connectDB).not.toHaveBeenCalled();
    } finally {
      listenSpy.mockRestore();
      delete process.env.STAGING_SAFE_MODE;
    }
  });
});
