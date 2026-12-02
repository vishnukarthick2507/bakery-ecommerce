import { URL } from "node:url";

export const REQUIRED_STAGING_DB_NAME = "bakery_staging";
export const REJECTED_PRODUCTION_DB_NAMES = new Set(["test", "production", "prod"]);

export interface StagingMongoTargetValidation {
  ok: boolean;
  reason?: string;
  details?: {
    scheme?: "mongodb" | "mongodb+srv" | "unknown";
    host?: string;
    port?: number | null;
    database?: string | null;
  };
}

function normalizeBooleanString(value: string): string {
  return value.trim().toLowerCase();
}

/**
 * Strictly parses STAGING_SAFE_MODE from the environment.
 * - undefined/absent => disabled (production-compatible default)
 * - "true"/"false" (case-insensitive, surrounding whitespace allowed) => boolean
 * - any other value => throws (invalid)
 */
export function parseStagingSafeModeEnv(
  raw: string | undefined = process.env.STAGING_SAFE_MODE,
): boolean {
  if (raw === undefined) return false;
  const normalized = normalizeBooleanString(raw);
  if (normalized === "true") return true;
  if (normalized === "false") return false;
  throw new Error("Invalid STAGING_SAFE_MODE value. Use true or false.");
}

export function isStagingSafeModeEnabled(): boolean {
  return parseStagingSafeModeEnv(process.env.STAGING_SAFE_MODE);
}

function extractDbName(pathname: string): string {
  const raw = pathname.startsWith("/") ? pathname.slice(1) : pathname;
  return raw.split("/")[0] ?? "";
}

function isLocalHost(hostname: string): boolean {
  const h = hostname.trim().toLowerCase();
  return h === "localhost" || h === "127.0.0.1" || h === "::1" || h === "[::1]";
}

/**
 * Validates that a MongoDB URI is a safe staging target.
 * Staging uses a dedicated Atlas database (mongodb+srv allowed), but the
 * database name must be the intended staging DB and must never be a production DB.
 * Never returns or throws with credentials/full URI.
 */
export function validateStagingMongoTarget(
  uri: string | undefined,
): StagingMongoTargetValidation {
  if (!uri || !uri.trim()) {
    return {
      ok: false,
      reason: "MONGODB_URI is required when STAGING_SAFE_MODE is enabled.",
    };
  }

  const trimmed = uri.trim();
  let scheme: "mongodb" | "mongodb+srv" | "unknown" = "unknown";
  if (trimmed.startsWith("mongodb+srv://")) scheme = "mongodb+srv";
  else if (trimmed.startsWith("mongodb://")) scheme = "mongodb";

  if (scheme === "unknown") {
    return {
      ok: false,
      reason:
        "Only mongodb:// or mongodb+srv:// MongoDB URIs are allowed in STAGING_SAFE_MODE.",
      details: { scheme },
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      reason: "MONGODB_URI is malformed or not parseable.",
      details: { scheme },
    };
  }

  const hostname = parsed.hostname;
  const port = parsed.port ? Number(parsed.port) : null;
  const database = extractDbName(parsed.pathname);

  if (!database) {
    return {
      ok: false,
      reason: "MongoDB database name is required in STAGING_SAFE_MODE.",
      details: { scheme, host: hostname, port, database: null },
    };
  }

  if (REJECTED_PRODUCTION_DB_NAMES.has(database.trim().toLowerCase())) {
    return {
      ok: false,
      reason: `MongoDB database '${database}' is not allowed in STAGING_SAFE_MODE.`,
      details: { scheme, host: hostname, port, database },
    };
  }

  if (database !== REQUIRED_STAGING_DB_NAME) {
    return {
      ok: false,
      reason: `MongoDB database name must be exactly ${REQUIRED_STAGING_DB_NAME} in STAGING_SAFE_MODE.`,
      details: { scheme, host: hostname, port, database },
    };
  }

  // Reject obvious unsafe local dev targets that are not the dedicated staging DB.
  // (Atlas SRV is allowed for staging; local mongodb:// is allowed only if explicitly targeting staging DB
  // and not a default unsafe portless ambiguity is not an issue because DB name is already validated.)
  if (scheme === "mongodb" && isLocalHost(hostname) && port === 27017) {
    return {
      ok: false,
      reason: "Local MongoDB port 27017 is not allowed in STAGING_SAFE_MODE.",
      details: { scheme, host: hostname, port, database },
    };
  }

  return {
    ok: true,
    details: { scheme, host: hostname, port, database },
  };
}

export function assertStagingSafeModeMongoTarget(uri: string | undefined): void {
  if (!isStagingSafeModeEnabled()) return;
  const result = validateStagingMongoTarget(uri);
  if (!result.ok) {
    throw new Error(result.reason || "STAGING_SAFE_MODE MongoDB target validation failed.");
  }
}

export function assertStagingSafeModeConfig(): void {
  const enabled = parseStagingSafeModeEnv(process.env.STAGING_SAFE_MODE);
  if (enabled) {
    assertStagingSafeModeMongoTarget(process.env.MONGODB_URI);
  }
}

export function getStagingSafeModeStartupErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message
    .replace(/mongodb(?:\+srv)?:\/\/[^\s"'`]+/gi, "[REDACTED_MONGODB_URI]")
    .replace(/(password|pwd|pass)=([^&\s]+)/gi, "$1=[REDACTED]");
}
