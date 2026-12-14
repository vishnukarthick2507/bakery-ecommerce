import mongoose from "mongoose";
import {
  assertUatSafeModeMongoTarget,
  getUatSafeModeStartupErrorMessage,
  isUatSafeModeEnabled,
} from "./uatSafeMode.js";
import {
  assertStagingSafeModeMongoTarget,
  isStagingSafeModeEnabled,
} from "./stagingSafeMode.js";
import { logger } from "../lib/logger.js";

/**
 * Connect to MongoDB. Normal mode degrades safely (no process.exit) so the
 * HTTP server can stay up and /health can report disconnected state.
 * In UAT_SAFE_MODE or STAGING_SAFE_MODE, target validation/connection safety
 * is enforced and failures throw a redacted-safe error for the caller to handle.
 */
export async function connectDB(): Promise<boolean> {
  // Resolve both safety flags once, before the guarded block. If a value is
  // invalid, that error propagates unchanged and can never replace the
  // original database error raised further below.
  const uatSafeMode = isUatSafeModeEnabled();
  const stagingSafeMode = isStagingSafeModeEnabled();

  try {
    const mongoURI = process.env.MONGODB_URI;

    if (uatSafeMode) {
      assertUatSafeModeMongoTarget(mongoURI);
    }

    if (stagingSafeMode) {
      assertStagingSafeModeMongoTarget(mongoURI);
    }

    if (!mongoURI) {
      logger.error("Database connection skipped: MONGODB_URI is not configured.");
      return false;
    }

    await mongoose.connect(mongoURI, {
      serverSelectionTimeoutMS: 10000,
      connectTimeoutMS: 10000,
    });

    logger.info("MongoDB connected successfully");
    return true;
  } catch (error) {
    if (uatSafeMode || stagingSafeMode) {
      // Keep the redacted message and keep the original error as the cause for
      // in-process diagnostics. Callers log only the message.
      const redacted = new Error(getUatSafeModeStartupErrorMessage(error));
      redacted.cause = error;
      throw redacted;
    }

    logger.error(
      "Database connection failed: " +
        (error instanceof Error ? error.message : String(error)) +
        ". Check MONGODB_URI and MongoDB Atlas Network Access. The HTTP server will keep running in degraded mode.",
    );
    return false;
  }
}
