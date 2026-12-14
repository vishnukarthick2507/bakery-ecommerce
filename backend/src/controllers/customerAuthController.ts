import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import type { Response } from "express";
import jwt from "jsonwebtoken";
import { z } from "zod";
import type { AuthRequest } from "../middleware/auth.js";
import { User } from "../models/User.js";
import { PendingRegistration } from "../models/PendingRegistration.js";
import { getJwtSecret } from "../config/jwt.js";
import {
  createOtpSession,
  claimOtpSendCooldown,
  commitOtpSendCooldown,
  generateOtp,
  OTP_RESEND_COOLDOWN_MS,
  releaseOtpSendCooldown,
  verifyOtp as verifyOtpCode,
} from "../services/otpService.js";
import { sendOtpEmail, isBrevoConfigured } from "../services/emailService.js";
import { enqueueNotification } from "../services/notificationOutboxService.js";
import { encryptOtpEmailPayload, encryptRegistrationEmailPayload } from "../services/otpEmailEnvelope.js";
import {
  verifyGoogleIdToken,
  isGoogleConfigured,
} from "../services/googleAuth.js";
import { OtpSession } from "../models/OtpSession.js";
import { CustomerOtpProof } from "../models/CustomerOtpProof.js";
import { isUatExternalSideEffectsBlocked } from "../config/uatSafeMode.js";
import { isStagingExternalSideEffectsBlocked } from "../config/stagingSafeMode.js";
import { logUatSuppressed } from "../services/uatSafetyLog.js";

const PHONE_PATTERN = /^[6-9]\d{9}$/;

const otpSendSchema = z.object({
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  purpose: z.enum(["LOGIN", "REGISTER", "AUTH", "GUEST_CHECKOUT"]).optional(),
});

const otpVerifySchema = z.object({
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  otp: z.string().length(6, "OTP must be a 6-digit code"),
  purpose: z.enum(["LOGIN", "REGISTER", "AUTH", "GUEST_CHECKOUT", "PASSWORD_RESET"]).optional(),
});

const registrationCompleteSchema = z.object({
  name: z.string().trim().min(2).max(100),
  // Email is accepted here only for forward-compatibility; the verified
  // email comes exclusively from the httpOnly registration token cookie.
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()).optional(),
  // Password and confirmPassword are accepted for forward-compatibility but
  // not required: the existing secure registration flow sets the password
  // via registerCustomer -> PendingRegistration -> verifyOtp(REGISTER).
  password: z.string().optional(),
  confirmPassword: z.string().optional(),
});

const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  phone: z.string().regex(PHONE_PATTERN, "Enter a valid 10-digit Indian mobile number"),
  password: z.string().min(8).max(72).regex(/^(?=.*[A-Za-z])(?=.*\d).+$/, "Password must include a letter and a number"),
  confirmPassword: z.string().optional(),
}).refine((data) => !data.confirmPassword || data.password === data.confirmPassword, {
  message: "Passwords do not match",
  path: ["confirmPassword"],
});

const loginSchema = z.object({
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  password: z.string().min(1).max(72),
});

const googleAuthSchema = z.object({
  idToken: z.string().min(1),
  redirectTo: z.string().optional(),
});

const forgotPasswordSchema = z.object({
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
});

const resetPasswordSchema = z.object({
  newPassword: z.string().min(8).max(72).regex(/^(?=.*[A-Za-z])(?=.*\d).+$/, "Password must include a letter and a number"),
  confirmPassword: z.string(),
}).refine((data) => data.newPassword === data.confirmPassword, {
  message: "Passwords do not match",
  path: ["confirmPassword"],
});

function normalizePhone(phone: string): string {
  const cleaned = phone.replace(/\s+/g, "").replace(/-/g, "");
  return cleaned.replace(/^(\+91|91)/, "");
}

function isValidIndianPhone(phone: string): boolean {
  return PHONE_PATTERN.test(phone);
}

function createCustomerToken(customerId: string, tokenVersion: number): string {
  return jwt.sign(
    { customerId, accountType: "CUSTOMER", tokenVersion },
    getJwtSecret(),
    { expiresIn: "7d" },
  );
}

function publicCustomer(user: {
  _id: { toString(): string };
  name: string;
  email?: string | null;
  phone?: string | null;
  createdAt: Date;
  updatedAt: Date;
}): {
  id: string;
  name: string;
  email: string | null | undefined;
  phone?: string | null | undefined;
  createdAt: Date;
  updatedAt: Date;
} {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    phone: user.phone ?? undefined,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

function setCustomerTokenCookie(res: Response, token: string): void {
  res.cookie("customer-token", token, {
    httpOnly: true,
    path: "/",
    sameSite: isProduction() ? "none" : "lax",
    secure: isProduction(),
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days, matches JWT expiry
  });
}

function clearCustomerTokenCookie(res: Response): void {
  res.clearCookie("customer-token", {
    path: "/",
    sameSite: isProduction() ? "none" : "lax",
    secure: isProduction(),
  });
}

const REGISTRATION_TOKEN_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes
const RESET_TOKEN_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes
const INVALID_REGISTRATION_PROOF_MESSAGE = "Invalid or expired registration session. Please request OTP again.";
const INVALID_RESET_PROOF_MESSAGE = "Invalid or expired reset session. Please request password reset again.";
const GENERIC_AUTH_COMPLETION_RESPONSE = { message: "Authentication request processed" };
const GENERIC_RESET_RESPONSE = { message: "If an account exists for this email, a reset code has been sent." };
const GENERIC_FORGOT_RESPONSE = { message: "If an account exists for this email, a verification code has been sent." };

async function createRegistrationToken(email: string): Promise<string> {
  const proofId = randomUUID();
  const expiresAt = new Date(Date.now() + REGISTRATION_TOKEN_EXPIRY_MS);
  // The CustomerOtpProof.phone field is a plain String (no phone-specific DB
  // constraint), so it stores the verified contact identifier. After the
  // migration from SMS to email OTP, that identifier is the customer's email.
  await CustomerOtpProof.create({ proofId, phone: email, expiresAt });

  return jwt.sign(
    { email, purpose: "REGISTRATION", accountType: "REGISTRATION" },
    getJwtSecret(),
    { expiresIn: "10m", jwtid: proofId },
  );
}

async function consumeRegistrationProof(
  proofId: string,
  email: string,
): Promise<boolean> {
  const proof = await CustomerOtpProof.findOneAndDelete({
    proofId,
    phone: email,
    expiresAt: { $gt: new Date() },
  });
  return proof !== null;
}

function setRegistrationTokenCookie(res: Response, token: string): void {
  const isProd = process.env.NODE_ENV === "production";
  res.cookie("otp-registration-token", token, {
    httpOnly: true,
    path: "/",
    sameSite: isProd ? "none" : "lax",
    secure: isProd,
    maxAge: REGISTRATION_TOKEN_EXPIRY_MS,
  });
}

function clearRegistrationTokenCookie(res: Response): void {
  const isProd = process.env.NODE_ENV === "production";
  res.clearCookie("otp-registration-token", {
    path: "/",
    sameSite: isProd ? "none" : "lax",
    secure: isProd,
  });
}

function setResetTokenCookie(res: Response, token: string): void {
  const isProd = process.env.NODE_ENV === "production";
  res.cookie("otp-reset-token", token, {
    httpOnly: true,
    path: "/",
    sameSite: isProd ? "none" : "lax",
    secure: isProd,
    maxAge: RESET_TOKEN_EXPIRY_MS,
  });
}

function clearResetTokenCookie(res: Response): void {
  const isProd = process.env.NODE_ENV === "production";
  res.clearCookie("otp-reset-token", {
    path: "/",
    sameSite: isProd ? "none" : "lax",
    secure: isProd,
  });
}

async function createResetToken(email: string): Promise<string> {
  const proofId = randomUUID();
  const expiresAt = new Date(Date.now() + RESET_TOKEN_EXPIRY_MS);
  await CustomerOtpProof.create({ proofId, phone: email, expiresAt });

  return jwt.sign(
    { email, purpose: "PASSWORD_RESET", accountType: "PASSWORD_RESET" },
    getJwtSecret(),
    { expiresIn: "10m", jwtid: proofId },
  );
}

async function consumeResetProof(
  proofId: string,
  email: string,
): Promise<boolean> {
  const proof = await CustomerOtpProof.findOneAndDelete({
    proofId,
    phone: email,
    expiresAt: { $gt: new Date() },
  });
  return proof !== null;
}

export const registerCustomer = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: "Invalid request", errors: parsed.error.flatten() });
    return;
  }

  const { name, email, phone, password } = parsed.data;

  let cooldownClaim: Awaited<ReturnType<typeof claimOtpSendCooldown>> | undefined;
  let cooldownCommitted = false;
  let cooldownReleased = false;
  try {
    const genericRegisterResponse = {
      message:
        "If an account does not already exist for this email, a verification code has been sent. Please check your email.",
    };

    // Uniform cooldown for all valid registration requests (no account-existence branching).
    // F6: registration is async (outbox) so OTP-session recency is not the source of truth;
    // atomic REGISTER cooldown claim below is authoritative.
    try {
      cooldownClaim = await claimOtpSendCooldown(email, "REGISTER");
    } catch {
      console.error("Registration request could not be processed.");
      res.status(200).json(genericRegisterResponse);
      return;
    }

    if (!("claim" in cooldownClaim)) {
      res.status(429).json({
        message: "Please wait before requesting another verification code.",
        retryAfter: cooldownClaim.retryAfter,
      });
      return;
    }

    const normalizedPhone = normalizePhone(phone);
    const otp = generateOtp();
    const encryptedPayload = encryptRegistrationEmailPayload({
      email,
      name: name.trim(),
      phone: normalizedPhone,
      password,
      otp,
    });

    const queued = await enqueueNotification({
      idempotencyKey: `registration:${cooldownClaim.claim.claimId}`,
      channel: "EMAIL",
      recipient: email,
      params: [encryptedPayload],
      eventType: "REGISTRATION_OTP",
    });

    if (!queued.enqueued && !queued.duplicate) {
      await releaseOtpSendCooldown(cooldownClaim.claim).catch(() => undefined);
      cooldownReleased = true;
      console.error("Registration request could not be queued for delivery.");
      res.status(200).json(genericRegisterResponse);
      return;
    }

    try {
      await commitOtpSendCooldown(cooldownClaim.claim);
      cooldownCommitted = true;
    } catch {
      // Claim remains active until expiry; keep response generic.
    }

    res.status(200).json(genericRegisterResponse);
  } catch {
    if (cooldownClaim && "claim" in cooldownClaim && !cooldownCommitted && !cooldownReleased) {
      await releaseOtpSendCooldown(cooldownClaim.claim).catch(() => undefined);
      cooldownReleased = true;
    }
    console.error("Customer registration request failed.");
    res.status(200).json({
      message:
        "If an account does not already exist for this email, a verification code has been sent. Please check your email.",
    });
  }
};

export const loginCustomer = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: "Invalid email or password" });
    return;
  }

  try {
    const user = await User.findOne({ email: parsed.data.email })
      .select("+passwordHash +tokenVersion");
    if (
      !user ||
      !user.active ||
      !user.passwordHash ||
      !(await bcrypt.compare(parsed.data.password, user.passwordHash))
    ) {
      res.status(401).json({ message: "Invalid email or password" });
      return;
    }

    const token = createCustomerToken(user._id.toString(), user.tokenVersion ?? 0);
    setCustomerTokenCookie(res, token);
    res.status(200).json({
      user: publicCustomer(user),
    });
  } catch (error) {
    console.error("Customer login failed:", error);
    res.status(500).json({ message: "Unable to login" });
  }
};

export const googleAuth = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  if (isUatExternalSideEffectsBlocked() || isStagingExternalSideEffectsBlocked()) {
    logUatSuppressed("google_oauth.controller");
    if (isStagingExternalSideEffectsBlocked()) console.info("[STAGING_SAFE_MODE] Suppressed external side effect: google_oauth.controller");
    res.status(403).json({
      message: isStagingExternalSideEffectsBlocked()
        ? "Google OAuth is blocked in STAGING_SAFE_MODE."
        : "Google OAuth is blocked in UAT_SAFE_MODE.",
      code: isStagingExternalSideEffectsBlocked()
        ? "STAGING_SAFE_MODE_EXTERNAL_BLOCKED"
        : "UAT_SAFE_MODE_EXTERNAL_BLOCKED",
    });
    return;
  }

  if (!isGoogleConfigured()) {
    res.status(503).json({
      message: "Google sign-in is not configured. Please contact support.",
      code: "GOOGLE_CONFIG_MISSING",
    });
    return;
  }

  const parsed = googleAuthSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: "Invalid request" });
    return;
  }

  const { idToken, redirectTo = "/account" } = parsed.data;

  try {
    const { googleId, email, emailVerified, name } = await verifyGoogleIdToken(idToken);

    if (!emailVerified) {
      res.status(400).json({ message: "Google email is not verified. Please verify your email with Google." });
      return;
    }

    // Find existing user by Google ID or email.
    let user: any = await User.findOne({ $or: [{ googleId }, { email }] }).select("+passwordHash +tokenVersion").lean();

    if (!user) {
      // Create new customer account from Google profile.
      const googleName: string = name;
      const displayName = googleName || email.split("@")[0];
      const created = await User.create({
        name: String(displayName),
        email,
        googleId,
        emailVerified: true,
        active: true,
      });
      user = created.toObject();
    } else if (!user.googleId) {
      // Link Google account to existing email-based account.
      await User.updateOne(
        { _id: user._id },
        { $set: { googleId, emailVerified: true } },
      );
      user = { ...user, googleId, emailVerified: true };
    }

    if (!user) {
      res.status(500).json({ message: "Unable to create account" });
      return;
    }

    const token = createCustomerToken(user._id.toString(), user.tokenVersion ?? 0);
    setCustomerTokenCookie(res, token);

    // Validate redirectTo to prevent open redirects.
    const safeRedirect =
      redirectTo.startsWith("/") &&
      !redirectTo.startsWith("//") &&
      !redirectTo.startsWith("/\\") &&
      !redirectTo.includes("\\")
        ? redirectTo
        : "/account";

    res.status(200).json({
      message: "Google sign-in successful",
      redirectTo: safeRedirect,
    });
  } catch (error) {
    console.error("Google auth failed:", error instanceof Error ? error.message : String(error));
    res.status(401).json({ message: "Invalid Google credentials" });
  }
};

export const getCurrentCustomer = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  if (!req.customer) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }
  const user = await User.findById(req.customer.id)
    .select("name email phone createdAt updatedAt")
    .lean();
  if (!user) {
    res.status(401).json({ message: "Customer account is unavailable" });
    return;
  }
  res.status(200).json({
    user: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      phone: user.phone,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    },
  });
};

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone: z.string().regex(PHONE_PATTERN, "Enter a valid 10-digit Indian mobile number").optional(),
});

export const updateProfile = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  if (!req.customer) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }

  const parsed = updateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      message: "Invalid request",
      errors: parsed.error.flatten(),
    });
    return;
  }

  const { name, phone } = parsed.data;

  try {
    const normalizedPhone = phone ? normalizePhone(phone) : undefined;

    if (normalizedPhone) {
      const existingUser = await User.findOne({
        phone: normalizedPhone,
        _id: { $ne: req.customer.id },
      }).lean();
      if (existingUser) {
        res.status(409).json({
          message: "Unable to update profile. Please check your details and try again.",
        });
        return;
      }
    }

    const updated = await User.findByIdAndUpdate(
      req.customer.id,
      {
        $set: {
          name: name.trim(),
          ...(normalizedPhone !== undefined ? { phone: normalizedPhone } : {}),
        },
      },
      { returnDocument: "after", select: "name email phone createdAt updatedAt" },
    ).lean();

    if (!updated) {
      res.status(404).json({ message: "Customer not found" });
      return;
    }

    res.status(200).json({
      user: {
        id: updated._id.toString(),
        name: updated.name,
        email: updated.email,
        phone: updated.phone,
        createdAt: updated.createdAt,
        updatedAt: updated.updatedAt,
      },
    });
  } catch (error) {
    console.error("Profile update failed:", error);
    res.status(500).json({ message: "Unable to update profile" });
  }
};

const customerAddressSchema = z.object({
  label: z.string().trim().min(1).max(30).optional(),
  addressLine: z.string().trim().min(3).max(300),
  city: z.string().trim().min(2).max(100),
  pincode: z.string().trim().regex(/^\d{6}$/, "Enter a valid 6-digit pincode"),
  isDefault: z.boolean().optional(),
});

const updateCustomerAddressSchema = customerAddressSchema.partial();

function serializeCustomerAddress(address: {
  _id: mongoose.Types.ObjectId;
  label: string;
  addressLine: string;
  city: string;
  pincode: string;
  isDefault: boolean;
}) {
  return {
    id: address._id.toString(),
    label: address.label,
    addressLine: address.addressLine,
    city: address.city,
    pincode: address.pincode,
    isDefault: address.isDefault,
  };
}

export const getCustomerAddresses = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  if (!req.customer) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }

  try {
    const user = await User.findById(req.customer.id)
      .select("addresses")
      .lean();
    if (!user) {
      res.status(401).json({ message: "Customer account is unavailable" });
      return;
    }

    const addresses = (user.addresses ?? []).map(serializeCustomerAddress);
    res.status(200).json({ addresses });
  } catch (error) {
    console.error("Get customer addresses failed:", error);
    res.status(500).json({ message: "Unable to fetch addresses" });
  }
};

export const createCustomerAddress = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  if (!req.customer) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }

  const parsed = customerAddressSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      message: "Invalid address",
      errors: parsed.error.flatten(),
    });
    return;
  }

  try {
    const user = await User.findById(req.customer.id);
    if (!user) {
      res.status(401).json({ message: "Customer account is unavailable" });
      return;
    }
    if ((user.addresses?.length ?? 0) >= 10) {
      res.status(400).json({ message: "A maximum of 10 saved addresses is allowed" });
      return;
    }

    const shouldBeDefault =
      (user.addresses?.length ?? 0) === 0 ||
      parsed.data.isDefault === true;

    if (shouldBeDefault) {
      for (const address of user.addresses) {
        address.isDefault = false;
      }
    }

    user.addresses.push({
      _id: new mongoose.Types.ObjectId(),
      label: parsed.data.label ?? "Address",
      addressLine: parsed.data.addressLine,
      city: parsed.data.city,
      pincode: parsed.data.pincode,
      isDefault: shouldBeDefault,
    });

    await user.save();
    const created = user.addresses[user.addresses.length - 1];
    if (!created) {
      throw new Error("Address was not persisted");
    }
    res.status(201).json({ address: serializeCustomerAddress(created) });
  } catch (error) {
    console.error("Create customer address failed:", error);
    res.status(500).json({ message: "Unable to save address" });
  }
};

export const updateCustomerAddress = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  if (!req.customer) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }

  const addressId = String(req.params.addressId ?? "").trim();
  if (!mongoose.Types.ObjectId.isValid(addressId)) {
    res.status(400).json({ message: "Invalid address ID" });
    return;
  }

  const parsed = updateCustomerAddressSchema.safeParse(req.body);
  if (!parsed.success || Object.keys(parsed.data).length === 0) {
    res.status(400).json({
      message: "Invalid address",
      errors: parsed.success ? undefined : parsed.error.flatten(),
    });
    return;
  }

  try {
    const user = await User.findById(req.customer.id);
    if (!user) {
      res.status(401).json({ message: "Customer account is unavailable" });
      return;
    }

    const address = user.addresses.find(
      (item) => item._id.toString() === addressId,
    );
    if (!address) {
      res.status(404).json({ message: "Address not found" });
      return;
    }

    if (parsed.data.label !== undefined) address.label = parsed.data.label;
    if (parsed.data.addressLine !== undefined) address.addressLine = parsed.data.addressLine;
    if (parsed.data.city !== undefined) address.city = parsed.data.city;
    if (parsed.data.pincode !== undefined) address.pincode = parsed.data.pincode;

    if (parsed.data.isDefault === true) {
      for (const item of user.addresses) {
        item.isDefault = false;
      }
      address.isDefault = true;
    } else if (parsed.data.isDefault === false) {
      address.isDefault = false;
    }

    if (!user.addresses.some((item) => item.isDefault) && user.addresses.length > 0) {
      const firstAddress = user.addresses[0];
      if (firstAddress) firstAddress.isDefault = true;
    }

    await user.save();
    res.status(200).json({ address: serializeCustomerAddress(address) });
  } catch (error) {
    console.error("Update customer address failed:", error);
    res.status(500).json({ message: "Unable to update address" });
  }
};

export const deleteCustomerAddress = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  if (!req.customer) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }

  const addressId = String(req.params.addressId ?? "").trim();
  if (!mongoose.Types.ObjectId.isValid(addressId)) {
    res.status(400).json({ message: "Invalid address ID" });
    return;
  }

  try {
    const user = await User.findById(req.customer.id);
    if (!user) {
      res.status(401).json({ message: "Customer account is unavailable" });
      return;
    }

    const index = user.addresses.findIndex(
      (item) => item._id.toString() === addressId,
    );
    if (index === -1) {
      res.status(404).json({ message: "Address not found" });
      return;
    }

    const removedAddress = user.addresses[index];
    if (!removedAddress) {
      res.status(404).json({ message: "Address not found" });
      return;
    }
    const removedWasDefault = removedAddress.isDefault;
    user.addresses.splice(index, 1);
    if (removedWasDefault && user.addresses.length > 0) {
      const firstAddress = user.addresses[0];
      if (firstAddress) firstAddress.isDefault = true;
    }

    await user.save();
    res.status(200).json({ message: "Address deleted successfully" });
  } catch (error) {
    console.error("Delete customer address failed:", error);
    res.status(500).json({ message: "Unable to delete address" });
  }
};

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(72),
  newPassword: z.string().min(8).max(72).regex(/^(?=.*[A-Za-z])(?=.*\d).+$/, "Password must include a letter and a number"),
  confirmPassword: z.string(),
}).refine((data) => data.newPassword === data.confirmPassword, {
  message: "Passwords do not match",
  path: ["confirmPassword"],
});

export const changePassword = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  if (!req.customer) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }

  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      message: "Invalid request",
      errors: parsed.error.flatten(),
    });
    return;
  }

  const { currentPassword, newPassword } = parsed.data;

  try {
    const user = await User.findById(req.customer.id)
      .select("+passwordHash +tokenVersion")
      .lean();

    if (
      !user ||
      !user.passwordHash ||
      !(await bcrypt.compare(currentPassword, user.passwordHash))
    ) {
      res.status(401).json({ message: "Current password is incorrect" });
      return;
    }

    if (currentPassword === newPassword) {
      res.status(400).json({
        message: "New password must be different from the current password",
      });
      return;
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);

    await User.findByIdAndUpdate(req.customer.id, {
      $set: { passwordHash },
      $inc: { tokenVersion: 1 },
    });

    res.status(200).json({
      message: "Password changed successfully. Please sign in again.",
    });
  } catch (error) {
    console.error("Password change failed:", error);
    res.status(500).json({ message: "Unable to change password" });
  }
};

export const logoutCustomer = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  if (!req.customer) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }
  await User.updateOne(
    { _id: req.customer.id },
    { $inc: { tokenVersion: 1 } },
  );
  clearCustomerTokenCookie(res);
  res.status(200).json({ message: "Logged out" });
};

/*
||--------------------------------------------------------------------------
|| OTP SEND COOLDOWN CHECK
||--------------------------------------------------------------------------
*/
async function checkOtpCooldown(
  phone: string,
  purpose: string,
): Promise<number | null> {
  const recent = await (OtpSession as any).findOne({
    identifier: phone.toLowerCase().trim(),
    purpose,
  })
    .sort({ createdAt: -1 })
    .lean();

  if (!recent || !(recent as { createdAt?: Date }).createdAt) return null;

  const elapsed = Date.now() - (recent as { createdAt: Date }).createdAt.getTime();
  if (elapsed < OTP_RESEND_COOLDOWN_MS) {
    return Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsed) / 1000);
  }
  return null;
}

/*
||--------------------------------------------------------------------------
|| OTP SEND
|| POST /api/auth/otp/send
||--------------------------------------------------------------------------
*/
export const sendOtp = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  // STAGING_SAFE_MODE: email delivery is blocked, so no OTP is created or stored.
  if (isStagingExternalSideEffectsBlocked()) {
    console.info("[STAGING_SAFE_MODE] Suppressed external side effect: auth.otp.send");
    res.status(503).json({
      message: "Email delivery is blocked in STAGING_SAFE_MODE.",
      code: "STAGING_SAFE_MODE_EMAIL_BLOCKED",
    });
    return;
  }

  const parsed = otpSendSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: "Invalid request", errors: parsed.error.flatten() });
    return;
  }

  const { email } = parsed.data;

  const purpose: "LOGIN" | "REGISTER" | "AUTH" | "GUEST_CHECKOUT" | "PASSWORD_RESET" =
    parsed.data.purpose ?? "AUTH";

  // Enforce 60-second cooldown between OTP sends for the same email+purpose.
  const retryAfter = await checkOtpCooldown(email, purpose);
  if (retryAfter !== null) {
    res.status(429).json({
      message: "Please wait before requesting another OTP.",
      retryAfter,
    });
    return;
  }

  let cooldownClaim;
  try {
    cooldownClaim = await claimOtpSendCooldown(email, purpose);
  } catch (error) {
    console.error("OTP send reservation failed:", error);
    res.status(500).json({ message: "Unable to send OTP" });
    return;
  }

  if (!("claim" in cooldownClaim)) {
    res.status(429).json({
      message: "Please wait before requesting another OTP.",
      retryAfter: cooldownClaim.retryAfter,
    });
    return;
  }

  const otp = generateOtp();
  let providerAccepted = false;
  try {
    const nodeEnv = process.env.NODE_ENV;

    // Never disclose OTP values in UAT Safe Mode or through unsafe configuration.
    if (isUatExternalSideEffectsBlocked()) {
      logUatSuppressed("auth.otp.send", { purpose });
      await commitOtpSendCooldown(cooldownClaim.claim);
      await createOtpSession(
        email,
        purpose as "LOGIN" | "REGISTER" | "AUTH" | "GUEST_CHECKOUT" | "PASSWORD_RESET",
        otp,
      );
      res.status(200).json({
        message: "OTP prepared for UAT (external email delivery suppressed).",
        uatSuppressed: true,
      });
      return;
    }

    // Production and any other non-explicitly-safe environment must not return
    // OTP values in API responses. Non-production environments that are not
    // explicitly test/development require configured delivery (fail closed).
    if (nodeEnv !== "test" && nodeEnv !== "development") {
      if (!isBrevoConfigured()) {
        await releaseOtpSendCooldown(cooldownClaim.claim);
        res.status(503).json({
          message: "Email service is not configured. Please contact support.",
          code: "EMAIL_CONFIG_MISSING",
        });
        return;
      }

      const emailResult = await sendOtpEmail(email, otp, purpose);
      if (!emailResult.ok) {
        await releaseOtpSendCooldown(cooldownClaim.claim);
        res.status(502).json({
          message: "Unable to send OTP. Please try again later.",
          code: "EMAIL_DELIVERY_FAILED",
        });
        return;
      }

      providerAccepted = true;
      await commitOtpSendCooldown(cooldownClaim.claim);
      await createOtpSession(
        email,
        purpose as "LOGIN" | "REGISTER" | "AUTH" | "GUEST_CHECKOUT" | "PASSWORD_RESET",
        otp,
      );
      res.status(200).json({ message: "OTP sent successfully" });
      return;
    }

    // Explicit local/test or development convenience path: create the session
    // without external email delivery and return the OTP only in these
    // explicitly recognized non-production environments.
    await commitOtpSendCooldown(cooldownClaim.claim);
    await createOtpSession(
      email,
      purpose as "LOGIN" | "REGISTER" | "AUTH" | "GUEST_CHECKOUT" | "PASSWORD_RESET",
      otp,
    );
    res.status(200).json({ message: "OTP sent successfully", otp });
  } catch (error) {
    if (!providerAccepted) {
      try {
        await releaseOtpSendCooldown(cooldownClaim.claim);
      } catch {
        // The claim expires automatically if it cannot be released.
      }
    }
    console.error("OTP send failed:", error);
    res.status(500).json({ message: "Unable to send OTP" });
  }
};

/*
||--------------------------------------------------------------------------
|| OTP VERIFY
|| POST /api/auth/otp/verify
||--------------------------------------------------------------------------
|| Verifies a 6-digit OTP for the given customer email address.
|| For REGISTER purpose with pending registration, creates the account
|| directly and sets the customer JWT cookie.
|| Otherwise, sets the otp-registration-token cookie for subsequent
|| registration completion (preserving existing behavior).
*/
export const verifyOtp = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  const parsed = otpVerifySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: "Invalid request", errors: parsed.error.flatten() });
    return;
  }

  const { email, otp } = parsed.data;
  const purpose: "LOGIN" | "REGISTER" | "AUTH" | "GUEST_CHECKOUT" | "PASSWORD_RESET" =
    parsed.data.purpose ?? "AUTH";

  // PASSWORD_RESET OTP verification must use the dedicated reset-verification
  // endpoint so the correct reset proof cookie is issued (not a registration proof).
  if (purpose === "PASSWORD_RESET") {
    res.status(400).json({
      message: "Use the password reset verification flow.",
      code: "RESET_VERIFICATION_REQUIRED",
    });
    return;
  }

  try {
    const isValid = await verifyOtpCode(email, otp, purpose);

    if (!isValid) {
      res.status(401).json({ message: "Invalid or expired OTP" });
      return;
    }

    // If this is a REGISTER verification with a pending registration,
    // create the account directly and set the customer JWT cookie.
    if (purpose === "REGISTER") {
      const pending = await PendingRegistration.findOne({ email }).lean();
      if (pending) {
        // Create the customer account with the stored hashed password.
        const created = await User.create({
          name: pending.name,
          email: pending.email,
          phone: pending.phone,
          passwordHash: pending.passwordHash,
          emailVerified: true,
          active: true,
        });
        const user = created.toObject();

        await PendingRegistration.deleteOne({ email });

        const customerToken = createCustomerToken(
          user._id.toString(),
          user.tokenVersion ?? 0,
        );
        setCustomerTokenCookie(res, customerToken);

        res.status(200).json({
          message: "Account created and signed in successfully",
          redirectTo: "/account",
        });
        return;
      }
    }

    // For LOGIN purpose, authenticate an existing customer by email after
    // successful OTP verification. Never create an account through login OTP.
    if (purpose === "LOGIN") {
      const user = await User.findOne({ email }).select("+tokenVersion").lean();
      if (!user || !user.active) {
        // Generic response to avoid account enumeration via OTP login.
        res.status(401).json({ message: "Invalid or expired OTP" });
        return;
      }

      const customerToken = createCustomerToken(
        user._id.toString(),
        user.tokenVersion ?? 0,
      );
      setCustomerTokenCookie(res, customerToken);

      res.status(200).json({
        message: "Signed in successfully",
        redirectTo: "/account",
      });
      return;
    }

    // For other purposes (AUTH, GUEST_CHECKOUT, PASSWORD_RESET), preserve
    // existing behavior: set the otp-registration-token cookie for
    // subsequent registration or reset completion.
    const regToken = await createRegistrationToken(email);
    setRegistrationTokenCookie(res, regToken);
    res.status(200).json({
      message: "OTP verified successfully",
    });
  } catch (error) {
    console.error("OTP verification failed:", error);
    res.status(500).json({ message: "Unable to verify OTP" });
  }
};

/*
||--------------------------------------------------------------------------
|| FORGOT PASSWORD
|| POST /api/auth/forgot-password
||--------------------------------------------------------------------------
|| Sends a password reset OTP to the customer's email.
|| Never reveals whether an email address is registered.
*/
export const forgotPassword = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  // STAGING_SAFE_MODE: email delivery is blocked, so no OTP is created or stored.
  // The same response is returned for every address, so nothing is enumerated.
  if (isStagingExternalSideEffectsBlocked()) {
    console.info("[STAGING_SAFE_MODE] Suppressed external side effect: auth.otp.forgot_password");
    res.status(503).json({
      message: "Email delivery is blocked in STAGING_SAFE_MODE.",
      code: "STAGING_SAFE_MODE_EMAIL_BLOCKED",
    });
    return;
  }

  const parsed = forgotPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    // Generic response to avoid email enumeration.
    res.status(200).json(GENERIC_FORGOT_RESPONSE);
    return;
  }

  const { email } = parsed.data;

  // Enforce cooldown for all requests to avoid account-existence enumeration.
  const retryAfter = await checkOtpCooldown(email, "PASSWORD_RESET");
  if (retryAfter !== null) {
    res.status(429).json({
      message: "Please wait before requesting another reset code.",
      retryAfter,
    });
    return;
  }

  let cooldownClaim;
  try {
    cooldownClaim = await claimOtpSendCooldown(email, "PASSWORD_RESET");
  } catch (error) {
    console.error("Password reset OTP reservation failed:", error);
    res.status(500).json({ message: "Unable to process request" });
    return;
  }

  if (!("claim" in cooldownClaim)) {
    res.status(429).json({
      message: "Please wait before requesting another reset code.",
      retryAfter: cooldownClaim.retryAfter,
    });
    return;
  }

  // In production, perform identical request-path persistence for every valid
  // email address. Account lookup and OTP-session creation happen in the worker
  // so account existence does not change HTTP response-path database work.
  if (process.env.NODE_ENV === "production") {
    try {
      const otp = generateOtp();
      const encryptedOtp = encryptOtpEmailPayload(email, otp);
      const queued = await enqueueNotification({
        idempotencyKey: `password-reset:${cooldownClaim.claim.claimId}`,
        channel: "EMAIL",
        recipient: email,
        params: [encryptedOtp],
        eventType: "PASSWORD_RESET_OTP",
      });

      if (!queued.enqueued && !queued.duplicate) {
        await releaseOtpSendCooldown(cooldownClaim.claim);
        console.error("Forgot password email could not be queued for delivery.");
        res.status(200).json(GENERIC_FORGOT_RESPONSE);
        return;
      }

      await commitOtpSendCooldown(cooldownClaim.claim);
      res.status(200).json(GENERIC_FORGOT_RESPONSE);
      return;
    } catch {
      try {
        await releaseOtpSendCooldown(cooldownClaim.claim);
      } catch {
        // The claim expires automatically if it cannot be released.
      }
      console.error("Forgot password request could not be queued.");
      res.status(200).json(GENERIC_FORGOT_RESPONSE);
      return;
    }
  }

  // Only send OTP if the email is registered. Do not reveal existence.
  const user = await User.findOne({ email }).lean();
  if (!user) {
    try {
      await commitOtpSendCooldown(cooldownClaim.claim);
    } catch {
      // The claim expires automatically if it cannot be committed.
    }
    res.status(200).json(GENERIC_FORGOT_RESPONSE);
    return;
  }

  const otp = generateOtp();
  try {
    if (isUatExternalSideEffectsBlocked()) {
      logUatSuppressed("auth.otp.forgot_password", { purpose: "PASSWORD_RESET" });
      await commitOtpSendCooldown(cooldownClaim.claim);
      await createOtpSession(email, "PASSWORD_RESET" as "LOGIN" | "REGISTER" | "AUTH" | "GUEST_CHECKOUT" | "PASSWORD_RESET", otp);
      res.status(200).json(GENERIC_FORGOT_RESPONSE);
      return;
    }

    await commitOtpSendCooldown(cooldownClaim.claim);
    await createOtpSession(email, "PASSWORD_RESET", otp);

    res.status(200).json(GENERIC_FORGOT_RESPONSE);
  } catch (error) {
    try {
      await releaseOtpSendCooldown(cooldownClaim.claim);
    } catch {
      // The claim expires automatically if it cannot be released.
    }
    console.error("Forgot password failed.");
    res.status(200).json(GENERIC_FORGOT_RESPONSE);
  }
};

/*
||--------------------------------------------------------------------------
|| VERIFY RESET OTP
|| POST /api/auth/verify-reset-otp
||--------------------------------------------------------------------------
|| Verifies the password reset OTP and sets a reset proof cookie.
*/
export const verifyResetOtp = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  const parsed = otpVerifySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: "Invalid request", errors: parsed.error.flatten() });
    return;
  }

  const { email, otp } = parsed.data;

  try {
    const isValid = await verifyOtpCode(email, otp, "PASSWORD_RESET");

    if (!isValid) {
      res.status(401).json({ message: "Invalid or expired OTP" });
      return;
    }

    const resetToken = await createResetToken(email);
    setResetTokenCookie(res, resetToken);

    res.status(200).json({
      message: "Reset code verified successfully",
    });
  } catch (error) {
    console.error("Reset OTP verification failed:", error);
    res.status(500).json({ message: "Unable to verify reset code" });
  }
};

/*
||--------------------------------------------------------------------------
|| RESET PASSWORD
|| POST /api/auth/reset-password
||--------------------------------------------------------------------------
|| Resets the customer's password after OTP verification.
|| Invalidates existing sessions by incrementing tokenVersion.
*/
export const resetPassword = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  const token = req.cookies?.["otp-reset-token"];
  if (!token) {
    clearResetTokenCookie(res);
    res.status(401).json({ message: INVALID_RESET_PROOF_MESSAGE });
    return;
  }

  let decoded: {
    email?: string;
    purpose?: string;
    accountType?: string;
    jti?: string;
  };
  try {
    decoded = jwt.verify(token, getJwtSecret()) as {
      email?: string;
      purpose?: string;
      accountType?: string;
      jti?: string;
    };
  } catch {
    clearResetTokenCookie(res);
    res.status(401).json({ message: INVALID_RESET_PROOF_MESSAGE });
    return;
  }

  if (
    decoded.accountType !== "PASSWORD_RESET" ||
    decoded.purpose !== "PASSWORD_RESET" ||
    !decoded.email ||
    !decoded.jti
  ) {
    clearResetTokenCookie(res);
    res.status(401).json({ message: INVALID_RESET_PROOF_MESSAGE });
    return;
  }

  const email = decoded.email.toLowerCase();

  const parsed = resetPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      code: "INVALID_PASSWORD",
      message: "Please provide a valid password.",
    });
    return;
  }

  const { newPassword } = parsed.data;

  // Consume the reset proof (single-use).
  const proofConsumed = await consumeResetProof(decoded.jti, email);
  if (!proofConsumed) {
    clearResetTokenCookie(res);
    res.status(401).json({ message: INVALID_RESET_PROOF_MESSAGE });
    return;
  }

  clearResetTokenCookie(res);

  try {
    const passwordHash = await bcrypt.hash(newPassword, 12);

    const updated = await User.findOneAndUpdate(
      { email },
      {
        $set: { passwordHash },
        $inc: { tokenVersion: 1 },
      },
    );

    if (!updated) {
      res.status(401).json({
        message: "Invalid or expired reset session. Please request password reset again.",
      });
      return;
    }

    res.status(200).json({
      message: "Password reset successfully. Please sign in with your new password.",
    });
  } catch (error) {
    console.error("Password reset failed:", error);
    res.status(500).json({ message: "Unable to reset password" });
  }
};

export const completeRegistration = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  const token = req.cookies?.["otp-registration-token"];
  if (!token) {
    clearRegistrationTokenCookie(res);
    res.status(401).json({ message: INVALID_REGISTRATION_PROOF_MESSAGE });
    return;
  }

  let decoded: {
    email?: string;
    purpose?: string;
    accountType?: string;
    jti?: string;
  };
  try {
    decoded = jwt.verify(token, getJwtSecret()) as {
      email?: string;
      purpose?: string;
      accountType?: string;
      jti?: string;
    };
  } catch {
    clearRegistrationTokenCookie(res);
    res.status(401).json({ message: INVALID_REGISTRATION_PROOF_MESSAGE });
    return;
  }

  if (
    decoded.accountType !== "REGISTRATION" ||
    decoded.purpose !== "REGISTRATION" ||
    !decoded.email ||
    !decoded.jti
  ) {
    clearRegistrationTokenCookie(res);
    res.status(401).json({ message: INVALID_REGISTRATION_PROOF_MESSAGE });
    return;
  }

  // The verified email comes exclusively from the signed registration token
  // cookie - never from the request body.
  const email = decoded.email.toLowerCase();

  const parsed = registrationCompleteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      code: "PROFILE_REQUIRED",
      message: "Please provide your name to complete registration",
    });
    return;
  }

  const { name } = parsed.data;

  const existingUser = await User.findOne({ email }).select("+tokenVersion");
  if (existingUser) {
    const proofConsumed = await consumeRegistrationProof(decoded.jti, email);
    if (!proofConsumed) {
      clearRegistrationTokenCookie(res);
      res.status(401).json({ message: INVALID_REGISTRATION_PROOF_MESSAGE });
      return;
    }

    clearRegistrationTokenCookie(res);
    if (!existingUser.active) {
      res.status(200).json(GENERIC_AUTH_COMPLETION_RESPONSE);
      return;
    }

    const customerToken = createCustomerToken(
      existingUser._id.toString(),
      existingUser.tokenVersion ?? 0,
    );
    setCustomerTokenCookie(res, customerToken);
    res.status(200).json(GENERIC_AUTH_COMPLETION_RESPONSE);
    return;
  }

  const proofConsumed = await consumeRegistrationProof(decoded.jti, email);
  if (!proofConsumed) {
    clearRegistrationTokenCookie(res);
    res.status(401).json({ message: INVALID_REGISTRATION_PROOF_MESSAGE });
    return;
  }

  clearRegistrationTokenCookie(res);

  try {
    const created = await User.create({
      name: name.trim(),
      email,
      active: true,
    });
    const user = created.toObject();

    if (!user) {
      res.status(500).json({ message: "Unable to create customer account" });
      return;
    }

    // Issue the normal customer JWT and httpOnly customer-token cookie.
    const customerToken = createCustomerToken(
      user._id.toString(),
      user.tokenVersion ?? 0,
    );
    setCustomerTokenCookie(res, customerToken);

    res.status(200).json(GENERIC_AUTH_COMPLETION_RESPONSE);
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === 11000) {
      res.status(200).json(GENERIC_AUTH_COMPLETION_RESPONSE);
      return;
    }
    console.error("Customer registration failed:", error);
    res.status(500).json({ message: "Unable to create customer account" });
  }
};
