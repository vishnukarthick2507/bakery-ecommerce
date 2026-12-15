import { describe, expect, it, beforeAll, beforeEach, afterAll, vi } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import {
  connectTestDB,
  clearTestDB,
  disconnectTestDB,
} from "./testDatabase.js";
import { createAuthTestApp } from "./authTestApp.js";
import { Admin } from "../src/models/Admin.js";
import { sendOtpEmail, isBrevoConfigured } from "../src/services/emailService.js";
import { NotificationOutbox } from "../src/models/NotificationOutbox.js";
import { claimJob, processJob } from "../src/services/notificationOutboxService.js";
import * as otpEmailEnvelope from "../src/services/otpEmailEnvelope.js";
import { OtpSendCooldown } from "../src/models/OtpSendCooldown.js";

async function drainRegistrationOutbox(worker = "test-registration-worker") {
  let processed = 0;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const job = await claimJob(worker);
    if (!job) break;
    await processJob(job);
    processed += 1;
  }
  return processed;
}

const googleAuthMocks = vi.hoisted(() => ({
  verifyGoogleIdToken: vi.fn(),
  isGoogleConfigured: vi.fn(() => true),
}));

vi.mock("../src/services/emailService.js", () => ({
  sendOtpEmail: vi.fn(),
  isBrevoConfigured: vi.fn(() => true),
  emitEmailSuppressionDiagnostic: vi.fn(),
}));

vi.mock("../src/services/googleAuth.js", () => googleAuthMocks);

function setCookieValues(value: string | string[] | undefined): string[] {
  return Array.isArray(value) ? value : value ? [value] : [];
}

function customerCookie(value: string | string[] | undefined): string | undefined {
  return setCookieValues(value)
    .find((cookie) => cookie.startsWith("customer-token="))
    ?.split(";")[0];
}

describe("Customer password-based authentication", () => {
  let app: ReturnType<typeof createAuthTestApp>;

  beforeAll(async () => {
    process.env.JWT_SECRET =
      "test-jwt-secret-that-is-at-least-32-chars-long";
    process.env.OTP_SECRET = "test-otp-secret-that-is-at-least-16-chars";
    await connectTestDB();
    app = createAuthTestApp();
  });

  beforeEach(async () => {
    await clearTestDB();
    (sendOtpEmail as ReturnType<typeof vi.fn>).mockResolvedValue({ ok: true } as any);
    (isBrevoConfigured as ReturnType<typeof vi.fn>).mockReturnValue(true);
    googleAuthMocks.isGoogleConfigured.mockReturnValue(true);
    googleAuthMocks.verifyGoogleIdToken.mockResolvedValue({
      googleId: "google-customer-1",
      email: "google@example.com",
      emailVerified: true,
      name: "Google Customer",
    });
  });

  afterAll(async () => {
    await disconnectTestDB();
  });

  const registerPayload = {
    name: "Priya Customer",
    email: "priya@example.com",
    phone: "9840916058",
    password: "Secure1password",
  };

  describe("POST /api/auth/register", () => {
    it("registers a new customer with email/password (queues async delivery)", async () => {
      const res = await request(app)
        .post("/api/auth/register")
        .send(registerPayload);

      expect(res.status).toBe(200);
      expect(res.body.message).toContain("verification code");
      expect(Object.keys(res.body).sort()).toEqual(["message"]);
      expect(sendOtpEmail).not.toHaveBeenCalled(); // request path does not send synchronously

      const queued = await NotificationOutbox.findOne({ eventType: "REGISTRATION_OTP", recipient: registerPayload.email.toLowerCase() }).lean();
      expect(queued?.status).toBe("PENDING");
      expect(queued?.params).toHaveLength(1);
      expect(queued?.params[0]).not.toContain(registerPayload.password);

      await drainRegistrationOutbox();
      const pending = await (await import("../src/models/PendingRegistration.js")).PendingRegistration.findOne({ email: registerPayload.email }).lean();
      expect(pending).toBeTruthy();
      expect(pending?.name).toBe(registerPayload.name);
      expect(sendOtpEmail).toHaveBeenCalledTimes(1);
    });

    it("applies uniform cooldown for rapid duplicate registration requests (no account-existence signal)", async () => {
      const first = await request(app).post("/api/auth/register").send(registerPayload);
      const second = await request(app).post("/api/auth/register").send(registerPayload);

      expect(first.status).toBe(200);
      expect(second.status).toBe(429);
      expect(second.body.message).toContain("wait");
      expect(Object.keys(second.body).sort()).toEqual(["message", "retryAfter"]);
    });

    it("returns generic response for phone-conflict registrations and worker does not create pending", async () => {
      await request(app).post("/api/auth/register").send(registerPayload);
      await drainRegistrationOutbox();

      // Different email, same phone - request path is generic; cooldown key differs.
      const res = await request(app)
        .post("/api/auth/register")
        .send({
          ...registerPayload,
          email: "someone-else@example.com",
        });

      expect(res.status).toBe(200);
      expect(res.body.message).toContain("does not already exist");
      expect(Object.keys(res.body).sort()).toEqual(["message"]);

      await drainRegistrationOutbox();
      const { PendingRegistration } = await import("../src/models/PendingRegistration.js");
      expect(await PendingRegistration.countDocuments({ email: "someone-else@example.com" })).toBe(0);
      expect(await PendingRegistration.countDocuments({ phone: registerPayload.phone })).toBe(1);
    });

    it("returns indistinguishable generic responses for existing-email and unknown-email first requests", async () => {
      const { User } = await import("../src/models/User.js");
      await User.create({
        name: "Existing",
        email: "existing-generic@example.com",
        phone: "9000000091",
        passwordHash: await bcrypt.hash("Secure1password", 12),
        active: true,
      });

      const existing = await request(app).post("/api/auth/register").send({
        ...registerPayload,
        email: "existing-generic@example.com",
        phone: "9000000092",
      });
      const unknown = await request(app).post("/api/auth/register").send({
        ...registerPayload,
        email: "unknown-generic@example.com",
        phone: "9000000093",
      });

      expect(existing.status).toBe(200);
      expect(unknown.status).toBe(200);
      expect(existing.body).toEqual(unknown.body);
    });

    it("keeps registration request responses generic when delivery fails; preserves same-workflow pending/session for safe retry (F4)", async () => {
      const { User } = await import("../src/models/User.js");
      const { PendingRegistration } = await import("../src/models/PendingRegistration.js");
      const { OtpSession } = await import("../src/models/OtpSession.js");
      const isolatedApp = createAuthTestApp();
      isolatedApp.set("trust proxy", true);
      await User.create({
        name: "Existing Registration Account",
        email: "registration-existing@example.com",
        phone: "9000000031",
        passwordHash: await bcrypt.hash("Secure1password", 12),
        active: true,
      });

      const genericResponse = {
        message:
          "If an account does not already exist for this email, a verification code has been sent. Please check your email.",
      };

      (isBrevoConfigured as ReturnType<typeof vi.fn>).mockReturnValue(true);
      (sendOtpEmail as ReturnType<typeof vi.fn>).mockResolvedValue({ ok: false, reason: "provider_rejected" } as any);

      const existing = await request(isolatedApp).post("/api/auth/register").set("X-Forwarded-For", "192.0.2.40").send({
        ...registerPayload,
        email: "registration-existing@example.com",
        phone: "9000000031",
      });
      const unknown = await request(isolatedApp).post("/api/auth/register").set("X-Forwarded-For", "192.0.2.41").send({
        ...registerPayload,
        email: "registration-failure@example.com",
        phone: "9000000033",
      });

      expect(existing.status).toBe(200);
      expect(unknown.status).toBe(200);
      expect(existing.body).toEqual(genericResponse);
      expect(unknown.body).toEqual(genericResponse);

      // Process outbox: existing-user job becomes NOOP; unknown delivery fails (provider did not accept) and is retried.
      await drainRegistrationOutbox("test-registration-failure-worker");

      // F4: same-workflow pending + OTP session preserved for retry with same OTP (no new OTP, no delete).
      expect(await PendingRegistration.countDocuments({ email: "registration-failure@example.com" })).toBe(1);
      expect(await OtpSession.countDocuments({ identifier: "registration-failure@example.com", purpose: "REGISTER", consumed: false })).toBe(1);
      const failedJob = await NotificationOutbox.findOne({ eventType: "REGISTRATION_OTP", recipient: "registration-failure@example.com" }).lean();
      expect(failedJob?.status).toBe("RETRYING");
      expect((failedJob?.params ?? []).length).toBe(1);
      // Existing account still exists; no pending created for it.
      expect(await PendingRegistration.countDocuments({ email: "registration-existing@example.com" })).toBe(0);
      // sendOtpEmail called only for the eligible unknown registration (worker path), not for existing account.
      expect(sendOtpEmail).toHaveBeenCalledTimes(1);
    });

    it("does not expose account existence through the UAT suppression marker", async () => {
      const { User } = await import("../src/models/User.js");
      const isolatedApp = createAuthTestApp();
      isolatedApp.set("trust proxy", true);
      await User.create({
        name: "Existing UAT Registration Account",
        email: "uat-registration-existing@example.com",
        phone: "9000000034",
        passwordHash: await bcrypt.hash("Secure1password", 12),
        active: true,
      });
      const previousUatMode = process.env.UAT_SAFE_MODE;
      try {
        process.env.UAT_SAFE_MODE = "true";
        const existing = await request(isolatedApp).post("/api/auth/register").set("X-Forwarded-For", "192.0.2.50").send({
          ...registerPayload,
          email: "uat-registration-existing@example.com",
          phone: "9000000034",
        });
        const unknown = await request(isolatedApp).post("/api/auth/register").set("X-Forwarded-For", "192.0.2.51").send({
          ...registerPayload,
          email: "uat-registration-unknown@example.com",
          phone: "9000000035",
        });
        expect(existing.status).toBe(200);
        expect(unknown.status).toBe(200);
        expect(existing.body).toEqual(unknown.body);
        expect(unknown.body.uatSuppressed).toBeUndefined();
        expect(sendOtpEmail).not.toHaveBeenCalled();
      } finally {
        if (previousUatMode === undefined) delete process.env.UAT_SAFE_MODE;
        else process.env.UAT_SAFE_MODE = previousUatMode;
      }
    });

    it("returns the same generic public response for an existing pending email registration and worker preserves pending (no resend/takeover)", async () => {
      const { PendingRegistration } = await import("../src/models/PendingRegistration.js");
      await PendingRegistration.create({
        email: registerPayload.email,
        name: "Pending Name",
        phone: "9000000001",
        passwordHash: await bcrypt.hash("Pending1password", 12),
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      });

      const res = await request(app)
        .post("/api/auth/register")
        .send({
          ...registerPayload,
          name: "Different Name",
          phone: "9000000002",
          password: "Different1password",
        });

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        message:
          "If an account does not already exist for this email, a verification code has been sent. Please check your email.",
      });

      await drainRegistrationOutbox("test-registration-pending-worker");

      const pending = await PendingRegistration.findOne({ email: registerPayload.email }).lean();
      expect(pending).toBeTruthy();
      expect(pending?.name).toBe("Pending Name");
      expect(pending?.phone).toBe("9000000001");
      await expect(bcrypt.compare("Pending1password", pending!.passwordHash)).resolves.toBe(true);
      await expect(
        PendingRegistration.countDocuments({ email: registerPayload.email }),
      ).resolves.toBe(1);
      expect(sendOtpEmail).not.toHaveBeenCalled();
    });

    it("does not create duplicate accounts for duplicate email or phone (worker-enforced)", async () => {
      const isolatedApp = createAuthTestApp();
      isolatedApp.set("trust proxy", true);
      await request(isolatedApp).post("/api/auth/register").set("X-Forwarded-For", "192.0.2.60").send(registerPayload);
      await drainRegistrationOutbox("test-registration-dup-1");

      // same email again -> cooldown 429 (uniform), no duplicate pending/job effect
      const dupEmail = await request(isolatedApp).post("/api/auth/register").set("X-Forwarded-For", "192.0.2.61").send(registerPayload);
      expect(dupEmail.status).toBe(429);

      // different email same phone -> generic 200, worker NOOP due to phone conflict
      const dupPhone = await request(isolatedApp)
        .post("/api/auth/register")
        .set("X-Forwarded-For", "192.0.2.62")
        .send({ ...registerPayload, email: "someone-else@example.com" });
      expect(dupPhone.status).toBe(200);
      await drainRegistrationOutbox("test-registration-dup-2");

      const { PendingRegistration } = await import("../src/models/PendingRegistration.js");
      expect(await PendingRegistration.countDocuments({ email: registerPayload.email })).toBe(1);
      expect(await PendingRegistration.countDocuments({ email: "someone-else@example.com" })).toBe(0);
    });

    it("worker creates OTP session without external send when EMAIL_EXTERNAL_DELIVERY_BLOCKED=true (UAT-safe) and clears payload", async () => {
      const prevBlocked = process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED;
      const prevNodeEnv = process.env.NODE_ENV;
      process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED = "true";
      process.env.NODE_ENV = "production";
      const isolatedApp = createAuthTestApp();
      isolatedApp.set("trust proxy", true);
      try {
        const res = await request(isolatedApp).post("/api/auth/register").set("X-Forwarded-For", "192.0.2.70").send({
          ...registerPayload,
          email: "uat-worker@example.com",
          phone: "9000000077",
        });
        expect(res.status).toBe(200);
        expect(sendOtpEmail).not.toHaveBeenCalled();

        await drainRegistrationOutbox("test-registration-uat-worker");

        const { PendingRegistration } = await import("../src/models/PendingRegistration.js");
        const { OtpSession } = await import("../src/models/OtpSession.js");
        const job = await NotificationOutbox.findOne({ eventType: "REGISTRATION_OTP", recipient: "uat-worker@example.com" }).lean();
        expect(job?.status).toBe("SENT");
        expect(job?.lastError ?? "").toBe("");
        expect(await PendingRegistration.countDocuments({ email: "uat-worker@example.com" })).toBe(1);
        expect(await OtpSession.countDocuments({ identifier: "uat-worker@example.com", purpose: "REGISTER", consumed: false })).toBe(1);
        expect(job?.params ?? []).toHaveLength(0);
      } finally {
        if (prevBlocked === undefined) delete process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED;
        else process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED = prevBlocked;
        if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = prevNodeEnv;
      }
    });

    it("worker NOOPs for existing user and clears encrypted payload (no resend/account creation)", async () => {
      const { User } = await import("../src/models/User.js");
      const { PendingRegistration } = await import("../src/models/PendingRegistration.js");
      const isolatedApp = createAuthTestApp();
      isolatedApp.set("trust proxy", true);
      await User.create({
        name: "Existing",
        email: "existing-noop@example.com",
        phone: "9000000088",
        passwordHash: await bcrypt.hash("Secure1password", 12),
        active: true,
      });

      const res = await request(isolatedApp).post("/api/auth/register").set("X-Forwarded-For", "192.0.2.71").send({
        ...registerPayload,
        email: "existing-noop@example.com",
        phone: "9000000089",
      });
      expect(res.status).toBe(200);

      await drainRegistrationOutbox("test-registration-noop-worker");
      expect(await PendingRegistration.countDocuments({ email: "existing-noop@example.com" })).toBe(0);
      expect(sendOtpEmail).not.toHaveBeenCalled();
      const job = await NotificationOutbox.findOne({ eventType: "REGISTRATION_OTP", recipient: "existing-noop@example.com" }).lean();
      expect(job?.status).toBe("SENT");
      expect(job?.params ?? []).toHaveLength(0);
    });

    it("releases cooldown claim on encryption failure (F1) and does not leak/block subsequent registration", async () => {
      const isolatedApp = createAuthTestApp();
      isolatedApp.set("trust proxy", true);
      const encryptSpy = vi.spyOn(otpEmailEnvelope, "encryptRegistrationEmailPayload").mockImplementationOnce(() => {
        throw new Error("simulated encryption failure");
      });

      const failed = await request(isolatedApp)
        .post("/api/auth/register")
        .set("X-Forwarded-For", "192.0.2.80")
        .send({ ...registerPayload, email: "f1-encrypt@example.com", phone: "9000000101" });

      expect(failed.status).toBe(200);
      expect(failed.body).toEqual({
        message:
          "If an account does not already exist for this email, a verification code has been sent. Please check your email.",
      });
      expect(await NotificationOutbox.countDocuments({ eventType: "REGISTRATION_OTP", recipient: "f1-encrypt@example.com" })).toBe(0);

      // The acquired claim must be released (scoped to that claim); no leaked cooldown block.
      const claimKey = "REGISTER:f1-encrypt@example.com";
      expect(await OtpSendCooldown.findById(claimKey).lean()).toBeNull();

      encryptSpy.mockRestore();

      const retry = await request(isolatedApp)
        .post("/api/auth/register")
        .set("X-Forwarded-For", "192.0.2.81")
        .send({ ...registerPayload, email: "f1-encrypt@example.com", phone: "9000000101" });
      expect(retry.status).toBe(200);
      expect(await NotificationOutbox.countDocuments({ eventType: "REGISTRATION_OTP", recipient: "f1-encrypt@example.com" })).toBe(1);
    });

    it("does not release another request's cooldown claim (F1 claimId scope) and commits cooldown on successful enqueue", async () => {
      const isolatedApp = createAuthTestApp();
      isolatedApp.set("trust proxy", true);

      // First request succeeds and commits cooldown.
      const ok = await request(isolatedApp)
        .post("/api/auth/register")
        .set("X-Forwarded-For", "192.0.2.82")
        .send({ ...registerPayload, email: "f1-scope@example.com", phone: "9000000102" });
      expect(ok.status).toBe(200);

      const claimKey = "REGISTER:f1-scope@example.com";
      const activeClaim = await OtpSendCooldown.findById(claimKey).lean();
      expect(activeClaim).toBeTruthy();
      const originalClaimId = (activeClaim as { claimId: string }).claimId;

      // Simulate a stale/foreign claim release attempt path by causing a failure while a different
      // claim is active: request for same email would be blocked by cooldown before claim acquisition,
      // so use a different email and verify its failed claim does not touch the other's key.
      const encryptSpy = vi.spyOn(otpEmailEnvelope, "encryptRegistrationEmailPayload").mockImplementationOnce(() => {
        throw new Error("simulated encryption failure");
      });
      const failedOther = await request(isolatedApp)
        .post("/api/auth/register")
        .set("X-Forwarded-For", "192.0.2.83")
        .send({ ...registerPayload, email: "f1-other@example.com", phone: "9000000103" });
      expect(failedOther.status).toBe(200);
      encryptSpy.mockRestore();

      const stillActive = await OtpSendCooldown.findById(claimKey).lean();
      expect((stillActive as { claimId: string } | null)?.claimId).toBe(originalClaimId);

      // Successful enqueue committed cooldown: immediate resend is rate-limited.
      const second = await request(isolatedApp)
        .post("/api/auth/register")
        .set("X-Forwarded-For", "192.0.2.84")
        .send({ ...registerPayload, email: "f1-scope@example.com", phone: "9000000102" });
      expect(second.status).toBe(429);
    });

    it("F2: recovers orphan pending (same workflow, no OTP session) by first-time OTP issuance; no takeover of unrelated pending", async () => {
      const { PendingRegistration } = await import("../src/models/PendingRegistration.js");
      const { OtpSession } = await import("../src/models/OtpSession.js");
      const isolatedApp = createAuthTestApp();
      isolatedApp.set("trust proxy", true);

      // Enqueue a real registration job (request path).
      const res = await request(isolatedApp)
        .post("/api/auth/register")
        .set("X-Forwarded-For", "192.0.2.90")
        .send({ ...registerPayload, email: "f2-orphan@example.com", phone: "9000000110" });
      expect(res.status).toBe(200);

      const job = await NotificationOutbox.findOne({ eventType: "REGISTRATION_OTP", recipient: "f2-orphan@example.com" }).lean();
      expect(job).toBeTruthy();

      // Simulate crash after pending creation but before OTP session creation/send:
      // create pending owned by this same job, but do not create OTP session.
      await PendingRegistration.create({
        email: "f2-orphan@example.com",
        name: registerPayload.name,
        phone: "9000000110",
        passwordHash: await bcrypt.hash(registerPayload.password, 12),
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        sourceIdempotencyKey: job!.idempotencyKey,
      });

      await drainRegistrationOutbox("f2-recover-worker");

      // Recovery should issue first OTP (same workflow), not NOOP.
      expect(sendOtpEmail).toHaveBeenCalled();
      expect(await OtpSession.countDocuments({ identifier: "f2-orphan@example.com", purpose: "REGISTER", consumed: false })).toBe(1);
      const completed = await NotificationOutbox.findById(job!._id).lean();
      expect(completed?.status).toBe("SENT");
      expect(completed?.params ?? []).toHaveLength(0);
      expect(await PendingRegistration.countDocuments({ email: "f2-orphan@example.com" })).toBe(1);
    });

    it("F2: expired same-workflow pending is not revived", async () => {
      const { PendingRegistration } = await import("../src/models/PendingRegistration.js");
      const { OtpSession } = await import("../src/models/OtpSession.js");
      const isolatedApp = createAuthTestApp();
      isolatedApp.set("trust proxy", true);

      const res = await request(isolatedApp).post("/api/auth/register").set("X-Forwarded-For", "192.0.2.93")
        .send({ ...registerPayload, email: "f2-expired@example.com", phone: "9000000114" });
      expect(res.status).toBe(200);
      const job = await NotificationOutbox.findOne({ eventType: "REGISTRATION_OTP", recipient: "f2-expired@example.com" }).lean();
      await PendingRegistration.create({
        email: "f2-expired@example.com",
        name: registerPayload.name,
        phone: "9000000114",
        passwordHash: await bcrypt.hash(registerPayload.password, 12),
        expiresAt: new Date(Date.now() - 1000),
        sourceIdempotencyKey: job!.idempotencyKey,
      });
      await drainRegistrationOutbox("f2-expired-worker");
      expect(await OtpSession.countDocuments({ identifier: "f2-expired@example.com", purpose: "REGISTER" })).toBe(0);
      expect(sendOtpEmail).not.toHaveBeenCalled();
      const completed = await NotificationOutbox.findById(job!._id).lean();
      expect(completed?.status).toBe("SENT");
    });

    it("F2: does not take over unrelated/older pending; same-workflow session+no-delivery-attempt recovers delivery with same OTP (Case C)", async () => {
      const { PendingRegistration } = await import("../src/models/PendingRegistration.js");
      const { OtpSession } = await import("../src/models/OtpSession.js");
      const isolatedApp = createAuthTestApp();
      isolatedApp.set("trust proxy", true);

      // Unrelated pending (different/no source key) must not be taken over.
      await PendingRegistration.create({
        email: "f2-unrelated@example.com",
        name: "Original",
        phone: "9000000111",
        passwordHash: await bcrypt.hash("Original1password", 12),
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        sourceIdempotencyKey: "registration:some-other-job",
      });
      const res = await request(isolatedApp).post("/api/auth/register").set("X-Forwarded-For", "192.0.2.91")
        .send({ ...registerPayload, email: "f2-unrelated@example.com", phone: "9000000112" });
      expect(res.status).toBe(200);
      await drainRegistrationOutbox("f2-unrelated-worker");
      const unrelated = await PendingRegistration.findOne({ email: "f2-unrelated@example.com" }).lean();
      expect(unrelated?.name).toBe("Original");
      expect(unrelated?.phone).toBe("9000000111");
      expect(sendOtpEmail).not.toHaveBeenCalled();

      // Same-workflow pending with existing OTP session but no delivery attempt recorded (crash after session persist, before send)
      // => worker should deliver same OTP (recovery) and not generate a different OTP.
      const res2 = await request(isolatedApp).post("/api/auth/register").set("X-Forwarded-For", "192.0.2.92")
        .send({ ...registerPayload, email: "f2-issued@example.com", phone: "9000000113" });
      expect(res2.status).toBe(200);
      const job2 = await NotificationOutbox.findOne({ eventType: "REGISTRATION_OTP", recipient: "f2-issued@example.com" }).lean();
      await PendingRegistration.create({
        email: "f2-issued@example.com",
        name: registerPayload.name,
        phone: "9000000113",
        passwordHash: await bcrypt.hash(registerPayload.password, 12),
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        sourceIdempotencyKey: job2!.idempotencyKey,
      });
      await OtpSession.create({
        identifier: "f2-issued@example.com",
        otpHash: "hash",
        otpSalt: "salt",
        purpose: "REGISTER",
        attempts: 0,
        consumed: false,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      });
      const callsBefore = (sendOtpEmail as ReturnType<typeof vi.fn>).mock.calls.length;
      await drainRegistrationOutbox("f2-issued-worker");
      const callsAfter = (sendOtpEmail as ReturnType<typeof vi.fn>).mock.calls.length;
      expect(callsAfter).toBe(callsBefore + 1); // same workflow recovery sends same OTP
      expect(await OtpSession.countDocuments({ identifier: "f2-issued@example.com", purpose: "REGISTER", consumed: false })).toBe(1);
      const completed2 = await NotificationOutbox.findById(job2!._id).lean();
      expect(completed2?.status).toBe("SENT");
    });

    it("rejects invalid registration details via password", async () => {
      const res = await request(app).post("/api/auth/register").send({
        name: "A",
        email: "not-an-email",
        phone: "123",
        password: "short",
      });

      // Invalid input should be rejected (400) or rate-limited (429)
      expect([400, 429]).toContain(res.status);
    });
  });

  describe("POST /api/auth/google redirect handling", () => {
    it("keeps same-site relative redirect paths", async () => {
      const response = await request(app)
        .post("/api/auth/google")
        .send({ idToken: "mock-google-id-token", redirectTo: "/account/orders" });

      expect(response.status).toBe(200);
      expect(response.body.redirectTo).toBe("/account/orders");
    });

    it.each(["//attacker.example/path", "/\\\\attacker.example", "https://attacker.example"])(
      "falls back for unsafe redirect %s",
      async (redirectTo) => {
        const response = await request(app)
          .post("/api/auth/google")
          .send({ idToken: "mock-google-id-token", redirectTo });

        expect(response.status).toBe(200);
        expect(response.body.redirectTo).toBe("/account");
      },
    );
  });

  describe("POST /api/auth/customer/login", () => {
    it("logs in an existing customer with email/password", async () => {
      // Password registration is disabled; create user directly for login tests
      const { User } = await import("../src/models/User.js");
      await User.create({
        name: "Priya Customer",
        email: "priya@example.com",
        phone: "9840916058",
        passwordHash: await bcrypt.hash("Secure1password", 12),
        active: true,
      });

      const res = await request(app)
        .post("/api/auth/customer/login")
        .send({
          email: "priya@example.com",
          password: "Secure1password",
        });

      expect(res.status).toBe(200);
      expect(res.body.token).toBeUndefined();
      expect(setCookieValues(res.headers["set-cookie"]).some((cookie) => cookie.startsWith("customer-token="))).toBe(true);
      expect(res.body.user).toMatchObject({
        name: "Priya Customer",
        email: "priya@example.com",
        phone: "9840916058",
      });
    });

    it("sets only HTTP-only customer cookies with environment-appropriate flags", async () => {
      const { User } = await import("../src/models/User.js");
      await User.create({
        name: "Cookie Flags Customer",
        email: "cookie-flags@example.com",
        phone: "9840916058",
        passwordHash: await bcrypt.hash("Secure1password", 12),
        active: true,
      });

      const originalNodeEnv = process.env.NODE_ENV;
      try {
        process.env.NODE_ENV = "development";
        const developmentResponse = await request(app)
          .post("/api/auth/customer/login")
          .send({ email: "cookie-flags@example.com", password: "Secure1password" });
        const developmentCookie = setCookieValues(developmentResponse.headers["set-cookie"])
          .find((cookie) => cookie.startsWith("customer-token="));

        expect(developmentResponse.status).toBe(200);
        expect(developmentResponse.body.token).toBeUndefined();
        expect(developmentCookie).toMatch(/HttpOnly/i);
        expect(developmentCookie).toMatch(/SameSite=Lax/i);
        expect(developmentCookie).not.toMatch(/Secure/i);

        process.env.NODE_ENV = "production";
        const productionResponse = await request(app)
          .post("/api/auth/customer/login")
          .send({ email: "cookie-flags@example.com", password: "Secure1password" });
        const productionCookie = setCookieValues(productionResponse.headers["set-cookie"])
          .find((cookie) => cookie.startsWith("customer-token="));

        expect(productionResponse.status).toBe(200);
        expect(productionResponse.body.token).toBeUndefined();
        expect(productionCookie).toMatch(/HttpOnly/i);
        expect(productionCookie).toMatch(/Secure/i);
        expect(productionCookie).toMatch(/SameSite=None/i);
      } finally {
        if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = originalNodeEnv;
      }
    });

    it("rejects a wrong password", async () => {
      const { User } = await import("../src/models/User.js");
      await User.create({
        name: "Priya Customer",
        email: "priya@example.com",
        phone: "9840916058",
        passwordHash: await bcrypt.hash("Secure1password", 12),
        active: true,
      });

      const res = await request(app)
        .post("/api/auth/customer/login")
        .send({
          email: "priya@example.com",
          password: "WrongPassword1",
        });

      expect(res.status).toBe(401);
      expect(res.body.message).toContain("Invalid email or password");
    });

    it("rejects login for an unregistered email", async () => {
      const res = await request(app)
        .post("/api/auth/customer/login")
        .send({
          email: "nobody@example.com",
          password: "Secure1password",
        });

      expect(res.status).toBe(401);
    });
  });

  describe("GET /api/auth/me", () => {
    it("returns the customer profile from the httpOnly customer cookie", async () => {
      const { User } = await import("../src/models/User.js");
      await User.create({
        name: "Cookie Customer",
        email: "cookie@example.com",
        phone: "9840916058",
        passwordHash: await bcrypt.hash("Secure1password", 12),
        active: true,
      });

      const login = await request(app)
        .post("/api/auth/customer/login")
        .send({ email: "cookie@example.com", password: "Secure1password" });
      const sessionCookie = customerCookie(login.headers["set-cookie"]);

      expect(login.status).toBe(200);
      expect(sessionCookie).toMatch(/^customer-token=/);
      expect(login.body.token).toBeUndefined();

      const response = await request(app)
        .get("/api/auth/me")
        .set("Cookie", sessionCookie!);

      expect(response.status).toBe(200);
      expect(response.body.user).toMatchObject({
        name: "Cookie Customer",
        email: "cookie@example.com",
        phone: "9840916058",
      });

      const ordersResponse = await request(app)
        .get("/api/orders/me")
        .set("Cookie", sessionCookie!);
      expect(ordersResponse.status).toBe(200);
      expect(ordersResponse.body.orders).toEqual([]);
    });

    it("returns the customer profile for a valid customer token", async () => {
      const { User } = await import("../src/models/User.js");
      const user = await User.create({
        name: "Priya Customer",
        email: "priya@example.com",
        phone: "9840916058",
        passwordHash: await bcrypt.hash("Secure1password", 12),
        active: true,
      });

      const login = await request(app)
        .post("/api/auth/customer/login")
        .send({ email: "priya@example.com", password: "Secure1password" });
      expect(login.status).toBe(200);
      const sessionCookie = customerCookie(login.headers["set-cookie"]);

      const res = await request(app)
        .get("/api/auth/me")
        .set("Cookie", sessionCookie!);

      expect(res.status).toBe(200);
      expect(res.body.user).toMatchObject({
        name: "Priya Customer",
        email: "priya@example.com",
        phone: "9840916058",
      });
      expect(res.body.user.passwordHash).toBeUndefined();
      expect(user._id.toString()).toBe(res.body.user.id);
    });

    it("returns { isAdmin: false } with no token (admin fallback unchanged)", async () => {
      const res = await request(app).get("/api/auth/me");
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ isAdmin: false });
    });

    it("returns customer profile from the customer cookie when an admin cookie also exists", async () => {
      const { User } = await import("../src/models/User.js");
      await User.create({
        name: "Priya Customer",
        email: "priya@example.com",
        phone: "9840916058",
        passwordHash: await bcrypt.hash("Secure1password", 12),
        active: true,
      });

      const login = await request(app)
        .post("/api/auth/customer/login")
        .send({ email: "priya@example.com", password: "Secure1password" });
      expect(login.status).toBe(200);
      const sessionCookie = customerCookie(login.headers["set-cookie"]);

      const admin = await Admin.create({
        username: "testadmin",
        password: await bcrypt.hash("CorrectPassword123", 10),
        role: "ADMIN",
      });
      const adminToken = jwt.sign(
        { adminId: admin._id.toString(), username: "testadmin", role: "ADMIN" },
        process.env.JWT_SECRET!,
        { expiresIn: "7d" },
      );

      const res = await request(app)
        .get("/api/auth/me")
        .set("Cookie", `${sessionCookie}; admin-token=${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.user).toMatchObject({
        name: "Priya Customer",
        email: "priya@example.com",
        phone: "9840916058",
      });
      expect(res.body.user.passwordHash).toBeUndefined();
    });

    it("returns { isAdmin: true } when Authorization header has admin JWT and customer-token cookie also exists", async () => {
      const admin = await Admin.create({
        username: "testadmin2",
        password: await bcrypt.hash("CorrectPassword123", 10),
        role: "ADMIN",
      });
      const adminToken = jwt.sign(
        { adminId: admin._id.toString(), username: "testadmin2", role: "ADMIN" },
        process.env.JWT_SECRET!,
        { expiresIn: "7d" },
      );

      const customerToken = jwt.sign(
        { customerId: "000000000000000000000000", accountType: "CUSTOMER", tokenVersion: 0 },
        process.env.JWT_SECRET!,
        { expiresIn: "7d" },
      );

      const res = await request(app)
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${adminToken}`)
        .set("Cookie", `customer-token=${customerToken}`);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ isAdmin: true });
    });

    it("returns { isAdmin: true } when only admin-token cookie exists (no Authorization header)", async () => {
      const admin = await Admin.create({
        username: "testadmin3",
        password: await bcrypt.hash("CorrectPassword123", 10),
        role: "ADMIN",
      });
      const adminToken = jwt.sign(
        { adminId: admin._id.toString(), username: "testadmin3", role: "ADMIN" },
        process.env.JWT_SECRET!,
        { expiresIn: "7d" },
      );

      const res = await request(app)
        .get("/api/auth/me")
        .set("Cookie", `admin-token=${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ isAdmin: true });
    });

    it("returns { isAdmin: false } with invalid token in Authorization header", async () => {
      const res = await request(app)
        .get("/api/auth/me")
        .set("Authorization", "Bearer invalid-token");

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ isAdmin: false });
    });

    it("returns { isAdmin: false } for a stale admin token on /api/auth/me", async () => {
      const admin = await Admin.create({
        username: "stalemeadmin",
        password: await bcrypt.hash("CorrectPassword123", 10),
        role: "ADMIN",
        tokenVersion: 1,
      });
      const staleAdminToken = jwt.sign(
        {
          adminId: admin._id.toString(),
          username: "stalemeadmin",
          role: "ADMIN",
          tokenVersion: 0,
        },
        process.env.JWT_SECRET!,
        { expiresIn: "7d" },
      );

      const res = await request(app)
        .get("/api/auth/me")
        .set("Cookie", `admin-token=${staleAdminToken}`);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ isAdmin: false });
    });

    it("logs out a customer using the customer cookie and invalidates the session", async () => {
      const { User } = await import("../src/models/User.js");
      await User.create({
        name: "Logout Customer",
        email: "logout@example.com",
        phone: "9840916058",
        passwordHash: await bcrypt.hash("Secure1password", 12),
        active: true,
      });

      const login = await request(app)
        .post("/api/auth/customer/login")
        .send({ email: "logout@example.com", password: "Secure1password" });
      const sessionCookie = customerCookie(login.headers["set-cookie"]);

      const logout = await request(app)
        .post("/api/auth/logout")
        .set("Cookie", sessionCookie!);

      expect(logout.status).toBe(200);
      expect(setCookieValues(logout.headers["set-cookie"]).some((cookie) =>
        cookie.startsWith("customer-token=") && /Expires=/i.test(cookie),
      )).toBe(true);

      const expiredSession = await request(app)
        .get("/api/orders/me")
        .set("Cookie", sessionCookie!);
      expect(expiredSession.status).toBe(401);
    });
  });

  describe("PATCH /api/auth/profile (S04-C2)", () => {
    it("rejects unauthenticated profile updates", async () => {
      const res = await request(app)
        .patch("/api/auth/profile")
        .send({ name: "No Session" });

      expect(res.status).toBe(401);
    });

    it("returns a generic 409 for duplicate phone without disclosing ownership", async () => {
      const { User } = await import("../src/models/User.js");
      await User.create({
        name: "Existing Owner",
        email: "owner@example.com",
        phone: "9000000001",
        passwordHash: await bcrypt.hash("Secure1password", 12),
        active: true,
      });
      await User.create({
        name: "Current Customer",
        email: "current@example.com",
        phone: "9000000002",
        passwordHash: await bcrypt.hash("Secure1password", 12),
        active: true,
      });

      const login = await request(app)
        .post("/api/auth/customer/login")
        .send({ email: "current@example.com", password: "Secure1password" });
      const sessionCookie = customerCookie(login.headers["set-cookie"]);

      const res = await request(app)
        .patch("/api/auth/profile")
        .set("Cookie", sessionCookie!)
        .send({ name: "Current Customer", phone: "9000000001" });

      expect(res.status).toBe(409);
      expect(res.body).toEqual({
        message: "Unable to update profile. Please check your details and try again.",
      });
      expect(JSON.stringify(res.body)).not.toContain("another customer");
      expect(JSON.stringify(res.body)).not.toContain("A customer with this phone number already exists");
    });

    it("allows an authenticated customer to update their own profile", async () => {
      const { User } = await import("../src/models/User.js");
      const user = await User.create({
        name: "Current Customer",
        email: "current-success@example.com",
        phone: "9000000003",
        passwordHash: await bcrypt.hash("Secure1password", 12),
        active: true,
      });

      const login = await request(app)
        .post("/api/auth/customer/login")
        .send({ email: "current-success@example.com", password: "Secure1password" });
      const sessionCookie = customerCookie(login.headers["set-cookie"]);

      const res = await request(app)
        .patch("/api/auth/profile")
        .set("Cookie", sessionCookie!)
        .send({ name: "Updated Name", phone: "9000000004" });

      expect(res.status).toBe(200);
      expect(res.body.user).toMatchObject({
        id: user._id.toString(),
        name: "Updated Name",
        email: "current-success@example.com",
        phone: "9000000004",
      });

      const updated = await User.findById(user._id).lean();
      expect(updated?.name).toBe("Updated Name");
      expect(updated?.phone).toBe("9000000004");
    });
  });

  describe("Saved customer addresses", () => {
    async function createAddressTestCustomer() {
      const { User } = await import("../src/models/User.js");
      return User.create({
        name: "Address Customer",
        email: `address-${Date.now()}-${Math.random()}@example.com`,
        phone: `9${String(Date.now()).slice(-9)}`,
        passwordHash: await bcrypt.hash("Secure1password", 12),
        active: true,
      });
    }

    async function loginAddressCustomer(email: string) {
      const login = await request(app)
        .post("/api/auth/customer/login")
        .send({ email, password: "Secure1password" });
      return customerCookie(login.headers["set-cookie"]);
    }

    it("requires authentication to manage addresses", async () => {
      const getResponse = await request(app).get("/api/auth/addresses");
      expect(getResponse.status).toBe(401);

      const createResponse = await request(app)
        .post("/api/auth/addresses")
        .send({
          label: "Home",
          addressLine: "123 Test Street",
          city: "Chennai",
          pincode: "600044",
        });
      expect(createResponse.status).toBe(401);
    });

    it("creates, lists, updates, and deletes saved addresses", async () => {
      const user = await createAddressTestCustomer();
      const sessionCookie = await loginAddressCustomer(user.email!);

      const createResponse = await request(app)
        .post("/api/auth/addresses")
        .set("Cookie", sessionCookie!)
        .send({
          label: "Home",
          addressLine: "123 Test Street",
          city: "Chennai",
          pincode: "600044",
          isDefault: false,
        });
      expect(createResponse.status).toBe(201);
      expect(createResponse.body.address).toMatchObject({
        label: "Home",
        addressLine: "123 Test Street",
        city: "Chennai",
        pincode: "600044",
        isDefault: true,
      });

      const secondCreate = await request(app)
        .post("/api/auth/addresses")
        .set("Cookie", sessionCookie!)
        .send({
          label: "Office",
          addressLine: "456 Work Road",
          city: "Chennai",
          pincode: "600001",
          isDefault: true,
        });
      expect(secondCreate.status).toBe(201);
      expect(secondCreate.body.address.isDefault).toBe(true);

      const listResponse = await request(app)
        .get("/api/auth/addresses")
        .set("Cookie", sessionCookie!);
      expect(listResponse.status).toBe(200);
      expect(listResponse.body.addresses).toHaveLength(2);
      expect(listResponse.body.addresses.filter((item: { isDefault: boolean }) => item.isDefault)).toHaveLength(1);

      const addressId = createResponse.body.address.id;
      const updateResponse = await request(app)
        .patch(`/api/auth/addresses/${addressId}`)
        .set("Cookie", sessionCookie!)
        .send({ addressLine: "789 Updated Street", isDefault: true });
      expect(updateResponse.status).toBe(200);
      expect(updateResponse.body.address.addressLine).toBe("789 Updated Street");
      expect(updateResponse.body.address.isDefault).toBe(true);

      const deleteResponse = await request(app)
        .delete(`/api/auth/addresses/${addressId}`)
        .set("Cookie", sessionCookie!);
      expect(deleteResponse.status).toBe(200);

      const finalList = await request(app)
        .get("/api/auth/addresses")
        .set("Cookie", sessionCookie!);
      expect(finalList.status).toBe(200);
      expect(finalList.body.addresses).toHaveLength(1);
      expect(finalList.body.addresses[0].isDefault).toBe(true);
    });

    it("rejects invalid address data and unknown address IDs", async () => {
      const user = await createAddressTestCustomer();
      const sessionCookie = await loginAddressCustomer(user.email!);

      const invalidCreate = await request(app)
        .post("/api/auth/addresses")
        .set("Cookie", sessionCookie!)
        .send({
          addressLine: "x",
          city: "",
          pincode: "12",
        });
      expect(invalidCreate.status).toBe(400);

      const invalidIdUpdate = await request(app)
        .patch("/api/auth/addresses/not-an-id")
        .set("Cookie", sessionCookie!)
        .send({ isDefault: true });
      expect(invalidIdUpdate.status).toBe(400);

      const unknownId = "507f1f77bcf86cd799439011";
      const unknownUpdate = await request(app)
        .patch(`/api/auth/addresses/${unknownId}`)
        .set("Cookie", sessionCookie!)
        .send({ isDefault: true });
      expect(unknownUpdate.status).toBe(404);
    });
  });
});
