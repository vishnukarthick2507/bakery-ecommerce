import dotenv from "dotenv";
import mongoose from "mongoose";
import { pathToFileURL } from "node:url";
import { Product } from "./models/Product.js";
import { extractMongoDatabaseName } from "./config/uatStartupGuard.js";

dotenv.config();

export const REQUIRED_DB_NAME = "bakery_uat";
export const REQUIRED_SEED_PRODUCTS_CONFIRMATION = "I_UNDERSTAND_SEED_UAT_BAKERY_UAT";

export type ValidationResult =
  | { ok: true }
  | { ok: false; message: string };

function fail(message: string): ValidationResult {
  return { ok: false, message };
}

const seedProductData = [
  {
    name: "Classic Chocolate Cake",
    slug: "classic-chocolate-cake",
    description: "Rich chocolate cake layered with smooth chocolate cream.",
    price: 650,
    category: "Cakes",
    images: [],
    stock: 10,
    availability: "AVAILABLE",
    preparationTime: 120,
    active: true,
  },
  {
    name: "Red Velvet Cake",
    slug: "red-velvet-cake",
    description: "Soft red velvet cake with creamy cheese frosting.",
    price: 750,
    category: "Cakes",
    images: [],
    stock: 8,
    availability: "AVAILABLE",
    preparationTime: 150,
    active: true,
  },
  {
    name: "Black Forest Cake",
    slug: "black-forest-cake",
    description: "Chocolate sponge cake with whipped cream and cherries.",
    price: 700,
    category: "Cakes",
    images: [],
    stock: 8,
    availability: "AVAILABLE",
    preparationTime: 120,
    active: true,
  },
  {
    name: "Chocolate Brownie",
    slug: "chocolate-brownie",
    description: "Rich and fudgy chocolate brownie.",
    price: 120,
    category: "Brownies",
    images: [],
    stock: 25,
    availability: "AVAILABLE",
    preparationTime: 45,
    active: true,
  },
  {
    name: "Blueberry Cheesecake",
    slug: "blueberry-cheesecake",
    description: "Creamy cheesecake topped with blueberry compote.",
    price: 800,
    category: "Cheesecakes",
    images: [],
    stock: 6,
    availability: "AVAILABLE",
    preparationTime: 180,
    active: true,
  },
] as const;

/**
 * Accepts only an Atlas mongodb+srv:// URI whose database name is exactly
 * "bakery_uat". Every other database name (for example "test",
 * "bakery_staging", "bakery_uat_x"), missing name, non-SRV URI or malformed
 * URI is refused. The URI is never printed.
 */
export function validateMongoTarget(uri: string | undefined): ValidationResult {
  if (!uri || typeof uri !== "string" || uri.trim().length === 0) {
    return fail("MONGODB_URI is required.");
  }

  const raw = uri.trim();

  if (!raw.toLowerCase().startsWith("mongodb+srv://")) {
    return fail("Only an Atlas mongodb+srv:// URI with database bakery_uat is allowed for this script.");
  }

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return fail("MONGODB_URI is malformed or not parseable.");
  }

  if (parsed.protocol !== "mongodb+srv:") {
    return fail("Only an Atlas mongodb+srv:// URI with database bakery_uat is allowed for this script.");
  }

  if (!parsed.hostname) {
    return fail("MongoDB host is missing.");
  }

  // Reject multi-host authorities.
  const schemeSeparator = raw.indexOf("://");
  const authorityStart = schemeSeparator >= 0 ? schemeSeparator + 3 : 0;
  const authorityEndCandidates = [
    raw.indexOf("/", authorityStart),
    raw.indexOf("?", authorityStart),
    raw.indexOf("#", authorityStart),
  ].filter((i) => i >= 0);
  const authorityEnd = authorityEndCandidates.length > 0 ? Math.min(...authorityEndCandidates) : raw.length;
  const authority = raw.slice(authorityStart, authorityEnd);
  const hostAuthority = authority.includes("@") ? authority.slice(authority.lastIndexOf("@") + 1) : authority;
  if (hostAuthority.includes(",")) {
    return fail("Multiple MongoDB hosts are not allowed.");
  }

  const dbName = extractMongoDatabaseName(raw);
  if (dbName !== REQUIRED_DB_NAME) {
    return fail("MongoDB database name must be exactly bakery_uat.");
  }

  return { ok: true };
}

export function hasExplicitExecutionConfirmation(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return env.SEED_PRODUCTS_CONFIRM === REQUIRED_SEED_PRODUCTS_CONFIRMATION;
}

export async function seedProducts(): Promise<void> {
  const targetValidation = validateMongoTarget(process.env.MONGODB_URI);
  if (!targetValidation.ok) {
    console.error(`Seed aborted: ${targetValidation.message}`);
    process.exitCode = 1;
    return;
  }

  if (!hasExplicitExecutionConfirmation(process.env)) {
    console.error("Seed aborted: explicit execution confirmation is required.");
    process.exitCode = 1;
    return;
  }

  try {
    await mongoose.connect(process.env.MONGODB_URI!.trim());

    const slugs = seedProductData.map((product) => product.slug);
    await Product.deleteMany({ slug: { $in: [...slugs] } });

    const inserted = await Product.insertMany([...seedProductData]);
    console.log(`Inserted ${inserted.length} products into ${REQUIRED_DB_NAME}.`);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    const safeMessage = /MONGODB_URI|mongodb:\/\/|mongodb\+srv:\/\//i.test(message)
      ? "A database operation failed."
      : "Product seed failed.";
    console.error(`Seed aborted: ${safeMessage}`);
    process.exitCode = 1;
  } finally {
    try {
      if (mongoose.connection.readyState !== 0) {
        await mongoose.connection.close();
      }
    } catch {
      // Intentionally suppressed to avoid leaking sensitive connection details.
    }
  }
}

function isDirectRun(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return import.meta.url === pathToFileURL(entry).href;
  } catch {
    return false;
  }
}

if (isDirectRun()) {
  void seedProducts().then(() => {
    if (process.exitCode && process.exitCode !== 0) {
      process.exit(process.exitCode);
    }
  });
}
