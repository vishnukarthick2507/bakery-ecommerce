import Razorpay from "razorpay";
import { isUatSafeModeEnabled } from "../config/uatSafeMode.js";
import { isStagingSafeModeEnabled } from "../config/stagingSafety.js";
import { logUatSuppressed } from "./uatSafetyLog.js";

let client: Razorpay | null = null;
let clientKeyId: string | null = null;

export function getRazorpayKeyId(): string | null {
  return process.env.RAZORPAY_KEY_ID?.trim() || null;
}

export function getRazorpayKeySecret(): string | null {
  return process.env.RAZORPAY_KEY_SECRET?.trim() || null;
}

export function isRazorpayTestKeyId(keyId: string | null | undefined): boolean {
  return typeof keyId === "string" && keyId.trim().startsWith("rzp_test_");
}

export function isRazorpayLiveKeyId(keyId: string | null | undefined): boolean {
  return typeof keyId === "string" && keyId.trim().startsWith("rzp_live_");
}

export function assertRazorpayStagingSafety(): void {
  if (!isStagingSafeModeEnabled()) return;
  const keyId = getRazorpayKeyId();
  const keySecret = getRazorpayKeySecret();
  if (!keyId || !keySecret) {
    throw new Error("Razorpay test credentials are required in STAGING_SAFE_MODE.");
  }
  if (!isRazorpayTestKeyId(keyId) || isRazorpayLiveKeyId(keyId)) {
    throw new Error("Live Razorpay credentials are not allowed in STAGING_SAFE_MODE.");
  }
}

export function getRazorpayClient(): Razorpay {
  if (isUatSafeModeEnabled()) {
    logUatSuppressed("razorpay.client_access");
    throw new Error("Razorpay live API access is blocked in UAT_SAFE_MODE.");
  }

  if (isStagingSafeModeEnabled()) {
    assertRazorpayStagingSafety();
  }

  const keyId = getRazorpayKeyId();
  const keySecret = getRazorpayKeySecret();

  if (!keyId || !keySecret) {
    throw new Error(
      "Razorpay is not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.",
    );
  }

  if (client && clientKeyId === keyId) return client;

  client = new Razorpay({
    key_id: keyId,
    key_secret: keySecret,
  });
  clientKeyId = keyId;

  return client;
}
