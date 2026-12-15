import { beforeAll, beforeEach, afterAll, describe, expect, it, vi } from "vitest";
import request from "supertest";
import bcrypt from "bcryptjs";
import { User } from "../src/models/User.js";
import { OtpSession } from "../src/models/OtpSession.js";
import { NotificationOutbox } from "../src/models/NotificationOutbox.js";
import { connectTestDB, clearTestDB, disconnectTestDB } from "./testDatabase.js";
import { createAuthTestApp } from "./authTestApp.js";
import { sendOtpEmail, isBrevoConfigured } from "../src/services/emailService.js";
import { enqueueNotification, claimJob, processJob } from "../src/services/notificationOutboxService.js";
import { createOtpSession, generateOtp } from "../src/services/otpService.js";
import {
  decryptOtpEmailPayload,
  encryptOtpEmailPayload,
} from "../src/services/otpEmailEnvelope.js";

vi.mock("../src/services/emailService.js", () => ({
  sendOtpEmail: vi.fn(),
  isBrevoConfigured: vi.fn(() => true),
  emitEmailSuppressionDiagnostic: vi.fn(),
}));

const app = createAuthTestApp();

function setCookieValues(value: string | string[] | undefined): string[] {
  return Array.isArray(value) ? value : value ? [value] : [];
}

function registrationCookie(value: string | string[] | undefined): string | undefined {
  return setCookieValues(value)
    .find((cookie) => cookie.startsWith("otp-registration-token="))
    ?.split(";")[0];
}

function resetCookie(value: string | string[] | undefined): string | undefined {
  return setCookieValues(value)
    .find((cookie) => cookie.startsWith("otp-reset-token="))
    ?.split(";")[0];
}

describe("AUTH-007 / AUTH-014 security regressions", () => {
  beforeAll(async () => {
    process.env.OTP_SECRET = "test-otp-secret-that-is-at-least-16-chars";
    process.env.JWT_SECRET = "test-jwt-secret-that-is-at-least-32-chars-long";
    await connectTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();
    (sendOtpEmail as ReturnType<typeof vi.fn>).mockResolvedValue({ ok: true } as any);
    (isBrevoConfigured as ReturnType<typeof vi.fn>).mockReturnValue(true);
  });

  afterAll(async () => {
    await disconnectTestDB();
  });

  it("authenticates encrypted OTP outbox payloads to the intended recipient", () => {
    const encrypted = encryptOtpEmailPayload("reset-bound@example.com", "123456");
    expect(encrypted).not.toContain("123456");
    expect(decryptOtpEmailPayload("reset-bound@example.com", encrypted)).toBe("123456");
    expect(() => decryptOtpEmailPayload("other@example.com", encrypted)).toThrow(
      "Unable to decrypt password-reset email payload.",
    );
  });

  it("decrypts pending jobs with their original key after active key rotation", () => {
    const previousKeys = process.env.OTP_EMAIL_ENCRYPTION_KEYS;
    const previousActive = process.env.OTP_EMAIL_ENCRYPTION_ACTIVE_KEY_ID;
    const key1 = Buffer.alloc(32, 11).toString("base64url");
    const key2 = Buffer.alloc(32, 22).toString("base64url");
    try {
      process.env.OTP_EMAIL_ENCRYPTION_KEYS = JSON.stringify({ key1 });
      process.env.OTP_EMAIL_ENCRYPTION_ACTIVE_KEY_ID = "key1";
      const beforeRotation = encryptOtpEmailPayload("rotation@example.com", "111222");
      expect(beforeRotation.startsWith("v2.key1.")).toBe(true);

      process.env.OTP_EMAIL_ENCRYPTION_KEYS = JSON.stringify({ key1, key2 });
      process.env.OTP_EMAIL_ENCRYPTION_ACTIVE_KEY_ID = "key2";
      expect(decryptOtpEmailPayload("rotation@example.com", beforeRotation)).toBe("111222");

      const afterRotation = encryptOtpEmailPayload("rotation@example.com", "333444");
      expect(afterRotation.startsWith("v2.key2.")).toBe(true);
      expect(decryptOtpEmailPayload("rotation@example.com", afterRotation)).toBe("333444");
    } finally {
      if (previousKeys === undefined) delete process.env.OTP_EMAIL_ENCRYPTION_KEYS;
      else process.env.OTP_EMAIL_ENCRYPTION_KEYS = previousKeys;
      if (previousActive === undefined) delete process.env.OTP_EMAIL_ENCRYPTION_ACTIVE_KEY_ID;
      else process.env.OTP_EMAIL_ENCRYPTION_ACTIVE_KEY_ID = previousActive;
    }
  });

  it("fails closed when a queued job references a key version that is no longer configured", () => {
    const previousKeys = process.env.OTP_EMAIL_ENCRYPTION_KEYS;
    const previousActive = process.env.OTP_EMAIL_ENCRYPTION_ACTIVE_KEY_ID;
    try {
      process.env.OTP_EMAIL_ENCRYPTION_KEYS = JSON.stringify({ old: Buffer.alloc(32, 33).toString("base64url") });
      process.env.OTP_EMAIL_ENCRYPTION_ACTIVE_KEY_ID = "old";
      const pending = encryptOtpEmailPayload("key-version@example.com", "555666");
      process.env.OTP_EMAIL_ENCRYPTION_KEYS = JSON.stringify({ current: Buffer.alloc(32, 44).toString("base64url") });
      process.env.OTP_EMAIL_ENCRYPTION_ACTIVE_KEY_ID = "current";
      expect(() => decryptOtpEmailPayload("key-version@example.com", pending)).toThrow(
        "Unable to decrypt password-reset email payload.",
      );
      expect(() => encryptOtpEmailPayload("key-version@example.com", "777888")).not.toThrow();
    } finally {
      if (previousKeys === undefined) delete process.env.OTP_EMAIL_ENCRYPTION_KEYS;
      else process.env.OTP_EMAIL_ENCRYPTION_KEYS = previousKeys;
      if (previousActive === undefined) delete process.env.OTP_EMAIL_ENCRYPTION_ACTIVE_KEY_ID;
      else process.env.OTP_EMAIL_ENCRYPTION_ACTIVE_KEY_ID = previousActive;
    }
  });

  it("retains compatibility with legacy pending jobs encrypted from OTP_SECRET", () => {
    const previousKeys = process.env.OTP_EMAIL_ENCRYPTION_KEYS;
    const previousActive = process.env.OTP_EMAIL_ENCRYPTION_ACTIVE_KEY_ID;
    try {
      delete process.env.OTP_EMAIL_ENCRYPTION_KEYS;
      delete process.env.OTP_EMAIL_ENCRYPTION_ACTIVE_KEY_ID;
      const legacy = encryptOtpEmailPayload("legacy@example.com", "123987");
      expect(legacy.startsWith("v1.")).toBe(true);
      process.env.OTP_EMAIL_ENCRYPTION_KEYS = JSON.stringify({ current: Buffer.alloc(32, 55).toString("base64url") });
      process.env.OTP_EMAIL_ENCRYPTION_ACTIVE_KEY_ID = "current";
      expect(decryptOtpEmailPayload("legacy@example.com", legacy)).toBe("123987");
    } finally {
      if (previousKeys === undefined) delete process.env.OTP_EMAIL_ENCRYPTION_KEYS;
      else process.env.OTP_EMAIL_ENCRYPTION_KEYS = previousKeys;
      if (previousActive === undefined) delete process.env.OTP_EMAIL_ENCRYPTION_ACTIVE_KEY_ID;
      else process.env.OTP_EMAIL_ENCRYPTION_ACTIVE_KEY_ID = previousActive;
    }
  });

  it("delivers persisted jobs created before and after key rotation with the retained keyring", async () => {
    const previousKeys = process.env.OTP_EMAIL_ENCRYPTION_KEYS;
    const previousActive = process.env.OTP_EMAIL_ENCRYPTION_ACTIVE_KEY_ID;
    const previousNodeEnv = process.env.NODE_ENV;
    const previousUatMode = process.env.UAT_SAFE_MODE;
    const previousEmailBlock = process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED;
    const oldKey = Buffer.alloc(32, 61).toString("base64url");
    const currentKey = Buffer.alloc(32, 62).toString("base64url");
    try {
      process.env.NODE_ENV = "production";
      process.env.UAT_SAFE_MODE = "false";
      process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED = "false";
      process.env.OTP_EMAIL_ENCRYPTION_KEYS = JSON.stringify({ old: oldKey });
      process.env.OTP_EMAIL_ENCRYPTION_ACTIVE_KEY_ID = "old";
      const oldPending = encryptOtpEmailPayload("old-pending@example.com", "112233");
      await User.create({
        name: "Old Key User",
        email: "old-pending@example.com",
        phone: "9000000016",
        passwordHash: await bcrypt.hash("OldPassword1", 12),
        active: true,
      });
      const oldEnqueue = await enqueueNotification({
        idempotencyKey: "auth007-key-rotation-old",
        channel: "EMAIL",
        recipient: "old-pending@example.com",
        params: [oldPending],
        eventType: "PASSWORD_RESET_OTP",
      });
      expect(oldEnqueue.enqueued).toBe(true);

      process.env.OTP_EMAIL_ENCRYPTION_KEYS = JSON.stringify({ old: oldKey, current: currentKey });
      process.env.OTP_EMAIL_ENCRYPTION_ACTIVE_KEY_ID = "current";
      const newPending = encryptOtpEmailPayload("new-pending@example.com", "445566");
      await User.create({
        name: "Current Key User",
        email: "new-pending@example.com",
        phone: "9000000017",
        passwordHash: await bcrypt.hash("OldPassword1", 12),
        active: true,
      });
      const newEnqueue = await enqueueNotification({
        idempotencyKey: "auth007-key-rotation-current",
        channel: "EMAIL",
        recipient: "new-pending@example.com",
        params: [newPending],
        eventType: "PASSWORD_RESET_OTP",
      });
      expect(newEnqueue.enqueued).toBe(true);
      expect(newPending.startsWith("v2.current.")).toBe(true);

      const first = await claimJob("key-rotation-worker");
      await processJob(first!);
      const second = await claimJob("key-rotation-worker");
      await processJob(second!);
      expect(sendOtpEmail).toHaveBeenCalledTimes(2);
      expect(sendOtpEmail).toHaveBeenCalledWith("old-pending@example.com", "112233", "PASSWORD_RESET");
      expect(sendOtpEmail).toHaveBeenCalledWith("new-pending@example.com", "445566", "PASSWORD_RESET");
      expect(await NotificationOutbox.countDocuments({ eventType: "PASSWORD_RESET_OTP", status: "SENT" })).toBe(2);
    } finally {
      if (previousKeys === undefined) delete process.env.OTP_EMAIL_ENCRYPTION_KEYS;
      else process.env.OTP_EMAIL_ENCRYPTION_KEYS = previousKeys;
      if (previousActive === undefined) delete process.env.OTP_EMAIL_ENCRYPTION_ACTIVE_KEY_ID;
      else process.env.OTP_EMAIL_ENCRYPTION_ACTIVE_KEY_ID = previousActive;
      if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previousNodeEnv;
      if (previousUatMode === undefined) delete process.env.UAT_SAFE_MODE;
      else process.env.UAT_SAFE_MODE = previousUatMode;
      if (previousEmailBlock === undefined) delete process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED;
      else process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED = previousEmailBlock;
    }
  });

  it("retries unavailable-key jobs without disclosure and clears payload at dead letter", async () => {
    const previousKeys = process.env.OTP_EMAIL_ENCRYPTION_KEYS;
    const previousActive = process.env.OTP_EMAIL_ENCRYPTION_ACTIVE_KEY_ID;
    const previousUatMode = process.env.UAT_SAFE_MODE;
    const previousEmailBlock = process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED;
    try {
      await User.create({
        name: "Unavailable Key User",
        email: "retired-key@example.com",
        phone: "9000000018",
        passwordHash: await bcrypt.hash("OldPassword1", 12),
        active: true,
      });
      process.env.UAT_SAFE_MODE = "false";
      process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED = "false";
      process.env.OTP_EMAIL_ENCRYPTION_KEYS = JSON.stringify({ retired: Buffer.alloc(32, 71).toString("base64url") });
      process.env.OTP_EMAIL_ENCRYPTION_ACTIVE_KEY_ID = "retired";
      const encrypted = encryptOtpEmailPayload("retired-key@example.com", "778899");
      await enqueueNotification({
        idempotencyKey: "auth007-key-rotation-missing-key",
        channel: "EMAIL",
        recipient: "retired-key@example.com",
        params: [encrypted],
        eventType: "PASSWORD_RESET_OTP",
        maxAttempts: 2,
      });
      process.env.OTP_EMAIL_ENCRYPTION_KEYS = JSON.stringify({ active: Buffer.alloc(32, 72).toString("base64url") });
      process.env.OTP_EMAIL_ENCRYPTION_ACTIVE_KEY_ID = "active";

      const first = await claimJob("missing-key-worker");
      await processJob(first!);
      const retrying = await NotificationOutbox.findOne({ idempotencyKey: "auth007-key-rotation-missing-key" }).lean();
      expect(retrying?.status).toBe("RETRYING");
      expect(retrying?.lastError).toBe("Password reset email delivery failed.");
      expect(retrying?.params).toHaveLength(1);
      await NotificationOutbox.updateOne({ _id: retrying!._id }, { $set: { nextRetryAt: new Date(0) } });

      const second = await claimJob("missing-key-worker");
      await processJob(second!);
      const deadLetter = await NotificationOutbox.findOne({ idempotencyKey: "auth007-key-rotation-missing-key" }).lean();
      expect(deadLetter?.status).toBe("DEAD_LETTER");
      expect(deadLetter?.lastError).toBe("Password reset email delivery failed.");
      expect(deadLetter?.params ?? []).toHaveLength(0);
      expect(sendOtpEmail).not.toHaveBeenCalled();
    } finally {
      if (previousKeys === undefined) delete process.env.OTP_EMAIL_ENCRYPTION_KEYS;
      else process.env.OTP_EMAIL_ENCRYPTION_KEYS = previousKeys;
      if (previousActive === undefined) delete process.env.OTP_EMAIL_ENCRYPTION_ACTIVE_KEY_ID;
      else process.env.OTP_EMAIL_ENCRYPTION_ACTIVE_KEY_ID = previousActive;
      if (previousUatMode === undefined) delete process.env.UAT_SAFE_MODE;
      else process.env.UAT_SAFE_MODE = previousUatMode;
      if (previousEmailBlock === undefined) delete process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED;
      else process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED = previousEmailBlock;
    }
  });

  describe("AUTH-007 forgot-password enumeration/cooldown parity", () => {
    it("returns same status/body and same cooldown behavior for existing and non-existing emails", async () => {
      await User.create({
        name: "Existing User",
        email: "exists@example.com",
        phone: "9000000001",
        passwordHash: await bcrypt.hash("OldPassword1", 12),
        active: true,
      });

      const existingFirst = await request(app)
        .post("/api/auth/forgot-password")
        .send({ email: "exists@example.com" });
      const missingFirst = await request(app)
        .post("/api/auth/forgot-password")
        .send({ email: "missing@example.com" });

      expect(existingFirst.status).toBe(200);
      expect(missingFirst.status).toBe(200);
      expect(existingFirst.body).toEqual(missingFirst.body);
      expect(existingFirst.body).toEqual({
        message: "If an account exists for this email, a verification code has been sent.",
      });

      const existingSecond = await request(app)
        .post("/api/auth/forgot-password")
        .send({ email: "exists@example.com" });
      const missingSecond = await request(app)
        .post("/api/auth/forgot-password")
        .send({ email: "missing@example.com" });

      expect(existingSecond.status).toBe(429);
      expect(missingSecond.status).toBe(429);
      expect(existingSecond.body.message).toBe(missingSecond.body.message);
      expect(existingSecond.body.retryAfter).toBeGreaterThan(0);
      expect(missingSecond.body.retryAfter).toBeGreaterThan(0);

      // No OTP session should be created for non-existent email.
      const missingSessions = await OtpSession.find({ identifier: "missing@example.com" }).lean();
      expect(missingSessions).toHaveLength(0);
    });

    it("queues registered-account email without waiting for provider latency or storing plaintext OTP", async () => {
      await User.create({
        name: "Queued Reset User",
        email: "queued-reset@example.com",
        phone: "9000000011",
        passwordHash: await bcrypt.hash("OldPassword1", 12),
        active: true,
      });

      const originalNodeEnv = process.env.NODE_ENV;
      const originalUatMode = process.env.UAT_SAFE_MODE;
      const originalEmailBlock = process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED;
      try {
        process.env.NODE_ENV = "production";
        process.env.UAT_SAFE_MODE = "false";
        process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED = "false";
        (sendOtpEmail as ReturnType<typeof vi.fn>).mockImplementation(
          () => new Promise((resolve) => setTimeout(() => resolve({ ok: true } as any), 150)),
        );

        const response = await request(app)
          .post("/api/auth/forgot-password")
          .send({ email: "queued-reset@example.com" });

        expect(response.status).toBe(200);
        expect(response.body).toEqual({
          message: "If an account exists for this email, a verification code has been sent.",
        });
        expect(sendOtpEmail).not.toHaveBeenCalled();

        const queued = await NotificationOutbox.findOne({ eventType: "PASSWORD_RESET_OTP" }).lean();
        expect(queued?.status).toBe("PENDING");
        expect(queued?.params).toHaveLength(1);
        expect(queued?.params[0]).not.toMatch(/\d{6}/);
        const actualOtp = decryptOtpEmailPayload(queued!.recipient, queued!.params[0]!);
        expect(actualOtp).toMatch(/^\d{6}$/);
        expect(await OtpSession.countDocuments({ identifier: "queued-reset@example.com" })).toBe(0);

        const job = await claimJob("auth-007-test-worker");
        expect(job).not.toBeNull();
        await processJob(job!);
        expect(sendOtpEmail).toHaveBeenCalledWith(
          "queued-reset@example.com",
          actualOtp,
          "PASSWORD_RESET",
        );
        expect(await OtpSession.countDocuments({ identifier: "queued-reset@example.com", purpose: "PASSWORD_RESET", consumed: false })).toBe(1);
        const delivered = await NotificationOutbox.findById(queued!._id).lean();
        expect(delivered?.status).toBe("SENT");
        expect(delivered?.params ?? []).toHaveLength(0);
      } finally {
        if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = originalNodeEnv;
        if (originalUatMode === undefined) delete process.env.UAT_SAFE_MODE;
        else process.env.UAT_SAFE_MODE = originalUatMode;
        if (originalEmailBlock === undefined) delete process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED;
        else process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED = originalEmailBlock;
      }
    });

    it("uses the same production request path for registered and unknown accounts and suppresses unknown delivery", async () => {
      await User.create({
        name: "Path Parity User",
        email: "path-parity@example.com",
        phone: "9000000014",
        passwordHash: await bcrypt.hash("OldPassword1", 12),
        active: true,
      });
      const originalNodeEnv = process.env.NODE_ENV;
      const originalUatMode = process.env.UAT_SAFE_MODE;
      const originalEmailBlock = process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED;
      const accountLookupSpy = vi.spyOn(User, "findOne");
      try {
        process.env.NODE_ENV = "production";
        process.env.UAT_SAFE_MODE = "false";
        process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED = "false";
        const existingResponse = await request(app).post("/api/auth/forgot-password").send({ email: "path-parity@example.com" });
        const unknownResponse = await request(app).post("/api/auth/forgot-password").send({ email: "not-registered@example.com" });
        expect(existingResponse.status).toBe(200);
        expect(unknownResponse.status).toBe(200);
        expect(existingResponse.body).toEqual(unknownResponse.body);
        expect(accountLookupSpy).not.toHaveBeenCalled();
        expect(await OtpSession.countDocuments({ purpose: "PASSWORD_RESET" })).toBe(0);
        expect(await NotificationOutbox.countDocuments({ eventType: "PASSWORD_RESET_OTP", status: "PENDING" })).toBe(2);
        expect(sendOtpEmail).not.toHaveBeenCalled();

        const first = await claimJob("parity-worker");
        await processJob(first!);
        const second = await claimJob("parity-worker");
        await processJob(second!);
        expect(await NotificationOutbox.countDocuments({ eventType: "PASSWORD_RESET_OTP", status: "SENT" })).toBe(2);
        expect(sendOtpEmail).toHaveBeenCalledOnce();
        expect(await OtpSession.countDocuments({ identifier: "not-registered@example.com", purpose: "PASSWORD_RESET" })).toBe(0);
      } finally {
        accountLookupSpy.mockRestore();
        if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = originalNodeEnv;
        if (originalUatMode === undefined) delete process.env.UAT_SAFE_MODE;
        else process.env.UAT_SAFE_MODE = originalUatMode;
        if (originalEmailBlock === undefined) delete process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED;
        else process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED = originalEmailBlock;
      }
    });

    it("measures paired production request latency without claiming constant-time behavior", async () => {
      const samples = 20;
      const existingTimes: number[] = [];
      const unknownTimes: number[] = [];
      const passwordHash = await bcrypt.hash("OldPassword1", 12);
      for (let i = 0; i < samples; i += 1) {
        await User.create({
          name: `Timing User ${i}`,
          email: `timing-existing-${i}@example.com`,
          phone: `9000001${String(i).padStart(3, "0")}`,
          passwordHash,
          active: true,
        });
      }

      const originalNodeEnv = process.env.NODE_ENV;
      const originalUatMode = process.env.UAT_SAFE_MODE;
      const originalEmailBlock = process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED;
      try {
        process.env.NODE_ENV = "production";
        process.env.UAT_SAFE_MODE = "false";
        process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED = "false";
        const measure = async (email: string): Promise<number> => {
          const start = performance.now();
          const response = await request(app).post("/api/auth/forgot-password").send({ email });
          const elapsed = performance.now() - start;
          expect(response.status).toBe(200);
          return elapsed;
        };

        for (let i = 0; i < samples; i += 1) {
          const existing = `timing-existing-${i}@example.com`;
          const unknown = `timing-unknown-${i}@example.com`;
          if (i % 2 === 0) {
            existingTimes.push(await measure(existing));
            unknownTimes.push(await measure(unknown));
          } else {
            unknownTimes.push(await measure(unknown));
            existingTimes.push(await measure(existing));
          }
        }

        const percentile = (values: number[], fraction: number): number => {
          const sorted = [...values].sort((a, b) => a - b);
          return Number(sorted[Math.ceil(sorted.length * fraction) - 1]!.toFixed(2));
        };
        console.info("AUTH-007 in-memory request latency ms", {
          samplesPerGroup: samples,
          registeredP50: percentile(existingTimes, 0.5),
          unknownP50: percentile(unknownTimes, 0.5),
          registeredP95: percentile(existingTimes, 0.95),
          unknownP95: percentile(unknownTimes, 0.95),
        });
      } finally {
        if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = originalNodeEnv;
        if (originalUatMode === undefined) delete process.env.UAT_SAFE_MODE;
        else process.env.UAT_SAFE_MODE = originalUatMode;
        if (originalEmailBlock === undefined) delete process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED;
        else process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED = originalEmailBlock;
      }
    });

    it("does not persist provider exception text for reset-email retries or dead letters", async () => {
      await User.create({
        name: "Failure Redaction User",
        email: "worker-error@example.com",
        phone: "9000000015",
        passwordHash: await bcrypt.hash("OldPassword1", 12),
        active: true,
      });
      const originalNodeEnv = process.env.NODE_ENV;
      const originalUatMode = process.env.UAT_SAFE_MODE;
      const originalEmailBlock = process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED;
      try {
        process.env.NODE_ENV = "production";
        process.env.UAT_SAFE_MODE = "false";
        process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED = "false";
        (sendOtpEmail as ReturnType<typeof vi.fn>).mockRejectedValue(
          new Error("provider exception worker-error@example.com OTP 654321"),
        );
        await request(app).post("/api/auth/forgot-password").send({ email: "worker-error@example.com" });
        const created = await NotificationOutbox.findOne({ recipient: "worker-error@example.com" });
        await NotificationOutbox.updateOne({ _id: created!._id }, { $set: { maxAttempts: 1 } });
        const job = await claimJob("redaction-worker");
        await processJob(job!);
        const stored = await NotificationOutbox.findById(created!._id).lean();
        expect(stored?.status).toBe("DEAD_LETTER");
        expect(stored?.params ?? []).toHaveLength(0);
        expect(stored?.lastError).toBe("Password reset email delivery failed.");
        expect(stored?.lastError).not.toContain("worker-error@example.com");
        expect(stored?.lastError).not.toContain("654321");
      } finally {
        if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = originalNodeEnv;
        if (originalUatMode === undefined) delete process.env.UAT_SAFE_MODE;
        else process.env.UAT_SAFE_MODE = originalUatMode;
        if (originalEmailBlock === undefined) delete process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED;
        else process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED = originalEmailBlock;
      }
    });

    it("keeps email failures behind the same generic response and leaves delivery retryable", async () => {
      await User.create({
        name: "Failed Delivery User",
        email: "failed-reset@example.com",
        phone: "9000000012",
        passwordHash: await bcrypt.hash("OldPassword1", 12),
        active: true,
      });

      const originalNodeEnv = process.env.NODE_ENV;
      const originalUatMode = process.env.UAT_SAFE_MODE;
      const originalEmailBlock = process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED;
      try {
        process.env.NODE_ENV = "production";
        process.env.UAT_SAFE_MODE = "false";
        process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED = "false";
        (sendOtpEmail as ReturnType<typeof vi.fn>).mockResolvedValue({ ok: false, reason: "provider_rejected" } as any);

        const response = await request(app)
          .post("/api/auth/forgot-password")
          .send({ email: "failed-reset@example.com" });
        expect(response.status).toBe(200);
        expect(response.body).toEqual({
          message: "If an account exists for this email, a verification code has been sent.",
        });
        expect(sendOtpEmail).not.toHaveBeenCalled();

        const job = await claimJob("auth-007-failure-worker");
        expect(job).not.toBeNull();
        await processJob(job!);

        const persisted = await NotificationOutbox.findById(job!._id).lean();
        expect(persisted?.status).toBe("RETRYING");
        expect(persisted?.params).toHaveLength(1);
        expect(persisted?.lastError).toBe("Delivery failed: EMAIL API did not accept message");
        expect(persisted?.lastError).not.toContain("failed-reset@example.com");
        expect(persisted?.lastError).not.toMatch(/\d{6}/);
      } finally {
        if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = originalNodeEnv;
        if (originalUatMode === undefined) delete process.env.UAT_SAFE_MODE;
        else process.env.UAT_SAFE_MODE = originalUatMode;
        if (originalEmailBlock === undefined) delete process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED;
        else process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED = originalEmailBlock;
      }
    });

    it("applies identical endpoint rate-limit behavior to existing and unknown identifiers", async () => {
      await User.create({
        name: "Rate Limited User",
        email: "rate-existing@example.com",
        phone: "9000000013",
        passwordHash: await bcrypt.hash("OldPassword1", 12),
        active: true,
      });

      const originalNodeEnv = process.env.NODE_ENV;
      try {
        process.env.NODE_ENV = "test";
        const sendSix = async (email: string) => {
          const responses = [];
          for (let i = 0; i < 6; i += 1) {
            responses.push(
              await request(app).post("/api/auth/forgot-password").send({ email }),
            );
          }
          return responses;
        };

        const existing = await sendSix("rate-existing@example.com");
        const unknown = await sendSix("rate-unknown@example.com");
        expect(existing.map((response) => response.status)).toEqual(
          unknown.map((response) => response.status),
        );
        expect(existing.map((response) => response.body)).toEqual(
          unknown.map((response) => response.body),
        );
        expect(existing[0]?.body).toEqual({
          message: "If an account exists for this email, a verification code has been sent.",
        });
        expect(existing[5]?.status).toBe(429);
      } finally {
        if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = originalNodeEnv;
      }
    });
  });

  describe("AUTH-014 generic OTP verify must not consume PASSWORD_RESET OTP", () => {
    it("rejects password-reset OTP sends through the generic OTP endpoint", async () => {
      const response = await request(app)
        .post("/api/auth/otp/send")
        .send({ email: "generic-reset@example.com", purpose: "PASSWORD_RESET" });
      expect(response.status).toBe(400);
      expect(await OtpSession.countDocuments({ identifier: "generic-reset@example.com" })).toBe(0);
      expect(sendOtpEmail).not.toHaveBeenCalled();
    });

    it("rejects PASSWORD_RESET on generic /api/auth/otp/verify and preserves dedicated reset verification flow", async () => {
      await User.create({
        name: "Reset User",
        email: "reset-flow@example.com",
        phone: "9000000002",
        passwordHash: await bcrypt.hash("OldPassword1", 12),
        active: true,
      });

      const forgot = await request(app)
        .post("/api/auth/forgot-password")
        .send({ email: "reset-flow@example.com" });
      expect(forgot.status).toBe(200);

      const session = await OtpSession.findOne({
        identifier: "reset-flow@example.com",
        purpose: "PASSWORD_RESET",
        consumed: false,
      }).lean();
      expect(session).toBeTruthy();

      // Wrong endpoint for PASSWORD_RESET must be rejected and must not consume OTP / issue registration proof.
      const wrongEndpoint = await request(app)
        .post("/api/auth/otp/verify")
        .send({ email: "reset-flow@example.com", otp: "000000", purpose: "PASSWORD_RESET" });

      expect(wrongEndpoint.status).toBe(400);
      expect(wrongEndpoint.body.code).toBe("RESET_VERIFICATION_REQUIRED");
      expect(registrationCookie(wrongEndpoint.headers["set-cookie"])).toBeUndefined();

      const sessionAfterWrongEndpoint = await OtpSession.findById(session!._id).lean();
      expect(sessionAfterWrongEndpoint?.consumed).toBe(false);
      expect(sessionAfterWrongEndpoint?.attempts).toBe(0);

      // Dedicated endpoint still works. Use a different email to avoid cooldown state from forgot-password.
      await User.create({
        name: "Reset User 2",
        email: "reset-flow-2@example.com",
        phone: "9000000003",
        passwordHash: await bcrypt.hash("OldPassword1", 12),
        active: true,
      });

      const resetOtp = generateOtp();
      await createOtpSession("reset-flow-2@example.com", "PASSWORD_RESET", resetOtp);

      const generic = await request(app)
        .post("/api/auth/otp/verify")
        .send({ email: "reset-flow-2@example.com", otp: resetOtp, purpose: "PASSWORD_RESET" });
      expect(generic.status).toBe(400);
      expect(generic.body.code).toBe("RESET_VERIFICATION_REQUIRED");
      expect(registrationCookie(generic.headers["set-cookie"])).toBeUndefined();

      const dedicated = await request(app)
        .post("/api/auth/verify-reset-otp")
        .send({ email: "reset-flow-2@example.com", otp: resetOtp });
      expect(dedicated.status).toBe(200);
      const reset = resetCookie(dedicated.headers["set-cookie"]);
      expect(reset).toMatch(/^otp-reset-token=/);

      const resetRes = await request(app)
        .post("/api/auth/reset-password")
        .set("Cookie", reset!)
        .send({ newPassword: "NewPassword1", confirmPassword: "NewPassword1" });
      expect(resetRes.status).toBe(200);

      // OTP remains single-use after successful reset verification.
      const replay = await request(app)
        .post("/api/auth/verify-reset-otp")
        .send({ email: "reset-flow-2@example.com", otp: resetOtp });
      expect(replay.status).toBe(401);
    });
  });
});

