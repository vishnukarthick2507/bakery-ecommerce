import mongoose from "mongoose";
import {
  assertUatSafeModeMongoTarget,
  getUatSafeModeStartupErrorMessage,
  isUatSafeModeEnabled,
} from "./uatSafeMode.js";
import {
  assertStagingSafeModeMongoTarget,
  getStagingSafeModeStartupErrorMessage,
  isStagingSafeModeEnabled,
} from "./stagingSafety.js";

function getSafetyModeErrorMessage(error: unknown): string {
  if (isUatSafeModeEnabled()) return getUatSafeModeStartupErrorMessage(error);
  if (isStagingSafeModeEnabled()) return getStagingSafeModeStartupErrorMessage(error);
  return error instanceof Error ? error.message : String(error);
}

export const connectDB = async (): Promise<void> => {
  try {
    const mongoURI = process.env.MONGODB_URI;

    if (isUatSafeModeEnabled() && isStagingSafeModeEnabled()) {
      throw new Error("UAT_SAFE_MODE and STAGING_SAFE_MODE cannot both be enabled.");
    }
    if (isUatSafeModeEnabled()) {
      assertUatSafeModeMongoTarget(mongoURI);
    }
    if (isStagingSafeModeEnabled()) {
      assertStagingSafeModeMongoTarget(mongoURI);
    }

    if (!mongoURI) {
      throw new Error("MONGODB_URI is not defined in .env");
    }

    await mongoose.connect(mongoURI, {
      serverSelectionTimeoutMS: 10000,
      connectTimeoutMS: 10000,
    });

    console.log("MongoDB connected successfully");
  } catch (error) {
    const safetyMode = isUatSafeModeEnabled() || isStagingSafeModeEnabled();
    console.error("MongoDB connection failed:", getSafetyModeErrorMessage(error));
    if (!safetyMode) {
      console.error(
        "Check that MONGODB_URI in backend/.env is correct and that this machine's IP is allowed in MongoDB Atlas (Network Access).",
      );
    }
    process.exit(1);
  }
};
