import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { connectMock, infoMock, errorMock, isUatSafeModeEnabledMock, assertUatSafeModeMongoTargetMock, getUatSafeModeStartupErrorMessageMock } = vi.hoisted(() => ({
  connectMock: vi.fn(),
  infoMock: vi.fn(),
  errorMock: vi.fn(),
  isUatSafeModeEnabledMock: vi.fn(),
  assertUatSafeModeMongoTargetMock: vi.fn(),
  getUatSafeModeStartupErrorMessageMock: vi.fn(),
}));

vi.mock("mongoose", () => {
  const mongooseMock = {
    connect: connectMock,
  };
  return {
    default: mongooseMock,
    ...mongooseMock,
  };
});

vi.mock("../src/lib/logger.js", () => ({
  logger: {
    info: infoMock,
    error: errorMock,
  },
}));

vi.mock("../src/config/uatSafeMode.js", () => ({
  isUatSafeModeEnabled: isUatSafeModeEnabledMock,
  assertUatSafeModeMongoTarget: assertUatSafeModeMongoTargetMock,
  getUatSafeModeStartupErrorMessage: getUatSafeModeStartupErrorMessageMock,
}));

import { connectDB } from "../src/config/db.js";

describe("connectDB (shared DB connection helper)", () => {
  const originalMongoUri = process.env.MONGODB_URI;

  beforeEach(() => {
    vi.clearAllMocks();
    isUatSafeModeEnabledMock.mockReturnValue(false);
    assertUatSafeModeMongoTargetMock.mockReturnValue(undefined);
    getUatSafeModeStartupErrorMessageMock.mockImplementation((error: unknown) =>
      error instanceof Error ? `REDACTED:${error.message}` : "REDACTED:unknown",
    );
  });

  afterEach(() => {
    if (originalMongoUri === undefined) {
      delete process.env.MONGODB_URI;
    } else {
      process.env.MONGODB_URI = originalMongoUri;
    }
    vi.restoreAllMocks();
  });

  it("returns false and logs when MONGODB_URI is missing in normal mode", async () => {
    delete process.env.MONGODB_URI;

    const result = await connectDB();

    expect(result).toBe(false);
    expect(connectMock).not.toHaveBeenCalled();
    expect(errorMock).toHaveBeenCalledWith(
      "Database connection skipped: MONGODB_URI is not configured.",
    );
    expect(infoMock).not.toHaveBeenCalled();
  });

  it("connects and returns true on success", async () => {
    process.env.MONGODB_URI = "mongodb://example.test:27017/test-db";
    connectMock.mockResolvedValueOnce(undefined);

    const result = await connectDB();

    expect(result).toBe(true);
    expect(assertUatSafeModeMongoTargetMock).not.toHaveBeenCalled();
    expect(connectMock).toHaveBeenCalledWith("mongodb://example.test:27017/test-db", {
      serverSelectionTimeoutMS: 10000,
      connectTimeoutMS: 10000,
    });
    expect(infoMock).toHaveBeenCalledWith("MongoDB connected successfully");
    expect(errorMock).not.toHaveBeenCalled();
  });

  it("returns false and logs degraded-mode error on normal connection failure", async () => {
    process.env.MONGODB_URI = "mongodb://example.test:27017/test-db";
    connectMock.mockRejectedValueOnce(new Error("connect timeout"));

    const result = await connectDB();

    expect(result).toBe(false);
    expect(errorMock).toHaveBeenCalledWith(
      "Database connection failed: connect timeout. Check MONGODB_URI and MongoDB Atlas Network Access. The HTTP server will keep running in degraded mode.",
    );
    expect(infoMock).not.toHaveBeenCalled();
  });

  it("throws redacted-safe error on UAT failure (no process.exit in helper)", async () => {
    process.env.MONGODB_URI = "mongodb://localhost:27018/bluebell_whatsapp_uat";
    isUatSafeModeEnabledMock.mockReturnValue(true);
    assertUatSafeModeMongoTargetMock.mockImplementation(() => undefined);
    connectMock.mockRejectedValueOnce(new Error("mongodb://secret-host/db failed"));

    await expect(connectDB()).rejects.toThrow("REDACTED:mongodb://secret-host/db failed");
    expect(assertUatSafeModeMongoTargetMock).toHaveBeenCalledWith(
      "mongodb://localhost:27018/bluebell_whatsapp_uat",
    );
    expect(getUatSafeModeStartupErrorMessageMock).toHaveBeenCalled();
    expect(errorMock).not.toHaveBeenCalled();
  });
});
