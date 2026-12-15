import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import crypto from "node:crypto";

/**
 * In STAGING_SAFE_MODE the Razorpay and WhatsApp webhooks must answer 403
 * before they read the request, check a signature or touch the database.
 *
 * The fake request objects throw on every property access. If a handler reads
 * anything before its guard, the test fails instead of silently passing.
 */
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

vi.mock("../src/lib/logger.js", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

function explodingRequest(): unknown {
  return new Proxy(
    {},
    {
      get() {
        throw new Error("Request was read before the staging guard");
      },
      has() {
        throw new Error("Request was inspected before the staging guard");
      },
      ownKeys() {
        throw new Error("Request keys were read before the staging guard");
      },
    },
  );
}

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

describe("webhook fail-closed behaviour in STAGING_SAFE_MODE", () => {
  beforeEach(() => {
    process.env.STAGING_SAFE_MODE = "true";
  });

  afterEach(() => {
    delete process.env.STAGING_SAFE_MODE;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("blocks the Razorpay webhook with 403 before request, signature or database work", async () => {
    const signatureSpy = vi.spyOn(crypto, "timingSafeEqual");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const { handleWebhook } = await import("../src/controllers/paymentController.js");

    const res = fakeResponse();
    await expect(handleWebhook(explodingRequest() as never, res as never)).resolves.toBeUndefined();

    expect(res.statusCode).toBe(403);
    expect(res.body).toMatchObject({
      code: "STAGING_SAFE_MODE_EXTERNAL_BLOCKED",
      message: "Live Razorpay webhook processing is blocked in STAGING_SAFE_MODE.",
    });
    expect(signatureSpy).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("blocks the WhatsApp verify webhook with 403 before request or HMAC work", async () => {
    const hmacSpy = vi.spyOn(crypto, "createHmac");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const { verifyWebhook } = await import("../src/controllers/whatsappWebhookController.js");

    const res = fakeResponse();
    await expect(verifyWebhook(explodingRequest() as never, res as never)).resolves.toBeUndefined();

    expect(res.statusCode).toBe(403);
    expect(res.body).toMatchObject({ code: "STAGING_SAFE_MODE_EXTERNAL_BLOCKED" });
    expect(hmacSpy).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("blocks the WhatsApp receive webhook with 403 before request or HMAC work", async () => {
    const hmacSpy = vi.spyOn(crypto, "createHmac");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const { receiveWebhook } = await import("../src/controllers/whatsappWebhookController.js");

    const res = fakeResponse();
    await expect(receiveWebhook(explodingRequest() as never, res as never)).resolves.toBeUndefined();

    expect(res.statusCode).toBe(403);
    expect(res.body).toMatchObject({
      code: "STAGING_SAFE_MODE_EXTERNAL_BLOCKED",
      message: "Live WhatsApp webhook processing is blocked in STAGING_SAFE_MODE.",
    });
    expect(hmacSpy).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
