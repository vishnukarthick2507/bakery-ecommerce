import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

const LEGACY_VERSION = "v1";
const VERSION = "v2";
const REGISTRATION_VERSION = "v3";
const ENCRYPTION_CONTEXT = "bluebell-password-reset-email-outbox-v1";
const KEYRING_CONTEXT = "bluebell-password-reset-email-outbox-v2";
const REGISTRATION_KEYRING_CONTEXT = "bluebell-registration-email-outbox-v1";
const KEY_ID_PATTERN = /^[A-Za-z0-9_-]{1,32}$/;

type Keyring = { activeKeyId: string; keys: Record<string, Buffer> };

export interface RegistrationEmailPayload {
  email: string;
  name: string;
  phone: string;
  password: string;
  otp: string;
}

function getLegacyKey(): Buffer {
  const secret = process.env.OTP_SECRET?.trim();
  if (!secret || secret.length < 16) {
    throw new Error("OTP_SECRET must be configured before processing legacy reset email jobs.");
  }
  // This derivation and v1 AAD are kept byte-for-byte compatible with queued v1 jobs.
  return createHmac("sha256", secret).update(ENCRYPTION_CONTEXT).digest();
}

function getConfiguredKeyring(): Keyring | null {
  const rawKeys = process.env.OTP_EMAIL_ENCRYPTION_KEYS;
  const activeKeyId = process.env.OTP_EMAIL_ENCRYPTION_ACTIVE_KEY_ID;
  if (rawKeys === undefined && activeKeyId === undefined) return null;
  if (rawKeys === undefined || !activeKeyId || !KEY_ID_PATTERN.test(activeKeyId)) {
    throw new Error("Password-reset encryption keyring configuration is invalid.");
  }

  let entries: unknown;
  try {
    entries = JSON.parse(rawKeys);
  } catch {
    throw new Error("Password-reset encryption keyring configuration is invalid.");
  }
  if (!entries || typeof entries !== "object" || Array.isArray(entries)) {
    throw new Error("Password-reset encryption keyring configuration is invalid.");
  }

  const keys: Record<string, Buffer> = Object.create(null) as Record<string, Buffer>;
  for (const [keyId, encodedKey] of Object.entries(entries)) {
    if (!KEY_ID_PATTERN.test(keyId) || typeof encodedKey !== "string" || !/^[A-Za-z0-9_-]+$/.test(encodedKey)) {
      throw new Error("Password-reset encryption keyring configuration is invalid.");
    }
    const key = Buffer.from(encodedKey, "base64url");
    if (key.length !== 32 || key.toString("base64url") !== encodedKey) {
      throw new Error("Password-reset encryption keyring configuration is invalid.");
    }
    keys[keyId] = key;
  }
  if (!Object.hasOwn(keys, activeKeyId)) {
    throw new Error("Password-reset active encryption key is unavailable.");
  }
  return { activeKeyId, keys };
}

function aad(email: string, keyId?: string): Buffer {
  return Buffer.from(
    keyId
      ? `${KEYRING_CONTEXT}:${VERSION}:${keyId}:PASSWORD_RESET:${email.toLowerCase()}`
      : `PASSWORD_RESET:${email.toLowerCase()}`,
  );
}

function seal(email: string, otp: string, key: Buffer, prefix: string[], keyId?: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(aad(email, keyId));
  const ciphertext = Buffer.concat([cipher.update(otp, "utf8"), cipher.final()]);
  return [
    ...prefix,
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(".");
}

/** Encrypt an OTP before it is persisted in the notification outbox. */
export function encryptOtpEmailPayload(email: string, otp: string): string {
  if (!/^\d{6}$/.test(otp)) throw new Error("Invalid OTP payload.");
  const keyring = getConfiguredKeyring();
  if (keyring) {
    const keyId = keyring.activeKeyId;
    return seal(email, otp, keyring.keys[keyId]!, [VERSION, keyId], keyId);
  }
  return seal(email, otp, getLegacyKey(), [LEGACY_VERSION]);
}

function decode(envelope: string): { version: string; keyId?: string; iv: Buffer; tag: Buffer; ciphertext: Buffer } {
  const parts = envelope.split(".");
  const [version] = parts;
  let keyId: string | undefined;
  let ivEncoded: string | undefined;
  let tagEncoded: string | undefined;
  let ciphertextEncoded: string | undefined;
  if (version === LEGACY_VERSION && parts.length === 4) {
    [, ivEncoded, tagEncoded, ciphertextEncoded] = parts;
  } else if (version === VERSION && parts.length === 5) {
    [, keyId, ivEncoded, tagEncoded, ciphertextEncoded] = parts;
    if (!keyId || !KEY_ID_PATTERN.test(keyId)) throw new Error("Invalid envelope.");
  } else {
    throw new Error("Invalid envelope.");
  }
  if (!ivEncoded || !tagEncoded || !ciphertextEncoded) throw new Error("Invalid envelope.");
  const iv = Buffer.from(ivEncoded, "base64url");
  const tag = Buffer.from(tagEncoded, "base64url");
  const ciphertext = Buffer.from(ciphertextEncoded, "base64url");
  if (iv.length !== 12 || tag.length !== 16 || ciphertext.length === 0) throw new Error("Invalid envelope.");
  return { version, ...(keyId ? { keyId } : {}), iv, tag, ciphertext };
}

/** Decrypt only for the password-reset email worker; the DB stores ciphertext, not the OTP. */
export function decryptOtpEmailPayload(email: string, envelope: string): string {
  try {
    const parsed = decode(envelope);
    let key: Buffer;
    if (parsed.version === LEGACY_VERSION) {
      key = getLegacyKey();
    } else {
      const keyring = getConfiguredKeyring();
      const keyId = parsed.keyId!;
      if (!keyring || !Object.hasOwn(keyring.keys, keyId)) throw new Error("Key unavailable.");
      key = keyring.keys[keyId]!;
    }
    const decipher = createDecipheriv("aes-256-gcm", key, parsed.iv);
    decipher.setAAD(aad(email, parsed.keyId));
    decipher.setAuthTag(parsed.tag);
    const plaintext = Buffer.concat([
      decipher.update(parsed.ciphertext),
      decipher.final(),
    ]).toString("utf8");
    if (!/^\d{6}$/.test(plaintext)) throw new Error("Invalid OTP.");
    return plaintext;
  } catch {
    throw new Error("Unable to decrypt password-reset email payload.");
  }
}

function registrationAad(email: string, keyId: string): Buffer {
  return Buffer.from(`${REGISTRATION_KEYRING_CONTEXT}:${REGISTRATION_VERSION}:${keyId}:REGISTRATION:${email.toLowerCase()}`);
}

function decodeRegistration(envelope: string): { keyId: string; iv: Buffer; tag: Buffer; ciphertext: Buffer } {
  const parts = envelope.split(".");
  const [version, keyId, ivEncoded, tagEncoded, ciphertextEncoded] = parts;
  if (version !== REGISTRATION_VERSION || !keyId || !KEY_ID_PATTERN.test(keyId) || !ivEncoded || !tagEncoded || !ciphertextEncoded) {
    throw new Error("Invalid envelope.");
  }
  const iv = Buffer.from(ivEncoded, "base64url");
  const tag = Buffer.from(tagEncoded, "base64url");
  const ciphertext = Buffer.from(ciphertextEncoded, "base64url");
  if (iv.length !== 12 || tag.length !== 16 || ciphertext.length === 0) throw new Error("Invalid envelope.");
  return { keyId, iv, tag, ciphertext };
}

/** Encrypt registration payload before outbox persistence. Plaintext password/OTP must never be stored/logged. */
export function encryptRegistrationEmailPayload(payload: RegistrationEmailPayload): string {
  const email = payload.email.toLowerCase().trim();
  if (!email || !payload.name || !payload.phone || !payload.password || !/^\d{6}$/.test(payload.otp)) {
    throw new Error("Invalid registration payload.");
  }
  const plaintext = JSON.stringify({
    email,
    name: payload.name,
    phone: payload.phone,
    password: payload.password,
    otp: payload.otp,
    purpose: "REGISTRATION",
  });
  const keyring = getConfiguredKeyring();
  if (keyring) {
    const keyId = keyring.activeKeyId;
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", keyring.keys[keyId]!, iv);
    cipher.setAAD(registrationAad(email, keyId));
    const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
    return [REGISTRATION_VERSION, keyId, iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), ciphertext.toString("base64url")].join(".");
  }
  // Legacy fallback uses OTP_SECRET-derived key with registration-specific AAD.
  const key = getLegacyKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(`${REGISTRATION_KEYRING_CONTEXT}:legacy:REGISTRATION:${email}`));
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return ["v1reg", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), ciphertext.toString("base64url")].join(".");
}

/** Decrypt registration payload in worker only. Never log the returned password. */
export function decryptRegistrationEmailPayload(email: string, envelope: string): RegistrationEmailPayload {
  try {
    const normalizedEmail = email.toLowerCase().trim();
    let plaintext: string;
    if (envelope.startsWith("v1reg.")) {
      const parts = envelope.split(".");
      const [, ivEncoded, tagEncoded, ciphertextEncoded] = parts;
      if (!ivEncoded || !tagEncoded || !ciphertextEncoded) throw new Error("Invalid envelope.");
      const iv = Buffer.from(ivEncoded, "base64url");
      const tag = Buffer.from(tagEncoded, "base64url");
      const ciphertext = Buffer.from(ciphertextEncoded, "base64url");
      if (iv.length !== 12 || tag.length !== 16 || ciphertext.length === 0) throw new Error("Invalid envelope.");
      const decipher = createDecipheriv("aes-256-gcm", getLegacyKey(), iv);
      decipher.setAAD(Buffer.from(`${REGISTRATION_KEYRING_CONTEXT}:legacy:REGISTRATION:${normalizedEmail}`));
      decipher.setAuthTag(tag);
      plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
    } else {
      const parsed = decodeRegistration(envelope);
      const keyring = getConfiguredKeyring();
      if (!keyring || !Object.hasOwn(keyring.keys, parsed.keyId)) throw new Error("Key unavailable.");
      const decipher = createDecipheriv("aes-256-gcm", keyring.keys[parsed.keyId]!, parsed.iv);
      decipher.setAAD(registrationAad(normalizedEmail, parsed.keyId));
      decipher.setAuthTag(parsed.tag);
      plaintext = Buffer.concat([decipher.update(parsed.ciphertext), decipher.final()]).toString("utf8");
    }
    const parsedPayload = JSON.parse(plaintext) as Partial<RegistrationEmailPayload> & { purpose?: string };
    if (
      parsedPayload.purpose !== "REGISTRATION" ||
      typeof parsedPayload.email !== "string" ||
      typeof parsedPayload.name !== "string" ||
      typeof parsedPayload.phone !== "string" ||
      typeof parsedPayload.password !== "string" ||
      typeof parsedPayload.otp !== "string" ||
      !/^\d{6}$/.test(parsedPayload.otp) ||
      parsedPayload.email.toLowerCase().trim() !== normalizedEmail
    ) {
      throw new Error("Invalid payload.");
    }
    return {
      email: normalizedEmail,
      name: parsedPayload.name,
      phone: parsedPayload.phone,
      password: parsedPayload.password,
      otp: parsedPayload.otp,
    };
  } catch {
    throw new Error("Unable to decrypt registration email payload.");
  }
}
