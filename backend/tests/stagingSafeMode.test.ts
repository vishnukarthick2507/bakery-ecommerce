import { describe, expect, it } from "vitest";
import {
  assertStagingSafeModeMongoTarget,
  isStagingExternalSideEffectsBlocked,
  isStagingSafeModeEnabled,
  parseStagingSafeModeEnv,
  validateStagingMongoTarget,
} from "../src/config/stagingSafeMode.js";

describe("Staging safe mode preflight", () => {
  describe("parseStagingSafeModeEnv", () => {
    it("defaults to false when STAGING_SAFE_MODE is unset", () => {
      const original = process.env.STAGING_SAFE_MODE;
      delete process.env.STAGING_SAFE_MODE;
      try {
        expect(parseStagingSafeModeEnv()).toBe(false);
      } finally {
        process.env.STAGING_SAFE_MODE = original;
      }
    });

    it("returns true for 'true'", () => {
      expect(parseStagingSafeModeEnv("true")).toBe(true);
    });

    it("returns true for 'TRUE'", () => {
      expect(parseStagingSafeModeEnv("TRUE")).toBe(true);
    });

    it("returns true for ' true '", () => {
      expect(parseStagingSafeModeEnv(" true ")).toBe(true);
    });

    it("returns false for 'false'", () => {
      expect(parseStagingSafeModeEnv("false")).toBe(false);
    });

    it("throws for invalid values", () => {
      expect(() => parseStagingSafeModeEnv("yes")).toThrow();
      expect(() => parseStagingSafeModeEnv("1")).toThrow();
      expect(() => parseStagingSafeModeEnv("")).toThrow();
    });
  });

  describe("isStagingSafeModeEnabled", () => {
    it("returns false when STAGING_SAFE_MODE is unset", () => {
      const original = process.env.STAGING_SAFE_MODE;
      delete process.env.STAGING_SAFE_MODE;
      try {
        expect(isStagingSafeModeEnabled()).toBe(false);
      } finally {
        process.env.STAGING_SAFE_MODE = original;
      }
    });

    it("returns true when STAGING_SAFE_MODE=true", () => {
      const original = process.env.STAGING_SAFE_MODE;
      process.env.STAGING_SAFE_MODE = "true";
      try {
        expect(isStagingSafeModeEnabled()).toBe(true);
      } finally {
        process.env.STAGING_SAFE_MODE = original;
      }
    });
  });

  describe("validateStagingMongoTarget", () => {
    it("rejects missing URI", () => {
      const result = validateStagingMongoTarget(undefined);
      expect(result.ok).toBe(false);
      expect(result.reason).toContain("required");
    });

    it("rejects empty URI", () => {
      const result = validateStagingMongoTarget("");
      expect(result.ok).toBe(false);
      expect(result.reason).toContain("required");
    });

    it("rejects non-MongoDB schemes", () => {
      const result = validateStagingMongoTarget("http://localhost:27018/bakery_staging");
      expect(result.ok).toBe(false);
      expect(result.reason).toContain("mongodb:// or mongodb+srv://");
    });

    it("rejects empty hostname", () => {
      const result = validateStagingMongoTarget("mongodb:///bakery_staging");
      expect(result.ok).toBe(false);
      expect(result.reason).toContain("host is missing");
    });

    it("rejects multi-host URIs", () => {
      const result = validateStagingMongoTarget("mongodb://host1:27018,host2:27018/bakery_staging");
      expect(result.ok).toBe(false);
      expect(result.reason).toContain("Multi-host");
    });

    it("rejects production database name", () => {
      const result = validateStagingMongoTarget("mongodb://localhost:27018/bakery");
      expect(result.ok).toBe(false);
      expect(result.reason).toContain("Production database");
    });

    it("rejects non-staging database name", () => {
      const result = validateStagingMongoTarget("mongodb://localhost:27018/testdb");
      expect(result.ok).toBe(false);
      expect(result.reason).toContain("must be exactly bakery_staging");
    });

    it("accepts valid staging MongoDB URI", () => {
      const result = validateStagingMongoTarget("mongodb://localhost:27018/bakery_staging");
      expect(result.ok).toBe(true);
      expect(result.details?.database).toBe("bakery_staging");
      expect(result.details?.host).toBe("localhost");
      expect(result.details?.port).toBe(27018);
    });

    it("accepts staging MongoDB URI with authSource", () => {
      const result = validateStagingMongoTarget("mongodb://localhost:27018/bakery_staging?authSource=admin");
      expect(result.ok).toBe(true);
      expect(result.details?.database).toBe("bakery_staging");
      expect(result.details?.authSource).toBe("admin");
    });

    it("accepts mongodb+srv staging URI", () => {
      const result = validateStagingMongoTarget("mongodb+srv://cluster.xxx.mongodb.net/bakery_staging");
      expect(result.ok).toBe(true);
      expect(result.details?.database).toBe("bakery_staging");
    });
  });

  describe("assertStagingSafeModeMongoTarget", () => {
    it("does nothing when STAGING_SAFE_MODE is disabled", () => {
      const original = process.env.STAGING_SAFE_MODE;
      delete process.env.STAGING_SAFE_MODE;
      try {
        expect(() => assertStagingSafeModeMongoTarget("mongodb://evil.com:27017/production")).not.toThrow();
      } finally {
        process.env.STAGING_SAFE_MODE = original;
      }
    });

    it("throws when STAGING_SAFE_MODE=true and URI is missing", () => {
      const original = process.env.STAGING_SAFE_MODE;
      process.env.STAGING_SAFE_MODE = "true";
      try {
        expect(() => assertStagingSafeModeMongoTarget(undefined)).toThrow();
      } finally {
        process.env.STAGING_SAFE_MODE = original;
      }
    });

    it("throws when STAGING_SAFE_MODE=true and URI targets production database", () => {
      const original = process.env.STAGING_SAFE_MODE;
      process.env.STAGING_SAFE_MODE = "true";
      try {
        expect(() => assertStagingSafeModeMongoTarget("mongodb://localhost:27018/bakery")).toThrow();
      } finally {
        process.env.STAGING_SAFE_MODE = original;
      }
    });

    it("does not throw when STAGING_SAFE_MODE=true and URI targets staging database", () => {
      const original = process.env.STAGING_SAFE_MODE;
      process.env.STAGING_SAFE_MODE = "true";
      try {
        expect(() => assertStagingSafeModeMongoTarget("mongodb://localhost:27018/bakery_staging")).not.toThrow();
      } finally {
        process.env.STAGING_SAFE_MODE = original;
      }
    });
  });
});
