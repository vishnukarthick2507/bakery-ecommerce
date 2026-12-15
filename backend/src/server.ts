import express, { type Express } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import dotenv from "dotenv";
import mongoose from "mongoose";

import { connectDB } from "./config/db.js";
import productRoutes from "./routes/productRoutes.js";
import orderRoutes from "./routes/orderRoutes.js";
import customCakeRoutes from "./routes/customCakeRoutes.js";
import paymentRoutes from "./routes/paymentRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import analyticsRoutes from "./routes/analyticsRoutes.js";
import settingsRoutes from "./routes/settingsRoutes.js";
import adminOrderRoutes from "./routes/adminOrderRoutes.js";
import adminCustomerRoutes from "./routes/adminCustomerRoutes.js";
import adminInventoryRoutes from "./routes/adminInventoryRoutes.js";
import uploadRoutes from "./routes/uploadRoutes.js";
import customerUploadRoutes from "./routes/customerUploadRoutes.js";
import whatsappRoutes from "./routes/whatsappRoutes.js";
import whatsappWebhookRoutes from "./routes/whatsappWebhookRoutes.js";
import adminWhatsAppRoutes from "./routes/adminWhatsAppRoutes.js";
import { getJwtSecret } from "./config/jwt.js";
import { Order } from "./models/Order.js";
import { startInventoryExpiryWorker, stopInventoryExpiryWorker } from "./services/inventoryExpiry.js";
import { startProposalExpiryWorker, stopProposalExpiryWorker } from "./services/proposalExpiry.js";
import { startNotificationOutboxWorker, stopNotificationOutboxWorker } from "./services/notificationOutboxWorker.js";
import { csrfProtection } from "./middleware/csrf.js";
import { requestIdMiddleware } from "./middleware/requestId.js";
import { logger } from "./lib/logger.js";
import { getTrustedOrigins, normalizeOrigin } from "./lib/origin.js";
import {
  assertUatSafeModeConfig,
  assertUatSafeModeMongoTarget,
  getUatSafeModeStartupErrorMessage,
  isUatSafeModeEnabled,
} from "./config/uatSafeMode.js";
import {
  assertStagingSafeModeMongoTarget,
  isStagingSafeModeEnabledSafe,
  parseStagingSafeModeEnv,
} from "./config/stagingSafeMode.js";
import {
  assertEmailDeliverySafetyConfig,
  isExternalEmailDeliveryBlocked,
} from "./config/emailDeliverySafety.js";
import {
  getRazorpayWebhookIndexStatus,
  markRazorpayWebhookIndexNotReady,
  refreshRazorpayWebhookIndexStatus,
} from "./config/razorpayWebhookIndexReadiness.js";
import { validateUatRazorpayKey } from "./config/uatStartupGuard.js";

dotenv.config();

export const app: Express = express();
app.set("trust proxy", 1);
const PORT = process.env.PORT || 5000;

// Database readiness, tracked so /health can report it accurately.
let dbReady = false;

app.use(helmet());

app.use(cookieParser());

// Request ID middleware — must come early so all downstream handlers
// can access req.id for log correlation.
app.use(requestIdMiddleware);

// CSRF protection for cookie-authenticated state-changing requests.
// Must come after cookieParser() to read cookies, and before route handlers.
app.use(csrfProtection);

const corsOriginList = getTrustedOrigins();

app.use(
  cors({
    origin: (_origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
      // Allow requests with no origin (e.g. same-origin, mobile apps, curl).
      if (!_origin) {
        return callback(null, true);
      }
      const normalizedOrigin = normalizeOrigin(_origin);
      if (normalizedOrigin && corsOriginList.includes(normalizedOrigin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  }),
);

// Razorpay webhook signature must be verified against the exact
// raw bytes, so this route is parsed as raw before express.json().
app.use(
  "/api/payments/webhook",
  express.raw({ type: "application/json" }),
);

// WhatsApp webhook signature must be verified against the exact
// raw bytes Meta sent, so this route is parsed as raw before express.json().
app.use(
  "/api/whatsapp/webhook",
  express.raw({ type: "application/json" }),
);

app.use(express.json());

// Health check endpoint — lightweight, no secrets, reports database/readiness.
// Webhook index readiness is reported separately so non-webhook routes remain available.
//
// STAGING_SAFE_MODE: an instance without a successful database connection is not
// operational, so the response is 503 instead of 200 "degraded". Normal mode keeps
// its existing 200 degraded semantics, so production health checks are unchanged.
app.get("/health", (_req, res) => {
  const razorpayWebhookIndex = getRazorpayWebhookIndexStatus();
  const ready = dbReady && razorpayWebhookIndex.ready;

  if (!dbReady && isStagingSafeModeEnabledSafe()) {
    res.status(503).json({
      status: "unavailable",
      service: "bakery-api",
      database: "disconnected",
    });
    return;
  }

  res.status(200).json({
    status: ready ? "ok" : "degraded",
    service: "bakery-api",
    database: dbReady ? "connected" : "disconnected",
    razorpayWebhook: {
      indexReady: razorpayWebhookIndex.ready,
      reason: razorpayWebhookIndex.reason,
    },
  });
});

app.get("/", (_req, res) => {
  res.json({
    message: "The Cake Point API is running",
  });
});

app.use("/api/products", productRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/custom-cake-requests", customCakeRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/admin", authRoutes);
app.use("/api/admin", analyticsRoutes);
app.use("/api/admin/orders", adminOrderRoutes);
app.use("/api/admin/customers", adminCustomerRoutes);
app.use("/api/admin/inventory", adminInventoryRoutes);
app.use("/api/admin/uploads", uploadRoutes);
app.use("/api/customer/uploads", customerUploadRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/admin/whatsapp", adminWhatsAppRoutes);
app.use("/api/whatsapp", whatsappRoutes);
app.use("/api/whatsapp", whatsappWebhookRoutes);

let server: ReturnType<typeof app.listen> | null = null;

// Database connection is handled by config/db.ts (shared helper).
// It preserves normal-mode degraded startup and UAT/staging fail-fast throw behavior.

/** Closes the HTTP listener but never waits more than 5s for open connections. */
async function closeHttpServer(target: ReturnType<typeof app.listen>): Promise<void> {
  await new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, 5_000);
    target.close(() => {
      clearTimeout(timer);
      resolve();
    });
  });
}

export const startServer = async (): Promise<void> => {
  // Validate EMAIL_EXTERNAL_DELIVERY_BLOCKED regardless of mode. Missing defaults to false;
  // invalid values must fail startup to avoid silently permitting external email delivery.
  try {
    assertEmailDeliverySafetyConfig();
  } catch (error) {
    logger.error("EMAIL_EXTERNAL_DELIVERY_BLOCKED startup validation failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    process.exit(1);
  }

  // Resolve both safety flags BEFORE listening. An invalid boolean value must
  // stop startup here, not surface later as a silently degraded service.
  let uatSafeMode = false;
  let stagingSafeMode = false;
  try {
    uatSafeMode = isUatSafeModeEnabled();
    stagingSafeMode = parseStagingSafeModeEnv();
  } catch (error) {
    const message = getUatSafeModeStartupErrorMessage(error);
    logger.error("Safety-mode startup validation failed", { error: message });
    throw new Error(message);
  }

  // Never run two conflicting database safety policies. Do not pick one silently.
  if (uatSafeMode && stagingSafeMode) {
    const message =
      "STAGING_SAFE_MODE and UAT_SAFE_MODE cannot both be true. Set one of them to false and restart.";
    logger.error(message);
    throw new Error(message);
  }

  // STAGING_SAFE_MODE: validate the Atlas target before listening, so a bad
  // target never becomes a reachable HTTP service.
  if (stagingSafeMode) {
    try {
      assertStagingSafeModeMongoTarget(process.env.MONGODB_URI);
    } catch (error) {
      const message = getUatSafeModeStartupErrorMessage(error);
      logger.error("STAGING_SAFE_MODE startup validation failed", { error: message });
      throw new Error(message);
    }
  }

  // Validate UAT_SAFE_MODE and (when enabled) the verified local UAT MongoDB
  // target before listening/connecting/starting workers. In UAT_SAFE_MODE this
  // must fail safely and never fall back to another database.
  if (uatSafeMode) {
    try {
      assertUatSafeModeConfig();
    } catch (error) {
      logger.error("UAT_SAFE_MODE startup validation failed", {
        error: getUatSafeModeStartupErrorMessage(error),
      });
      process.exit(1);
    }
  }

  // UAT service guard: only when the database name is exactly bakery_uat,
  // refuse to start without a Razorpay TEST key id (rzp_test_).
  // For every other database name this check does nothing.
  const uatRazorpayGuard = validateUatRazorpayKey(process.env);
  if (!uatRazorpayGuard.ok) {
    logger.error(uatRazorpayGuard.message);
    process.exit(1);
    return;
  }

  // Validate JWT secret before listening — this is a required dependency.
  // Failure is logged clearly without exposing the secret value.
  try {
    getJwtSecret();
  } catch (error) {
    logger.error(
      "JWT_SECRET is not configured correctly (must be at least 32 characters). " +
        "Authentication will not work until it is set. " +
        (error instanceof Error ? error.message : String(error)),
    );
  }

  // Start the HTTP server after safety validation so a rejected target or an
  // invalid flag never becomes a reachable service. Health is 503 in staging
  // until the database connection succeeds.
  server = app.listen(PORT, () => {
    logger.info("API server started", {
      port: PORT,
      env: process.env.NODE_ENV,
      database: dbReady ? "connected" : "connecting",
      uatSafeMode,
      stagingSafeMode,
      emailExternalDeliveryBlocked: isExternalEmailDeliveryBlocked(),
    });
  });

  // Connect to the database. In UAT_SAFE_MODE or STAGING_SAFE_MODE this is
  // safety-critical: a failure stops the process instead of leaving a reachable
  // service without its verified database.
  try {
    dbReady = await connectDB();
  } catch (error) {
    if (uatSafeMode || stagingSafeMode) {
      const mode = stagingSafeMode ? "STAGING_SAFE_MODE" : "UAT_SAFE_MODE";
      logger.error(`${mode} database validation/connection failed`, {
        error: getUatSafeModeStartupErrorMessage(error),
      });
      if (server) {
        await closeHttpServer(server);
      }
      process.exit(1);
    }
  }

  // Razorpay webhook ledger safety: verify required unique index (read-only) after DB connect.
  // Do not create/sync indexes automatically. Webhook processing is guarded separately.
  mongoose.connection.on("disconnected", () => {
    dbReady = false;
    markRazorpayWebhookIndexNotReady("database_disconnected");
  });
  mongoose.connection.on("connected", () => {
    dbReady = true;
    void refreshRazorpayWebhookIndexStatus().catch((error) => {
      logger.error("Razorpay webhook index readiness refresh failed on reconnect", {
        errorName: error instanceof Error ? error.name : "Error",
      });
    });
  });

  if (dbReady) {
    const indexStatus = await refreshRazorpayWebhookIndexStatus();
    if (!indexStatus.ready) {
      logger.warn("Razorpay webhook index readiness check did not pass; webhooks will be blocked until verified", {
        reason: indexStatus.reason,
      });
    }
  } else {
    markRazorpayWebhookIndexNotReady("database_not_connected");
  }

  // Ensure Mongoose indexes exist. Non-fatal: orders still work without
  // index creation, just potentially slower queries.
  if (dbReady) {
    try {
      await Order.init();
    } catch (error) {
      logger.error(
        "Order index initialization failed: " +
          (error instanceof Error ? error.message : String(error)),
      );
    }
  }

  // Start background workers only after a successful database connection.
  // Workers depend on MongoDB; starting them without a connection causes
  // avoidable noisy failures.
  if (dbReady) {
    try {
      startInventoryExpiryWorker();
    } catch (error) {
      logger.error(
        "Inventory expiry worker failed to start: " +
          (error instanceof Error ? error.message : String(error)),
      );
    }

    // Start the proposal expiry worker. External notifications are centrally
    // blocked in UAT_SAFE_MODE.
    try {
      startProposalExpiryWorker();
    } catch (error) {
      logger.error(
        "Proposal expiry worker failed to start: " +
          (error instanceof Error ? error.message : String(error)),
      );
    }

    // Start the notification outbox worker. It processes durable WhatsApp/email
    // outbox jobs; external delivery remains fail-closed by UAT_SAFE_MODE and
    // template/consent validation gates.
    try {
      startNotificationOutboxWorker();
    } catch (error) {
      logger.error(
        "Notification outbox worker failed to start: " +
          (error instanceof Error ? error.message : String(error)),
      );
    }
  } else {
    logger.warn("Background workers not started: database not ready");
  }
};

// Start the server. Any startup error is logged clearly (no secrets)
// instead of crashing the process silently.
if (process.env.NODE_ENV !== "test") {
  void startServer().catch((error) => {
    logger.error(
      "Server startup failed: " + getUatSafeModeStartupErrorMessage(error),
    );

    // Fail closed: an invalid or enabled safety flag must never leave a
    // half-started process alive.
    let safetyModeEnabled = false;
    try {
      safetyModeEnabled = isUatSafeModeEnabled() || isStagingSafeModeEnabledSafe();
    } catch {
      safetyModeEnabled = true; // invalid flag value: treat as enabled
    }
    // A present but invalid STAGING_SAFE_MODE value reads as "disabled" through
    // the safe accessor, so presence alone must also stop the process.
    if (safetyModeEnabled || process.env.STAGING_SAFE_MODE !== undefined) {
      process.exit(1);
    }
  });

  // Graceful shutdown: close HTTP server, MongoDB, and expiry worker.
  async function gracefulShutdown(signal: string): Promise<void> {
    logger.info(`Received ${signal}, shutting down gracefully`);
    const srv = server;
    if (srv) {
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
    stopInventoryExpiryWorker();
    stopProposalExpiryWorker();
    await stopNotificationOutboxWorker();
    await mongoose.disconnect();
    logger.info("Graceful shutdown complete");
    process.exit(0);
  }

  process.on("SIGTERM", () => void gracefulShutdown("SIGTERM"));
  process.on("SIGINT", () => void gracefulShutdown("SIGINT"));
  process.on("uncaughtException", (error) => {
    logger.error("Uncaught exception", { error: error.message });
    process.exit(1);
  });
  process.on("unhandledRejection", (reason) => {
    logger.error("Unhandled rejection", { reason: String(reason) });
    process.exit(1);
  });
}
