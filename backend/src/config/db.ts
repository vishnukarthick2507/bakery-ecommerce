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
  try {
    const mongoURI = process.env.MONGODB_URI;

    if (isUatSafeModeEnabled()) {
      assertUatSafeModeMongoTarget(mongoURI);
    }

    if (isStagingSafeModeEnabled()) {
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
    if (isUatSafeModeEnabled() || isStagingSafeModeEnabled()) {
      throw new Error(getUatSafeModeStartupErrorMessage(error));
    }

    logger.error(
      "Database connection failed: " +
        (error instanceof Error ? error.message : String(error)) +
        ". Check MONGODB_URI and MongoDB Atlas Network Access. The HTTP server will keep running in degraded mode.",
    );
    return false;
  }
}
