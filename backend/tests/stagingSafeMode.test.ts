import { describe, expect, it } from "vitest";
import {
  assertStagingSafeModeMongoTarget,
  isStagingExternalSideEffectsBlocked,
  isStagingSafeModeEnabled,
  parseStagingSafeModeEnv,
  validateStagingMongoTarget,
} from "../src/config/stagingSafeMode.js";

const VALID_SRV_PLAIN = "mongodb+srv://cluster0.abc123.mongodb.net/bakery_staging";
const VALID_SRV_URI = "mongodb+srv://cluster0.abc123.mongodb.net/bakery_staging?authSource=admin";

function withEnv(
  key: string,
  value: string | undefined,
  fn: () => void,
): void {
  const original = process.env[key];
  if (value === undefined) {
    delete process.env[key];
  } else {
    process.env[key] = value;
  }
  try {
    fn();
  } finally {
    if (original === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = original;
    }
  }
}

describe("Staging safe mode preflight", () => {
  describe("parseStagingSafeModeEnv", () => {
    it("defaults to false when STAGING_SAFE_MODE is unset", () => {
      withEnv("STAGING_SAFE_MODE", undefined, () => {
        expect(parseStagingSafeModeEnv()).toBe(false);
      });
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
      expect(() => parseStagingSafeModeEnv(" ")).toThrow();
      expect(() => parseStagingSafeModeEnv("")).toThrow();
      expect(() => parseStagingSafeModeEnv("on")).toThrow();
      expect(() => parseStagingSafeModeEnv("0")).toThrow();
      expect(() => parseStagingSafeModeEnv("on")).toThrow();
      expect(() => parseStagingSafeModeEnv("falsey")).toThrow();
    });
  });

  describe("isStagingSafeModeEnabled", () => {
    it("returns false when STAGING_SAFE_MODE is unset", () => {
      withEnv("STAGING_SAFE_MODE", undefined, () => {
        expect(isStagingSafeModeEnabled()).toBe(false);
      });
    });

    it("returns true when STAGING_SAFE_MODE=true", () => {
      withEnv("STAGING_SAFE_MODE", "true", () => {
        expect(isStagingSafeModeEnabled()).toBe(true);
      });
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

    it("rejects whitespace-only URI", () => {
      const result = validateStagingMongoTarget("   ");
      expect(result.ok).toBe(false);
      expect(result.reason).toContain("required");
    });

    it("rejects non-MongoDB schemes", () => {
      const result = validateStagingMongoTarget("http://localhost:27018/bakery_staging");
      expect(result.ok).toBe(false);
      expect(result.reason).toContain("mongodb+srv");
    });

    it("rejects a URI with no host", () => {
      const result = validateStagingMongoTarget("mongodb+srv:///bakery_staging");
      expect(result.ok).toBe(false);
      expect(result.reason).toContain("host is missing");
    });

    it("rejects malformed SRV URI", () => {
      const result = validateStagingMongoTarget("mongodb+srv://cluster0.abc123.mongodb.net/bakery_staging?w%zz");
      expect(result.ok).toBe(false);
      expect(result.reason).toBeDefined();
    });

    it("rejects multi-host URIs", () => {
      const result = validateStagingMongoTarget(
        "mongodb+srv://host1.example.com,host2.example.com/bakery_staging",
      );
      expect(result.ok).toBe(false);
      expect(result.reason).toContain("Multi-host");
    });

    it("rejects explicit port", () => {
      const result = validateStagingMongoTarget(
        "mongodb+srv://cluster0.abc123.mongodb.net:27017/bakery_staging",
      );
      expect(result.ok).toBe(false);
      expect(result.reason).toContain("port");
    });

    it("rejects a non-Atlas host", () => {
      const result = validateStagingMongoTarget(
        "mongodb+srv://localhost:27018/bakery_staging",
      );
      expect(result.ok).toBe(false);
      expect(result.reason).toContain("port");
    });

    it("rejects production database name", () => {
      const result = validateStagingMongoTarget(
        "mongodb+srv://cluster0.abc123.mongodb.net/bakery",
      );
      expect(result.ok).toBe(false);
      expect(result.reason).toContain("Production database");
    });

    it("rejects 'test' database name", () => {
      const result = validateStagingMongoTarget(
        "mongodb+srv://cluster0.abc123.mongodb.net/test",
      );
      expect(result.ok).toBe(false);
      expect(result.reason).toContain("must be exactly bakery_staging");
    });

    it("rejects 'bakery' database name", () => {
      const result = validateStagingMongoTarget(
        "mongodb+srv://cluster0.abc123.mongodb.net/bakery",
      );
      expect(result.ok).toBe(false);
      expect(result.reason).toContain("Production database");
    });

    it("rejects non-staging database name", () => {
      const result = validateStagingMongoTarget(
        "mongodb+srv://cluster0.abc123.mongodb.net/testdb",
      );
      expect(result.ok).toBe(false);
      expect(result.reason).toContain("must be exactly bakery_staging");
    });

    it("rejects a staging URI with an extra path segment", () => {
      const result = validateStagingMongoTarget(
        "mongodb+srv://cluster0.abc123.mongodb.net/bakery_staging/extra",
      );
      expect(result.ok).toBe(false);
      expect(result.reason).toContain("exactly one segment");
      expect(result.details?.database).toBe("bakery_staging/extra");
    });

    it("accepts valid staging SRV URI", () => {
      const result = validateStagingMongoTarget(VALID_SRV_PLAIN);
      expect(result.ok).toBe(true);
      expect(result.details?.database).toBe("bakery_staging");
      expect(result.details?.host).toBe("cluster0.abc123.mongodb.net");
      expect(result.details?.port).toBeNull();
    });

    it("accepts staging SRV URI with allowed options", () => {
      const result = validateStagingMongoTarget(VALID_SRV_URI);
      expect(result.ok).toBe(true);
      expect(result.details?.database).toBe("bakery_staging");
      expect(result.details?.authSource).toBe("admin");
    });

    it("accepts staging SRV URI with authSource", () => {
      const result = validateStagingMongoTarget(
        "mongodb+srv://cluster0.abc123.mongodb.net/bakery_staging?authSource=admin",
      );
      expect(result.ok).toBe(true);
      expect(result.details?.database).toBe("bakery_staging");
      expect(result.details?.authSource).toBe("admin");
    });

    it("accepts staging SRV URI with replicaSet option", () => {
      const result = validateStagingMongoTarget(
        "mongodb+srv://cluster0.abc123.mongodb.net/bakery_staging?replicaSet=rs0",
      );
      expect(result.ok).toBe(true);
      expect(result.details?.database).toBe("bakery_staging");
    });

    it("rejects unsupported URI options", () => {
      const result = validateStagingMongoTarget(
        "mongodb+srv://cluster0.abc123.mongodb.net/bakery_staging?ssl=true&directConnection=true",
      );
      expect(result.ok).toBe(false);
      expect(result.reason).toContain("Unsupported MongoDB URI options");
    });

    it("does not leak the URI or credentials in the reason", () => {
      const uri = "mongodb+srv://cluster0.abc123.mongodb.net:27017/bakery_staging?authSource=admin";
      const result = validateStagingMongoTarget(uri);
      expect(result.ok).toBe(false);
      expect(result.reason).not.toContain("cluster0.abc123.mongodb.net");
      expect(result.reason).not.toContain("27017");
    });
  });

  describe("environment contract", () => {
    it("keeps normal mode behaviour when STAGING_SAFE_MODE is unset", () => {
      withEnv("STAGING_SAFE_MODE", undefined, () => {
        expect(isStagingExternalSideEffectsBlocked()).toBe(false);
        expect(() => assertStagingSafeModeMongoTarget("mongodb://localhost:27017/bakery_staging")).not.toThrow();
        expect(() => assertStagingSafeModeMongoTarget(undefined)).not.toThrow();
      });
    });

    it("keeps normal mode behaviour when STAGING_SAFE_MODE is false", () => {
      withEnv("STAGING_SAFE_MODE", "false", () => {
        expect(isStagingExternalSideEffectsBlocked()).toBe(false);
        expect(() => assertStagingSafeModeMongoTarget("mongodb://localhost:27017/bakery_staging")).not.toThrow();
      });
    });

    it("throws on an invalid boolean value", () => {
      withEnv("STAGING_SAFE_MODE", "yes", () => {
        expect(() => parseStagingSafeModeEnv()).toThrow(/Invalid STAGING_SAFE_MODE/);
        expect(() => isStagingSafeModeEnabled()).toThrow();
      });
    });

    it("accepts the supported boolean spellings", () => {
      expect(parseStagingSafeModeEnv("TRUE")).toBe(true);
      expect(parseStagingSafeModeEnv(" False ")).toBe(false);
      expect(parseStagingSafeModeEnv("True")).toBe(true);
      expect(parseStagingSafeModeEnv("false")).toBe(false);
    });
  });

  describe("assertStagingSafeModeMongoTarget", () => {
    it("does nothing when STAGING_SAFE_MODE is disabled", () => {
      withEnv("STAGING_SAFE_MODE", undefined, () => {
        expect(() => assertStagingSafeModeMongoTarget("mongodb://evil.com:27017/production")).not.toThrow();
      });
    });

    it("throws when STAGING_SAFE_MODE=true and URI is missing", () => {
      withEnv("STAGING_SAFE_MODE", "true", () => {
        expect(() => assertStagingSafeModeMongoTarget(undefined)).toThrow(/MONGODB_URI is required/);
      });
    });

    it("throws when STAGING_SAFE_MODE=true and URI targets production database", () => {
      withEnv("STAGING_SAFE_MODE", "true", () => {
        expect(() =>
          assertStagingSafeModeMongoTarget("mongodb+srv://cluster0.abc123.mongodb.net/bakery"),
        ).toThrow(/Production database/);
      });
    });

    it("throws when STAGING_SAFE_MODE=true and URI uses a plain mongodb:// scheme", () => {
      withEnv("STAGING_SAFE_MODE", "true", () => {
        expect(() =>
          assertStagingSafeModeMongoTarget("mongodb://localhost:27018/bakery_staging"),
        ).toThrow(/mongodb\+srv/);
      });
    });

    it("does not throw when STAGING_SAFE_MODE=true and URI targets staging database", () => {
      withEnv("STAGING_SAFE_MODE", "true", () => {
        expect(() => assertStagingSafeModeMongoTarget(VALID_SRV_PLAIN)).not.toThrow();
      });
    });
  });

  describe("fragment and port edge cases", () => {
    it("rejects a URI with a fragment", () => {
      const result = validateStagingMongoTarget(
        "mongodb+srv://cluster0.abc123.mongodb.net/bakery_staging#secret",
      );
      expect(result.ok).toBe(false);
      expect(result.reason).toContain("fragments");
    });

    it("rejects a URI with a trailing slash in the database path", () => {
      const result = validateStagingMongoTarget(
        "mongodb+srv://cluster0.abc123.mongodb.net/bakery_staging/",
      );
      expect(result.ok).toBe(false);
      expect(result.reason).toContain("exactly one segment");
    });

    it("rejects a URI with a hostname without a dot", () => {
      const result = validateStagingMongoTarget("mongodb+srv://localhost/bakery_staging");
      expect(result.ok).toBe(false);
      expect(result.reason).toContain("Atlas SRV hostname");
    });

    it("rejects malformed hostnames", () => {
      const result = validateStagingMongoTarget("mongodb+srv://not a host/bakery_staging");
      expect(result.ok).toBe(false);
      expect(result.reason).toBeDefined();
      expect(result.reason).not.toContain("not a host");
      expect(result.reason).not.toContain("mongodb+srv://");
    });

    it("does not include credentials or the full URI in errors", () => {
      const result = validateStagingMongoTarget(
        "mongodb+srv://user:pw@cluster0.abc123.mongodb.net/bakery_staging/extra",
      );
      expect(result.ok).toBe(false);
      expect(result.reason).not.toContain("user");
      expect(result.reason).not.toContain("pw");
      expect(result.reason).not.toContain("cluster0.abc123.mongodb.net");
    });
  });

  describe("external side effects and blocking", () => {
    it("reports no external side effects blocked when disabled", () => {
      withEnv("STAGING_SAFE_MODE", undefined, () => {
        expect(isStagingExternalSideEffectsBlocked()).toBe(false);
      });
    });

    it("blocks external side effects when enabled", () => {
      withEnv("STAGING_SAFE_MODE", "true", () => {
        expect(isStagingExternalSideEffectsBlocked()).toBe(true);
      });
    });
  });
});
