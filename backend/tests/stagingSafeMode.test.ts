import { afterEach, describe, expect, it, vi } from "vitest";
import {
  REQUIRED_STAGING_DB_NAME,
  assertStagingSafeModeConfig,
  assertStagingSafeModeMongoTarget,
  isStagingSafeModeEnabled,
  parseStagingSafeModeEnv,
  validateStagingMongoTarget,
} from "../src/config/stagingSafety.js";
import { isExternalEmailDeliveryBlocked } from "../src/config/emailDeliverySafety.js";
import { isUatExternalSideEffectsBlocked } from "../src/config/uatSafeMode.js";
import {
  assertRazorpayStagingSafety,
  getRazorpayClient,
  isRazorpayLiveKeyId,
  isRazorpayTestKeyId,
} from "../src/services/razorpay.js";

const ORIGINAL_ENV = { ...process.env };

function restoreEnv() {
  process.env = { ...ORIGINAL_ENV };
  delete process.env.STAGING_SAFE_MODE;
  delete process.env.UAT_SAFE_MODE;
  delete process.env.MONGODB_URI;
  delete process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED;
  delete process.env.RAZORPAY_KEY_ID;
  delete process.env.RAZORPAY_KEY_SECRET;
}

afterEach(() => {
  restoreEnv();
});

describe("STAGING_SAFE_MODE parsing", () => {
  it("defaults to false when absent", () => {
    delete process.env.STAGING_SAFE_MODE;
    expect(parseStagingSafeModeEnv(undefined)).toBe(false);
    expect(isStagingSafeModeEnabled()).toBe(false);
  });

  it("accepts true/false case-insensitively with trimming", () => {
    expect(parseStagingSafeModeEnv("true")).toBe(true);
    expect(parseStagingSafeModeEnv(" TRUE ")).toBe(true);
    expect(parseStagingSafeModeEnv("false")).toBe(false);
    expect(parseStagingSafeModeEnv(" False ")).toBe(false);
  });

  it("rejects invalid values", () => {
    expect(() => parseStagingSafeModeEnv("1")).toThrow(/Invalid STAGING_SAFE_MODE value/);
    expect(() => parseStagingSafeModeEnv("yes")).toThrow(/Invalid STAGING_SAFE_MODE value/);
    expect(() => parseStagingSafeModeEnv("")).toThrow(/Invalid STAGING_SAFE_MODE value/);
  });
});

describe("STAGING_SAFE_MODE MongoDB target validation", () => {
  it(`accepts dedicated Atlas staging DB ${REQUIRED_STAGING_DB_NAME}`, () => {
    const ok = validateStagingMongoTarget(
      "mongodb+srv://user:pass@cluster0.example.mongodb.net/bakery_staging?retryWrites=true&w=majority",
    );
    expect(ok.ok).toBe(true);
    expect(ok.details?.database).toBe(REQUIRED_STAGING_DB_NAME);
  });

  it("rejects production database name test and other unsafe targets", () => {
    expect(validateStagingMongoTarget("mongodb+srv://cluster.example/test").ok).toBe(false);
    expect(validateStagingMongoTarget("mongodb+srv://cluster.example/test").reason).toMatch(/not allowed/);
    expect(validateStagingMongoTarget("mongodb://127.0.0.1:27017/bakery_staging").ok).toBe(false);
    expect(validateStagingMongoTarget("mongodb://127.0.0.1:27017/bakery_staging").reason).toMatch(/27017/);
    expect(validateStagingMongoTarget("mongodb+srv://cluster.example/").ok).toBe(false);
    expect(validateStagingMongoTarget("mongodb+srv://cluster.example/production").ok).toBe(false);
    expect(validateStagingMongoTarget(undefined).ok).toBe(false);
    expect(validateStagingMongoTarget("postgres://localhost/bakery_staging").ok).toBe(false);
  });

  it("rejects wrong staging DB name and enforces exact intended DB", () => {
    const bad = validateStagingMongoTarget("mongodb+srv://cluster.example/bakery_staging_uat");
    expect(bad.ok).toBe(false);
    expect(bad.reason).toMatch(/exactly bakery_staging/);
  });

  it("asserts config only when staging mode enabled", () => {
    delete process.env.STAGING_SAFE_MODE;
    expect(() => assertStagingSafeModeConfig()).not.toThrow();

    process.env.STAGING_SAFE_MODE = "true";
    process.env.MONGODB_URI = "mongodb+srv://cluster.example/test";
    expect(() => assertStagingSafeModeMongoTarget(process.env.MONGODB_URI)).toThrow(/not allowed/);
    expect(() => assertStagingSafeModeConfig()).toThrow();

    process.env.MONGODB_URI = "mongodb+srv://cluster.example/bakery_staging";
    expect(() => assertStagingSafeModeConfig()).not.toThrow();
  });
});

describe("STAGING_SAFE_MODE side-effect guards", () => {
  it("forces external email delivery blocked in staging mode", () => {
    process.env.STAGING_SAFE_MODE = "true";
    delete process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED;
    expect(isExternalEmailDeliveryBlocked()).toBe(true);

    process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED = "false";
    expect(isExternalEmailDeliveryBlocked()).toBe(true);
  });

  it("marks external side effects blocked in staging mode", () => {
    process.env.STAGING_SAFE_MODE = "true";
    delete process.env.UAT_SAFE_MODE;
    expect(isUatExternalSideEffectsBlocked()).toBe(true);
  });

  it("does not change production behavior when staging mode is absent/false", () => {
    delete process.env.STAGING_SAFE_MODE;
    delete process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED;
    expect(isExternalEmailDeliveryBlocked()).toBe(false);
    expect(isUatExternalSideEffectsBlocked()).toBe(false);
  });
});

describe("STAGING_SAFE_MODE Razorpay safety", () => {
  it("detects test vs live key ids", () => {
    expect(isRazorpayTestKeyId("rzp_test_123")).toBe(true);
    expect(isRazorpayLiveKeyId("rzp_live_123")).toBe(true);
    expect(isRazorpayTestKeyId("rzp_live_123")).toBe(false);
  });

  it("blocks missing/live Razorpay credentials in staging mode", () => {
    process.env.STAGING_SAFE_MODE = "true";
    delete process.env.RAZORPAY_KEY_ID;
    delete process.env.RAZORPAY_KEY_SECRET;
    expect(() => assertRazorpayStagingSafety()).toThrow(/test credentials/i);

    process.env.RAZORPAY_KEY_ID = "rzp_live_abc";
    process.env.RAZORPAY_KEY_SECRET = "secret";
    expect(() => assertRazorpayStagingSafety()).toThrow(/Live Razorpay credentials/i);
    expect(() => getRazorpayClient()).toThrow(/Live Razorpay credentials/i);
  });

  it("allows Razorpay test credentials in staging mode", () => {
    process.env.STAGING_SAFE_MODE = "true";
    process.env.RAZORPAY_KEY_ID = "rzp_test_abc";
    process.env.RAZORPAY_KEY_SECRET = "secret";
    expect(() => assertRazorpayStagingSafety()).not.toThrow();
    // getRazorpayClient() constructs a real client object; no network call made here.
    const client = getRazorpayClient();
    expect(client).toBeTruthy();
  });
});

describe("STAGING_SAFE_MODE blocks external delivery", () => {
  it("blocks OTP/email external send in staging mode even if email block env is false", async () => {
    process.env.STAGING_SAFE_MODE = "true";
    process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED = "false";
    process.env.BREVO_API_KEY = "test-key";
    process.env.MONGODB_URI = "mongodb+srv://cluster.example/bakery_staging";
    const fetchSpy = vi.fn(async () => ({ ok: true, json: async () => ({}) }) as any);
    vi.stubGlobal("fetch", fetchSpy);
    const { sendOtpEmail } = await import("../src/services/emailService.js");
    const ok = await sendOtpEmail("user@example.com", "123456", "AUTH");
    expect(ok).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
