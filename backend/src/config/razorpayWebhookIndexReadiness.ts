import mongoose from "mongoose";
import { RazorpayWebhookEvent } from "../models/RazorpayWebhookEvent.js";
import { logger } from "../lib/logger.js";

export type RazorpayWebhookIndexStatus = {
  ready: boolean;
  reason: string;
  checkedAt: string | null;
};

const REQUIRED_INDEX_KEY = { eventId: 1 } as const;

let status: RazorpayWebhookIndexStatus = {
  ready: false,
  reason: "not_checked",
  checkedAt: null,
};
// Monotonic token: only the latest readiness operation may mutate state.
let readinessGeneration = 0;

function isReadyConnection(): boolean {
  return mongoose.connection.readyState === 1;
}

function hasRequiredUniqueEventIdIndex(indexes: Array<Record<string, unknown>>): boolean {
  return indexes.some((index) => {
    const key = index.key as Record<string, unknown> | undefined;
    const unique = index.unique === true;
    const keyEntries = key ? Object.entries(key) : [];
    const matchesKey =
      keyEntries.length === 1 &&
      keyEntries[0]?.[0] === "eventId" &&
      Number(keyEntries[0]?.[1]) === 1;
    return unique && matchesKey;
  });
}

export function getRazorpayWebhookIndexStatus(): RazorpayWebhookIndexStatus {
  return { ...status };
}

function setStatusIfCurrent(
  generation: number,
  next: RazorpayWebhookIndexStatus,
): RazorpayWebhookIndexStatus {
  if (generation !== readinessGeneration) {
    return getRazorpayWebhookIndexStatus();
  }
  status = next;
  return getRazorpayWebhookIndexStatus();
}

export function markRazorpayWebhookIndexNotReady(reason: string): RazorpayWebhookIndexStatus {
  const generation = ++readinessGeneration;
  return setStatusIfCurrent(generation, {
    ready: false,
    reason,
    checkedAt: new Date().toISOString(),
  });
}

// Test-only helper (used by unit/integration tests to simulate readiness state).
// Production safety: never allow this helper to force readiness in production.
// Real readiness must come from read-only MongoDB unique-index verification.
export function setRazorpayWebhookIndexReady(ready: boolean): RazorpayWebhookIndexStatus {
  if (process.env.NODE_ENV === "production") {
    return markRazorpayWebhookIndexNotReady("test_helper_blocked_in_production");
  }
  const generation = ++readinessGeneration;
  return setStatusIfCurrent(generation, {
    ready,
    reason: ready ? "verified" : "not_ready",
    checkedAt: new Date().toISOString(),
  });
}

export async function refreshRazorpayWebhookIndexStatus(): Promise<RazorpayWebhookIndexStatus> {
  const generation = ++readinessGeneration;

  if (!isReadyConnection()) {
    return setStatusIfCurrent(generation, {
      ready: false,
      reason: "database_not_connected",
      checkedAt: new Date().toISOString(),
    });
  }

  try {
    // Read-only inspection of actual MongoDB index metadata.
    const indexes = (await RazorpayWebhookEvent.collection.indexes()) as Array<Record<string, unknown>>;
    if (generation !== readinessGeneration) {
      return getRazorpayWebhookIndexStatus();
    }
    if (!isReadyConnection()) {
      return setStatusIfCurrent(generation, {
        ready: false,
        reason: "database_not_connected",
        checkedAt: new Date().toISOString(),
      });
    }
    const ok = hasRequiredUniqueEventIdIndex(indexes);
    return setStatusIfCurrent(generation, {
      ready: ok,
      reason: ok ? "verified" : "missing_unique_eventid_index",
      checkedAt: new Date().toISOString(),
    });
  } catch (error) {
    // Never expose DB URI/credentials/secrets. Keep diagnostic sanitized.
    const name = error instanceof Error ? error.name : "Error";
    if (generation !== readinessGeneration) {
      return getRazorpayWebhookIndexStatus();
    }
    const next = setStatusIfCurrent(generation, {
      ready: false,
      reason: "index_inspection_failed",
      checkedAt: new Date().toISOString(),
    });
    logger.error("Razorpay webhook index readiness check failed", {
      reason: next.reason,
      errorName: name,
    });
    return next;
  }
}

export function isRazorpayWebhookIndexReady(): boolean {
  return status.ready;
}

export const RAZORPAY_WEBHOOK_REQUIRED_INDEX = REQUIRED_INDEX_KEY;
