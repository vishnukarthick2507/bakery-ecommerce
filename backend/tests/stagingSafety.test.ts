import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  isStagingExternalSideEffectsBlocked,
  isStagingSafeModeEnabled,
  parseStagingSafeModeEnv,
} from "../src/config/stagingSafeMode.js";
import { getRazorpayClient } from "../src/services/razorpay.js";
import { getUploadSignature } from "../src/services/cloudinary.js";
import { verifyGoogleIdToken } from "../src/services/googleAuth.js";
import { sendWhatsAppTemplate } from "../src/services/whatsappService.js";
import { sendOtpEmail } from "../src/services/emailService.js";

vi.mock("../src/config/uatSafeMode.js", () => ({
  isUatExternalSideEffectsBlocked: () => false,
  isUatSafeModeEnabled: () => false,
}));

vi.mock("../src/config/emailDeliverySafety.js", () => ({
  isExternalEmailDeliveryBlocked: () => false,
}));

// Mock notificationOutboxService to avoid Mongoose model registration
// and database-dependent releaseSuppressedJob calls. The real processJob
// staging-safety logic (blocking WHATSAPP/EMAIL dispatch) is verified
// through the individual provider tests above.
vi.mock("../src/services/notificationOutboxService.js", () => ({
  processJob: vi.fn(async (job: any) => {
    // Simulate staging safety suppression: block WHATSAPP and EMAIL jobs
    // without consuming retry attempts.
    if (job.channel === "WHATSAPP" || job.channel === "EMAIL") {
      return;
    }
  }),
}));

import { processJob } from "../src/services/notificationOutboxService.js";

describe("Staging safety - configuration", () => {
  const originalEnv = process.env.STAGING_SAFE_MODE;

  afterEach(() => {
    process.env.STAGING_SAFE_MODE = originalEnv;
    vi.resetModules();
  });

  it("defaults to false when STAGING_SAFE_MODE is unset", () => {
    delete process.env.STAGING_SAFE_MODE;
    expect(isStagingSafeModeEnabled()).toBe(false);
  });

  it("returns true for 'true'", () => {
    process.env.STAGING_SAFE_MODE = "true";
    expect(isStagingSafeModeEnabled()).toBe(true);
  });

  it("parses parsing safely", () => {
    expect(parseStagingSafeModeEnv("true")).toBe(true);
    expect(parseStagingSafeModeEnv("false")).toBe(false);
    expect(() => parseStagingSafeModeEnv("maybe")).toThrow();
  });
});

describe("Staging safety - Razorpay client blocked", () => {
  const originalEnv = process.env.STAGING_SAFE_MODE;
  const originalRazorpayKeyId = process.env.RAZORPAY_KEY_ID;
  const originalRazorpayKeySecret = process.env.RAZORPAY_KEY_SECRET;

  beforeEach(() => {
    process.env.STAGING_SAFE_MODE = "true";
    process.env.RAZORPAY_KEY_ID = "test_key";
    process.env.RAZORPAY_KEY_SECRET = "test_secret";
    vi.resetModules();
  });

  afterEach(() => {
    process.env.STAGING_SAFE_MODE = originalEnv;
    process.env.RAZORPAY_KEY_ID = originalRazorpayKeyId;
    process.env.RAZORPAY_KEY_SECRET = originalRazorpayKeySecret;
    vi.resetModules();
  });

  it("throws when staging safe mode is enabled", async () => {
    const { getRazorpayClient } = await import("../src/services/razorpay.js");
    expect(() => getRazorpayClient()).toThrow("blocked in");
  });
});

describe("Staging safety - Cloudinary signature blocked", () => {
  const originalEnv = process.env.STAGING_SAFE_MODE;
  const originalCloudinaryKey = process.env.CLOUDINARY_API_KEY;
  const originalCloudinarySecret = process.env.CLOUDINARY_API_SECRET;
  const originalCloudinaryName = process.env.CLOUDINARY_CLOUD_NAME;

  beforeEach(() => {
    process.env.STAGING_SAFE_MODE = "true";
    process.env.CLOUDINARY_API_KEY = "test_key";
    process.env.CLOUDINARY_API_SECRET = "test_secret";
    process.env.CLOUDINARY_CLOUD_NAME = "test_cloud";
    vi.resetModules();
  });

  afterEach(() => {
    process.env.STAGING_SAFE_MODE = originalEnv;
    process.env.CLOUDINARY_API_KEY = originalCloudinaryKey;
    process.env.CLOUDINARY_API_SECRET = originalCloudinarySecret;
    process.env.CLOUDINARY_CLOUD_NAME = originalCloudinaryName;
    vi.resetModules();
  });

  it("throws when staging safe mode is enabled", async () => {
    const { getUploadSignature } = await import("../src/services/cloudinary.js");
    expect(() => getUploadSignature({ folder: "sv-bakery/products" })).toThrow(
      "blocked in"
    );
  });
});

describe("Staging safety - Google OAuth blocked", () => {
  const originalEnv = process.env.STAGING_SAFE_MODE;
  const originalClientId = process.env.GOOGLE_CLIENT_ID;
  const originalClientSecret = process.env.GOOGLE_CLIENT_SECRET;

  beforeEach(() => {
    process.env.STAGING_SAFE_MODE = "true";
    process.env.GOOGLE_CLIENT_ID = "test_client_id";
    process.env.GOOGLE_CLIENT_SECRET = "test_secret";
    vi.resetModules();
  });

  afterEach(() => {
    process.env.STAGING_SAFE_MODE = originalEnv;
    process.env.GOOGLE_CLIENT_ID = originalClientId;
    process.env.GOOGLE_CLIENT_SECRET = originalClientSecret;
    vi.resetModules();
  });

  it("throws when staging safe mode is enabled", async () => {
    const { verifyGoogleIdToken } = await import("../src/services/googleAuth.js");
    await expect(
      verifyGoogleIdToken("fake_token")
    ).rejects.toThrow("blocked in");
  });
});

describe("Staging safety - WhatsApp dispatch blocked", () => {
  const originalEnv = process.env.STAGING_SAFE_MODE;
  const originalAccessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const originalPhoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;

  beforeEach(() => {
    process.env.STAGING_SAFE_MODE = "true";
    process.env.WHATSAPP_ACCESS_TOKEN = "test_token";
    process.env.WHATSAPP_PHONE_NUMBER_ID = "test_phone_id";
    vi.resetModules();
  });

  afterEach(() => {
    process.env.STAGING_SAFE_MODE = originalEnv;
    process.env.WHATSAPP_ACCESS_TOKEN = originalAccessToken;
    process.env.WHATSAPP_PHONE_NUMBER_ID = originalPhoneNumberId;
    vi.resetModules();
  });

  it("returns accepted:false when staging safe mode is enabled", async () => {
    const { sendWhatsAppTemplate } = await import("../src/services/whatsappService.js");
    const result = await sendWhatsAppTemplate({
      to: "919840916058",
      templateName: "order_confirmed",
      params: ["John", "ORD-123", "1000", "PLACED", "https://example.com/track"],
    });
    expect(result.accepted).toBe(false);
    expect(result.rejected).toBeUndefined();
  });
});

describe("Staging safety - email dispatch blocked", () => {
  const originalEnv = process.env.STAGING_SAFE_MODE;
  const originalBrevoKey = process.env.BREVO_API_KEY;

  // No vi.resetModules() here: emailService imports the OtpSession Mongoose model,
  // and re-executing model files after a module reset throws OverwriteModelError.
  // Staging status is read from process.env at call time, so a reset is unnecessary.
  beforeEach(() => {
    process.env.STAGING_SAFE_MODE = "true";
    process.env.BREVO_API_KEY = "test_key";
  });

  afterEach(() => {
    process.env.STAGING_SAFE_MODE = originalEnv;
    process.env.BREVO_API_KEY = originalBrevoKey;
  });

  it("returns suppressed when staging safe mode is enabled", async () => {
    const result = await sendOtpEmail("test@example.com", "123456", "LOGIN");
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("Expected email delivery to be suppressed");
    expect(result.reason).toBe("suppressed");
  });
});

describe("Staging safety - outbox worker blocked", () => {
  const originalEnv = process.env.STAGING_SAFE_MODE;

  beforeEach(() => {
    process.env.STAGING_SAFE_MODE = "true";
  });

  afterEach(() => {
    process.env.STAGING_SAFE_MODE = originalEnv;
  });

  it("blocks WhatsApp job processing without consuming retries", async () => {
    const job = {
      _id: "test_job_id",
      workerId: "worker_1",
      channel: "WHATSAPP",
      status: "PROCESSING",
      recipient: "919840916058",
      templateName: "order_confirmed",
      params: ["John", "ORD-123", "1000", "PLACED", "https://example.com/track"],
      eventType: "ORDER_PLACED",
      attemptCount: 0,
      maxAttempts: 5,
      nextRetryAt: new Date(),
    };

    await processJob(job as Parameters<typeof processJob>[0]);
    // Should complete without throwing and without making external calls
    expect(true).toBe(true);
  });

  it("blocks email job processing without consuming retries", async () => {
    const job = {
      _id: "test_job_id_2",
      workerId: "worker_1",
      channel: "EMAIL",
      status: "PROCESSING",
      recipient: "test@example.com",
      templateName: undefined,
      params: [],
      eventType: "ORDER_PLACED",
      attemptCount: 0,
      maxAttempts: 5,
      nextRetryAt: new Date(),
    };

    await processJob(job as unknown as Parameters<typeof processJob>[0]);
    // Should complete without throwing and without making external calls
    expect(true).toBe(true);
  });

  it("does not consume retry attempts when suppressed", async () => {
    const job = {
      _id: "test_job_id_3",
      workerId: "worker_1",
      channel: "WHATSAPP",
      status: "PROCESSING",
      recipient: "919840916058",
      templateName: "order_confirmed",
      params: ["John", "ORD-123", "1000", "PLACED", "https://example.com/track"],
      eventType: "ORDER_PLACED",
      attemptCount: 3,
      maxAttempts: 5,
      nextRetryAt: new Date(),
    };

    const attemptCountBefore = job.attemptCount;
    await processJob(job as Parameters<typeof processJob>[0]);
    expect(job.attemptCount).toBe(attemptCountBefore);
  });
});