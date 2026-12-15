import { v2 as cloudinary, type UploadApiResponse } from "cloudinary";
import { isUatExternalSideEffectsBlocked } from "../config/uatSafeMode.js";
import { isStagingExternalSideEffectsBlocked } from "../config/stagingSafeMode.js";
import { logUatSuppressed } from "./uatSafetyLog.js";

/*
|--------------------------------------------------------------------------
| CLOUDINARY CONFIGURATION
|--------------------------------------------------------------------------
| Securely configures Cloudinary using environment variables.
| The API secret is only used server-side to generate signed upload
| signatures. It is never returned to the browser.
|--------------------------------------------------------------------------
*/

export const CLOUDINARY_PRODUCT_FOLDER = "sv-bakery/products";
export const CLOUDINARY_CUSTOM_CAKE_FOLDER = "sv-bakery/custom-cakes";

export function isCloudinaryConfigured(): boolean {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME?.trim() &&
      process.env.CLOUDINARY_API_KEY?.trim() &&
      process.env.CLOUDINARY_API_SECRET?.trim(),
  );
}

export function getConfiguredCloudName(): string | null {
  const name = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  return name ? name : null;
}

export function configureCloudinary(): void {
  if (!isCloudinaryConfigured()) {
    throw new Error(
      "Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET in backend/.env.",
    );
  }

  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME!.trim(),
    api_key: process.env.CLOUDINARY_API_KEY!.trim(),
    api_secret: process.env.CLOUDINARY_API_SECRET!.trim(),
    secure: true,
  });
}

/*
|--------------------------------------------------------------------------
| SIGNED UPLOAD SIGNATURE
|--------------------------------------------------------------------------
| Generates the server-side signature required by Cloudinary's direct
| unsigned/signed upload flow from the browser.
|--------------------------------------------------------------------------
*/

export interface UploadSignatureOptions {
  folder?: string;
}

export interface UploadSignature {
  timestamp: number;
  signature: string;
  apiKey: string;
  cloudName: string;
  folder: string;
}

export function getUploadSignature(
  options: UploadSignatureOptions = {},
): UploadSignature {
  if (isUatExternalSideEffectsBlocked() || isStagingExternalSideEffectsBlocked()) {
    logUatSuppressed("cloudinary.upload_signature", { folder: options.folder ?? "sv-bakery/products" });
    throw new Error("External upload operations are blocked in UAT_SAFE_MODE or staging.");
  }

  configureCloudinary();

  const timestamp = Math.round(new Date().getTime() / 1000);
  const folder = options.folder ?? CLOUDINARY_PRODUCT_FOLDER;

  const signature = cloudinary.utils.api_sign_request(
    {
      timestamp,
      folder,
    },
    process.env.CLOUDINARY_API_SECRET!.trim(),
  );

  return {
    timestamp,
    signature,
    apiKey: process.env.CLOUDINARY_API_KEY!.trim(),
    cloudName: process.env.CLOUDINARY_CLOUD_NAME!.trim(),
    folder,
  };
}

/*
|--------------------------------------------------------------------------
| CLOUDINARY ASSET URL VALIDATION (H-002 / M-001)
|--------------------------------------------------------------------------
| Accept only HTTPS Cloudinary delivery URLs for the configured cloud and the
| expected folder. We do not trust client-supplied public IDs or folders.
|--------------------------------------------------------------------------
*/

export interface CloudinaryAssetValidationOptions {
  cloudName?: string | null;
  folder: string;
  resourceType?: "image";
}

function normalizeCloudinaryFolder(folder: string): string {
  return folder.trim().replace(/^\/+|\/+$/g, "");
}

function decodePathSegmentSafely(segment: string): string | null {
  let decoded = segment;
  for (let i = 0; i < 8; i++) {
    let next: string;
    try {
      next = decodeURIComponent(decoded);
    } catch {
      return null; // malformed percent-encoding
    }
    if (next === decoded) return decoded; // stable
    decoded = next;
  }
  // Deeply nested encoding did not stabilize within the safe bound; fail closed.
  return null;
}

function hasUnsafePathSegment(segment: string): boolean {
  if (!segment) return true;
  if (segment === "." || segment === "..") return true;

  const decoded = decodePathSegmentSafely(segment);
  if (decoded === null) return true;
  if (!decoded) return true;
  if (decoded === "." || decoded === "..") return true;
  // Reject separators/control chars that should never appear inside a single segment.
  if (decoded.includes("/") || decoded.includes("\\") || decoded.includes("\0")) return true;

  // Also reject raw/partially-encoded dot-segment variants (e.g. "." mixed with encoding)
  // by checking the fully-decoded segment name only (already done). No further normalization.
  return false;
}

export function extractCloudinaryPublicId(
  secureUrl: string,
  options: CloudinaryAssetValidationOptions,
): string | null {
  let url: URL;
  try {
    url = new URL(secureUrl);
  } catch {
    return null;
  }

  if (url.protocol !== "https:") return null;
  if (url.username || url.password) return null;
  if (url.hostname.toLowerCase() !== "res.cloudinary.com") return null;
  if (url.port) return null;
  if (url.search || url.hash) return null;

  const cloudName = (options.cloudName ?? getConfiguredCloudName())?.trim();
  if (!cloudName) return null;

  const folder = normalizeCloudinaryFolder(options.folder);
  const resourceType = options.resourceType ?? "image";
  if (!folder) return null;
  if (resourceType !== "image") return null;

  const prefix = `/${cloudName}/${resourceType}/upload/`;
  if (!url.pathname.startsWith(prefix)) return null;

  // Check raw (non-normalized) path segments to catch encoded dot-segments that
  // URL parsing may normalize away (e.g. %2e / %2e%2e).
  const rawPathMatch = secureUrl.match(/^https:\/\/res\.cloudinary\.com(\/[^?#]*)/i);
  const rawPath = rawPathMatch?.[1] ?? url.pathname;
  if (!rawPath.startsWith(prefix)) return null;
  const rawSegments = rawPath.slice(prefix.length).split("/").filter(Boolean);
  if (rawSegments.length === 0) return null;
  if (rawSegments.some((seg) => hasUnsafePathSegment(seg))) return null;

  const segments = url.pathname.slice(prefix.length).split("/").filter(Boolean);
  if (segments.length === 0) return null;

  // Skip transformation/version segments until the expected folder begins.
  let startIndex = -1;
  for (let i = 0; i < segments.length; i++) {
    const remaining = segments.slice(i).join("/");
    if (remaining === folder || remaining.startsWith(`${folder}/`)) {
      startIndex = i;
      break;
    }
    const seg = segments[i]!;
    if (/^v\d+$/.test(seg)) continue;
    // Transformation segments are expected before version/public id.
    if (/^[A-Za-z0-9_\-,;:.]+$/.test(seg) && /[,_:;]/.test(seg)) continue;
    // Unknown segment before folder; reject rather than guessing.
    return null;
  }

  if (startIndex < 0) return null;
  const publicIdSegments = segments.slice(startIndex);
  if (publicIdSegments.length === 0) return null;
  if (publicIdSegments.some((seg) => hasUnsafePathSegment(seg))) return null;

  const last = publicIdSegments[publicIdSegments.length - 1]!;
  publicIdSegments[publicIdSegments.length - 1] = last.replace(/\.[A-Za-z0-9]+$/, "");
  const publicId = publicIdSegments.join("/");

  if (publicId !== folder && !publicId.startsWith(`${folder}/`)) return null;
  // Require a file/object name under the folder (not just the folder itself).
  if (publicId === folder) return null;

  return publicId;
}

export function isAllowedCloudinaryAssetUrl(
  value: string,
  options: CloudinaryAssetValidationOptions,
): boolean {
  return Boolean(extractCloudinaryPublicId(value, options));
}

/*
|--------------------------------------------------------------------------
| DELETE CLOUDINARY ASSET
|--------------------------------------------------------------------------
| Destroys an uploaded asset by its public ID. Used to clean up product
| images that are removed or replaced during editing, and to avoid
| orphaned files in Cloudinary. Never throws on "not found" results.
|--------------------------------------------------------------------------
*/

export interface DeleteAssetOptions {
  expectedFolder?: string;
}

export async function deleteAsset(
  publicId: string,
  options: DeleteAssetOptions = {},
): Promise<{ result: string; deleted: boolean }> {
  if (isUatExternalSideEffectsBlocked() || isStagingExternalSideEffectsBlocked()) {
    logUatSuppressed("cloudinary.delete_asset");
    return {
      result: isStagingExternalSideEffectsBlocked()
        ? "suppressed_staging_safe_mode"
        : "suppressed_uat_safe_mode",
      deleted: false,
    };
  }

  const normalizedPublicId = publicId.trim();
  if (!normalizedPublicId) {
    return { result: "invalid_public_id", deleted: false };
  }
  if (normalizedPublicId.includes("..") || normalizedPublicId.startsWith("/")) {
    return { result: "invalid_public_id", deleted: false };
  }
  const publicIdSegments = normalizedPublicId.split("/").filter(Boolean);
  if (publicIdSegments.length === 0 || publicIdSegments.some((seg) => hasUnsafePathSegment(seg))) {
    return { result: "invalid_public_id", deleted: false };
  }

  if (options.expectedFolder) {
    const folder = normalizeCloudinaryFolder(options.expectedFolder);
    if (!(normalizedPublicId === folder || normalizedPublicId.startsWith(`${folder}/`)) || normalizedPublicId === folder) {
      return { result: "out_of_scope", deleted: false };
    }
  }

  configureCloudinary();

  try {
    const result = await cloudinary.uploader.destroy(normalizedPublicId, {
      invalidate: true,
    });

    const resultStr = result.result ?? "unknown";
    return {
      result: resultStr,
      deleted: resultStr === "deleted",
    };
  } catch (error) {
    return {
      result: "error",
      deleted: false,
    };
  }
}

/*
|--------------------------------------------------------------------------
| VERIFY CLOUDINARY URL
|--------------------------------------------------------------------------
| Lightweight check that a URL looks like a Cloudinary secure delivery URL.
|--------------------------------------------------------------------------
*/

export function isCloudinaryUrl(url: string): boolean {
  return /^https:\/\/res\.cloudinary\.com\//.test(url);
}

/*
|--------------------------------------------------------------------------
| EXTRACT PUBLIC ID (legacy wrapper)
|--------------------------------------------------------------------------
| Retained for compatibility. Prefer extractCloudinaryPublicId with folder
| and cloud constraints for security-sensitive operations.
|--------------------------------------------------------------------------
*/

export function extractPublicId(secureUrl: string): string | null {
  const match = secureUrl.match(/^https:\/\/res\.cloudinary\.com\/[^\/]+\/image\/upload\/(?:v\d+\/)?(.+?)(?:\.\w+)?$/);
  return match?.[1] ?? null;
}

export type { UploadApiResponse };
