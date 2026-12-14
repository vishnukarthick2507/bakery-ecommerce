import { URL } from "node:url";

export const REQUIRED_STAGING_DB_NAME = "bakery_staging";

/**
 * The only permitted connection scheme for STAGING_SAFE_MODE.
 * Staging runs against a MongoDB Atlas cluster, so an SRV (mongodb+srv://)
 * URI is required. A direct-port mongodb:// URI is rejected instead of
 * being accepted and then flagged for its port.
 */
export const REQUIRED_STAGING_SCHEME = "mongodb+srv://";

/**
 * URI options accepted in STAGING_SAFE_MODE. These cover the options that
 * MongoDB Atlas puts in its standard connection string (retryWrites, w,
 * appName) plus replica-set and authentication-source hints. Every other
 * option, including directConnection, is rejected.
 */
const ALLOWED_URI_OPTIONS = new Set([
  "authSource",
  "replicaSet",
  "retryWrites",
  "w",
  "appName",
]);

const RETRY_WRITES_PATTERN = /^(true|false)$/i;
const WRITE_CONCERN_PATTERN = /^(majority|\d+)$/i;
/** Whitespace and control characters are never valid in credentials/options. */
const UNSAFE_VALUE_PATTERN = /[\s\u0000-\u001f\u007f]/;

/** One message for every credential-shape problem, so nothing leaks. */
const CREDENTIALS_MALFORMED_REASON =
  "MongoDB URI credentials are malformed. Use user:password with special characters percent-encoded.";

const QUERY_MALFORMED_REASON = "MongoDB URI query parameters are malformed in STAGING_SAFE_MODE.";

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

export function normalizeBooleanString(value: string): string {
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

/**
 * Non-throwing variant for diagnostics (startup logs, /health).
 * An invalid value is reported as disabled; startup validation rejects it first.
 */
export function isStagingSafeModeEnabledSafe(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  try {
    return parseStagingSafeModeEnv(env.STAGING_SAFE_MODE);
  } catch {
    return false;
  }
}

/** True when the URI begins with the required SRV scheme (case-insensitive). */
function isSrvScheme(uri: string): boolean {
  return uri.toLowerCase().startsWith(REQUIRED_STAGING_SCHEME);
}

/** Returns the raw authority (userinfo@host:port) of the URI, without path/query/fragment. */
function extractAuthority(uri: string): string {
  const rest = uri.slice(REQUIRED_STAGING_SCHEME.length);
  return rest.split(/[/?#]/)[0] ?? "";
}

/** Returns the host part of a raw authority, dropping userinfo when present. */
function extractHostPart(authority: string): string {
  return authority.includes("@") ? authority.slice(authority.lastIndexOf("@") + 1) : authority;
}

/** Extracts the database name from the URL path. The path must be one segment. */
function extractDbName(pathname: string): string {
  const raw = pathname.startsWith("/") ? pathname.slice(1) : pathname;
  return raw;
}

function reject(
  reason: string,
  options: { scheme?: string; host?: string; port?: number | null; database?: string | null } = {},
): StagingSafeModeValidation {
  return { ok: false, reason, details: options };
}

interface CredentialCheck {
  ok: boolean;
  reason?: string;
}

/**
 * Checks the userinfo part of an Atlas SRV URI.
 *
 * Atlas requires authentication and the application supplies it only through
 * MONGODB_URI (backend/src/config/db.ts), so a normal `user:password@` pair must
 * be accepted. The values are decoded only to validate their shape; they are
 * never returned in details or in a rejection reason.
 */
function validateCredentials(authority: string): CredentialCheck {
  const atCount = authority.split("@").length - 1;
  if (atCount === 0) return { ok: true };
  if (atCount > 1) return { ok: false, reason: CREDENTIALS_MALFORMED_REASON };

  const separatorIndex = authority.lastIndexOf("@");
  const userInfo = authority.slice(0, separatorIndex);
  const hostPart = authority.slice(separatorIndex + 1);
  if (!userInfo || !hostPart) return { ok: false, reason: CREDENTIALS_MALFORMED_REASON };

  const passwordIndex = userInfo.indexOf(":");
  if (passwordIndex <= 0) {
    return { ok: false, reason: CREDENTIALS_MALFORMED_REASON };
  }

  const rawUser = userInfo.slice(0, passwordIndex);
  const rawPassword = userInfo.slice(passwordIndex + 1);
  if (!rawUser || !rawPassword) return { ok: false, reason: CREDENTIALS_MALFORMED_REASON };

  let user: string;
  let password: string;
  try {
    user = decodeURIComponent(rawUser);
    password = decodeURIComponent(rawPassword);
  } catch {
    // Invalid percent-encoding, e.g. a lone "%" or "%zz".
    return { ok: false, reason: CREDENTIALS_MALFORMED_REASON };
  }

  if (!user.trim() || !password.trim()) {
    return { ok: false, reason: CREDENTIALS_MALFORMED_REASON };
  }
  if (UNSAFE_VALUE_PATTERN.test(user) || UNSAFE_VALUE_PATTERN.test(password)) {
    return { ok: false, reason: CREDENTIALS_MALFORMED_REASON };
  }

  return { ok: true };
}

/**
 * Validates the query string against the allowlist.
 * Returns null when acceptable, or a rejection when not.
 *
 * Rules: unknown options, directConnection, duplicate keys, missing values,
 * bad percent-encoding and malformed pairs are all rejected. No value is
 * dropped silently.
 */
function validateQueryOptions(
  search: string,
  hostname: string,
): StagingSafeModeValidation | null {
  const raw = search.startsWith("?") ? search.slice(1) : search;
  if (!raw) return null;

  const seen = new Set<string>();
  for (const pair of raw.split("&")) {
    if (!pair) {
      return reject(QUERY_MALFORMED_REASON, { scheme: "mongodb+srv", host: hostname });
    }

    const equalsIndex = pair.indexOf("=");
    if (equalsIndex <= 0) {
      return reject(QUERY_MALFORMED_REASON, { scheme: "mongodb+srv", host: hostname });
    }

    const rawName = pair.slice(0, equalsIndex);
    const rawValue = pair.slice(equalsIndex + 1);

    if (!ALLOWED_URI_OPTIONS.has(rawName)) {
      return reject("Unsupported MongoDB URI options in STAGING_SAFE_MODE.", {
        scheme: "mongodb+srv",
        host: hostname,
      });
    }

    if (seen.has(rawName)) {
      return reject(
        "Duplicate MongoDB URI options are not allowed in STAGING_SAFE_MODE.",
        { scheme: "mongodb+srv", host: hostname },
      );
    }
    seen.add(rawName);

    let value: string;
    try {
      value = decodeURIComponent(rawValue);
    } catch {
      return reject(QUERY_MALFORMED_REASON, { scheme: "mongodb+srv", host: hostname });
    }

    if (!value || UNSAFE_VALUE_PATTERN.test(value)) {
      return reject(QUERY_MALFORMED_REASON, { scheme: "mongodb+srv", host: hostname });
    }

    if (rawName === "retryWrites" && !RETRY_WRITES_PATTERN.test(value)) {
      return reject("MongoDB URI option retryWrites must be true or false.", {
        scheme: "mongodb+srv",
        host: hostname,
      });
    }

    if (rawName === "w") {
      if (!WRITE_CONCERN_PATTERN.test(value)) {
        return reject("MongoDB URI option w must be majority or a positive integer.", {
          scheme: "mongodb+srv",
          host: hostname,
        });
      }
      if (/^\d+$/.test(value) && Number(value) < 1) {
        return reject("MongoDB URI option w must be majority or a positive integer.", {
          scheme: "mongodb+srv",
          host: hostname,
        });
      }
    }
  }

  return null;
}

/**
 * Validates that a MongoDB URI targets the dedicated staging Atlas database.
 *
 * Enforced when STAGING_SAFE_MODE is enabled:
 * - MONGODB_URI must be present and a valid mongodb+srv:// URI.
 * - Direct mongodb:// URIs are rejected (Atlas SRV only).
 * - Multi-host URIs are rejected.
 * - Explicit ports are rejected.
 * - The database path must be exactly one segment named bakery_staging.
 *   The path comes from parsed.pathname, so query strings are excluded.
 * - Production ("bakery") and every other database are rejected.
 * - Only authSource, replicaSet, retryWrites, w and appName URI options are
 *   allowed; duplicates, unknown options and malformed pairs are rejected.
 * - Well-formed user:password credentials are allowed, because the
 *   application authenticates to Atlas only through MONGODB_URI.
 * - URI fragments are rejected.
 * - The raw URI, credentials and the full URI are never returned or included
 *   in the reason or the details.
 */
export function validateStagingMongoTarget(uri: string | undefined): StagingSafeModeValidation {
  if (!uri || !uri.trim()) {
    return { ok: false, reason: "MONGODB_URI is required when STAGING_SAFE_MODE is enabled." };
  }

  const trimmed = uri.trim();
  if (!isSrvScheme(trimmed)) {
    if (trimmed.toLowerCase().startsWith("mongodb://")) {
      return reject(
        "STAGING_SAFE_MODE requires a mongodb+srv:// Atlas URI (direct mongodb:// is rejected).",
      );
    }
    return reject("STAGING_SAFE_MODE requires a mongodb+srv:// Atlas URI.", { scheme: "unknown" });
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return reject("MONGODB_URI is malformed or not parseable.", { scheme: "mongodb+srv" });
  }

  const hostname = parsed.hostname;
  if (!hostname) {
    return reject("MongoDB host is missing.", { scheme: "mongodb+srv" });
  }

  // Reject explicit ports. The URL parser exposes an explicit port when the
  // host is written with one (e.g. host:27017); such URIs are invalid here.
  const port = parsed.port ? Number(parsed.port) : null;
  if (port !== null) {
    if (!Number.isInteger(port)) {
      return reject("MongoDB port is invalid.", { scheme: "mongodb+srv", host: hostname });
    }
    return reject(
      "Explicit MongoDB ports are not allowed in STAGING_SAFE_MODE. Use the Atlas SRV hostname without a port.",
      { scheme: "mongodb+srv", host: hostname, port },
    );
  }

  const authority = extractAuthority(trimmed);
  const hostPart = extractHostPart(authority);

  // Reject multi-host/replica-set style authorities. A replica set is normally
  // described by the replicaSet query option (allowed) or by SRV discovery.
  if (hostPart.includes(",")) {
    return reject("Multi-host/replica-set URIs are not allowed in STAGING_SAFE_MODE.", {
      scheme: "mongodb+srv",
      host: hostPart,
    });
  }

  // Credentials are allowed when their shape is valid. The values are never
  // copied into the result, the reason or the details.
  const credentials = validateCredentials(authority);
  if (!credentials.ok) {
    return reject(credentials.reason ?? CREDENTIALS_MALFORMED_REASON, {
      scheme: "mongodb+srv",
      host: hostname,
    });
  }

  // Reject URI fragments. They are not part of a valid Atlas SRV target.
  if (parsed.hash) {
    return reject("MongoDB URI fragments are not allowed in STAGING_SAFE_MODE.", {
      scheme: "mongodb+srv",
      host: hostname,
    });
  }

  // Hostname checks. Atlas SRV hosts must be a single label with a dot.
  // localhost and other single-label hosts are rejected so staging cannot
  // point at a local or non-Atlas service.
  const normalizedHost = hostname.replace(/\.$/, "").toLowerCase();
  if (!normalizedHost) {
    return reject(
      "MongoDB host is invalid in STAGING_SAFE_MODE. Use an Atlas SRV hostname with a domain.",
      { scheme: "mongodb+srv", host: hostname },
    );
  }
  if (normalizedHost === "localhost" || !normalizedHost.includes(".")) {
    return reject(
      "MongoDB host is invalid in STAGING_SAFE_MODE. Use an Atlas SRV hostname with a domain.",
      { scheme: "mongodb+srv", host: hostname },
    );
  }
  if (!/^[a-z0-9.-]+$/.test(normalizedHost)) {
    return reject(
      "MongoDB host is invalid in STAGING_SAFE_MODE. Use an Atlas SRV hostname with a domain.",
      { scheme: "mongodb+srv", host: hostname },
    );
  }
  if (normalizedHost.startsWith("-") || normalizedHost.endsWith("-")) {
    return reject(
      "MongoDB host is invalid in STAGING_SAFE_MODE. Use an Atlas SRV hostname with a domain.",
      { scheme: "mongodb+srv", host: hostname },
    );
  }

  // The database path must be exactly one segment named bakery_staging.
  // parsed.pathname is path only: it excludes the query string and fragment,
  // so "/bakery_staging?authSource=admin" is one segment named bakery_staging.
  const pathname = parsed.pathname;
  const segments = pathname.split("/").filter((segment) => segment.length > 0);
  const database = extractDbName(pathname);

  if (segments.length === 0) {
    return reject("MONGODB_URI must include the bakery_staging database.", {
      scheme: "mongodb+srv",
      host: hostname,
    });
  }
  if (segments.length > 1 || pathname.endsWith("/")) {
    return reject("MongoDB URI must target exactly one segment (bakery_staging).", {
      scheme: "mongodb+srv",
      host: hostname,
      database,
    });
  }
  if (database === "bakery" || database === "production") {
    return reject("Production database access is not allowed in STAGING_SAFE_MODE.", {
      scheme: "mongodb+srv",
      host: hostname,
      database,
    });
  }
  if (database !== REQUIRED_STAGING_DB_NAME) {
    return reject(`MongoDB URI database must be exactly ${REQUIRED_STAGING_DB_NAME}.`, {
      scheme: "mongodb+srv",
      host: hostname,
      database,
    });
  }

  // Allowlist query options. Keys are matched against the allowlist without
  // changing case, and every unsupported or malformed option is rejected.
  const optionsProblem = validateQueryOptions(parsed.search, hostname);
  if (optionsProblem) return optionsProblem;

  return {
    ok: true,
    details: {
      scheme: "mongodb+srv",
      host: hostname,
      port: null,
      database,
      authSource: parsed.searchParams.get("authSource") ?? null,
    },
  };
}

/** Returns a user-facing error message, or null when the URI is acceptable. */
export function assertStagingSafeModeMongoTarget(
  uri: string | undefined,
  env: NodeJS.ProcessEnv = process.env,
): void {
  if (!parseStagingSafeModeEnv(env.STAGING_SAFE_MODE)) return;
  const validation = validateStagingMongoTarget(uri);
  if (!validation.ok) {
    throw new Error(validation.reason ?? "Invalid MongoDB target for STAGING_SAFE_MODE.");
  }
}

/** Throws a startup-style error when STAGING_SAFE_MODE is enabled and bad. */
export function assertStagingSafeModeConfig(
  config: {
    stagingSafeMode?: boolean;
    mongodbUri?: string;
  } = {},
  env: NodeJS.ProcessEnv = process.env,
): void {
  const enabled = config.stagingSafeMode ?? parseStagingSafeModeEnv(env.STAGING_SAFE_MODE);
  if (!enabled) return;
  assertStagingSafeModeMongoTarget(config.mongodbUri ?? env.MONGODB_URI, env);
}

export function isStagingExternalSideEffectsBlocked(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return parseStagingSafeModeEnv(env.STAGING_SAFE_MODE);
}

export function assertNotStagingExternalSideEffect(
  env: NodeJS.ProcessEnv = process.env,
): void {
  if (isStagingExternalSideEffectsBlocked(env)) {
    throw new Error(
      "External side effects are blocked while STAGING_SAFE_MODE is enabled.",
    );
  }
}
