/**
 * Startup guard for the isolated normal-mode UAT service.
 *
 * Rule: only when the MONGODB_URI database name is exactly "bakery_uat" does
 * the server require a Razorpay TEST key id (prefix "rzp_test_"). For every
 * other database name this guard does nothing (production behaviour unchanged).
 * The key value is never included in the returned message or logs.
 */

export const UAT_RAZORPAY_DB_NAME = "bakery_uat";
export const RAZORPAY_TEST_KEY_PREFIX = "rzp_test_";

export type UatRazorpayKeyValidation =
  | { ok: true }
  | { ok: false; message: string };

/**
 * Extracts the MongoDB database name from a mongodb:// or mongodb+srv:// URI.
 * Returns null when the URI is missing, malformed, not a MongoDB URI, has no
 * database name, or has extra path segments after the database name.
 * Never returns or logs the URI or credentials.
 */
export function extractMongoDatabaseName(uri: string | undefined): string | null {
  if (!uri || typeof uri !== "string") return null;
  const trimmed = uri.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (!lower.startsWith("mongodb://") && !lower.startsWith("mongodb+srv://")) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  const rawPath = parsed.pathname.replace(/^\/+/, "");
  if (!rawPath) return null;
  let decoded: string;
  try {
    decoded = decodeURIComponent(rawPath);
  } catch {
    return null;
  }
  if (!decoded || decoded.includes("/")) return null;
  return decoded;
}

export function validateUatRazorpayKey(
  env: NodeJS.ProcessEnv = process.env,
): UatRazorpayKeyValidation {
  const dbName = extractMongoDatabaseName(env.MONGODB_URI);
  if (dbName !== UAT_RAZORPAY_DB_NAME) {
    return { ok: true };
  }

  const keyId = env.RAZORPAY_KEY_ID?.trim() ?? "";
  if (!keyId) {
    return {
      ok: false,
      message:
        "Startup blocked: MONGODB_URI database is bakery_uat but RAZORPAY_KEY_ID is missing. " +
        "Set Razorpay TEST keys for the UAT service (key id must start with rzp_test_).",
    };
  }

  if (!keyId.startsWith(RAZORPAY_TEST_KEY_PREFIX)) {
    return {
      ok: false,
      message:
        "Startup blocked: MONGODB_URI database is bakery_uat but RAZORPAY_KEY_ID is not a " +
        "Razorpay TEST key (key id must start with rzp_test_). Live keys are not allowed in UAT.",
    };
  }

  return { ok: true };
}
