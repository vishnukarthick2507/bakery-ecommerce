import { Router } from "express";

import { getUploadSignatureController } from "../controllers/uploadController.js";
import { authenticateAdmin } from "../middleware/auth.js";
import { adminUploadSignatureLimiter } from "../middleware/rateLimit.js";

const router: Router = Router();

// Generate Cloudinary upload signature (admin only)
router.post(
  "/signature",
  authenticateAdmin,
  adminUploadSignatureLimiter,
  getUploadSignatureController,
);

export default router;
