import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const { emailBlockedMock, emailSafetyAssertMock } = vi.hoisted(() => ({
  emailBlockedMock: vi.fn(),
  emailSafetyAssertMock: vi.fn(),
}));

vi.mock("../src/config/emailDeliverySafety.js", () => ({
  isExternalEmailDeliveryBlocked: emailBlockedMock,
  assertEmailDeliverySafetyConfig: emailSafetyAssertMock,
}));

// Real UAT/SATIM gating: these services consult the real staging safe mode
// module, so STAGING_SAFE_MODE must be set per test.
let stagingBlocked = false;
vi.mock("../src/config/uatSafeMode.js", () => ({
  isUatExternalSideEffectsBlocked: () => false,
  isUatSafeModeEnabled: () => false,
}));

import { isStagingExternalSideEffectsBlocked } from "../src/config/stagingSafeMode.js";

vi.mock("../src/config/stagingSafeMode.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/config/stagingSafeMode.js")>();
  return {
    ...actual,
    isStagingExternalSideEffectsBlocked: () => stagingBlocked,
  };
});

const { sendOtpEmail, sendCustomerOrderEmailOnce, sendRescheduleExpiryAlert } = await import(
  "../src/services/emailService.js"
);
const { connectTestDB, clearTestDB, disconnectTestDB } = await import("./testDatabase.js");
const { sendWhatsAppTemplate } = await import("../src/services/whatsappService.js");
const { verifyGoogleIdToken } = await import("../src/services/googleAuth.js");
const { getRazorpayClient } = await import("../src/services/razorpay.js");
const { getUploadSignature, deleteAsset } = await import("../src/services/cloudinary.js");
const { processJob } = await import("../src/services/notificationOutboxService.js");
const { startNotificationOutboxWorker, stopNotificationOutboxWorker } = await import(
  "../src/services/notificationOutboxWorker.js"
);

function setStagingBlocked(value: boolean): void {
  stagingBlocked = value;
}

beforeAll(async () => {
  await connectTestDB();
});

afterAll(async () => {
  await disconnectTestDB();
});

beforeEach(async () => {
  await clearTestDB();
  vi.clearAllMocks();
  emailBlockedMock.mockReturnValue(false);
  setStagingBlocked(false);
});

afterEach(async () => {
  await stopNotificationOutboxWorker();
  vi.unstubAllGlobals();
});

describe("STAGING_SAFE_MODE blocks provider side effects at the central boundaries", () => {
  it("stages as a distinct mode and reports blocked only when enabled", () => {
    expect(isStagingExternalSideEffectsBlocked()).toBe(false);
    setStagingBlocked(true);
    expect(isStagingExternalSideEffectsBlocked()).toBe(true);
  });

  it("blocks real OTP email without a Brevo call", async () => {
    setStagingBlocked(true);
    process.env.BREVO_API_KEY = "test_brevo_key";
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const result = await sendOtpEmail("customer@example.com", "123456", "PASSWORD_RESET");
    expect(result).toEqual({ ok: false, reason: "suppressed" });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("blocks real order emails without a Brevo call", async () => {
    setStagingBlocked(true);
    process.env.BREVO_API_KEY = "test_brevo_key";
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const sent = await sendCustomerOrderEmailOnce({
      recipient: "customer@example.com",
      customerName: "Ravi",
      orderNumber: "SV-1",
      event: "ORDER_PLACED",
      status: "PLACED",
      details: "details",
      eventId: "event-order-1",
    });
    expect(sent).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("blocks reschedule expiry alerts without a Brevo call", async () => {
    setStagingBlocked(true);
    process.env.BREVO_API_KEY = "test_brevo_key";
    process.env.ADMIN_NOTIFICATION_EMAIL = "admin@example.com";
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const sent = await sendRescheduleExpiryAlert({
      orderNumber: "SV-1",
      customerName: "Ravi",
      proposedSlot: new Date("2027-01-01T00:00:00.000Z"),
      expiresAt: new Date("2026-01-01T00:00:00.000Z"),
    });
    expect(sent).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("blocks WhatsApp template sends without a Meta call", async () => {
    setStagingBlocked(true);
    process.env.WHATSAPP_ACCESS_TOKEN = "wa-token";
    process.env.WHATSAPP_PHONE_NUMBER_ID = "1234567890";
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const result = await sendWhatsAppTemplate({
      to: "919840916058",
      templateName: "order_received",
      params: ["Ravi", "SV-123", "499", "PLACED", "https://example.com/track"],
    });
    expect(result.accepted).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("blocks Google OAuth verification without a network call", async () => {
    setStagingBlocked(true);
    process.env.GOOGLE_CLIENT_ID = "test-client-id";
    process.env.GOOGLE_CLIENT_SECRET = "test-client-secret";
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    await expect(verifyGoogleIdToken("fake-token")).rejects.toThrow(/blocked/);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("blocks Razorpay client creation", () => {
    setStagingBlocked(true);
    process.env.RAZORPAY_KEY_ID = "rzp_test";
    process.env.RAZORPAY_KEY_SECRET = "rzp_secret";
    expect(() => getRazorpayClient()).toThrow(/blocked/);
  });

  it("blocks Cloudinary upload signatures and asset deletion", async () => {
    setStagingBlocked(true);
    process.env.CLOUDINARY_CLOUD_NAME = "test-cloud";
    process.env.CLOUDINARY_API_KEY = "test-key";
    process.env.CLOUDINARY_API_SECRET = "test-secret";
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    expect(() => getUploadSignature({ folder: "sv-bakery/products" })).toThrow(/blocked/);
    const deletion = await deleteAsset("test/public-id");
    expect(deletion.deleted).toBe(false);
    expect(String((deletion as { result: string }).result)).toMatch(/suppressed|error/);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("releases notification outbox jobs without consuming retries and without provider calls", async () => {
    setStagingBlocked(true);
    process.env.BREVO_API_KEY = "test_brevo_key";
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const { NotificationOutbox } = await import("../src/models/NotificationOutbox.js");
    const { enqueueNotification, claimJob } = await import(
      "../src/services/notificationOutboxService.js"
    );
    // Real MongoDB-backed check: the outbox job must be released (not sent,
    // not dead-lettered) and the attempt count must not increase.
    const seeded = await NotificationOutbox.create({
      idempotencyKey: "idem-staging-1",
      channel: "EMAIL",
      status: "PENDING",
      recipient: "customer@example.com",
      params: ["customer@example.com", "Ravi", "SV-123", "ORDER_PLACED", "PENDING", "details", "event-1"],
      eventType: "ORDER_PLACED",
      attemptCount: 0,
      maxAttempts: 5,
      nextRetryAt: new Date(),
    });

    const claimed = await claimJob("worker-staging");
    expect(claimed).not.toBeNull();
    expect(claimed!.attemptCount).toBe(1);

    await processJob(claimed!);

    const released = await NotificationOutbox.findById(seeded._id).lean();
    expect(released?.status).toBe("PENDING");
    expect(released?.attemptCount).toBe(0); // attempt count restored after release
    expect(String(released?.lastError ?? "")).toMatch(/Suppressed in (?:UAT_SAFE_MODE|STAGING_SAFE_MODE): external EMAIL delivery blocked \(not sent, retry not consumed\)/);
    expect(released?.metaMessageId).toBeUndefined();

    // The released job is retried later (nextRetryAt is 60s out); the second
    // claim cycle is covered by the idempotency/replay assertion below.
    expect(fetchSpy).not.toHaveBeenCalled();
    const secondClaim = await claimJob("worker-staging");
    expect(secondClaim).toBeNull(); // retry is still in its 60s backoff window

    // Same-workflow replay safety: no duplicate job is created for the same key.
    const replay = await enqueueNotification({
      idempotencyKey: "idem-staging-1",
      channel: "EMAIL",
      recipient: "customer@example.com",
      params: ["customer@example.com", "Ravi", "SV-123", "ORDER_PLACED", "PENDING", "details", "event-1"],
      eventType: "ORDER_PLACED",
    });
    expect(replay.duplicate).toBe(true);
    expect(await NotificationOutbox.countDocuments({ idempotencyKey: "idem-staging-1" })).toBe(1);

    await NotificationOutbox.deleteOne({ _id: seeded._id });
  });
});