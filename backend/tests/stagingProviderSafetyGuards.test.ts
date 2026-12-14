import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Regression coverage for the STAGING_SAFE_MODE provider-boundary guards.
 *
 * UAT is forced off in this file so every assertion is caused by staging mode
 * alone. The staging module is the real one and reads STAGING_SAFE_MODE at call
 * time, so each test can flip the flag without a module reset.
 */
const uat = vi.hoisted(() => ({ blocked: false }));

vi.mock("../src/config/uatSafeMode.js", () => ({
  isUatExternalSideEffectsBlocked: () => uat.blocked,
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

interface FakeResponse {
  statusCode: number;
  body: unknown;
  status: (code: number) => FakeResponse;
  json: (body: unknown) => FakeResponse;
}

function fakeResponse(): FakeResponse {
  const res: FakeResponse = {
    statusCode: 0,
    body: undefined,
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    json(body: unknown) {
      res.body = body;
      return res;
    },
  };
  return res;
}

describe("STAGING_SAFE_MODE provider guards", () => {
  const originalStaging = process.env.STAGING_SAFE_MODE;

  beforeEach(() => {
    uat.blocked = false;
    process.env.STAGING_SAFE_MODE = "true";
  });

  afterEach(() => {
    if (originalStaging === undefined) {
      delete process.env.STAGING_SAFE_MODE;
    } else {
      process.env.STAGING_SAFE_MODE = originalStaging;
    }
    vi.unstubAllGlobals();
  });

  it("returns 503 for OTP send without creating a session or calling a provider", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const { sendOtp } = await import("../src/controllers/customerAuthController.js");

    const res = fakeResponse();
    await sendOtp(
      { body: { email: "customer@example.com", purpose: "LOGIN" } } as never,
      res as never,
    );

    expect(res.statusCode).toBe(503);
    expect(res.body).toMatchObject({ code: "STAGING_SAFE_MODE_EMAIL_BLOCKED" });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("returns 503 for forgot-password without creating a session or calling a provider", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const { forgotPassword } = await import("../src/controllers/customerAuthController.js");

    const res = fakeResponse();
    await forgotPassword(
      { body: { email: "customer@example.com" } } as never,
      res as never,
    );

    expect(res.statusCode).toBe(503);
    expect(res.body).toMatchObject({ code: "STAGING_SAFE_MODE_EMAIL_BLOCKED" });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("blocks Razorpay create, retry and verify with 403 and a staging code", async () => {
    const payment = await import("../src/controllers/paymentController.js");
    const cases = [
      { handler: payment.createPaymentOrder, text: "payment operations" },
      { handler: payment.retryPayment, text: "payment operations" },
      { handler: payment.verifyPayment, text: "payment verification" },
    ];

    for (const testCase of cases) {
      const res = fakeResponse();
      await testCase.handler({ body: {} } as never, res as never);
      expect(res.statusCode).toBe(403);
      const body = res.body as { code?: string; message?: string };
      expect(body.code).toBe("STAGING_SAFE_MODE_EXTERNAL_BLOCKED");
      expect(body.message).toContain("STAGING_SAFE_MODE");
      expect(body.message).toContain(testCase.text);
    }
  });

  it("blocks the Razorpay webhook with 403 before any processing", async () => {
    const { handleWebhook } = await import("../src/controllers/paymentController.js");
    const res = fakeResponse();

    await handleWebhook({ body: Buffer.from("{}") } as never, res as never);

    expect(res.statusCode).toBe(403);
    expect(res.body).toMatchObject({
      code: "STAGING_SAFE_MODE_EXTERNAL_BLOCKED",
      message: "Live Razorpay webhook processing is blocked in STAGING_SAFE_MODE.",
    });
  });

  it("blocks WhatsApp verification and receive with 403 before any Meta work", async () => {
    const whatsapp = await import("../src/controllers/whatsappWebhookController.js");

    const verifyRes = fakeResponse();
    await whatsapp.verifyWebhook({ query: {} } as never, verifyRes as never);
    expect(verifyRes.statusCode).toBe(403);
    expect(verifyRes.body).toMatchObject({
      code: "STAGING_SAFE_MODE_EXTERNAL_BLOCKED",
    });

    const receiveRes = fakeResponse();
    await whatsapp.receiveWebhook({ body: {}, headers: {} } as never, receiveRes as never);
    expect(receiveRes.statusCode).toBe(403);
    expect(receiveRes.body).toMatchObject({
      code: "STAGING_SAFE_MODE_EXTERNAL_BLOCKED",
    });
  });

  it("blocks admin and customer upload signatures with 403", async () => {
    const upload = await import("../src/controllers/uploadController.js");

    const adminRes = fakeResponse();
    await upload.getUploadSignatureController({ admin: { id: "a1" } } as never, adminRes as never);
    expect(adminRes.statusCode).toBe(403);
    expect(adminRes.body).toMatchObject({ code: "STAGING_SAFE_MODE_EXTERNAL_BLOCKED" });

    const customerRes = fakeResponse();
    await upload.getCustomerUploadSignatureController(
      { customer: { id: "c1" } } as never,
      customerRes as never,
    );
    expect(customerRes.statusCode).toBe(403);
    expect(customerRes.body).toMatchObject({ code: "STAGING_SAFE_MODE_EXTERNAL_BLOCKED" });
  });

  it("blocks the Google sign-in route with 403 instead of a server error", async () => {
    const { googleAuth } = await import("../src/controllers/customerAuthController.js");
    const res = fakeResponse();

    await googleAuth({ body: {} } as never, res as never);

    expect(res.statusCode).toBe(403);
    expect(res.body).toMatchObject({
      code: "STAGING_SAFE_MODE_EXTERNAL_BLOCKED",
      message: "Google OAuth is blocked in STAGING_SAFE_MODE.",
    });
  });

  it("suppresses the admin login alert without calling Brevo", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const email = await import("../src/services/emailService.js");

    const input = {
      username: "admin",
      occurredAt: new Date("2026-01-01T00:00:00.000Z"),
      ipAddress: "203.0.113.10",
      userAgent: "vitest",
    };

    await expect(email.sendAdminLoginAlert(input)).resolves.toBe(false);
    await expect(email.sendAdminLoginAlertOnce("event-staging-1", input)).resolves.toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("suppresses Cloudinary deletion without a provider call", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const { deleteAsset } = await import("../src/services/cloudinary.js");

    const result = await deleteAsset("sv-bakery/products/test-id");

    expect(result.deleted).toBe(false);
    expect(result.result).toMatch(/suppressed/);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("does not block the payment route in normal mode (staging off)", async () => {
    delete process.env.STAGING_SAFE_MODE;
    const { createPaymentOrder } = await import("../src/controllers/paymentController.js");
    const res = fakeResponse();

    await createPaymentOrder({ body: {} } as never, res as never);

    expect(res.statusCode).not.toBe(403);
  });

  it("returns the staging suppression result for Cloudinary deletion", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const { deleteAsset } = await import("../src/services/cloudinary.js");

    const result = await deleteAsset("sv-bakery/products/test-id");

    expect(result).toEqual({ result: "suppressed_staging_safe_mode", deleted: false });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("keeps the UAT Cloudinary deletion result unchanged", async () => {
    delete process.env.STAGING_SAFE_MODE;
    uat.blocked = true;
    const { deleteAsset } = await import("../src/services/cloudinary.js");

    const result = await deleteAsset("sv-bakery/products/test-id");

    expect(result).toEqual({ result: "suppressed_uat_safe_mode", deleted: false });
  });

  it("keeps normal-mode Cloudinary deletion behaviour", async () => {
    delete process.env.STAGING_SAFE_MODE;
    uat.blocked = false;
    const { deleteAsset } = await import("../src/services/cloudinary.js");

    const result = await deleteAsset("");

    expect(result).toEqual({ result: "invalid_public_id", deleted: false });
    expect(result.result).not.toContain("suppressed");
  });

  /** Loads googleAuth with a client id present so configuration state is testable. */
  async function loadGoogleAuthWithClientId(options: {
    staging: boolean;
    uat: boolean;
  }): Promise<typeof import("../src/services/googleAuth.js")> {
    const originalId = process.env.GOOGLE_CLIENT_ID;
    process.env.GOOGLE_CLIENT_ID = "test-client-id.apps.googleusercontent.com";
    uat.blocked = options.uat;
    if (options.staging) {
      process.env.STAGING_SAFE_MODE = "true";
    } else {
      delete process.env.STAGING_SAFE_MODE;
    }
    vi.resetModules();
    const mod = await import("../src/services/googleAuth.js");
    if (originalId === undefined) {
      delete process.env.GOOGLE_CLIENT_ID;
    } else {
      process.env.GOOGLE_CLIENT_ID = originalId;
    }
    return mod;
  }

  it("reports Google sign-in unavailable in staging", async () => {
    const mod = await loadGoogleAuthWithClientId({ staging: true, uat: false });
    expect(mod.isGoogleConfigured()).toBe(false);
  });

  it("keeps Google sign-in unavailable in UAT", async () => {
    const mod = await loadGoogleAuthWithClientId({ staging: false, uat: true });
    expect(mod.isGoogleConfigured()).toBe(false);
  });

  it("keeps normal-mode Google configuration detection", async () => {
    const mod = await loadGoogleAuthWithClientId({ staging: false, uat: false });
    expect(mod.isGoogleConfigured()).toBe(true);
  });

  it("fails closed when STAGING_SAFE_MODE is invalid", async () => {
    const originalId = process.env.GOOGLE_CLIENT_ID;
    const originalStaging = process.env.STAGING_SAFE_MODE;
    process.env.GOOGLE_CLIENT_ID = "test-client-id.apps.googleusercontent.com";
    process.env.STAGING_SAFE_MODE = "yes";
    uat.blocked = false;
    vi.resetModules();
    try {
      const mod = await import("../src/services/googleAuth.js");
      expect(mod.isGoogleConfigured()).toBe(false);
    } finally {
      if (originalId === undefined) {
        delete process.env.GOOGLE_CLIENT_ID;
      } else {
        process.env.GOOGLE_CLIENT_ID = originalId;
      }
      if (originalStaging === undefined) {
        delete process.env.STAGING_SAFE_MODE;
      } else {
        process.env.STAGING_SAFE_MODE = originalStaging;
      }
      vi.resetModules();
    }
  });
});
