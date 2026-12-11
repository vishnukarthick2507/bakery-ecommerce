import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";

type Handler = (...args: unknown[]) => unknown;

type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
};

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const {
  connectDBMock,
  getJwtSecretMock,
  assertEmailDeliverySafetyConfigMock,
  assertUatSafeModeConfigMock,
  isUatSafeModeEnabledMock,
  isExternalEmailDeliveryBlockedMock,
  getUatSafeModeStartupErrorMessageMock,
  startInventoryExpiryWorkerMock,
  stopInventoryExpiryWorkerMock,
  startProposalExpiryWorkerMock,
  stopProposalExpiryWorkerMock,
  startNotificationOutboxWorkerMock,
  stopNotificationOutboxWorkerMock,
  orderInitMock,
  mongooseConnectionOnMock,
  mongooseDisconnectMock,
  mongooseReadyState,
  indexesMock,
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
  startInventoryExpiryWorkerMock: vi.fn(),
  stopInventoryExpiryWorkerMock: vi.fn(),
  startProposalExpiryWorkerMock: vi.fn(),
  stopProposalExpiryWorkerMock: vi.fn(),
  startNotificationOutboxWorkerMock: vi.fn(),
  stopNotificationOutboxWorkerMock: vi.fn(),
  orderInitMock: vi.fn(),
  mongooseConnectionOnMock: vi.fn(),
  mongooseDisconnectMock: vi.fn(),
  mongooseReadyState: { value: 0 as number },
  indexesMock: vi.fn(),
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
  const connection = {
    on: mongooseConnectionOnMock,
    get readyState() {
      return mongooseReadyState.value;
    },
    set readyState(v: number) {
      mongooseReadyState.value = v;
    },
  };
  const mongooseMock = {
    connection,
    disconnect: mongooseDisconnectMock,
  };
  return {
    default: mongooseMock,
    ...mongooseMock,
  };
});

// IMPORTANT: do NOT mock ../src/config/razorpayWebhookIndexReadiness.js here.
// These tests exercise server wiring with the real readiness module.
vi.mock("../src/models/RazorpayWebhookEvent.js", () => ({
  RazorpayWebhookEvent: {
    collection: {
      indexes: (...args: unknown[]) => indexesMock(...args),
    },
  },
}));

function getConnectionHandler(event: string): Handler {
  const call = mongooseConnectionOnMock.mock.calls.find((c: unknown[]) => c[0] === event);
  if (!call || typeof call[1] !== "function") {
    throw new Error(`Expected mongoose.connection.on handler for '${event}'`);
  }
  return call[1] as Handler;
}

async function loadServerWithRealReadiness() {
  // Fresh module graph so server dbReady + real readiness module state are isolated.
  vi.resetModules();
  const serverMod = await import("../src/server.js");
  const readinessMod = await import("../src/config/razorpayWebhookIndexReadiness.js");
  return { serverMod, readinessMod };
}

describe("server + real webhook readiness module integration (mocked DB/indexes only)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mongooseReadyState.value = 0;
    indexesMock.mockReset();

    isUatSafeModeEnabledMock.mockReturnValue(false);
    isExternalEmailDeliveryBlockedMock.mockReturnValue(false);
    getJwtSecretMock.mockReturnValue("test-secret");
    assertEmailDeliverySafetyConfigMock.mockImplementation(() => undefined);
    assertUatSafeModeConfigMock.mockImplementation(() => undefined);
    connectDBMock.mockResolvedValue(false);
    orderInitMock.mockResolvedValue(undefined);
    mongooseDisconnectMock.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("initial disconnected state reports degraded health (real readiness module)", async () => {
    mongooseReadyState.value = 0;
    connectDBMock.mockResolvedValue(false);

    const { serverMod, readinessMod } = await loadServerWithRealReadiness();
    const listenSpy = vi.spyOn(serverMod.app, "listen").mockImplementation(((_port: unknown, cb?: () => void) => {
      cb?.();
      return { close: (done?: () => void) => done?.() } as any;
    }) as any);

    await serverMod.startServer();

    const res = await request(serverMod.app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      status: "degraded",
      service: "bakery-api",
      database: "disconnected",
      razorpayWebhook: { indexReady: false, reason: "database_not_connected" },
    });
    expect(readinessMod.getRazorpayWebhookIndexStatus()).toMatchObject({
      ready: false,
      reason: "database_not_connected",
    });
    expect(indexesMock).not.toHaveBeenCalled();

    listenSpy.mockRestore();
  });

  it("reconnect does not report webhook ready before index verification completes, then becomes ready on success", async () => {
    // Start disconnected.
    mongooseReadyState.value = 0;
    connectDBMock.mockResolvedValue(false);
    const { serverMod, readinessMod } = await loadServerWithRealReadiness();
    const listenSpy = vi.spyOn(serverMod.app, "listen").mockImplementation(((_port: unknown, cb?: () => void) => {
      cb?.();
      return { close: (done?: () => void) => done?.() } as any;
    }) as any);
    await serverMod.startServer();

    const onConnected = getConnectionHandler("connected");

    // Reconnect starts, but index inspection is pending.
    mongooseReadyState.value = 1;
    const pending = deferred<Array<Record<string, unknown>>>();
    indexesMock.mockImplementationOnce(() => pending.promise);

    onConnected(); // triggers async refresh (void)

    const mid = await request(serverMod.app).get("/health");
    expect(mid.status).toBe(200);
    expect(mid.body.status).toBe("degraded");
    expect(mid.body.database).toBe("connected");
    expect(mid.body.razorpayWebhook.indexReady).toBe(false);
    // readiness was invalidated on prior disconnect/startup; should not be "verified" while pending
    expect(mid.body.razorpayWebhook.reason).not.toBe("verified");

    // Complete verification successfully.
    pending.resolve([{ key: { eventId: 1 }, name: "eventId_1", unique: true }]);
    await Promise.resolve();
    await Promise.resolve();

    const ready = await request(serverMod.app).get("/health");
    expect(ready.status).toBe(200);
    expect(ready.body).toEqual({
      status: "ok",
      service: "bakery-api",
      database: "connected",
      razorpayWebhook: { indexReady: true, reason: "verified" },
    });
    expect(readinessMod.getRazorpayWebhookIndexStatus()).toMatchObject({ ready: true, reason: "verified" });

    listenSpy.mockRestore();
  });

  it("disconnect during pending index refresh cannot leave stale ready status (real readiness module)", async () => {
    // Start connected and verified ready.
    mongooseReadyState.value = 1;
    connectDBMock.mockResolvedValue(true);
    indexesMock.mockResolvedValueOnce([{ key: { eventId: 1 }, name: "eventId_1", unique: true }]);

    const { serverMod, readinessMod } = await loadServerWithRealReadiness();
    const listenSpy = vi.spyOn(serverMod.app, "listen").mockImplementation(((_port: unknown, cb?: () => void) => {
      cb?.();
      return { close: (done?: () => void) => done?.() } as any;
    }) as any);
    await serverMod.startServer();

    const readyBefore = await request(serverMod.app).get("/health");
    expect(readyBefore.body.status).toBe("ok");
    expect(readyBefore.body.razorpayWebhook).toEqual({ indexReady: true, reason: "verified" });

    const onConnected = getConnectionHandler("connected");
    const onDisconnected = getConnectionHandler("disconnected");

    // Reconnect/refresh starts and hangs.
    const pending = deferred<Array<Record<string, unknown>>>();
    indexesMock.mockImplementationOnce(() => pending.promise);
    mongooseReadyState.value = 1;
    onConnected();

    // Disconnect while refresh is in flight (real server handler marks readiness not ready).
    mongooseReadyState.value = 0;
    onDisconnected();

    // Resolve stale refresh after disconnect.
    pending.resolve([{ key: { eventId: 1 }, name: "eventId_1", unique: true }]);
    await Promise.resolve();
    await Promise.resolve();

    const res = await request(serverMod.app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      status: "degraded",
      service: "bakery-api",
      database: "disconnected",
      razorpayWebhook: { indexReady: false, reason: "database_disconnected" },
    });
    expect(readinessMod.getRazorpayWebhookIndexStatus()).toMatchObject({
      ready: false,
      reason: "database_disconnected",
    });

    listenSpy.mockRestore();
  });

  it("rejected reconnect refresh is logged safely and leaves readiness fail-closed", async () => {
    // Start disconnected.
    mongooseReadyState.value = 0;
    connectDBMock.mockResolvedValue(false);
    const { serverMod, readinessMod } = await loadServerWithRealReadiness();
    const listenSpy = vi.spyOn(serverMod.app, "listen").mockImplementation(((_port: unknown, cb?: () => void) => {
      cb?.();
      return { close: (done?: () => void) => done?.() } as any;
    }) as any);
    await serverMod.startServer();

    const onConnected = getConnectionHandler("connected");

    // Force the readiness refresh to reject (server has defensive catch/log path).
    // This is a targeted spy; all other behavior uses the real readiness module.
    const refreshSpy = vi.spyOn(readinessMod, "refreshRazorpayWebhookIndexStatus")
      .mockRejectedValueOnce(new Error("mongodb://user:secret@host/db index inspection exploded"));

    mongooseReadyState.value = 1;
    onConnected();
    await Promise.resolve();
    await Promise.resolve();

    // Server must log safe metadata only (errorName), not raw error/URI/secret.
    expect(loggerErrorMock).toHaveBeenCalled();
    const safeLogCall = loggerErrorMock.mock.calls.find((c: unknown[]) =>
      c[0] === "Razorpay webhook index readiness refresh failed on reconnect"
    );
    expect(safeLogCall).toBeDefined();
    expect(safeLogCall?.[1]).toEqual({ errorName: "Error" });
    const serialized = JSON.stringify(loggerErrorMock.mock.calls);
    expect(serialized).not.toContain("mongodb://");
    expect(serialized).not.toContain("secret@host");
    expect(serialized).not.toContain("index inspection exploded");

    // Readiness remains fail-closed (real module state was not set ready).
    const res = await request(serverMod.app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("degraded");
    expect(res.body.database).toBe("connected");
    expect(res.body.razorpayWebhook.indexReady).toBe(false);
    expect(["database_not_connected", "not_checked", "database_disconnected"]).toContain(
      res.body.razorpayWebhook.reason
    );
    expect(readinessMod.getRazorpayWebhookIndexStatus().ready).toBe(false);

    refreshSpy.mockRestore();
    listenSpy.mockRestore();
  });

  it("repeated refreshes do not produce stale ready state (real readiness module)", async () => {
    mongooseReadyState.value = 1;
    connectDBMock.mockResolvedValue(true);
    indexesMock.mockResolvedValueOnce([{ key: { eventId: 1 }, name: "eventId_1", unique: true }]);

    const { serverMod, readinessMod } = await loadServerWithRealReadiness();
    const listenSpy = vi.spyOn(serverMod.app, "listen").mockImplementation(((_port: unknown, cb?: () => void) => {
      cb?.();
      return { close: (done?: () => void) => done?.() } as any;
    }) as any);
    await serverMod.startServer();

    // Two overlapping refreshes: first resolves missing index later, second resolves verified earlier.
    const first = deferred<Array<Record<string, unknown>>>();
    const second = deferred<Array<Record<string, unknown>>>();
    indexesMock.mockImplementationOnce(() => first.promise);
    indexesMock.mockImplementationOnce(() => second.promise);

    const p1 = readinessMod.refreshRazorpayWebhookIndexStatus();
    const p2 = readinessMod.refreshRazorpayWebhookIndexStatus();

    second.resolve([{ key: { eventId: 1 }, name: "eventId_1", unique: true }]);
    await p2;
    first.resolve([{ key: { _id: 1 }, name: "_id_" }]); // missing unique eventId index (stale)
    await p1;

    expect(readinessMod.getRazorpayWebhookIndexStatus()).toMatchObject({ ready: true, reason: "verified" });

    const res = await request(serverMod.app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      status: "ok",
      service: "bakery-api",
      database: "connected",
      razorpayWebhook: { indexReady: true, reason: "verified" },
    });

    listenSpy.mockRestore();
  });
});
