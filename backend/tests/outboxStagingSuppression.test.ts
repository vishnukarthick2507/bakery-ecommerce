import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * STAGING_SAFE_MODE must not make the notification outbox churn.
 *
 * Design: while staging is enabled the worker does not start its poll loop, so
 * no job is claimed and no attempt counter changes. UAT is mocked off here so
 * every assertion is caused by staging alone.
 */
const emailMocks = vi.hoisted(() => ({
  sendCustomerOrderEmailOnce: vi.fn(),
  sendOtpEmail: vi.fn(),
  emitEmailSuppressionDiagnostic: vi.fn(),
}));

vi.mock("../src/services/emailService.js", () => emailMocks);

vi.mock("../src/config/uatSafeMode.js", () => ({
  isUatExternalSideEffectsBlocked: () => false,
  isUatSafeModeEnabled: () => false,
  assertUatSafeModeMongoTarget: vi.fn(),
  assertUatSafeModeConfig: vi.fn(),
  getUatSafeModeStartupErrorMessage: (error: unknown) =>
    error instanceof Error ? error.message : String(error),
  parseUatSafeModeEnv: () => false,
  validateUatMongoTarget: () => ({ ok: true }),
}));

vi.mock("../src/config/emailDeliverySafety.js", () => ({
  isExternalEmailDeliveryBlocked: () => false,
  assertEmailDeliverySafetyConfig: vi.fn(),
  parseEmailExternalDeliveryBlockedEnv: () => false,
}));

const { logger } = await import("../src/lib/logger.js");
const {
  startNotificationOutboxWorker,
  stopNotificationOutboxWorker,
  isNotificationOutboxWorkerRunning,
} = await import("../src/services/notificationOutboxWorker.js");
const { claimJob, processJob } = await import("../src/services/notificationOutboxService.js");
const { NotificationOutbox } = await import("../src/models/NotificationOutbox.js");
const { connectTestDB, clearTestDB, disconnectTestDB } = await import("./testDatabase.js");

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

async function seedDueEmailJob(idempotencyKey: string): Promise<string> {
  const doc = await NotificationOutbox.create({
    idempotencyKey,
    channel: "EMAIL",
    status: "PENDING",
    recipient: "customer@example.com",
    params: ["customer@example.com", "Ravi", "SV-1", "ORDER_PLACED", "PENDING", "details", "event-1"],
    eventType: "ORDER_PLACED",
    attemptCount: 0,
    maxAttempts: 5,
    nextRetryAt: new Date(Date.now() - 1_000),
  });
  return doc._id.toString();
}

beforeAll(async () => {
  await connectTestDB();
});

afterAll(async () => {
  await disconnectTestDB();
});

beforeEach(async () => {
  await clearTestDB();
  vi.unstubAllGlobals();
  emailMocks.sendCustomerOrderEmailOnce.mockReset();
  emailMocks.sendOtpEmail.mockReset();
});

afterEach(async () => {
  await stopNotificationOutboxWorker({ drainTimeoutMs: 50 });
  delete process.env.STAGING_SAFE_MODE;
  vi.restoreAllMocks();
});

describe("notification outbox in STAGING_SAFE_MODE", () => {
  it("does not start and does not claim jobs, so nothing is re-claimed", async () => {
    process.env.STAGING_SAFE_MODE = "true";
    const infoSpy = vi.spyOn(logger, "info");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const jobId = await seedDueEmailJob("idem-staging-no-claim");

    startNotificationOutboxWorker({ pollIntervalMs: 50, leaseRecoveryIntervalMs: 60_000 });
    await sleep(400);

    const doc = await NotificationOutbox.findById(jobId).lean();
    expect(doc?.status).toBe("PENDING");
    expect(doc?.attemptCount).toBe(0);
    expect(doc?.workerId).toBeUndefined();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(isNotificationOutboxWorkerRunning()).toBe(false);
    expect(
      infoSpy.mock.calls.some((call: unknown[]) =>
        String(call[0]).includes("STAGING_SAFE_MODE=true"),
      ),
    ).toBe(true);
  });

  it("still releases a directly processed job without consuming an attempt", async () => {
    process.env.STAGING_SAFE_MODE = "true";
    const jobId = await seedDueEmailJob("idem-staging-direct");

    const claimed = await claimJob("worker-staging-direct");
    expect(claimed).not.toBeNull();
    expect(claimed!.attemptCount).toBe(1);

    await processJob(claimed!);

    const doc = await NotificationOutbox.findById(jobId).lean();
    expect(doc?.status).toBe("PENDING");
    expect(doc?.attemptCount).toBe(0);
    expect(doc?.workerId).toBeUndefined();
    expect(String(doc?.lastError ?? "")).toContain("STAGING_SAFE_MODE");
  });

  it("claims and delivers the job in normal mode (staging off)", async () => {
    delete process.env.STAGING_SAFE_MODE;
    emailMocks.sendCustomerOrderEmailOnce.mockResolvedValue(true);
    const jobId = await seedDueEmailJob("idem-normal-claim");

    startNotificationOutboxWorker({ pollIntervalMs: 50, leaseRecoveryIntervalMs: 60_000 });
    await sleep(600);

    const doc = await NotificationOutbox.findById(jobId).lean();
    expect(doc?.status).toBe("SENT");
    expect(doc?.attemptCount).toBe(1);
    expect(emailMocks.sendCustomerOrderEmailOnce).toHaveBeenCalledTimes(1);
  });

  it("stays stoppable and reports not running when staging skipped the worker", async () => {
    process.env.STAGING_SAFE_MODE = "true";

    startNotificationOutboxWorker();
    await expect(stopNotificationOutboxWorker({ drainTimeoutMs: 50 })).resolves.toBeUndefined();
    expect(isNotificationOutboxWorkerRunning()).toBe(false);
  });
});
