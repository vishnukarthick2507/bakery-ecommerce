import mongoose, { Schema } from "mongoose";

/**
 * Durable idempotency/processing ledger for inbound Razorpay webhook events.
 *
 * Razorpay may deliver the same webhook more than once. The canonical event
 * identity is the verified request header `x-razorpay-event-id` (read only
 * after HMAC signature verification). This ledger prevents duplicate business
 * processing while allowing safe reclaim after failed or crashed processing.
 *
 * Notes:
 * - Do not store raw webhook payloads, signatures, secrets, or credentials.
 * - Do not use payment IDs as event IDs (one payment can emit multiple events).
 * - A crashed PROCESSING claim is recoverable only when a later delivery arrives
 *   and the lease has expired (no background worker in this task).
 */
export type RazorpayWebhookProcessingStatus =
  | "RECEIVED"
  | "PROCESSING"
  | "PROCESSED"
  | "FAILED";

const razorpayWebhookEventSchema = new Schema(
  {
    eventId: {
      type: String,
      required: true,
      trim: true,
      unique: true,
      index: true,
    },
    eventType: {
      type: String,
      required: true,
      trim: true,
    },
    razorpayOrderId: {
      type: String,
      trim: true,
    },
    razorpayPaymentId: {
      type: String,
      trim: true,
    },
    processingStatus: {
      type: String,
      enum: ["RECEIVED", "PROCESSING", "PROCESSED", "FAILED"],
      required: true,
      default: "RECEIVED",
      index: true,
    },
    attemptCount: {
      type: Number,
      required: true,
      default: 0,
    },
    receivedAt: {
      type: Date,
      required: true,
      default: () => new Date(),
    },
    processingStartedAt: {
      type: Date,
    },
    leaseExpiresAt: {
      type: Date,
    },
    processedAt: {
      type: Date,
    },
    lastError: {
      type: String,
      trim: true,
    },
  },
  { timestamps: true },
);

// Recovery lookup for expired PROCESSING / failed claims.
razorpayWebhookEventSchema.index(
  { processingStatus: 1, leaseExpiresAt: 1 },
  { name: "processingStatus_leaseExpiresAt_idx" },
);

export const RazorpayWebhookEvent = mongoose.model(
  "RazorpayWebhookEvent",
  razorpayWebhookEventSchema,
);
