import { Router } from "express";

import { getCustomerUploadSignatureController } from "../controllers/uploadController.js";
import { authenticateCustomer } from "../middleware/auth.js";
import { customerUploadSignatureLimiter } from "../middleware/rateLimit.js";

const router: Router = Router();

// Generate Cloudinary upload signature (authenticated customers only)
router.post(
  "/signature",
  authenticateCustomer,
  customerUploadSignatureLimiter,
  getCustomerUploadSignatureController,
);

export default router;
