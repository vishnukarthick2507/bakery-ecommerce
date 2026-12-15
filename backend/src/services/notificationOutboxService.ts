/*
|--------------------------------------------------------------------------
| NOTIFICATION OUTBOX SERVICE
|--------------------------------------------------------------------------
| Durable, restart-safe notification processing.
|
| Every customer notification is enqueued to the outbox before delivery.
*   Workers atomically claim pending jobs, process them with leases, and
|   recover expired leases after crashes. Failed deliveries are retried with
|   exponential backoff; exhausted jobs are dead-lettered.
|
| Multiple backend instances can run workers concurrently without processing
| the same job twice, thanks to MongoDB's atomic find-and-update.
*/

import bcrypt from "bcryptjs";
import {
  NotificationOutbox,
  type NotificationStatus,
  type NotificationChannel,
} from "../models/NotificationOutbox.js";
import { WhatsAppConsent } from "../models/WhatsAppConsent.js";
import { User } from "../models/User.js";
import { PendingRegistration } from "../models/PendingRegistration.js";
import { OtpSession } from "../models/OtpSession.js";
import { createOtpSession, generateOtp } from "./otpService.js";
import { hasValidTransactionalConsent } from "./whatsappConsentService.js";
import {
  isWhatsAppConfigured,
  sendWhatsAppTemplate,
} from "./whatsappService.js";
import { validateTemplateForSend } from "./whatsappTemplateRegistry.js";
import { sendCustomerOrderEmailOnce, sendOtpEmail, emitEmailSuppressionDiagnostic } from "./emailService.js";
import { decryptOtpEmailPayload, decryptRegistrationEmailPayload } from "./otpEmailEnvelope.js";
import { logger } from "../lib/logger.js";
import { isUatExternalSideEffectsBlocked } from "../config/uatSafeMode.js";
import { isStagingExternalSideEffectsBlocked } from "../config/stagingSafeMode.js";
import { logUatSuppressed } from "./uatSafetyLog.js";
import { isExternalEmailDeliveryBlocked } from "../config/emailDeliverySafety.js";

const REGISTRATION_PENDING_TTL_MS = 10 * 60 * 1000;
const PHONE_PATTERN = /^[6-9]\d{9}$/;
const PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d).+$/;

function validateRegistrationPayloadShape(payload: { email: string; name: string; phone: string; password: string; otp: string }): void {
  const name = payload.name.trim();
  if (name.length < 2 || name.length > 100) throw new Error("Invalid registration payload.");
  if (!PHONE_PATTERN.test(payload.phone)) throw new Error("Invalid registration payload.");
  if (payload.password.length < 8 || payload.password.length > 72 || !PASSWORD_PATTERN.test(payload.password)) {
    throw new Error("Invalid registration payload.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email) || payload.email.length > 254) {
    throw new Error("Invalid registration payload.");
  }
  if (!/^\d{6}$/.test(payload.otp)) throw new Error("Invalid registration payload.");
}

const DEFAULT_MAX_ATTEMPTS = 5;
const INITIAL_BACKOFF_MS = 5_000; // 5 seconds
const MAX_BACKOFF_MS = 4 * 60 * 60 * 1000; // 4 hours
const LEASE_TTL_MS = 5 * 60 * 1000; // 5 minutes

type OutboxJob = {
  _id: string;
  idempotencyKey: string;
  channel: NotificationChannel;
  status: NotificationStatus;
  recipient: string;
  templateName: string | undefined;
  params: string[];
  eventType: string;
  attemptCount: number;
  maxAttempts: number;
  nextRetryAt: Date;
  lastError: string | undefined;
  metaMessageId: string | undefined;
  workerId: string | undefined;
  leaseExpiresAt: Date | undefined;
  orderNumber: string | undefined;
  referenceNumber: string | undefined;
};

/**
 * Generates exponential backoff delay in milliseconds.
 */
function computeBackoffMs(attemptCount: number): number {
  const backoff = Math.min(INITIAL_BACKOFF_MS * 2 ** attemptCount, MAX_BACKOFF_MS);
  // Add jitter to prevent thundering herd.
  const jitter = Math.floor(Math.random() * backoff * 0.2);
  return backoff + jitter;
}

/**
 * Enqueues a notification to the outbox with persistent idempotency.
 *
 * The same business event (same idempotencyKey) is never enqueued twice,
 * even across server restarts or concurrent enqueue requests. Returns the
 * existing document if a duplicate is detected.
 *
 * Never throws: enqueue failures are logged and the caller continues.
 */
export async function enqueueNotification(input: {
  idempotencyKey: string;
  channel: NotificationChannel;
  recipient: string;
  templateName?: string;
  params?: string[];
  eventType: string;
  maxAttempts?: number;
  nextRetryAt?: Date;
  orderNumber?: string;
  referenceNumber?: string;
}): Promise<{ enqueued: boolean; duplicate: boolean }> {
  const {
    idempotencyKey,
    channel,
    recipient,
    templateName,
    params = [],
    eventType,
    maxAttempts = DEFAULT_MAX_ATTEMPTS,
    orderNumber,
    referenceNumber,
  } = input;

  try {
    const now = new Date();
    const existing = await NotificationOutbox.findOne({ idempotencyKey }).lean();

    if (existing) {
      return { enqueued: false, duplicate: true };
    }

    const outboxData: Record<string, unknown> = {
      idempotencyKey,
      channel,
      status: "PENDING",
      recipient,
      params,
      eventType,
      attemptCount: 0,
      maxAttempts,
      nextRetryAt: input.nextRetryAt ?? now,
      orderNumber,
      referenceNumber,
    };

    if (templateName !== undefined) {
      outboxData.templateName = templateName;
    }

    await NotificationOutbox.create(outboxData);

    return { enqueued: true, duplicate: false };
  } catch (error) {
    const mongoError = error as { code?: unknown; keyPattern?: Record<string, unknown>; keyValue?: Record<string, unknown> };
    const isDuplicateKey = mongoError?.code === 11000;
    const duplicateTargetsIdempotencyKey =
      Boolean(mongoError?.keyPattern && "idempotencyKey" in mongoError.keyPattern) ||
      Boolean(mongoError?.keyValue && "idempotencyKey" in mongoError.keyValue);

    if (isDuplicateKey && duplicateTargetsIdempotencyKey) {
      const existing = await NotificationOutbox.findOne({ idempotencyKey }).select("_id").lean();
      if (existing) {
        return { enqueued: false, duplicate: true };
      }
    }

    logger.error("Enqueue notification failed", {
      idempotencyKey,
      channel,
      error: error instanceof Error ? error.message : String(error),
    });
    return { enqueued: false, duplicate: false };
  }
}

/**
 * Atomically claims the next pending outbox job whose retry time has
 * arrived. Uses findOneAndUpdate so only one worker instance can claim
 * each job. Sets a lease that expires after LEASE_TTL_MS.
 *
 * Returns null if no job is available.
 */
export async function claimJob(workerId: string): Promise<OutboxJob | null> {
  const now = new Date();
  const leaseExpiresAt = new Date(now.getTime() + LEASE_TTL_MS);

  const job = await NotificationOutbox.findOneAndUpdate(
    {
      status: { $in: ["PENDING", "RETRYING"] },
      nextRetryAt: { $lte: now },
    },
    {
      $set: {
        status: "PROCESSING",
        workerId,
        leaseExpiresAt,
      },
      $inc: { attemptCount: 1 },
    },
    {
      returnDocument: "after",
      sort: { nextRetryAt: 1, createdAt: 1 },
    },
  ).lean();

  if (!job) return null;

  return {
    _id: job._id.toString(),
    idempotencyKey: job.idempotencyKey,
    channel: job.channel as NotificationChannel,
    status: job.status as NotificationStatus,
    recipient: job.recipient,
    templateName: (job.templateName ?? undefined) as string | undefined,
    params: job.params ?? [],
    eventType: job.eventType,
    attemptCount: job.attemptCount,
    maxAttempts: job.maxAttempts,
    nextRetryAt: job.nextRetryAt,
    lastError: (job.lastError ?? undefined) as string | undefined,
    metaMessageId: (job.metaMessageId ?? undefined) as string | undefined,
    workerId: (job.workerId ?? undefined) as string | undefined,
    leaseExpiresAt: (job.leaseExpiresAt ?? undefined) as Date | undefined,
    orderNumber: (job.orderNumber ?? undefined) as string | undefined,
    referenceNumber: (job.referenceNumber ?? undefined) as string | undefined,
  };
}

/**
 * Marks a claimed job as SENT (delivered successfully).
 * Enforces worker ownership so a reclaimed lease cannot be completed by a stale worker.
 */
export async function markSent(
  jobId: string,
  workerId: string,
  metaMessageId?: string,
  clearPayload = false,
): Promise<boolean> {
  const update: Record<string, unknown> = {
    $set: {
      status: "SENT",
      ...(metaMessageId ? { metaMessageId } : {}),
    },
    $unset: {
      workerId: "",
      leaseExpiresAt: "",
      ...(clearPayload ? { params: "" } : {}),
    },
  };

  const result = await NotificationOutbox.updateOne(
    { _id: jobId, status: "PROCESSING", workerId },
    update,
  );
  return (result.modifiedCount ?? 0) === 1;
}

/**
 * Marks a provider-accepted WhatsApp job as RECONCILIATION_REQUIRED when local SENT persistence fails.
 * This state is terminal for automatic processing: it must never be claimed, retried, or lease-recovered.
 * Enforces worker ownership to avoid mutating a reclaimed lease.
 */
export async function markReconciliationRequired(
  jobId: string,
  workerId: string,
  input: {
    reconciliationCode: string;
    reconciliationReason: string;
    providerAcceptedAt: Date;
    metaMessageId?: string;
  },
  clearPayload = false,
): Promise<boolean> {
  const now = new Date();
  const result = await NotificationOutbox.updateOne(
    { _id: jobId, status: "PROCESSING", workerId },
    {
      $set: {
        status: "RECONCILIATION_REQUIRED",
        reconciliationCode: input.reconciliationCode,
        reconciliationReason: input.reconciliationReason,
        providerAcceptedAt: input.providerAcceptedAt,
        reconciliationDetectedAt: now,
        lastError: `[${input.reconciliationCode}] ${input.reconciliationReason}`,
        ...(input.metaMessageId ? { metaMessageId: input.metaMessageId } : {}),
      },
      $unset: {
        workerId: "",
        leaseExpiresAt: "",
        ...(clearPayload ? { params: "" } : {}),
      },
    },
  );
  return (result.modifiedCount ?? 0) === 1;
}

/**
 * Marks a claimed job as SKIPPED when delivery must not be attempted
 * (e.g. missing, denied, or withdrawn WhatsApp consent).
 */
export async function markSkipped(
  jobId: string,
  workerId: string,
  reason: string,
): Promise<boolean> {
  const result = await NotificationOutbox.updateOne(
    { _id: jobId, status: "PROCESSING", workerId },
    {
      $set: {
        status: "SKIPPED",
        lastError: reason,
      },
      $unset: {
        workerId: "",
        leaseExpiresAt: "",
      },
    },
  );
  return (result.modifiedCount ?? 0) === 1;
}

/**
 * Marks a job as RETRYING with exponential backoff, or DEAD_LETTER if
 * maxAttempts is exhausted or the failure is permanent/non-retriable.
 * Enforces worker ownership so a reclaimed lease cannot be mutated by a stale worker.
 */
export async function markFailed(
  jobId: string,
  workerId: string,
  errorMessage: string,
  options?: { permanent?: boolean },
): Promise<"retried" | "dead_letter" | "stale"> {
  const job = await NotificationOutbox.findOne({ _id: jobId, status: "PROCESSING", workerId }).lean();

  if (!job) return "stale";

  const attemptsMade = job.attemptCount;
  const isExhausted = attemptsMade >= job.maxAttempts;
  const permanent = options?.permanent === true;

  if (permanent || isExhausted) {
    const result = await NotificationOutbox.updateOne(
      { _id: jobId, status: "PROCESSING", workerId },
      {
        $set: {
          status: "DEAD_LETTER",
          lastError: errorMessage,
        },
        $unset: {
          workerId: "",
          leaseExpiresAt: "",
          ...((job.eventType === "PASSWORD_RESET_OTP" || job.eventType === "REGISTRATION_OTP") ? { params: "" } : {}),
        },
      },
    );
    return (result.modifiedCount ?? 0) === 1 ? "dead_letter" : "stale";
  }

  const result = await NotificationOutbox.updateOne(
    { _id: jobId, status: "PROCESSING", workerId },
    {
      $set: {
        status: "RETRYING",
        nextRetryAt: new Date(Date.now() + computeBackoffMs(attemptsMade)),
        lastError: errorMessage,
      },
      $unset: {
        workerId: "",
        leaseExpiresAt: "",
      },
    },
  );
  return (result.modifiedCount ?? 0) === 1 ? "retried" : "stale";
}

/**
 * Releases a claimed job suppressed by UAT_SAFE_MODE without consuming retry
 * attempts and without marking it delivered. The job remains retryable for a
 * future non-UAT run.
 */
export async function releaseSuppressedJob(
  jobId: string,
  workerId: string,
  reason: string,
): Promise<boolean> {
  const result = await NotificationOutbox.updateOne(
    { _id: jobId, status: "PROCESSING", workerId },
    {
      $set: {
        status: "PENDING",
        lastError: reason,
        nextRetryAt: new Date(Date.now() + 60_000),
      },
      $inc: { attemptCount: -1 },
      $unset: {
        workerId: "",
        leaseExpiresAt: "",
      },
    },
  );
  return (result.modifiedCount ?? 0) === 1;
}

/**
 * Recovers jobs whose processing lease has expired (worker crashed).
 * Resets them to PENDING so they can be claimed again.
 */
export async function recoverExpiredLeases(): Promise<number> {
  const now = new Date();
  const result = await NotificationOutbox.updateMany(
    {
      status: "PROCESSING",
      leaseExpiresAt: { $lt: now },
    },
    {
      $set: {
        status: "PENDING",
      },
      $unset: {
        workerId: "",
        leaseExpiresAt: "",
      },
    },
  );

  const recovered = result.modifiedCount ?? 0;
  if (recovered > 0) {
    logger.info("Recovered expired outbox leases", { count: recovered });
  }

  return recovered;
}

const STATUS_CHANGED_TEMPLATE_TO_INTERNAL_EVENT: Record<string, string> = {
  order_confirmed: "STATUS_CHANGED_CONFIRMED",
  order_preparing: "STATUS_CHANGED_PREPARING",
  order_ready: "STATUS_CHANGED_READY",
  order_out_for_delivery: "STATUS_CHANGED_OUT_FOR_DELIVERY",
  order_completed: "STATUS_CHANGED_COMPLETED",
  // D20-08 placeholder: disabled/NOT_SUBMITTED in registry; D20-08-E wording NOT DECIDED.
  order_reschedule_proposed: "STATUS_CHANGED_RESCHEDULE_PROPOSED",
};

const DIRECT_EVENT_TYPE_TO_INTERNAL_EVENT: Record<string, string> = {
  ORDER_PLACED: "ORDER_PLACED",
  PAYMENT_CONFIRMED: "PAYMENT_CONFIRMED",
  CANCELLED: "CANCELLED",
  PAYMENT_FAILED: "PAYMENT_FAILED",
  RESCHEDULE_REQUESTED: "RESCHEDULE_REQUESTED",
  RESCHEDULE_ACCEPTED: "RESCHEDULE_ACCEPTED",
  RESCHEDULE_REJECTED: "RESCHEDULE_REJECTED",
  CUSTOM_CAKE_REQUEST_RECEIVED: "CUSTOM_CAKE_REQUEST_RECEIVED",
  CUSTOM_CAKE_QUOTE_PREPARED: "CUSTOM_CAKE_QUOTE_PREPARED",
  CUSTOM_CAKE_QUOTE_ACCEPTED: "CUSTOM_CAKE_QUOTE_ACCEPTED",
  CUSTOM_CAKE_QUOTE_DECLINED: "CUSTOM_CAKE_QUOTE_DECLINED",
  CUSTOM_CAKE_REQUEST_CLOSED: "CUSTOM_CAKE_REQUEST_CLOSED",
  CUSTOM_CAKE_CONVERTED_TO_ORDER: "CUSTOM_CAKE_CONVERTED_TO_ORDER",
};

function resolveWhatsAppInternalEventForValidation(
  job: Pick<OutboxJob, "eventType" | "templateName">,
):
  | { ok: true; internalEvent: string }
  | { ok: false; reason: "MISSING_EVENT" | "UNKNOWN_EVENT"; message: string } {
  const eventType = typeof job.eventType === "string" ? job.eventType.trim() : "";
  if (!eventType) {
    return { ok: false, reason: "MISSING_EVENT", message: "Outbox job is missing internal business event type" };
  }

  const direct = DIRECT_EVENT_TYPE_TO_INTERNAL_EVENT[eventType];
  if (direct) {
    return { ok: true, internalEvent: direct };
  }

  if (eventType === "STATUS_CHANGED") {
    const templateName = typeof job.templateName === "string" ? job.templateName.trim() : "";
    const internalEvent = templateName ? STATUS_CHANGED_TEMPLATE_TO_INTERNAL_EVENT[templateName] : undefined;
    if (internalEvent) {
      return { ok: true, internalEvent };
    }
    return {
      ok: false,
      reason: "UNKNOWN_EVENT",
      message: `Outbox job has unknown or unsupported STATUS_CHANGED template mapping (${templateName || "<missing template>"})`,
    };
  }

  return { ok: false, reason: "UNKNOWN_EVENT", message: `Outbox job has unknown internal business event type (${eventType})` };
}

/**
 * Processes a single outbox job: checks WhatsApp consent (for WhatsApp
 * channel), delivers via the appropriate channel, and marks sent/failed/skipped.
 *
 * Never throws: delivery failures are routed through markFailed.
 */
export async function processJob(job: OutboxJob): Promise<void> {
  const workerId = job.workerId;
  if (!workerId) {
    logger.error("Processed outbox job without workerId", { jobId: job._id });
    return;
  }

  // --- Staging/UAT safe-mode: block all external notification delivery centrally ---
  if (
    isUatExternalSideEffectsBlocked() ||
    isStagingExternalSideEffectsBlocked()
  ) {
    if (
      job.channel === "WHATSAPP" ||
      job.channel === "EMAIL"
    ) {
      logUatSuppressed(`notification_outbox.${job.channel.toLowerCase()}`, {
        eventType: job.eventType,
        jobId: job._id,
      });
      const released = await releaseSuppressedJob(
      job._id,
      workerId,
      `Suppressed in ${isUatExternalSideEffectsBlocked() ? "UAT_SAFE_MODE" : "STAGING_SAFE_MODE"}: external ${job.channel} delivery blocked (not sent, retry not consumed).`,
    );
    if (!released) {
      logger.warn("Failed to release a safety-mode-suppressed outbox job", { jobId: job._id, channel: job.channel });
    }
    return;
  }
}

  // --- WhatsApp consent/config/template enforcement (Phase A) ---
  if (job.channel === "WHATSAPP") {
    if (!isWhatsAppConfigured()) {
      // Permanent configuration error: do not retry indefinitely.
      await markFailed(
        job._id,
        workerId,
        "WhatsApp Cloud API is not configured (missing WHATSAPP_ACCESS_TOKEN or WHATSAPP_PHONE_NUMBER_ID)",
        { permanent: true },
      );
      return;
    }

    // Transactional WhatsApp notifications require explicit TRANSACTIONAL consent.
    const hasTransactionalConsent = await hasValidTransactionalConsent(job.recipient);
    if (!hasTransactionalConsent) {
      await markSkipped(job._id, workerId, "Skipped: WhatsApp transactional consent absent, denied, or withdrawn");
      return;
    }
  }

  // --- Deliver ---
  let delivered = false;
  let errorMessage = "";

  try {
    if (job.channel === "WHATSAPP") {
      // Final transactional consent check immediately before send to prevent bypass during processing.
      const consentStillGranted = await hasValidTransactionalConsent(job.recipient);
      if (!consentStillGranted) {
        await markSkipped(job._id, workerId, "Skipped: WhatsApp transactional consent absent, denied, or withdrawn");
        return;
      }

      const internalEventResolution = resolveWhatsAppInternalEventForValidation(job);
      if (!internalEventResolution.ok) {
        await markFailed(
          job._id,
          workerId,
          `Template validation failed: ${internalEventResolution.reason} - ${internalEventResolution.message}`,
          { permanent: true },
        );
        return;
      }

      const templateValidation = validateTemplateForSend({
        internalEvent: internalEventResolution.internalEvent,
        templateName: job.templateName ?? "",
        params: job.params,
        expectedCategory: "TRANSACTIONAL",
      });
      if (!templateValidation.ok) {
        await markFailed(
          job._id,
          workerId,
          `Template validation failed: ${templateValidation.reason} - ${templateValidation.message}`,
          { permanent: true },
        );
        return;
      }

      const sendResult = await sendWhatsAppTemplate({
        to: job.recipient,
        templateName: templateValidation.definition.templateName,
        params: templateValidation.normalizedParams,
      });
      delivered = sendResult.accepted;

      if (delivered) {
        let markedSent = false;
        let markSentError: unknown;
        try {
          markedSent = await markSent(job._id, workerId, sendResult.providerMessageId);
        } catch (error) {
          markSentError = error;
          markedSent = false;
        }
        if (!markedSent) {
          // Provider accepted the message, but the outbox could not be durably transitioned to SENT
          // (e.g. stale/reclaimed lease or DB update failure). Do not report failure/retry and do not resend.
          const reconciliationCode = "WHATSAPP_PROVIDER_ACCEPTED_SENT_PERSISTENCE_FAILED";
          const reconciliationReason =
            "Provider accepted WhatsApp message but local SENT persistence failed; automatic resend suppressed pending reconciliation.";
          const providerAcceptedAt = new Date();
          let reconciliationHoldPersisted = false;
          try {
            reconciliationHoldPersisted = await markReconciliationRequired(job._id, workerId, {
              reconciliationCode,
              reconciliationReason,
              providerAcceptedAt,
              ...(sendResult.providerMessageId ? { metaMessageId: sendResult.providerMessageId } : {}),
            });
          } catch (holdError) {
            reconciliationHoldPersisted = false;
            logger.error("Failed to persist reconciliation hold after provider-accepted SENT persistence failure", {
              code: reconciliationCode,
              jobId: job._id,
              idempotencyKey: job.idempotencyKey,
              channel: job.channel,
              eventType: job.eventType,
              templateName: job.templateName,
              workerId,
              providerMessageIdPresent: Boolean(sendResult.providerMessageId),
              reconciliationRequired: true,
              reconciliationHoldPersisted: false,
              duplicateSendSuppressed: true,
              ...(markSentError ? { markSentPersistError: markSentError instanceof Error ? markSentError.message : String(markSentError) } : {}),
              holdPersistError: holdError instanceof Error ? holdError.message : String(holdError),
            });
          }

          logger.warn("WhatsApp provider accepted message but outbox SENT transition was not persisted", {
            code: reconciliationCode,
            jobId: job._id,
            idempotencyKey: job.idempotencyKey,
            channel: job.channel,
            eventType: job.eventType,
            templateName: job.templateName,
            workerId,
            providerMessageIdPresent: Boolean(sendResult.providerMessageId),
            reconciliationRequired: true,
            reconciliationHoldPersisted,
            duplicateSendSuppressed: true,
            ...(markSentError ? { markSentPersistError: markSentError instanceof Error ? markSentError.message : String(markSentError) } : {}),
          });

          if (!reconciliationHoldPersisted) {
            logger.error("Reconciliation hold was not persisted; manual reconciliation required before any resend decision", {
              code: reconciliationCode,
              jobId: job._id,
              idempotencyKey: job.idempotencyKey,
              channel: job.channel,
              eventType: job.eventType,
              templateName: job.templateName,
              workerId,
              providerMessageIdPresent: Boolean(sendResult.providerMessageId),
              reconciliationRequired: true,
              reconciliationHoldPersisted: false,
              duplicateSendSuppressed: true,
              ...(markSentError ? { markSentPersistError: markSentError instanceof Error ? markSentError.message : String(markSentError) } : {}),
            });
          }
          return;
        }
      } else {
        errorMessage = `Delivery failed: ${job.channel} API did not accept message`;
        await markFailed(job._id, workerId, errorMessage);
      }
    } else if (job.channel === "EMAIL") {
      if (isExternalEmailDeliveryBlocked() && job.eventType !== "REGISTRATION_OTP") {
        emitEmailSuppressionDiagnostic("notification_outbox_email");
        logUatSuppressed("notification_outbox.email_delivery_blocked", {
          eventType: job.eventType,
          jobId: job._id,
        });
        const released = await releaseSuppressedJob(
          job._id,
          workerId,
          "Suppressed: external email delivery blocked (EMAIL_EXTERNAL_DELIVERY_BLOCKED=true; not sent, retry not consumed).",
        );
        if (!released) {
          logger.warn("Failed to release email-suppressed outbox job", {
            jobId: job._id,
            channel: job.channel,
          });
        }
        return;
      }

      if (job.eventType === "PASSWORD_RESET_OTP") {
        const encryptedOtp = job.params[0];
        if (!encryptedOtp) throw new Error("Password-reset email payload is missing.");
        const email = job.recipient.toLowerCase().trim();
        const user = await User.findOne({ email }).select("_id").lean();
        if (!user) {
          await markSent(job._id, workerId, undefined, true);
          return;
        }
        const otp = decryptOtpEmailPayload(job.recipient, encryptedOtp);

        // SEC-040: mirror registration F4 safety for password-reset delivery.
        // Reuse an active same-purpose session when present to avoid unnecessary recreation and
        // cross-purpose invalidation side effects. Create session before provider invocation.
        const existingOtpSession = await OtpSession.findOne({
          identifier: email,
          purpose: "PASSWORD_RESET",
          consumed: false,
          expiresAt: { $gt: new Date() },
        }).select("_id").lean();

        if (isExternalEmailDeliveryBlocked()) {
          if (!existingOtpSession) {
            await createOtpSession(email, "PASSWORD_RESET", otp);
          }
          emitEmailSuppressionDiagnostic("notification_outbox_password_reset_otp");
          logUatSuppressed("notification_outbox.password_reset_otp_suppressed", { jobId: job._id });
          await markSent(job._id, workerId, undefined, true);
          return;
        }

        const sessionExistedBefore = Boolean(existingOtpSession);
        if (!sessionExistedBefore) {
          await createOtpSession(email, "PASSWORD_RESET", otp);
        } else {
          const current = await NotificationOutbox.findOne({ _id: job._id, status: "PROCESSING", workerId })
            .select("deliveryAttemptedAt")
            .lean();
          if (current?.deliveryAttemptedAt) {
            // Ambiguous outcome: prior delivery attempt recorded (provider may have accepted). Do not blindly resend.
            let reconciliationHoldPersisted = false;
            try {
              reconciliationHoldPersisted = await markReconciliationRequired(job._id, workerId, {
                reconciliationCode: "PASSWORD_RESET_EMAIL_DELIVERY_OUTCOME_AMBIGUOUS",
                reconciliationReason: "OTP session exists and prior delivery attempt was recorded; automatic resend suppressed pending reconciliation.",
                providerAcceptedAt: new Date(),
              }, true);
            } catch (holdError) {
              logger.error("Failed to persist reconciliation hold for ambiguous password-reset delivery outcome", {
                code: "PASSWORD_RESET_EMAIL_DELIVERY_OUTCOME_AMBIGUOUS",
                jobId: job._id,
                idempotencyKey: job.idempotencyKey,
                workerId,
                reconciliationRequired: true,
                reconciliationHoldPersisted: false,
                duplicateSendSuppressed: true,
                holdPersistError: holdError instanceof Error ? holdError.message : String(holdError),
              });
              return;
            }
            if (!reconciliationHoldPersisted) {
              logger.warn("Ambiguous password-reset delivery outcome detected but reconciliation hold was not persisted", {
                code: "PASSWORD_RESET_EMAIL_DELIVERY_OUTCOME_AMBIGUOUS",
                jobId: job._id,
                idempotencyKey: job.idempotencyKey,
                workerId,
                reconciliationRequired: true,
                reconciliationHoldPersisted: false,
                duplicateSendSuppressed: true,
              });
            }
            return;
          }
          // Session exists but no delivery attempt recorded: crashed after session persist before attempt; safe to deliver same OTP.
        }

        const attemptMarked = await NotificationOutbox.updateOne(
          { _id: job._id, status: "PROCESSING", workerId },
          { $set: { deliveryAttemptedAt: new Date() } },
        );
        if ((attemptMarked.modifiedCount ?? 0) !== 1) {
          return;
        }

        const emailResult = await sendOtpEmail(email, otp, "PASSWORD_RESET");
        if (!emailResult.ok && emailResult.reason === "ambiguous") {
          // Ambiguous transport/timeout outcome: provider may have accepted. Do not clear marker, do not retry/resend.
          let reconciliationHoldPersisted = false;
          try {
            reconciliationHoldPersisted = await markReconciliationRequired(job._id, workerId, {
              reconciliationCode: "PASSWORD_RESET_EMAIL_DELIVERY_OUTCOME_AMBIGUOUS",
              reconciliationReason: "Provider invocation timed out or transport outcome was ambiguous; automatic resend suppressed pending reconciliation.",
              providerAcceptedAt: new Date(),
            }, true);
          } catch (holdError) {
            logger.error("Failed to persist reconciliation hold for ambiguous password-reset delivery outcome", {
              code: "PASSWORD_RESET_EMAIL_DELIVERY_OUTCOME_AMBIGUOUS",
              jobId: job._id,
              idempotencyKey: job.idempotencyKey,
              workerId,
              reconciliationRequired: true,
              reconciliationHoldPersisted: false,
              duplicateSendSuppressed: true,
              holdPersistError: holdError instanceof Error ? holdError.message : String(holdError),
            });
            return;
          }
          if (!reconciliationHoldPersisted) {
            logger.warn("Ambiguous password-reset delivery outcome detected but reconciliation hold was not persisted", {
              code: "PASSWORD_RESET_EMAIL_DELIVERY_OUTCOME_AMBIGUOUS",
              jobId: job._id,
              idempotencyKey: job.idempotencyKey,
              workerId,
              reconciliationRequired: true,
              reconciliationHoldPersisted: false,
              duplicateSendSuppressed: true,
            });
          }
          return;
        }

        delivered = emailResult.ok;
        if (!emailResult.ok) {
          // Definite non-acceptance only (provider_rejected / suppressed / not_configured). Clear attempt
          // marker so a safe same-OTP retry can re-attempt. Ambiguous outcomes return above.
          if (
            emailResult.reason === "provider_rejected" ||
            emailResult.reason === "suppressed" ||
            emailResult.reason === "not_configured"
          ) {
            await NotificationOutbox.updateOne(
              { _id: job._id, status: "PROCESSING", workerId },
              { $unset: { deliveryAttemptedAt: "" } },
            );
          } else {
            // Unknown non-ok classification: fail safe as ambiguous (no marker clear, no retry).
            let reconciliationHoldPersisted = false;
            try {
              reconciliationHoldPersisted = await markReconciliationRequired(job._id, workerId, {
                reconciliationCode: "PASSWORD_RESET_EMAIL_DELIVERY_OUTCOME_AMBIGUOUS",
                reconciliationReason: "Unknown provider outcome classification; automatic resend suppressed pending reconciliation.",
                providerAcceptedAt: new Date(),
              }, true);
            } catch {
              // leave for lease recovery; reclaimed worker will see marker+session and reconcile.
            }
            if (!reconciliationHoldPersisted) {
              logger.warn("Password-reset unknown delivery outcome but reconciliation hold was not persisted", {
                jobId: job._id,
                idempotencyKey: job.idempotencyKey,
                workerId,
              });
            }
            return;
          }
        }
      } else if (job.eventType === "REGISTRATION_OTP") {
        const encryptedPayload = job.params[0];
        if (!encryptedPayload) throw new Error("Registration email payload is missing.");
        const payload = decryptRegistrationEmailPayload(job.recipient, encryptedPayload);
        validateRegistrationPayloadShape(payload);
        const email = payload.email.toLowerCase().trim();
        const normalizedPhone = payload.phone;
        const otp = payload.otp; // deterministic for this workflow (stored encrypted in job payload)

        const existingUser = await User.findOne({ email }).select("_id").lean();
        if (existingUser) {
          await markSent(job._id, workerId, undefined, true);
          return;
        }

        const existingPending = await PendingRegistration.findOne({ email })
          .select("_id expiresAt sourceIdempotencyKey")
          .lean();
        let sameWorkflowPending = false;
        if (existingPending) {
          const sameWorkflow = existingPending.sourceIdempotencyKey === job.idempotencyKey;
          const pendingExpired = existingPending.expiresAt.getTime() <= Date.now();
          if (!sameWorkflow || pendingExpired) {
            await markSent(job._id, workerId, undefined, true);
            return;
          }
          sameWorkflowPending = true;
        } else {
          const existingPhoneUser = await User.findOne({ phone: normalizedPhone }).select("_id").lean();
          if (existingPhoneUser) {
            await markSent(job._id, workerId, undefined, true);
            return;
          }
          const existingPendingPhone = await PendingRegistration.findOne({ phone: normalizedPhone }).select("_id").lean();
          if (existingPendingPhone) {
            await markSent(job._id, workerId, undefined, true);
            return;
          }

          const passwordHash = await bcrypt.hash(payload.password, 12);
          try {
            await PendingRegistration.create({
              email,
              name: payload.name.trim(),
              phone: normalizedPhone,
              passwordHash,
              expiresAt: new Date(Date.now() + REGISTRATION_PENDING_TTL_MS),
              sourceIdempotencyKey: job.idempotencyKey,
            });
          } catch (err) {
            // Concurrent race: if same workflow already created pending, recover; otherwise NOOP.
            if (err && typeof err === "object" && "code" in err && (err as { code?: number }).code === 11000) {
              const raced = await PendingRegistration.findOne({ email }).select("_id expiresAt sourceIdempotencyKey").lean();
              if (!(raced && raced.sourceIdempotencyKey === job.idempotencyKey && raced.expiresAt.getTime() > Date.now())) {
                await markSent(job._id, workerId, undefined, true);
                return;
              }
              sameWorkflowPending = true;
            } else {
              throw err;
            }
          }
        }

        // At this point we have a same-workflow pending registration (created or recovered).
        const existingOtpSession = await OtpSession.findOne({
          identifier: email,
          purpose: "REGISTER",
          consumed: false,
          expiresAt: { $gt: new Date() },
        }).select("_id").lean();

        if (isExternalEmailDeliveryBlocked()) {
          if (!existingOtpSession) {
            await createOtpSession(email, "REGISTER", otp);
          }
          emitEmailSuppressionDiagnostic("notification_outbox_registration_otp");
          logUatSuppressed("notification_outbox.registration_otp_suppressed", { jobId: job._id });
          await markSent(job._id, workerId, undefined, true);
          return;
        }

        // F4: Persist OTP session before any external email delivery. Reuse same OTP from payload.
        const sessionExistedBefore = Boolean(existingOtpSession);
        if (!sessionExistedBefore) {
          await createOtpSession(email, "REGISTER", otp);
        } else {
          const current = await NotificationOutbox.findOne({ _id: job._id, status: "PROCESSING", workerId })
            .select("deliveryAttemptedAt")
            .lean();
          if (current?.deliveryAttemptedAt) {
            // Ambiguous outcome: prior delivery attempt recorded (provider may have accepted). Do not blindly resend.
            let reconciliationHoldPersisted = false;
            try {
              reconciliationHoldPersisted = await markReconciliationRequired(job._id, workerId, {
                reconciliationCode: "REGISTRATION_EMAIL_DELIVERY_OUTCOME_AMBIGUOUS",
                reconciliationReason: "OTP session exists and prior delivery attempt was recorded; automatic resend suppressed pending reconciliation.",
                providerAcceptedAt: new Date(),
              }, true);
            } catch (holdError) {
              logger.error("Failed to persist reconciliation hold for ambiguous registration delivery outcome", {
                code: "REGISTRATION_EMAIL_DELIVERY_OUTCOME_AMBIGUOUS",
                jobId: job._id,
                idempotencyKey: job.idempotencyKey,
                workerId,
                reconciliationRequired: true,
                reconciliationHoldPersisted: false,
                duplicateSendSuppressed: true,
                holdPersistError: holdError instanceof Error ? holdError.message : String(holdError),
              });
              return;
            }
            if (!reconciliationHoldPersisted) {
              logger.warn("Ambiguous registration delivery outcome detected but reconciliation hold was not persisted", {
                code: "REGISTRATION_EMAIL_DELIVERY_OUTCOME_AMBIGUOUS",
                jobId: job._id,
                idempotencyKey: job.idempotencyKey,
                workerId,
                reconciliationRequired: true,
                reconciliationHoldPersisted: false,
                duplicateSendSuppressed: true,
              });
            }
            return;
          }
          // Session exists but no delivery attempt recorded: crashed after session persist before attempt; safe to deliver same OTP.
        }

        const attemptMarked = await NotificationOutbox.updateOne(
          { _id: job._id, status: "PROCESSING", workerId },
          { $set: { deliveryAttemptedAt: new Date() } },
        );
        if ((attemptMarked.modifiedCount ?? 0) !== 1) {
          return;
        }

        const emailResult = await sendOtpEmail(email, otp, "REGISTER");
        if (!emailResult.ok && emailResult.reason === "ambiguous") {
          // Ambiguous transport/timeout outcome: provider may have accepted. Do not clear marker, do not retry/resend.
          let reconciliationHoldPersisted = false;
          try {
            reconciliationHoldPersisted = await markReconciliationRequired(job._id, workerId, {
              reconciliationCode: "REGISTRATION_EMAIL_DELIVERY_OUTCOME_AMBIGUOUS",
              reconciliationReason: "Provider invocation timed out or transport outcome was ambiguous; automatic resend suppressed pending reconciliation.",
              providerAcceptedAt: new Date(),
            }, true);
          } catch (holdError) {
            logger.error("Failed to persist reconciliation hold for ambiguous registration delivery outcome", {
              code: "REGISTRATION_EMAIL_DELIVERY_OUTCOME_AMBIGUOUS",
              jobId: job._id,
              idempotencyKey: job.idempotencyKey,
              workerId,
              reconciliationRequired: true,
              reconciliationHoldPersisted: false,
              duplicateSendSuppressed: true,
              holdPersistError: holdError instanceof Error ? holdError.message : String(holdError),
            });
            return;
          }
          if (!reconciliationHoldPersisted) {
            logger.warn("Ambiguous registration delivery outcome detected but reconciliation hold was not persisted", {
              code: "REGISTRATION_EMAIL_DELIVERY_OUTCOME_AMBIGUOUS",
              jobId: job._id,
              idempotencyKey: job.idempotencyKey,
              workerId,
              reconciliationRequired: true,
              reconciliationHoldPersisted: false,
              duplicateSendSuppressed: true,
            });
          }
          return;
        }

        delivered = emailResult.ok;
        if (!delivered) {
          // Provider explicitly did not accept; clear attempt marker so retry can re-attempt same OTP safely.
          await NotificationOutbox.updateOne(
            { _id: job._id, status: "PROCESSING", workerId },
            { $unset: { deliveryAttemptedAt: "" } },
          );
        }
      } else {
        // params: [recipient, customerName, orderNumber, event, status, details, eventId]
        const [recipient, customerName, orderNumber, event, status, details, eventId] = job.params;
        delivered = await sendCustomerOrderEmailOnce({
          recipient: recipient ?? job.recipient,
          customerName: customerName ?? "",
          orderNumber: orderNumber ?? "",
          event: (event ?? "ORDER_PLACED") as
            | "ORDER_PLACED"
            | "PAYMENT_CONFIRMED"
            | "STATUS_CHANGED"
            | "CANCELLED"
            | "RESCHEDULE_REQUESTED"
            | "RESCHEDULE_ACCEPTED"
            | "RESCHEDULE_REJECTED",
          status: status ?? "",
          details: details ?? "",
          eventId: eventId ?? job.idempotencyKey,
        });
      }

      if (delivered) {
        let markedSent = false;
        let markSentError: unknown;
        try {
          markedSent = await markSent(
            job._id,
            workerId,
            undefined,
            job.eventType === "PASSWORD_RESET_OTP" || job.eventType === "REGISTRATION_OTP",
          );
        } catch (error) {
          markSentError = error;
          markedSent = false;
        }

        if (!markedSent) {
          // Provider accepted/sent the email, but outbox SENT persistence failed (stale lease or DB error).
          // Do not report success and do not allow automatic retry/resend.
          const reconciliationCode = "EMAIL_PROVIDER_ACCEPTED_SENT_PERSISTENCE_FAILED";
          const reconciliationReason =
            "Provider accepted email but local SENT persistence failed; automatic resend suppressed pending reconciliation.";
          const providerAcceptedAt = new Date();
          let reconciliationHoldPersisted = false;
          try {
            reconciliationHoldPersisted = await markReconciliationRequired(job._id, workerId, {
              reconciliationCode,
              reconciliationReason,
              providerAcceptedAt,
            }, job.eventType === "PASSWORD_RESET_OTP" || job.eventType === "REGISTRATION_OTP");
          } catch (holdError) {
            logger.error("Failed to persist reconciliation hold after email provider-accepted SENT persistence failure", {
              code: reconciliationCode,
              jobId: job._id,
              idempotencyKey: job.idempotencyKey,
              channel: job.channel,
              eventType: job.eventType,
              workerId,
              reconciliationRequired: true,
              reconciliationHoldPersisted: false,
              duplicateSendSuppressed: true,
              ...(markSentError ? { markSentPersistError: markSentError instanceof Error ? markSentError.message : String(markSentError) } : {}),
              holdPersistError: holdError instanceof Error ? holdError.message : String(holdError),
            });
          }

          logger.warn("Email provider accepted message but outbox SENT transition was not persisted", {
            code: reconciliationCode,
            jobId: job._id,
            idempotencyKey: job.idempotencyKey,
            channel: job.channel,
            eventType: job.eventType,
            workerId,
            reconciliationRequired: true,
            reconciliationHoldPersisted,
            duplicateSendSuppressed: true,
            ...(markSentError ? { markSentPersistError: markSentError instanceof Error ? markSentError.message : String(markSentError) } : {}),
          });
          return;
        }
      } else {
        errorMessage = `Delivery failed: ${job.channel} API did not accept message`;
        await markFailed(job._id, workerId, errorMessage);
      }
    }

    if (job.channel === "WHATSAPP") {
      // WhatsApp handling above is terminal for this attempt (including safe early-return on
      // provider-accepted but non-persisted SENT transition) to avoid duplicate sends.
      return;
    }
  } catch (error) {
    errorMessage = job.eventType === "PASSWORD_RESET_OTP"
      ? "Password reset email delivery failed."
      : job.eventType === "REGISTRATION_OTP"
        ? "Registration email delivery failed."
        : error instanceof Error ? error.message : String(error);
    await markFailed(job._id, workerId, errorMessage);
  }

  logger.info("Processed outbox job", {
    jobId: job._id,
    channel: job.channel,
    status: delivered ? "SENT" : "FAILED",
    error: errorMessage,
  });
}

/**
 * Returns the count of jobs by status (for admin monitoring).
 */
export async function getOutboxStats(): Promise<Record<string, number>> {
  const stats = await NotificationOutbox.aggregate([
    { $group: { _id: "$status", count: { $sum: 1 } } },
  ]);
  const result: Record<string, number> = {};
  for (const entry of stats) {
    result[entry._id] = entry.count;
  }
  return result;
}
