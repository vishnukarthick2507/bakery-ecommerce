import { URL } from "node:url";

export const REQUIRED_STAGING_DB_NAME = "bakery_staging";

export interface StagingSafeModeValidation {
  ok: boolean;
  reason?: string;
  details?: {
    scheme?: string;
    host?: string;
    port?: number | null;
    database?: string | null;
    authSource?: string | null;
  };
}

function normalizeBooleanString(value: string): string {
  return value.trim().toLowerCase();
}

/**
 * Strictly parses STAGING_SAFE_MODE from the environment.
 * - undefined/absent => disabled (normal mode)
 * - "true"/"false" (case-insensitive, surrounding whitespace allowed) => boolean
 * - any other value => throws (invalid)
 */
export function parseStagingSafeModeEnv(raw: string | undefined = process.env.STAGING_SAFE_MODE): boolean {
  if (raw === undefined) return false;
  const normalized = normalizeBooleanString(raw);
  if (normalized === "true") return true;
  if (normalized === "false") return false;
  throw new Error("Invalid STAGING_SAFE_MODE value. Use true or false.");
}

export function isStagingSafeModeEnabled(): boolean {
  return parseStagingSafeModeEnv(process.env.STAGING_SAFE_MODE);
}

function isProductionDatabaseName(dbName: string): boolean {
  return dbName === "bakery";
}

function extractDbName(pathname: string): string {
  const raw = pathname.startsWith("/") ? pathname.slice(1) : pathname;
  // Ignore any additional path segments; MongoDB db name is the first segment.
  return raw.split("/")[0] ?? "";
}

/**
 * Validates that a MongoDB URI targets a dedicated staging database.
 * Unlike UAT_SAFE_MODE (which requires localhost), staging may use a remote
 * MongoDB connection. The URI must use mongodb:// or mongodb+srv://, must not
 * target the production database "bakery", and must target the dedicated
 * staging database "bakery_staging".
 */
export function validateStagingMongoTarget(uri: string | undefined): StagingSafeModeValidation {
  if (!uri || !uri.trim()) {
    return { ok: false, reason: "MONGODB_URI is required when STAGING_SAFE_MODE is enabled." };
  }

  const trimmed = uri.trim();
  if (!trimmed.startsWith("mongodb://") && !trimmed.startsWith("mongodb+srv://")) {
    return { ok: false, reason: "Only mongodb:// or mongodb+srv:// staging targets are allowed in STAGING_SAFE_MODE.", details: { scheme: "unknown" } };
  }

  const schemePrefix = trimmed.startsWith("mongodb+srv://") ? "mongodb+srv://" : "mongodb://";
  const authority = trimmed.slice(schemePrefix.length).split("/")[0] ?? "";

  // Reject multi-host/replica-set URIs by conservatively checking the raw host section.
  const hostPart = authority.includes("@") ? authority.split("@").pop() ?? "" : authority;
  if (hostPart.includes(",")) {
    return {
      ok: false,
      reason: "Multi-host MongoDB URIs are not allowed in STAGING_SAFE_MODE.",
      details: { scheme: trimmed.startsWith("mongodb+srv://") ? "mongodb+srv" : "mongodb", host: hostPart },
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: "MONGODB_URI is malformed or not parseable.", details: { scheme: trimmed.startsWith("mongodb+srv://") ? "mongodb+srv" : "mongodb" } };
  }

  const hostname = parsed.hostname;
  if (!hostname) {
    return { ok: false, reason: "MongoDB host is missing.", details: { scheme: trimmed.startsWith("mongodb+srv://") ? "mongodb+srv" : "mongodb" } };
  }

  const database = extractDbName(parsed.pathname);
  if (!database) {
    return { ok: false, reason: "Database name is missing.", details: { scheme: trimmed.startsWith("mongodb+srv://") ? "mongodb+srv" : "mongodb", host: parsed.hostname, port: parsed.port ? Number(parsed.port) : null, database: null } };
  }

  // Staging must not target the production database.
  if (database === "bakery") {
    return {
      ok: false,
      reason: "Production database 'bakery' is not allowed in STAGING_SAFE_MODE.",
      details: { scheme: trimmed.startsWith("mongodb+srv://") ? "mongodb+srv" : "mongodb", host: parsed.hostname, port: parsed.port ? Number(parsed.port) : null, database },
    };
  }

  // Staging must use the dedicated staging database.
  if (database !== REQUIRED_STAGING_DB_NAME) {
    return {
      ok: false,
      reason: `Database name must be exactly ${REQUIRED_STAGING_DB_NAME} in STAGING_SAFE_MODE.`,
      details: { scheme: trimmed.startsWith("mongodb+srv://") ? "mongodb+srv" : "mongodb", host: parsed.hostname, port: parsed.port ? Number(parsed.port) : null, database },
    };
  }

  const authSource = parsed.searchParams.get("authSource");
  return {
    ok: true,
    details: { scheme: trimmed.startsWith("mongodb+srv://") ? "mongodb+srv" : "mongodb", host: parsed.hostname, port: parsed.port ? Number(parsed.port) : null, database, authSource },
  };
}

export function assertStagingSafeModeMongoTarget(uri: string | undefined): void {
  if (!isStagingSafeModeEnabled()) return;
  const result = validateStagingMongoTarget(uri);
  if (!result.ok) {
    throw new Error(result.reason || "Staging MongoDB target validation failed.");
  }
}

export function assertStagingSafeModeConfig(): void {
  // Throws on invalid boolean env value.
  const enabled = parseStagingSafeModeEnv(process.env.STAGING_SAFE_MODE);
  if (enabled) {
    assertStagingSafeModeMongoTarget(process.env.MONGODB_URI);
  }
}

export function isStagingExternalSideEffectsBlocked(): boolean {
  return isStagingSafeModeEnabled();
}

export function assertNotStagingExternalSideEffect(action: string): void {
  if (isStagingExternalSideEffectsBlocked()) {
    throw new Error(`External side effect blocked in STAGING_SAFE_MODE: ${action}`);
  }
}
