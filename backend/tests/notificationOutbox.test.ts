import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import {
  enqueueNotification,
  claimJob,
  markSent,
  markFailed,
  recoverExpiredLeases,
  processJob,
  getOutboxStats,
} from "../src/services/notificationOutboxService.js";
import { WHATSAPP_TEMPLATE_REGISTRY } from "../src/services/whatsappTemplateRegistry.js";
import { NotificationOutbox } from "../src/models/NotificationOutbox.js";
import { WhatsAppConsent } from "../src/models/WhatsAppConsent.js";
import { logger } from "../src/lib/logger.js";

let mongoServer: MongoMemoryServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create({ instance: { launchTimeout: 60000 } });
  await mongoose.connect(mongoServer.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

beforeEach(async () => {
  delete process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED;
  delete process.env.UAT_SAFE_MODE;
  await NotificationOutbox.deleteMany({});
  await WhatsAppConsent.deleteMany({});
});

afterEach(async () => {
  await NotificationOutbox.deleteMany({});
  await WhatsAppConsent.deleteMany({});
});

const baseJob = {
  idempotencyKey: "test-event-001",
  channel: "WHATSAPP" as const,
  recipient: "919840916058",
  templateName: "order_received",
  params: ["Ravi", "SV-123", "499", "PLACED", "https://example.com/track"],
  eventType: "ORDER_PLACED",
  orderNumber: "SV-123",
};

function setTemplateRegistryState(templateName: string, enabled: boolean, approvalState: "APPROVED" | "NOT_SUBMITTED") {
  const def = WHATSAPP_TEMPLATE_REGISTRY.find((t) => t.templateName === templateName) as any;
  if (!def) throw new Error(`Template ${templateName} not found in registry`);
  const prevEvidence = def.metaApprovalEvidence;
  def.enabled = enabled;
  def.approvalState = approvalState;
  if (enabled && approvalState === "APPROVED") {
    def.metaApprovalEvidence = {
      provider: "META",
      metaTemplateName: def.templateName,
      metaTemplateId: `meta-${def.templateName}`,
      metaLanguageCode: def.language || "en",
      approvalStatus: "APPROVED",
      evidenceRef: `test-evidence-${def.templateName}`,
      verifiedAt: "2026-11-22T00:00:00.000Z",
    };
  } else {
    delete def.metaApprovalEvidence;
  }
  return () => {
    def.enabled = !enabled ? def.enabled : false;
    def.approvalState = !enabled ? def.approvalState : "NOT_SUBMITTED";
    if (prevEvidence === undefined) delete def.metaApprovalEvidence;
    else def.metaApprovalEvidence = prevEvidence;
  };
}

describe("enqueueNotification", () => {
  it("enqueues a new notification", async () => {
    const result = await enqueueNotification(baseJob);

    expect(result.enqueued).toBe(true);
    expect(result.duplicate).toBe(false);

    const doc = await NotificationOutbox.findOne({ idempotencyKey: baseJob.idempotencyKey }).lean();
    expect(doc).not.toBeNull();
    expect(doc!.status).toBe("PENDING");
    expect(doc!.attemptCount).toBe(0);
    expect(doc!.maxAttempts).toBe(5);
  });

  it("rejects duplicate enqueue with same idempotencyKey", async () => {
    await enqueueNotification(baseJob);
    const result = await enqueueNotification(baseJob);

    expect(result.enqueued).toBe(false);
    expect(result.duplicate).toBe(true);

    const count = await NotificationOutbox.countDocuments({ idempotencyKey: baseJob.idempotencyKey });
    expect(count).toBe(1);
  });

  it("F5: concurrent duplicate enqueue treats E11000 idempotency race as duplicate (no false failure)", async () => {
    const key = "test-event-f5-race";
    const [a, b] = await Promise.all([
      enqueueNotification({ ...baseJob, idempotencyKey: key }),
      enqueueNotification({ ...baseJob, idempotencyKey: key }),
    ]);

    const outcomes = [a, b].map((r) => `${r.enqueued}:${r.duplicate}`).sort();
    expect(outcomes).toEqual(["false:true", "true:false"]);
    expect(await NotificationOutbox.countDocuments({ idempotencyKey: key })).toBe(1);
  });

  it("F5: create E11000 on idempotencyKey is returned as duplicate (controller keeps cooldown)", async () => {
    const key = "test-event-f5-e11000";
    await enqueueNotification({ ...baseJob, idempotencyKey: key });
    const realCreate = NotificationOutbox.create.bind(NotificationOutbox);
    const createSpy = vi.spyOn(NotificationOutbox, "create").mockRejectedValueOnce(
      Object.assign(new Error("E11000 duplicate key"), {
        code: 11000,
        keyPattern: { idempotencyKey: 1 },
        keyValue: { idempotencyKey: key },
      }),
    );
    const chain = { select: vi.fn().mockReturnThis(), lean: vi.fn().mockResolvedValue({ _id: "existing" }) };
    const findSpy = vi.spyOn(NotificationOutbox, "findOne")
      .mockReturnValueOnce({ lean: vi.fn().mockResolvedValue(null) } as any) // force race window
      .mockReturnValueOnce(chain as any); // post-E11000 lookup

    const result = await enqueueNotification({ ...baseJob, idempotencyKey: key });

    expect(result).toEqual({ enqueued: false, duplicate: true });
    expect(createSpy).toHaveBeenCalledTimes(1);
    findSpy.mockRestore();
    createSpy.mockRestore();
    // real row still exists
    expect(await NotificationOutbox.countDocuments({ idempotencyKey: key })).toBe(1);
    void realCreate;
  });

  it("F5: unrelated E11000 is not treated as successful duplicate", async () => {
    const key = "test-event-f5-unrelated";
    const createSpy = vi.spyOn(NotificationOutbox, "create").mockRejectedValueOnce(
      Object.assign(new Error("E11000 duplicate key"), {
        code: 11000,
        keyPattern: { someOtherField: 1 },
        keyValue: { someOtherField: "x" },
      }),
    );
    const findSpy = vi.spyOn(NotificationOutbox, "findOne").mockReturnValueOnce({ lean: vi.fn().mockResolvedValue(null) } as any);

    const result = await enqueueNotification({ ...baseJob, idempotencyKey: key });

    expect(result).toEqual({ enqueued: false, duplicate: false });
    findSpy.mockRestore();
    createSpy.mockRestore();
  });

  it("allows enqueue with different idempotencyKey", async () => {
    await enqueueNotification(baseJob);
    const result = await enqueueNotification({ ...baseJob, idempotencyKey: "test-event-002" });

    expect(result.enqueued).toBe(true);
    expect(result.duplicate).toBe(false);
  });

  it("enqueues EMAIL channel notifications", async () => {
    const emailInput: {
      idempotencyKey: string;
      channel: "EMAIL";
      recipient: string;
      templateName?: string;
      params: string[];
      eventType: string;
      orderNumber?: string;
    } = {
      idempotencyKey: "email-event-001",
      channel: "EMAIL",
      recipient: "customer@example.com",
      params: [
        "customer@example.com",
        "Ravi",
        "SV-123",
        "ORDER_PLACED",
        "PLACED",
        "Order details",
        "evt-001",
      ],
      eventType: "ORDER_PLACED",
    };

    const result = await enqueueNotification(emailInput);

    expect(result.enqueued).toBe(true);
    const doc = await NotificationOutbox.findOne({ idempotencyKey: "email-event-001" }).lean();
    expect(doc!.channel).toBe("EMAIL");
  });

  it("never throws on enqueue failure", async () => {
    // Even with missing fields, should not throw
    const result = await enqueueNotification({
      ...baseJob,
      idempotencyKey: "test-event-003",
    } as any);
    expect(result.enqueued).toBe(true);
  });
});

describe("claimJob", () => {
  it("claims a pending job", async () => {
    await enqueueNotification(baseJob);

    const job = await claimJob("worker-1");
    expect(job).not.toBeNull();
    expect(job!.idempotencyKey).toBe(baseJob.idempotencyKey);
    expect(job!.status).toBe("PROCESSING");
    expect(job!.workerId).toBe("worker-1");
    expect(job!.attemptCount).toBe(1);
  });

  it("does not claim the same job twice concurrently", async () => {
    await enqueueNotification(baseJob);

    const job1 = await claimJob("worker-1");
    const job2 = await claimJob("worker-2");

    expect(job1).not.toBeNull();
    expect(job2).toBeNull(); // Second worker gets nothing
  });

  it("does not claim jobs whose retry time has not arrived", async () => {
    const future = new Date(Date.now() + 60 * 60 * 1000); // 1 hour in future
    await NotificationOutbox.create({
      ...baseJob,
      idempotencyKey: "test-event-future",
      status: "PENDING",
      nextRetryAt: future,
    });

    const job = await claimJob("worker-1");
    expect(job).toBeNull();
  });

  it("orders by nextRetryAt then createdAt", async () => {
    const now = new Date();
    const earlier = new Date(now.getTime() - 2000);
    const later = new Date(now.getTime() - 1000);
    await enqueueNotification({
      ...baseJob,
      idempotencyKey: "event-b",
      nextRetryAt: later,
    });
    await enqueueNotification({
      ...baseJob,
      idempotencyKey: "event-a",
      nextRetryAt: earlier,
    });

    const first = await claimJob("worker-1");
    expect(first!.idempotencyKey).toBe("event-a");

    const second = await claimJob("worker-1");
    expect(second!.idempotencyKey).toBe("event-b");
  });
});

describe("markSent", () => {
  it("marks a processing job as sent", async () => {
    await enqueueNotification(baseJob);
    const job = await claimJob("worker-1");
    expect(job).not.toBeNull();

    const marked = await markSent(job!._id, "worker-1", "meta-msg-123");
    expect(marked).toBe(true);

    const doc = await NotificationOutbox.findById(job!._id).lean();
    expect(doc!.status).toBe("SENT");
    expect(doc!.metaMessageId).toBe("meta-msg-123");
    expect(doc!.workerId).toBeUndefined();
    expect(doc!.leaseExpiresAt).toBeUndefined();
  });
});

describe("markFailed", () => {
  it("retries a failed job with backoff", async () => {
    await enqueueNotification({ ...baseJob, maxAttempts: 3 });
    const job = await claimJob("worker-1");

    const result = await markFailed(job!._id, "worker-1", "Temporary network failure");
    expect(result).toBe("retried");

    const doc = await NotificationOutbox.findById(job!._id).lean();
    expect(doc!.status).toBe("RETRYING");
    expect(doc!.attemptCount).toBe(1);
    expect(doc!.lastError).toBe("Temporary network failure");
    expect(doc!.nextRetryAt.getTime()).toBeGreaterThan(Date.now());
  });

  it("dead-letters a job after max attempts", async () => {
    await enqueueNotification({ ...baseJob, maxAttempts: 1 });
    const job = await claimJob("worker-1"); // attemptCount becomes 1

    // First failure: attemptCount 1 >= maxAttempts 1 -> dead letter
    const result = await markFailed(job!._id, "worker-1", "Permanent failure");
    expect(result).toBe("dead_letter");

    const doc = await NotificationOutbox.findById(job!._id).lean();
    expect(doc!.status).toBe("DEAD_LETTER");
    expect(doc!.lastError).toBe("Permanent failure");
  });
});

describe("recoverExpiredLeases", () => {
  it("recovers jobs with expired leases", async () => {
    await enqueueNotification(baseJob);
    const job = await claimJob("worker-1");

    // Manually expire the lease
    await NotificationOutbox.updateOne(
      { _id: job!._id },
      { $set: { leaseExpiresAt: new Date(Date.now() - 60_000) } }, // 1 minute ago
    );

    const recovered = await recoverExpiredLeases();
    expect(recovered).toBe(1);

    const doc = await NotificationOutbox.findById(job!._id).lean();
    expect(doc!.status).toBe("PENDING");
    expect(doc!.workerId).toBeUndefined();
    expect(doc!.leaseExpiresAt).toBeUndefined();
  });

  it("does not recover active leases", async () => {
    await enqueueNotification(baseJob);
    await claimJob("worker-1");

    const recovered = await recoverExpiredLeases();
    expect(recovered).toBe(0);
  });
});

describe("processJob", () => {
  beforeEach(() => {
    setTemplateRegistryState("order_received", true, "APPROVED");
  });
  afterEach(() => {
    setTemplateRegistryState("order_received", false, "NOT_SUBMITTED");
  });

  it("sends WhatsApp notification when consent is granted and stores provider message ID from Meta response", async () => {
    // Grant consent
    await WhatsAppConsent.create({
      phone: "919840916058",
      status: "GRANTED",
      source: "CHECKOUT",
    });

    const prevToken = process.env.WHATSAPP_ACCESS_TOKEN;
    const prevPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ messaging_product: "whatsapp", contacts: [{ input: "919840916058", wa_id: "919840916058" }], messages: [{ id: "wamid.HBgNOTE5ODQwOTE2MDU4FQIAERgSABCDEF1234567890" }] }),
    });
    vi.stubGlobal("fetch", fetchMock);
    process.env.WHATSAPP_ACCESS_TOKEN = "test-token";
    process.env.WHATSAPP_PHONE_NUMBER_ID = "1234567890";
    setTemplateRegistryState("order_received", true, "APPROVED");

    try {
      await enqueueNotification(baseJob);
      const job = await claimJob("worker-1");
      expect(job).not.toBeNull();

      await processJob(job!);

      const doc = await NotificationOutbox.findById(job!._id).lean();
      expect(doc!.status).toBe("SENT");
      expect(doc!.metaMessageId).toBe("wamid.HBgNOTE5ODQwOTE2MDU4FQIAERgSABCDEF1234567890");
      expect(fetchMock).toHaveBeenCalledOnce();
    } finally {
      setTemplateRegistryState("order_received", false, "NOT_SUBMITTED");
      vi.unstubAllGlobals();
      if (prevToken === undefined) delete process.env.WHATSAPP_ACCESS_TOKEN;
      else process.env.WHATSAPP_ACCESS_TOKEN = prevToken;
      if (prevPhoneId === undefined) delete process.env.WHATSAPP_PHONE_NUMBER_ID;
      else process.env.WHATSAPP_PHONE_NUMBER_ID = prevPhoneId;
    }
  });

  it("marks WhatsApp job SENT without provider message ID when Meta accepts but response has no message ID", async () => {
    await WhatsAppConsent.create({
      phone: "919840916058",
      status: "GRANTED",
      source: "CHECKOUT",
    });

    const prevToken = process.env.WHATSAPP_ACCESS_TOKEN;
    const prevPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ messaging_product: "whatsapp", messages: [] }),
    });
    vi.stubGlobal("fetch", fetchMock);
    process.env.WHATSAPP_ACCESS_TOKEN = "test-token";
    process.env.WHATSAPP_PHONE_NUMBER_ID = "1234567890";
    setTemplateRegistryState("order_received", true, "APPROVED");

    try {
      await enqueueNotification(baseJob);
      const job = await claimJob("worker-1");
      expect(job).not.toBeNull();

      await processJob(job!);

      const doc = await NotificationOutbox.findById(job!._id).lean();
      expect(doc!.status).toBe("SENT");
      expect(doc!.metaMessageId ?? undefined).toBeUndefined();
      expect(fetchMock).toHaveBeenCalledOnce();
    } finally {
      setTemplateRegistryState("order_received", false, "NOT_SUBMITTED");
      vi.unstubAllGlobals();
      if (prevToken === undefined) delete process.env.WHATSAPP_ACCESS_TOKEN;
      else process.env.WHATSAPP_ACCESS_TOKEN = prevToken;
      if (prevPhoneId === undefined) delete process.env.WHATSAPP_PHONE_NUMBER_ID;
      else process.env.WHATSAPP_PHONE_NUMBER_ID = prevPhoneId;
    }
  });

  it("does not mark SENT or store provider message ID when Meta send fails", async () => {
    await WhatsAppConsent.create({
      phone: "919840916058",
      status: "GRANTED",
      source: "CHECKOUT",
    });

    const prevToken = process.env.WHATSAPP_ACCESS_TOKEN;
    const prevPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      json: async () => ({ error: { message: "bad request" } }),
    });
    vi.stubGlobal("fetch", fetchMock);
    process.env.WHATSAPP_ACCESS_TOKEN = "test-token";
    process.env.WHATSAPP_PHONE_NUMBER_ID = "1234567890";
    setTemplateRegistryState("order_received", true, "APPROVED");

    try {
      await enqueueNotification({ ...baseJob, maxAttempts: 2 });
      const job = await claimJob("worker-1");
      expect(job).not.toBeNull();

      await processJob(job!);

      const doc = await NotificationOutbox.findById(job!._id).lean();
      expect(["RETRYING", "DEAD_LETTER"]).toContain(doc!.status);
      expect(doc!.status).not.toBe("SENT");
      expect(doc!.metaMessageId ?? undefined).toBeUndefined();
      expect(fetchMock).toHaveBeenCalledOnce();
    } finally {
      setTemplateRegistryState("order_received", false, "NOT_SUBMITTED");
      vi.unstubAllGlobals();
      if (prevToken === undefined) delete process.env.WHATSAPP_ACCESS_TOKEN;
      else process.env.WHATSAPP_ACCESS_TOKEN = prevToken;
      if (prevPhoneId === undefined) delete process.env.WHATSAPP_PHONE_NUMBER_ID;
      else process.env.WHATSAPP_PHONE_NUMBER_ID = prevPhoneId;
    }
  });

  it("does not resend in-process when provider accepted but SENT persistence fails; ownership-lost hold write surfaces residual limitation", async () => {
    await WhatsAppConsent.create({
      phone: "919840916058",
      status: "GRANTED",
      source: "CHECKOUT",
    });

    const prevToken = process.env.WHATSAPP_ACCESS_TOKEN;
    const prevPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ messages: [{ id: "wamid.SAFE-PERSIST-1" }] }),
    });
    vi.stubGlobal("fetch", fetchMock);
    process.env.WHATSAPP_ACCESS_TOKEN = "test-token";
    process.env.WHATSAPP_PHONE_NUMBER_ID = "1234567890";

    try {
      await enqueueNotification(baseJob);
      const job = await claimJob("worker-1");
      expect(job).not.toBeNull();

      // Simulate stale/reclaimed lease so the atomic SENT transition (with provider ID) cannot persist.
      await NotificationOutbox.updateOne(
        { _id: job!._id },
        { $set: { workerId: "other-worker" } },
      );

      const warnSpy = vi.spyOn(logger, "warn");
      const errorSpy = vi.spyOn(logger, "error");

      await processJob(job!);

      const doc = await NotificationOutbox.findById(job!._id).lean();
      expect(fetchMock).toHaveBeenCalledOnce();
      // Ownership lost: reconciliation hold cannot be safely persisted by stale worker.
      // Job remains PROCESSING; residual lease-recovery duplicate-send risk is documented.
      expect(doc!.status).toBe("PROCESSING");
      expect(doc!.metaMessageId ?? undefined).toBeUndefined();
      expect(warnSpy).toHaveBeenCalledWith(
        "WhatsApp provider accepted message but outbox SENT transition was not persisted",
        expect.objectContaining({
          code: "WHATSAPP_PROVIDER_ACCEPTED_SENT_PERSISTENCE_FAILED",
          jobId: job!._id,
          channel: "WHATSAPP",
          eventType: "ORDER_PLACED",
          providerMessageIdPresent: true,
          reconciliationRequired: true,
          reconciliationHoldPersisted: false,
          duplicateSendSuppressed: true,
        }),
      );
      expect(errorSpy).toHaveBeenCalledWith(
        "Reconciliation hold was not persisted; manual reconciliation required before any resend decision",
        expect.objectContaining({
          code: "WHATSAPP_PROVIDER_ACCEPTED_SENT_PERSISTENCE_FAILED",
          reconciliationHoldPersisted: false,
          duplicateSendSuppressed: true,
        }),
      );

      warnSpy.mockRestore();
      errorSpy.mockRestore();
    } finally {
      vi.unstubAllGlobals();
      if (prevToken === undefined) delete process.env.WHATSAPP_ACCESS_TOKEN;
      else process.env.WHATSAPP_ACCESS_TOKEN = prevToken;
      if (prevPhoneId === undefined) delete process.env.WHATSAPP_PHONE_NUMBER_ID;
      else process.env.WHATSAPP_PHONE_NUMBER_ID = prevPhoneId;
    }
  });

  it("does not send when consent is absent, denied, or withdrawn", async () => {
    const prevToken = process.env.WHATSAPP_ACCESS_TOKEN;
    const prevPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    process.env.WHATSAPP_ACCESS_TOKEN = "test-token";
    process.env.WHATSAPP_PHONE_NUMBER_ID = "1234567890";

    try {
      await enqueueNotification(baseJob);
      const job = await claimJob("worker-1");

      await processJob(job!);

      const doc = await NotificationOutbox.findById(job!._id).lean();
      expect(doc!.status).toBe("SKIPPED");
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
      if (prevToken === undefined) delete process.env.WHATSAPP_ACCESS_TOKEN;
      else process.env.WHATSAPP_ACCESS_TOKEN = prevToken;
      if (prevPhoneId === undefined) delete process.env.WHATSAPP_PHONE_NUMBER_ID;
      else process.env.WHATSAPP_PHONE_NUMBER_ID = prevPhoneId;
    }
  });

  it("does not send when only marketing consent is granted (transactional consent required)", async () => {
    await WhatsAppConsent.create({
      phone: "919840916058",
      status: "DENIED",
      marketingStatus: "GRANTED",
      source: "MARKETING_OPT_IN",
    });

    const prevToken = process.env.WHATSAPP_ACCESS_TOKEN;
    const prevPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    process.env.WHATSAPP_ACCESS_TOKEN = "test-token";
    process.env.WHATSAPP_PHONE_NUMBER_ID = "1234567890";

    try {
      await enqueueNotification(baseJob);
      const job = await claimJob("worker-1");
      await processJob(job!);
      const doc = await NotificationOutbox.findById(job!._id).lean();
      expect(doc!.status).toBe("SKIPPED");
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
      if (prevToken === undefined) delete process.env.WHATSAPP_ACCESS_TOKEN;
      else process.env.WHATSAPP_ACCESS_TOKEN = prevToken;
      if (prevPhoneId === undefined) delete process.env.WHATSAPP_PHONE_NUMBER_ID;
      else process.env.WHATSAPP_PHONE_NUMBER_ID = prevPhoneId;
    }
  });

  it("dead-letters PAYMENT_FAILED jobs when template is disabled/unapproved (fail-closed)", async () => {
    await WhatsAppConsent.create({
      phone: "919840916058",
      status: "GRANTED",
      source: "CHECKOUT",
    });

    const prevToken = process.env.WHATSAPP_ACCESS_TOKEN;
    const prevPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    process.env.WHATSAPP_ACCESS_TOKEN = "test-token";
    process.env.WHATSAPP_PHONE_NUMBER_ID = "1234567890";

    try {
      await enqueueNotification({
        idempotencyKey: "whatsapp:order1:payment-failed:order_fail_1",
        channel: "WHATSAPP",
        recipient: "919840916058",
        templateName: "payment_failed",
        params: ["Ravi", "SV-FAIL-001", "https://example.com/track"],
        eventType: "PAYMENT_FAILED",
        orderNumber: "SV-FAIL-001",
      });
      const job = await claimJob("worker-1");
      expect(job).not.toBeNull();
      await processJob(job!);
      const doc = await NotificationOutbox.findById(job!._id).lean();
      expect(doc!.status).toBe("DEAD_LETTER");
      expect(String(doc!.lastError ?? "")).toMatch(/Template validation failed/);
      expect(String(doc!.lastError ?? "")).toMatch(/TEMPLATE_DISABLED|TEMPLATE_NOT_APPROVED/);
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
      if (prevToken === undefined) delete process.env.WHATSAPP_ACCESS_TOKEN;
      else process.env.WHATSAPP_ACCESS_TOKEN = prevToken;
      if (prevPhoneId === undefined) delete process.env.WHATSAPP_PHONE_NUMBER_ID;
      else process.env.WHATSAPP_PHONE_NUMBER_ID = prevPhoneId;
    }
  });

  it("rejects incorrect event + template combination (event-aware validation)", async () => {
    await WhatsAppConsent.create({
      phone: "919840916058",
      status: "GRANTED",
      source: "CHECKOUT",
    });

    const prevToken = process.env.WHATSAPP_ACCESS_TOKEN;
    const prevPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    process.env.WHATSAPP_ACCESS_TOKEN = "test-token";
    process.env.WHATSAPP_PHONE_NUMBER_ID = "1234567890";

    try {
      await enqueueNotification({
        ...baseJob,
        idempotencyKey: "mismatch-event-template",
        eventType: "ORDER_PLACED",
        templateName: "payment_received",
        params: ["Ravi", "SV-123", "499", "https://example.com/track"],
      });
      const job = await claimJob("worker-1");
      expect(job).not.toBeNull();
      await processJob(job!);
      const doc = await NotificationOutbox.findById(job!._id).lean();
      expect(doc!.status).toBe("DEAD_LETTER");
      expect(String(doc!.lastError ?? "")).toMatch(/Template validation failed/);
      // Fail-closed: with registry reconciliation, disabled templates may be rejected before event-mismatch check.
      expect(String(doc!.lastError ?? "")).toMatch(/TEMPLATE_NOT_FOUND|not registered for event|TEMPLATE_DISABLED|TEMPLATE_NOT_APPROVED/);
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
      if (prevToken === undefined) delete process.env.WHATSAPP_ACCESS_TOKEN;
      else process.env.WHATSAPP_ACCESS_TOKEN = prevToken;
      if (prevPhoneId === undefined) delete process.env.WHATSAPP_PHONE_NUMBER_ID;
      else process.env.WHATSAPP_PHONE_NUMBER_ID = prevPhoneId;
    }
  });

  it("fails closed when outbox job is missing internal business event type", async () => {
    await WhatsAppConsent.create({
      phone: "919840916058",
      status: "GRANTED",
      source: "CHECKOUT",
    });

    const prevToken = process.env.WHATSAPP_ACCESS_TOKEN;
    const prevPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    process.env.WHATSAPP_ACCESS_TOKEN = "test-token";
    process.env.WHATSAPP_PHONE_NUMBER_ID = "1234567890";

    try {
      const created = await NotificationOutbox.create({
        idempotencyKey: "missing-event",
        channel: "WHATSAPP",
        status: "PENDING",
        recipient: "919840916058",
        templateName: "order_received",
        params: ["Ravi", "SV-123", "499", "PLACED", "https://example.com/track"],
        eventType: "ORDER_PLACED",
        attemptCount: 0,
        maxAttempts: 5,
        nextRetryAt: new Date(),
        orderNumber: "SV-123",
      });
      await NotificationOutbox.collection.updateOne(
        { _id: created._id },
        { $set: { eventType: "" } },
      );

      const job = await claimJob("worker-1");
      expect(job).not.toBeNull();
      await processJob(job!);
      const doc = await NotificationOutbox.findById(job!._id).lean();
      expect(doc!.status).toBe("DEAD_LETTER");
      expect(String(doc!.lastError ?? "")).toMatch(/MISSING_EVENT/);
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
      if (prevToken === undefined) delete process.env.WHATSAPP_ACCESS_TOKEN;
      else process.env.WHATSAPP_ACCESS_TOKEN = prevToken;
      if (prevPhoneId === undefined) delete process.env.WHATSAPP_PHONE_NUMBER_ID;
      else process.env.WHATSAPP_PHONE_NUMBER_ID = prevPhoneId;
    }
  });

  it("fails closed for unknown internal business event type", async () => {
    await WhatsAppConsent.create({
      phone: "919840916058",
      status: "GRANTED",
      source: "CHECKOUT",
    });

    const prevToken = process.env.WHATSAPP_ACCESS_TOKEN;
    const prevPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    process.env.WHATSAPP_ACCESS_TOKEN = "test-token";
    process.env.WHATSAPP_PHONE_NUMBER_ID = "1234567890";

    try {
      await enqueueNotification({
        ...baseJob,
        idempotencyKey: "unknown-event",
        eventType: "SOMETHING_UNKNOWN",
      });
      const job = await claimJob("worker-1");
      expect(job).not.toBeNull();
      await processJob(job!);
      const doc = await NotificationOutbox.findById(job!._id).lean();
      expect(doc!.status).toBe("DEAD_LETTER");
      expect(String(doc!.lastError ?? "")).toMatch(/UNKNOWN_EVENT/);
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
      if (prevToken === undefined) delete process.env.WHATSAPP_ACCESS_TOKEN;
      else process.env.WHATSAPP_ACCESS_TOKEN = prevToken;
      if (prevPhoneId === undefined) delete process.env.WHATSAPP_PHONE_NUMBER_ID;
      else process.env.WHATSAPP_PHONE_NUMBER_ID = prevPhoneId;
    }
  });

  it("continues sending supported STATUS_CHANGED template mappings with correct event-aware validation", async () => {
    await WhatsAppConsent.create({
      phone: "919840916058",
      status: "GRANTED",
      source: "CHECKOUT",
    });

    const prevToken = process.env.WHATSAPP_ACCESS_TOKEN;
    const prevPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    process.env.WHATSAPP_ACCESS_TOKEN = "test-token";
    process.env.WHATSAPP_PHONE_NUMBER_ID = "1234567890";
    setTemplateRegistryState("order_ready", true, "APPROVED");

    try {
      await enqueueNotification({
        idempotencyKey: "status-ready-ok",
        channel: "WHATSAPP",
        recipient: "919840916058",
        templateName: "order_ready",
        params: ["Ravi", "SV-123", "https://example.com/track"],
        eventType: "STATUS_CHANGED",
        orderNumber: "SV-123",
      });
      const job = await claimJob("worker-1");
      expect(job).not.toBeNull();
      await processJob(job!);
      const doc = await NotificationOutbox.findById(job!._id).lean();
      expect(doc!.status).toBe("SENT");
      expect(fetchMock).toHaveBeenCalledOnce();
    } finally {
      setTemplateRegistryState("order_ready", false, "NOT_SUBMITTED");
      vi.unstubAllGlobals();
      if (prevToken === undefined) delete process.env.WHATSAPP_ACCESS_TOKEN;
      else process.env.WHATSAPP_ACCESS_TOKEN = prevToken;
      if (prevPhoneId === undefined) delete process.env.WHATSAPP_PHONE_NUMBER_ID;
      else process.env.WHATSAPP_PHONE_NUMBER_ID = prevPhoneId;
    }
  });

  it("fail-closes when internal APPROVED template lacks verifiable Meta approval evidence", async () => {
    await WhatsAppConsent.create({
      phone: "919840916058",
      status: "GRANTED",
      source: "CHECKOUT",
    });

    const prevToken = process.env.WHATSAPP_ACCESS_TOKEN;
    const prevPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    process.env.WHATSAPP_ACCESS_TOKEN = "test-token";
    process.env.WHATSAPP_PHONE_NUMBER_ID = "1234567890";
    const def = WHATSAPP_TEMPLATE_REGISTRY.find((t) => t.templateName === "order_received") as any;
    const prevEnabled = def.enabled;
    const prevApproval = def.approvalState;
    const prevEvidence = def.metaApprovalEvidence;
    def.enabled = true;
    def.approvalState = "APPROVED";
    delete def.metaApprovalEvidence;

    try {
      await enqueueNotification(baseJob);
      const job = await claimJob("worker-1");
      expect(job).not.toBeNull();
      await processJob(job!);
      const doc = await NotificationOutbox.findById(job!._id).lean();
      expect(doc!.status).toBe("DEAD_LETTER");
      expect(String(doc!.lastError)).toContain("META_APPROVAL_EVIDENCE_MISSING");
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      def.enabled = prevEnabled;
      def.approvalState = prevApproval;
      if (prevEvidence === undefined) delete def.metaApprovalEvidence;
      else def.metaApprovalEvidence = prevEvidence;
      vi.unstubAllGlobals();
      if (prevToken === undefined) delete process.env.WHATSAPP_ACCESS_TOKEN;
      else process.env.WHATSAPP_ACCESS_TOKEN = prevToken;
      if (prevPhoneId === undefined) delete process.env.WHATSAPP_PHONE_NUMBER_ID;
      else process.env.WHATSAPP_PHONE_NUMBER_ID = prevPhoneId;
    }
  });

  it("fail-closes RESCHEDULE_PROPOSED placeholder (D20-08-E NOT DECIDED, no enablement)", async () => {
    await WhatsAppConsent.create({
      phone: "919840916058",
      status: "GRANTED",
      source: "CHECKOUT",
    });

    const prevToken = process.env.WHATSAPP_ACCESS_TOKEN;
    const prevPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    process.env.WHATSAPP_ACCESS_TOKEN = "test-token";
    process.env.WHATSAPP_PHONE_NUMBER_ID = "1234567890";

    try {
      await enqueueNotification({
        idempotencyKey: "status-reschedule-proposed-fail-closed",
        channel: "WHATSAPP",
        recipient: "919840916058",
        templateName: "order_reschedule_proposed",
        params: ["Ravi", "SV-123", "22 Nov 2026 10:00 AM IST", "https://example.com/track"],
        eventType: "STATUS_CHANGED",
        orderNumber: "SV-123",
      });
      const job = await claimJob("worker-1");
      expect(job).not.toBeNull();

      await processJob(job!);

      const doc = await NotificationOutbox.findById(job!._id).lean();
      expect(doc!.status).toBe("DEAD_LETTER");
      expect(String(doc!.lastError)).toContain("Template validation failed");
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
      if (prevToken === undefined) delete process.env.WHATSAPP_ACCESS_TOKEN;
      else process.env.WHATSAPP_ACCESS_TOKEN = prevToken;
      if (prevPhoneId === undefined) delete process.env.WHATSAPP_PHONE_NUMBER_ID;
      else process.env.WHATSAPP_PHONE_NUMBER_ID = prevPhoneId;
    }
  });

  it("dead-letters permanently when WhatsApp is not configured", async () => {
    const prevToken = process.env.WHATSAPP_ACCESS_TOKEN;
    const prevPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    delete process.env.WHATSAPP_ACCESS_TOKEN;
    delete process.env.WHATSAPP_PHONE_NUMBER_ID;

    await WhatsAppConsent.create({
      phone: "919840916058",
      status: "GRANTED",
      source: "CHECKOUT",
    });

    try {
      await enqueueNotification({ ...baseJob, maxAttempts: 3 });
      const job = await claimJob("worker-1");

      await processJob(job!);

      const doc = await NotificationOutbox.findById(job!._id).lean();
      expect(doc!.status).toBe("DEAD_LETTER");
    } finally {
      if (prevToken === undefined) delete process.env.WHATSAPP_ACCESS_TOKEN;
      else process.env.WHATSAPP_ACCESS_TOKEN = prevToken;
      if (prevPhoneId === undefined) delete process.env.WHATSAPP_PHONE_NUMBER_ID;
      else process.env.WHATSAPP_PHONE_NUMBER_ID = prevPhoneId;
    }
  });

  it("handles EMAIL channel", async () => {
    process.env.WHATSAPP_ACCESS_TOKEN = "test-token";
    process.env.WHATSAPP_PHONE_NUMBER_ID = "1234567890";

    const emailInput: {
      idempotencyKey: string;
      channel: "EMAIL";
      recipient: string;
      templateName?: string;
      params: string[];
      eventType: string;
      orderNumber?: string;
    } = {
      idempotencyKey: "email-event-002",
      channel: "EMAIL",
      recipient: "customer@example.com",
      params: [
        "customer@example.com",
        "Ravi",
        "SV-123",
        "ORDER_PLACED",
        "PLACED",
        "Order details",
        "evt-002",
      ],
      eventType: "ORDER_PLACED",
    };

    await enqueueNotification(emailInput);
    const job = await claimJob("worker-1");
    expect(job).not.toBeNull();

    await processJob(job!);

    const doc = await NotificationOutbox.findById(job!._id).lean();
    // Brevo not configured -> email send fails -> RETRYING or DEAD_LETTER
    expect(["RETRYING", "DEAD_LETTER"]).toContain(doc!.status);
  });
});

describe("reconciliation hold (BLB-35, DB-backed)", () => {
  beforeEach(() => {
    setTemplateRegistryState("order_received", true, "APPROVED");
  });
  afterEach(() => {
    setTemplateRegistryState("order_received", false, "NOT_SUBMITTED");
    vi.restoreAllMocks();
  });

  it("transitions provider-accepted SENT-persist failure to RECONCILIATION_REQUIRED and preserves provider message ID", async () => {
    await WhatsAppConsent.create({ phone: "919840916058", status: "GRANTED", source: "CHECKOUT" });
    const prevToken = process.env.WHATSAPP_ACCESS_TOKEN;
    const prevPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ messages: [{ id: "wamid.RECON-1" }] }),
    });
    vi.stubGlobal("fetch", fetchMock);
    process.env.WHATSAPP_ACCESS_TOKEN = "test-token";
    process.env.WHATSAPP_PHONE_NUMBER_ID = "1234567890";

    const originalUpdateOne = NotificationOutbox.updateOne.bind(NotificationOutbox);
    let sentUpdateAttempts = 0;
    const updateSpy = vi.spyOn(NotificationOutbox, "updateOne").mockImplementation((async (filter: any, update: any, ...rest: any[]) => {
      if (filter?.status === "PROCESSING" && update?.$set?.status === "SENT") {
        sentUpdateAttempts += 1;
        return { acknowledged: true, matchedCount: 1, modifiedCount: 0, upsertedCount: 0, upsertedId: null } as any;
      }
      return originalUpdateOne(filter, update, ...rest);
    }) as any);

    try {
      await enqueueNotification(baseJob);
      const job = await claimJob("worker-1");
      expect(job).not.toBeNull();

      await processJob(job!);

      expect(fetchMock).toHaveBeenCalledOnce();
      expect(sentUpdateAttempts).toBe(1);
      const doc = await NotificationOutbox.findById(job!._id).lean();
      expect(doc!.status).toBe("RECONCILIATION_REQUIRED");
      expect(doc!.metaMessageId).toBe("wamid.RECON-1");
      expect(doc!.reconciliationCode).toBe("WHATSAPP_PROVIDER_ACCEPTED_SENT_PERSISTENCE_FAILED");
      expect(doc!.providerAcceptedAt).toBeTruthy();
      expect(doc!.reconciliationDetectedAt).toBeTruthy();
      expect(doc!.workerId).toBeUndefined();
      expect(doc!.leaseExpiresAt).toBeUndefined();
      expect(updateSpy).toHaveBeenCalled();
    } finally {
      updateSpy.mockRestore();
      vi.unstubAllGlobals();
      if (prevToken === undefined) delete process.env.WHATSAPP_ACCESS_TOKEN;
      else process.env.WHATSAPP_ACCESS_TOKEN = prevToken;
      if (prevPhoneId === undefined) delete process.env.WHATSAPP_PHONE_NUMBER_ID;
      else process.env.WHATSAPP_PHONE_NUMBER_ID = prevPhoneId;
    }
  });

  it("does not claim or lease-recover RECONCILIATION_REQUIRED jobs", async () => {
    await enqueueNotification(baseJob);
    const job = await claimJob("worker-1");
    expect(job).not.toBeNull();
    await NotificationOutbox.updateOne(
      { _id: job!._id },
      {
        $set: {
          status: "RECONCILIATION_REQUIRED",
          reconciliationCode: "WHATSAPP_PROVIDER_ACCEPTED_SENT_PERSISTENCE_FAILED",
          reconciliationReason: "test",
          providerAcceptedAt: new Date(),
          reconciliationDetectedAt: new Date(),
          leaseExpiresAt: new Date(Date.now() - 60_000),
        },
      },
    );

    const recovered = await recoverExpiredLeases();
    expect(recovered).toBe(0);

    const claimed = await claimJob("worker-2");
    expect(claimed).toBeNull();

    const doc = await NotificationOutbox.findById(job!._id).lean();
    expect(doc!.status).toBe("RECONCILIATION_REQUIRED");
  });
});

describe("getOutboxStats", () => {
  it("returns counts by status", async () => {
    await enqueueNotification(baseJob);
    await enqueueNotification({ ...baseJob, idempotencyKey: "event-2" });
    await enqueueNotification({ ...baseJob, idempotencyKey: "event-3" });

    const stats = await getOutboxStats();
    expect(stats.PENDING).toBe(3);
  });
});
describe("AUTH-008 F3 email completion safety", () => {
  it("does not report SENT or retry when email provider accepted but markSent persistence fails (stale worker ownership)", async () => {
    const prevOtpSecret = process.env.OTP_SECRET;
    process.env.OTP_SECRET = "test-otp-secret-that-is-at-least-16-chars";
    const emailService = await import("../src/services/emailService.js");
    const sendSpy = vi.spyOn(emailService, "sendOtpEmail").mockResolvedValue({ ok: true } as any);

    try {
      const enc = (await import("../src/services/otpEmailEnvelope.js")).encryptRegistrationEmailPayload({
        email: "f3-stale@example.com",
        name: "F3 User",
        phone: "9000000201",
        password: "Secure1password",
        otp: "123456",
      });
      await enqueueNotification({
        idempotencyKey: "reg:f3-stale",
        channel: "EMAIL",
        recipient: "f3-stale@example.com",
        params: [enc],
        eventType: "REGISTRATION_OTP",
      });
      const job = await claimJob("worker-f3-a");
      expect(job).not.toBeNull();

      // Simulate lease loss: another worker now owns the row.
      await NotificationOutbox.updateOne({ _id: job!._id }, { $set: { workerId: "worker-f3-b" } });

      await processJob(job!);

      const stored = await NotificationOutbox.findById(job!._id).lean();
      // Stale worker must not overwrite newer worker state and must not send when ownership is lost.
      expect(stored?.status).toBe("PROCESSING");
      expect(stored?.workerId).toBe("worker-f3-b");
      expect(sendSpy).not.toHaveBeenCalled();
    } finally {
      sendSpy.mockRestore();
      if (prevOtpSecret === undefined) delete process.env.OTP_SECRET;
      else process.env.OTP_SECRET = prevOtpSecret;
    }
  });

  it("persists reconciliation hold when email accepted but markSent throws (worker still owns job)", async () => {
    const prevOtpSecret = process.env.OTP_SECRET;
    process.env.OTP_SECRET = "test-otp-secret-that-is-at-least-16-chars";
    const emailService = await import("../src/services/emailService.js");
    const sendSpy = vi.spyOn(emailService, "sendOtpEmail").mockResolvedValue({ ok: true } as any);
    const originalUpdateOne = NotificationOutbox.updateOne.bind(NotificationOutbox);
    let threwOnce = false;
    const updateSpy = vi.spyOn(NotificationOutbox, "updateOne").mockImplementation((async (filter: any, update: any, ...rest: any[]) => {
      if (!threwOnce && filter?.status === "PROCESSING" && update?.$set?.status === "SENT") {
        threwOnce = true;
        throw new Error("simulated markSent db failure");
      }
      return (originalUpdateOne as any)(filter, update, ...rest);
    }) as any);

    try {
      const enc = (await import("../src/services/otpEmailEnvelope.js")).encryptRegistrationEmailPayload({
        email: "f3-throw@example.com",
        name: "F3 User",
        phone: "9000000202",
        password: "Secure1password",
        otp: "123456",
      });
      await enqueueNotification({
        idempotencyKey: "reg:f3-throw",
        channel: "EMAIL",
        recipient: "f3-throw@example.com",
        params: [enc],
        eventType: "REGISTRATION_OTP",
      });
      const job = await claimJob("worker-f3-c");
      expect(job).not.toBeNull();

      await processJob(job!);

      const stored = await NotificationOutbox.findById(job!._id).lean();
      expect(stored?.status).toBe("RECONCILIATION_REQUIRED");
      expect(stored?.reconciliationCode).toBe("EMAIL_PROVIDER_ACCEPTED_SENT_PERSISTENCE_FAILED");
      expect((stored?.params ?? [])).toEqual([]); // F7: clear encrypted payload on terminal reconciliation
      expect(sendSpy).toHaveBeenCalledTimes(1);
      expect(threwOnce).toBe(true);
    } finally {
      updateSpy.mockRestore();
      sendSpy.mockRestore();
      if (prevOtpSecret === undefined) delete process.env.OTP_SECRET;
      else process.env.OTP_SECRET = prevOtpSecret;
    }
  });
});

describe("AUTH-008 F8 registration payload validation", () => {
  it("F8: rejects decrypted registration payload with invalid phone and makes no writes", async () => {
    const prevOtpSecret = process.env.OTP_SECRET;
    process.env.OTP_SECRET = "test-otp-secret-that-is-at-least-16-chars";
    const emailService = await import("../src/services/emailService.js");
    const sendSpy = vi.spyOn(emailService, "sendOtpEmail").mockResolvedValue({ ok: true } as any);
    try {
      const enc = (await import("../src/services/otpEmailEnvelope.js")).encryptRegistrationEmailPayload({
        email: "f8-bad@example.com",
        name: "F8 User",
        phone: "12345",
        password: "Secure1password",
        otp: "123456",
      });
      await enqueueNotification({ idempotencyKey: "reg:f8-bad", channel: "EMAIL", recipient: "f8-bad@example.com", params: [enc], eventType: "REGISTRATION_OTP" });
      const job = await claimJob("worker-f8");
      expect(job).not.toBeNull();
      await processJob(job!);
      const stored = await NotificationOutbox.findById(job!._id).lean();
      expect(["RETRYING","DEAD_LETTER"]).toContain(stored?.status);
      expect(sendSpy).not.toHaveBeenCalled();
      const { PendingRegistration } = await import("../src/models/PendingRegistration.js");
      const { OtpSession } = await import("../src/models/OtpSession.js");
      expect(await PendingRegistration.countDocuments({ email: "f8-bad@example.com" })).toBe(0);
      expect(await OtpSession.countDocuments({ identifier: "f8-bad@example.com" })).toBe(0);
    } finally {
      sendSpy.mockRestore();
      if (prevOtpSecret === undefined) delete process.env.OTP_SECRET; else process.env.OTP_SECRET = prevOtpSecret;
    }
  });
});

describe("AUTH-008 F4 ambiguous delivery / worker recovery", () => {
  const prevOtpSecret = process.env.OTP_SECRET;
  const prevEmailBlocked = process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED;
  const prevUatSafe = process.env.UAT_SAFE_MODE;
  beforeEach(() => {
    process.env.OTP_SECRET = "test-otp-secret-that-is-at-least-16-chars";
    process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED = "false";
    process.env.UAT_SAFE_MODE = "false";
    vi.restoreAllMocks();
  });
  afterEach(() => {
    if (prevOtpSecret === undefined) delete process.env.OTP_SECRET; else process.env.OTP_SECRET = prevOtpSecret;
    if (prevEmailBlocked === undefined) delete process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED; else process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED = prevEmailBlocked;
    if (prevUatSafe === undefined) delete process.env.UAT_SAFE_MODE; else process.env.UAT_SAFE_MODE = prevUatSafe;
  });

  async function setupRegistrationJob(email: string, key: string, phone = "9000000999") {
    const { encryptRegistrationEmailPayload } = await import("../src/services/otpEmailEnvelope.js");
    const enc = encryptRegistrationEmailPayload({ email, name: "F4 User", phone, password: "Secure1password", otp: "123456" });
    await enqueueNotification({ idempotencyKey: key, channel: "EMAIL", recipient: email, params: [enc], eventType: "REGISTRATION_OTP" });
    const job = await claimJob("worker-f4");
    expect(job).not.toBeNull();
    return { job: job!, enc };
  }

  it("crash after OTP session creation but before delivery marker: retry sends same OTP once (no duplicate pre-send)", async () => {
    const email = "f4-crash-before-marker@example.com";
    const { job } = await setupRegistrationJob(email, "reg:f4-crash-before-marker");
    const { PendingRegistration } = await import("../src/models/PendingRegistration.js");
    const { OtpSession } = await import("../src/models/OtpSession.js");
    const { createOtpSession } = await import("../src/services/otpService.js");
    await PendingRegistration.create({ email, name: "F4 User", phone: "9000000999", passwordHash: "hash", expiresAt: new Date(Date.now()+600000), sourceIdempotencyKey: job.idempotencyKey });
    await createOtpSession(email, "REGISTER", "123456");
    // simulate crash before marker: lease expires, no deliveryAttemptedAt
    await NotificationOutbox.updateOne({ _id: job._id }, { $set: { status: "PENDING", nextRetryAt: new Date(0) }, $unset: { workerId: "", leaseExpiresAt: "", deliveryAttemptedAt: "" } });
    vi.restoreAllMocks();
    const emailService = await import("../src/services/emailService.js");
    const sendSpy = vi.spyOn(emailService, "sendOtpEmail").mockResolvedValue({ ok: true } as any);
    const reclaimed = await claimJob("worker-f4b");
    expect(reclaimed).not.toBeNull();
    await processJob(reclaimed!);
    const stored = await NotificationOutbox.findById(job._id).lean();
    expect(stored?.status).toBe("SENT");
    expect(sendSpy).toHaveBeenCalledTimes(1);
    expect(sendSpy).toHaveBeenCalledWith(email, "123456", "REGISTER");
    expect(await OtpSession.countDocuments({ identifier: email, purpose: "REGISTER", consumed: false })).toBe(1);
  });

  it("crash after delivery marker but before provider invocation: reclaimed attempt reconciles (no blind resend)", async () => {
    const email = "f4-marker-before-send@example.com";
    const { job } = await setupRegistrationJob(email, "reg:f4-marker-before-send");
    const { PendingRegistration } = await import("../src/models/PendingRegistration.js");
    const { OtpSession } = await import("../src/models/OtpSession.js");
    const { createOtpSession } = await import("../src/services/otpService.js");
    await PendingRegistration.create({ email, name: "F4 User", phone: "9000000998", passwordHash: "hash", expiresAt: new Date(Date.now()+600000), sourceIdempotencyKey: job.idempotencyKey });
    await createOtpSession(email, "REGISTER", "123456");
    await NotificationOutbox.updateOne({ _id: job._id }, { $set: { status: "PENDING", nextRetryAt: new Date(0), deliveryAttemptedAt: new Date() }, $unset: { workerId: "", leaseExpiresAt: "" } });
    vi.restoreAllMocks();
    const emailService = await import("../src/services/emailService.js");
    const sendSpy = vi.spyOn(emailService, "sendOtpEmail").mockResolvedValue({ ok: true } as any);
    const reclaimed = await claimJob("worker-f4c");
    await processJob(reclaimed!);
    const stored = await NotificationOutbox.findById(job._id).lean();
    expect(stored?.status).toBe("RECONCILIATION_REQUIRED");
    expect(stored?.reconciliationCode).toBe("REGISTRATION_EMAIL_DELIVERY_OUTCOME_AMBIGUOUS");
    expect((stored?.params ?? [])).toEqual([]);
    expect(sendSpy).not.toHaveBeenCalled();
  });

  it("provider timeout/exception after invocation: marker retained, no SENT, reclaimed worker reconciles with no second provider call (F4)", async () => {
    const email = "f4-timeout-ambiguous@example.com";
    const { job } = await setupRegistrationJob(email, "reg:f4-timeout-ambiguous", "9000000971");
    const prevKey = process.env.BREVO_API_KEY;
    process.env.BREVO_API_KEY = "test-brevo-key";
    process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED = "false";
    process.env.UAT_SAFE_MODE = "false";
    const fetchMock = vi.fn().mockRejectedValueOnce(Object.assign(new Error("The operation was aborted"), { name: "AbortError" }));
    vi.stubGlobal("fetch", fetchMock);
    try {
      await processJob(job!);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const { OtpSession } = await import("../src/models/OtpSession.js");
      expect(await OtpSession.countDocuments({ identifier: email, purpose: "REGISTER", consumed: false })).toBe(1);
      const stored = await NotificationOutbox.findById(job._id).lean();
      expect(stored?.status).toBe("RECONCILIATION_REQUIRED");
      expect(stored?.status).not.toBe("SENT");
      expect(stored?.reconciliationCode).toBe("REGISTRATION_EMAIL_DELIVERY_OUTCOME_AMBIGUOUS");
      expect(stored?.reconciliationReason).toContain("automatic resend suppressed");
      expect(stored?.deliveryAttemptedAt).toBeTruthy();
      expect((stored?.params ?? [])).toEqual([]);
      const reclaimed = await claimJob("worker-f4-timeout-reclaim");
      expect(reclaimed).toBeNull();
      expect(fetchMock).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
      if (prevKey === undefined) delete process.env.BREVO_API_KEY; else process.env.BREVO_API_KEY = prevKey;
    }
  });

  it("definite provider non-acceptance (HTTP rejected): marker cleared, job retries, same OTP retained (F4)", async () => {
    const email = "f4-rejected@example.com";
    const { job } = await setupRegistrationJob(email, "reg:f4-rejected", "9000000972");
    const prevKey = process.env.BREVO_API_KEY;
    process.env.BREVO_API_KEY = "test-brevo-key";
    process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED = "false";
    process.env.UAT_SAFE_MODE = "false";
    const fetchMock = vi.fn().mockResolvedValueOnce({ ok: false, status: 400, json: async () => ({}) } as any);
    vi.stubGlobal("fetch", fetchMock);
    try {
      await processJob(job!);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      let stored = await NotificationOutbox.findById(job._id).lean();
      expect(stored?.status).toBe("RETRYING");
      expect(stored?.deliveryAttemptedAt).toBeFalsy();
      expect((stored?.params ?? []).length).toBe(1);

      await NotificationOutbox.updateOne({ _id: job._id }, { $set: { nextRetryAt: new Date(0) } });
      const reclaimed = await claimJob("worker-f4-rejected-reclaim");
      fetchMock.mockResolvedValueOnce({ ok: true, status: 202, json: async () => ({}) } as any);
      await processJob(reclaimed!);
      stored = await NotificationOutbox.findById(job._id).lean();
      expect(stored?.status).toBe("SENT");
      expect(fetchMock).toHaveBeenCalledTimes(2);
    } finally {
      vi.unstubAllGlobals();
      if (prevKey === undefined) delete process.env.BREVO_API_KEY; else process.env.BREVO_API_KEY = prevKey;
    }
  });

  it("connection reset/transport exception after invocation: ambiguous fail-safe (no resend, reconcile) (F4)", async () => {
    const email = "f4-reset@example.com";
    const { job } = await setupRegistrationJob(email, "reg:f4-reset", "9000000973");
    const prevKey = process.env.BREVO_API_KEY;
    process.env.BREVO_API_KEY = "test-brevo-key";
    process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED = "false";
    process.env.UAT_SAFE_MODE = "false";
    const fetchMock = vi.fn().mockRejectedValueOnce(Object.assign(new Error("ECONNRESET"), { code: "ECONNRESET" }));
    vi.stubGlobal("fetch", fetchMock);
    try {
      await processJob(job!);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const stored = await NotificationOutbox.findById(job._id).lean();
      expect(stored?.status).toBe("RECONCILIATION_REQUIRED");
      expect(stored?.reconciliationCode).toBe("REGISTRATION_EMAIL_DELIVERY_OUTCOME_AMBIGUOUS");
      expect(stored?.deliveryAttemptedAt).toBeTruthy();
      expect((stored?.params ?? [])).toEqual([]);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
      if (prevKey === undefined) delete process.env.BREVO_API_KEY; else process.env.BREVO_API_KEY = prevKey;
    }
  });

  it("ambiguous timeout + reconciliation persist failure: no unsafe retry/SENT, lease recovery reconciles (F4)", async () => {
    const email = "f4-ambig-hold-fail@example.com";
    const { job } = await setupRegistrationJob(email, "reg:f4-ambig-hold-fail", "9000000974");
    const prevKey = process.env.BREVO_API_KEY;
    process.env.BREVO_API_KEY = "test-brevo-key";
    process.env.EMAIL_EXTERNAL_DELIVERY_BLOCKED = "false";
    process.env.UAT_SAFE_MODE = "false";
    const fetchMock = vi.fn().mockRejectedValueOnce(new Error("timeout"));
    vi.stubGlobal("fetch", fetchMock);
    const realUpdateOne = NotificationOutbox.updateOne.bind(NotificationOutbox);
    let threwHold = false;
    const updateSpy = vi.spyOn(NotificationOutbox, "updateOne").mockImplementation((async (filter: any, update: any, options?: any) => {
      if (update?.$set?.status === "RECONCILIATION_REQUIRED" && update?.$set?.reconciliationCode === "REGISTRATION_EMAIL_DELIVERY_OUTCOME_AMBIGUOUS") {
        threwHold = true;
        throw new Error("hold persist failed");
      }
      return realUpdateOne(filter, update, options);
    }) as any);
    try {
      await processJob(job!);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(threwHold).toBe(true);
      let stored = await NotificationOutbox.findById(job._id).lean();
      expect(stored?.status).toBe("PROCESSING");
      expect(stored?.deliveryAttemptedAt).toBeTruthy();

      updateSpy.mockRestore();
      await NotificationOutbox.updateOne({ _id: job._id }, { $set: { leaseExpiresAt: new Date(Date.now() - 1000) } });
      const recovered = await recoverExpiredLeases();
      expect(recovered).toBe(1);
      const reclaimed = await claimJob("worker-f4-ambig-hold-reclaim");
      expect(reclaimed).not.toBeNull();
      await processJob(reclaimed!);
      stored = await NotificationOutbox.findById(job._id).lean();
      expect(stored?.status).toBe("RECONCILIATION_REQUIRED");
      expect(stored?.reconciliationCode).toBe("REGISTRATION_EMAIL_DELIVERY_OUTCOME_AMBIGUOUS");
      expect(fetchMock).toHaveBeenCalledTimes(1);
    } finally {
      updateSpy.mockRestore();
      vi.unstubAllGlobals();
      if (prevKey === undefined) delete process.env.BREVO_API_KEY; else process.env.BREVO_API_KEY = prevKey;
    }
  });

  it("reconciliation-hold persistence failure leaves job for lease recovery; next attempt reconciles (no resend)", async () => {
    const email = "f4-hold-fail@example.com";
    const { job } = await setupRegistrationJob(email, "reg:f4-hold-fail");
    const { PendingRegistration } = await import("../src/models/PendingRegistration.js");
    const { OtpSession } = await import("../src/models/OtpSession.js");
    const { createOtpSession } = await import("../src/services/otpService.js");
    await PendingRegistration.create({ email, name: "F4 User", phone: "9000000997", passwordHash: "hash", expiresAt: new Date(Date.now()+600000), sourceIdempotencyKey: job.idempotencyKey });
    await createOtpSession(email, "REGISTER", "123456");
    await NotificationOutbox.updateOne({ _id: job._id }, { $set: { deliveryAttemptedAt: new Date() } });
    vi.restoreAllMocks();
    const emailService = await import("../src/services/emailService.js");
    const sendSpy = vi.spyOn(emailService, "sendOtpEmail").mockResolvedValue({ ok: true } as any);
    // force reconciliation hold to fail (DB update throws) by spying on updateOne
    const realUpdateOne = NotificationOutbox.updateOne.bind(NotificationOutbox);
    let threwHold = false;
    const updateSpy = vi.spyOn(NotificationOutbox, "updateOne").mockImplementation((async (filter: any, update: any, options?: any) => {
      if (update?.$set?.status === "RECONCILIATION_REQUIRED" && update?.$set?.reconciliationCode === "REGISTRATION_EMAIL_DELIVERY_OUTCOME_AMBIGUOUS") {
        threwHold = true;
        throw new Error("hold persist failed");
      }
      return realUpdateOne(filter, update, options);
    }) as any);
    await processJob(job!);
    updateSpy.mockRestore();
    expect(threwHold).toBe(true);
    expect(sendSpy).not.toHaveBeenCalled();
    let stored = await NotificationOutbox.findById(job._id).lean();
    expect(stored?.status).toBe("PROCESSING"); // returned safely, no markFailed/retry overwrite
    // simulate lease expiry + recovery + reclaim
    await NotificationOutbox.updateOne({ _id: job._id }, { $set: { leaseExpiresAt: new Date(Date.now() - 1000) } });
    const recovered = await recoverExpiredLeases();
    expect(recovered).toBe(1);
    const reclaimed = await claimJob("worker-f4f");
    expect(reclaimed).not.toBeNull();
    await processJob(reclaimed!);
    stored = await NotificationOutbox.findById(job._id).lean();
    expect(stored?.status).toBe("RECONCILIATION_REQUIRED");
    expect(stored?.reconciliationCode).toBe("REGISTRATION_EMAIL_DELIVERY_OUTCOME_AMBIGUOUS");
  });

  it("stale worker cannot clear marker/state owned by newer worker (ownership guard)", async () => {
    const email = "f4-stale@example.com";
    const { job } = await setupRegistrationJob(email, "reg:f4-stale");
    // simulate newer worker ownership
    await NotificationOutbox.updateOne({ _id: job._id }, { $set: { workerId: "worker-newer", deliveryAttemptedAt: new Date() } });
    const staleResult = await markFailed(job._id, "worker-f4", "err");
    expect(staleResult).toBe("stale");
    const staleSent = await markSent(job._id, "worker-f4", undefined, true);
    expect(staleSent).toBe(false);
    const stored = await NotificationOutbox.findById(job._id).lean();
    expect(stored?.status).toBe("PROCESSING");
    expect(stored?.workerId).toBe("worker-newer");
    expect(stored?.deliveryAttemptedAt).toBeTruthy();
    expect((stored?.params ?? []).length).toBe(1);
  });
});

describe("SEC-040 PASSWORD_RESET_OTP ambiguous delivery hardening", () => {
  beforeEach(() => {
    process.env.BREVO_API_KEY = "test-brevo-key";
    process.env.BREVO_SENDER_EMAIL = "sender@example.com";
    process.env.OTP_SECRET = "test-otp-secret-that-is-at-least-16-chars";
  });
  afterEach(() => {
    delete process.env.BREVO_API_KEY;
    delete process.env.BREVO_SENDER_EMAIL;
    delete process.env.OTP_SECRET;
    vi.restoreAllMocks();
  });

  async function setupPasswordResetJob(email: string, key = "pwd-reset:1", otp = "654321") {
    const { User } = await import("../src/models/User.js");
    await User.create({ name: "Reset User", email, passwordHash: "hash" });
    const { encryptOtpEmailPayload } = await import("../src/services/otpEmailEnvelope.js");
    const enc = encryptOtpEmailPayload(email, otp);
    await enqueueNotification({ idempotencyKey: key, channel: "EMAIL", recipient: email, params: [enc], eventType: "PASSWORD_RESET_OTP" });
    const job = await claimJob("worker-pr");
    expect(job).not.toBeNull();
    return { job: job!, enc, otp };
  }

  it("ambiguous timeout after provider invocation: reconciliation, no retry (SEC-040)", async () => {
    const email = "pr-timeout@example.com";
    const { job } = await setupPasswordResetJob(email, "pwd-reset-timeout");
    const fetchMock = vi.fn().mockRejectedValueOnce(Object.assign(new Error("The operation was aborted"), { name: "AbortError" }));
    vi.stubGlobal("fetch", fetchMock);
    await processJob(job);
    const stored = await NotificationOutbox.findById(job._id).lean();
    expect(stored?.status).toBe("RECONCILIATION_REQUIRED");
    expect(stored?.reconciliationCode).toBe("PASSWORD_RESET_EMAIL_DELIVERY_OUTCOME_AMBIGUOUS");
    expect(stored?.deliveryAttemptedAt).toBeTruthy();
    expect((stored?.params ?? []).length).toBe(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const sessions = await (await import("../src/models/OtpSession.js")).OtpSession.find({ identifier: email, purpose: "PASSWORD_RESET" }).lean();
    expect(sessions).toHaveLength(1);
  });

  it("connection reset/transport ambiguity: reconciliation, no retry (SEC-040)", async () => {
    const email = "pr-reset@example.com";
    const { job } = await setupPasswordResetJob(email, "pwd-reset-conn");
    const fetchMock = vi.fn().mockRejectedValueOnce(Object.assign(new Error("ECONNRESET"), { code: "ECONNRESET" }));
    vi.stubGlobal("fetch", fetchMock);
    await processJob(job);
    const stored = await NotificationOutbox.findById(job._id).lean();
    expect(stored?.status).toBe("RECONCILIATION_REQUIRED");
    expect(stored?.reconciliationCode).toBe("PASSWORD_RESET_EMAIL_DELIVERY_OUTCOME_AMBIGUOUS");
    expect(stored?.deliveryAttemptedAt).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("definite provider rejection: safe retry using the same OTP (SEC-040)", async () => {
    const email = "pr-reject@example.com";
    const { job, otp } = await setupPasswordResetJob(email, "pwd-reset-reject", "111222");
    const emailService = await import("../src/services/emailService.js");
    const sendSpy = vi.spyOn(emailService, "sendOtpEmail")
      .mockResolvedValueOnce({ ok: false, reason: "provider_rejected" } as any)
      .mockResolvedValueOnce({ ok: true } as any);
    await processJob(job);
    let stored = await NotificationOutbox.findById(job._id).lean();
    expect(stored?.status).toBe("RETRYING");
    expect(stored?.deliveryAttemptedAt).toBeFalsy();
    expect((stored?.params ?? []).length).toBe(1); // payload retained for retry
    await NotificationOutbox.updateOne({ _id: job._id }, { $set: { status: "PENDING", nextRetryAt: new Date(0) }, $unset: { workerId: "", leaseExpiresAt: "" } });
    const reclaimed = await claimJob("worker-pr2");
    await processJob(reclaimed!);
    stored = await NotificationOutbox.findById(job._id).lean();
    expect(stored?.status).toBe("SENT");
    expect(sendSpy).toHaveBeenCalledTimes(2);
    expect(sendSpy.mock.calls[0]![1]).toBe(otp);
    expect(sendSpy.mock.calls[1]![1]).toBe(otp);
  });

  it("provider accepted but markSent persistence fails: reconciliation, no resend (SEC-040)", async () => {
    const email = "pr-marksent-fail@example.com";
    const { job } = await setupPasswordResetJob(email, "pwd-reset-marksent");
    const emailService = await import("../src/services/emailService.js");
    vi.spyOn(emailService, "sendOtpEmail").mockResolvedValue({ ok: true } as any);
    const realUpdateOne = NotificationOutbox.updateOne.bind(NotificationOutbox);
    const updateSpy = vi.spyOn(NotificationOutbox, "updateOne").mockImplementation((async (filter: any, update: any, options?: any) => {
      if (filter?._id && update?.$set?.status === "SENT") return { modifiedCount: 0 } as any;
      return realUpdateOne(filter, update, options);
    }) as any);
    await processJob(job);
    const stored = await NotificationOutbox.findById(job._id).lean();
    expect(stored?.status).toBe("RECONCILIATION_REQUIRED");
    expect(stored?.reconciliationCode).toBe("EMAIL_PROVIDER_ACCEPTED_SENT_PERSISTENCE_FAILED");
    expect((stored?.params ?? []).length).toBe(0);
    updateSpy.mockRestore();
  });

  it("worker crash/reclaim after marker creation: no blind resend (SEC-040)", async () => {
    const email = "pr-marker-crash@example.com";
    const { job } = await setupPasswordResetJob(email, "pwd-reset-marker-crash");
    const emailService = await import("../src/services/emailService.js");
    // simulate: session exists, marker set, then crash before provider response
    const { createOtpSession } = await import("../src/services/otpService.js");
    await createOtpSession(email, "PASSWORD_RESET", "654321");
    await NotificationOutbox.updateOne({ _id: job._id }, { $set: { deliveryAttemptedAt: new Date(), status: "PENDING", nextRetryAt: new Date(0) }, $unset: { workerId: "", leaseExpiresAt: "" } });
    const sendSpy = vi.spyOn(emailService, "sendOtpEmail").mockResolvedValue({ ok: true } as any);
    const reclaimed = await claimJob("worker-pr-reclaim");
    await processJob(reclaimed!);
    const stored = await NotificationOutbox.findById(job._id).lean();
    expect(stored?.status).toBe("RECONCILIATION_REQUIRED");
    expect(stored?.reconciliationCode).toBe("PASSWORD_RESET_EMAIL_DELIVERY_OUTCOME_AMBIGUOUS");
    expect(sendSpy).not.toHaveBeenCalled();
  });

  it("reconciliation persistence failure: safe recovery, no blind resend (SEC-040)", async () => {
    const email = "pr-reconcile-fail@example.com";
    const { job } = await setupPasswordResetJob(email, "pwd-reset-reconcile-fail");
    const fetchMock = vi.fn().mockRejectedValueOnce(Object.assign(new Error("The operation was aborted"), { name: "AbortError" }));
    vi.stubGlobal("fetch", fetchMock);
    const realUpdateOne = NotificationOutbox.updateOne.bind(NotificationOutbox);
    let blocked = false;
    const updateSpy = vi.spyOn(NotificationOutbox, "updateOne").mockImplementation((async (filter: any, update: any, options?: any) => {
      if (!blocked && filter?._id && update?.$set?.status === "RECONCILIATION_REQUIRED") {
        blocked = true;
        throw new Error("transient db error");
      }
      return realUpdateOne(filter, update, options);
    }) as any);
    await processJob(job);
    let stored = await NotificationOutbox.findById(job._id).lean();
    expect(stored?.status).toBe("PROCESSING");
    expect(stored?.deliveryAttemptedAt).toBeTruthy();
    // lease recovery / reclaim should reconcile (not resend)
    await NotificationOutbox.updateOne({ _id: job._id }, { $set: { leaseExpiresAt: new Date(Date.now() - 1000) } });
    await recoverExpiredLeases();
    const reclaimed = await claimJob("worker-pr-reclaim2");
    await processJob(reclaimed!);
    stored = await NotificationOutbox.findById(job._id).lean();
    expect(stored?.status).toBe("RECONCILIATION_REQUIRED");
    expect(stored?.reconciliationCode).toBe("PASSWORD_RESET_EMAIL_DELIVERY_OUTCOME_AMBIGUOUS");
    expect(fetchMock).toHaveBeenCalledTimes(1); // no second send
    updateSpy.mockRestore();
  });

  it("stale worker cannot overwrite newer state (ownership guard) (SEC-040)", async () => {
    const email = "pr-stale@example.com";
    const { job } = await setupPasswordResetJob(email, "pwd-reset-stale");
    await NotificationOutbox.updateOne({ _id: job._id }, { $set: { workerId: "worker-newer", deliveryAttemptedAt: new Date() } });
    const staleResult = await markFailed(job._id, "worker-pr", "err");
    expect(staleResult).toBe("stale");
    const staleSent = await markSent(job._id, "worker-pr", undefined, true);
    expect(staleSent).toBe(false);
    const stored = await NotificationOutbox.findById(job._id).lean();
    expect(stored?.status).toBe("PROCESSING");
    expect(stored?.workerId).toBe("worker-newer");
    expect(stored?.deliveryAttemptedAt).toBeTruthy();
  });

  it("retry does not invalidate unrelated-purpose OTP sessions (SEC-040)", async () => {
    const email = "pr-cross-purpose@example.com";
    const { job } = await setupPasswordResetJob(email, "pwd-reset-cross", "333444");
    const { createOtpSession } = await import("../src/services/otpService.js");
    const { OtpSession } = await import("../src/models/OtpSession.js");
    // unrelated active session for same identifier but different purpose
    await createOtpSession(email, "AUTH", "999999");
    const before = await OtpSession.findOne({ identifier: email, purpose: "AUTH", consumed: false }).lean();
    expect(before).toBeTruthy();
    const emailService = await import("../src/services/emailService.js");
    vi.spyOn(emailService, "sendOtpEmail")
      .mockResolvedValueOnce({ ok: false, reason: "provider_rejected" } as any)
      .mockResolvedValueOnce({ ok: true } as any);
    await processJob(job);
    // after first attempt (retry), AUTH session must still be active
    const mid = await OtpSession.findOne({ identifier: email, purpose: "AUTH", consumed: false }).lean();
    expect(mid).toBeTruthy();
    await NotificationOutbox.updateOne({ _id: job._id }, { $set: { status: "PENDING", nextRetryAt: new Date(0) }, $unset: { workerId: "", leaseExpiresAt: "" } });
    const reclaimed = await claimJob("worker-pr2");
    await processJob(reclaimed!);
    const after = await OtpSession.findOne({ identifier: email, purpose: "AUTH", consumed: false }).lean();
    expect(after).toBeTruthy();
  });

  it("existing OTP expiry, consumption and attempt limits remain intact (SEC-040)", async () => {
    const { createOtpSession, verifyOtp } = await import("../src/services/otpService.js");
    const { OtpSession } = await import("../src/models/OtpSession.js");
    const email = "pr-limits@example.com";
    await createOtpSession(email, "PASSWORD_RESET", "123456");
    // wrong attempts consume at limit
    expect(await verifyOtp(email, "000000", "PASSWORD_RESET")).toBe(false);
    expect(await verifyOtp(email, "000001", "PASSWORD_RESET")).toBe(false);
    expect(await verifyOtp(email, "000002", "PASSWORD_RESET")).toBe(false);
    // now consumed due to max attempts
    const session = await OtpSession.findOne({ identifier: email, purpose: "PASSWORD_RESET" }).sort({ createdAt: -1 }).lean();
    expect(session?.consumed).toBe(true);
    expect(session?.attempts).toBe(3);
    // correct OTP after consumption fails
    await createOtpSession(email, "PASSWORD_RESET", "222333");
    expect(await verifyOtp(email, "222333", "PASSWORD_RESET")).toBe(true);
    // single-use: second verify fails
    expect(await verifyOtp(email, "222333", "PASSWORD_RESET")).toBe(false);
  });

  it("suppressed and not_configured are definite non-acceptance: marker cleared, safe retry path (SEC-040)", async () => {
    const email = "pr-not-configured@example.com";
    const { job, otp } = await setupPasswordResetJob(email, "pwd-reset-notcfg", "777888");
    const emailService = await import("../src/services/emailService.js");
    const sendSpy = vi.spyOn(emailService, "sendOtpEmail")
      .mockResolvedValueOnce({ ok: false, reason: "not_configured" } as any)
      .mockResolvedValueOnce({ ok: false, reason: "suppressed" } as any)
      .mockResolvedValueOnce({ ok: true } as any);
    await processJob(job);
    let stored = await NotificationOutbox.findById(job._id).lean();
    expect(stored?.status).toBe("RETRYING");
    expect(stored?.deliveryAttemptedAt).toBeFalsy();
    await NotificationOutbox.updateOne({ _id: job._id }, { $set: { status: "PENDING", nextRetryAt: new Date(0) }, $unset: { workerId: "", leaseExpiresAt: "" } });
    const reclaimed1 = await claimJob("worker-pr-nc2");
    await processJob(reclaimed1!);
    stored = await NotificationOutbox.findById(job._id).lean();
    expect(stored?.status).toBe("RETRYING");
    expect(stored?.deliveryAttemptedAt).toBeFalsy();
    await NotificationOutbox.updateOne({ _id: job._id }, { $set: { status: "PENDING", nextRetryAt: new Date(0) }, $unset: { workerId: "", leaseExpiresAt: "" } });
    const reclaimed2 = await claimJob("worker-pr-nc3");
    await processJob(reclaimed2!);
    stored = await NotificationOutbox.findById(job._id).lean();
    expect(stored?.status).toBe("SENT");
    expect(sendSpy).toHaveBeenCalledTimes(3);
    expect(sendSpy.mock.calls.every((c) => c[1] === otp)).toBe(true);
  });
});
