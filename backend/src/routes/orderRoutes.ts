import { Router } from "express";

import {
  createOrder,
  getOrderByNumber,
  getAllOrders,
  updateOrderStatus,
  getMyOrders,
  getMyOrderByNumber,
  trackGuestOrder,
  markOrderPaid,
  acceptProposal,
  declineProposal,
  requestAlternativeSlot,
  archiveOrder,
  restoreOrder,
  cancelCustomerOrder,
} from "../controllers/orderController.js";
import {
  authenticateAdmin,
  authenticateCustomer,
  optionalCustomerAuth,
} from "../middleware/auth.js";
import {
  createOrderLimiter,
  guestTrackingLimiter,
} from "../middleware/rateLimit.js";

const router: Router = Router();

// Create a new order (public)
router.post("/", createOrderLimiter, optionalCustomerAuth, createOrder);

router.get("/me", authenticateCustomer, getMyOrders);
router.get("/me/:orderNumber", authenticateCustomer, getMyOrderByNumber);
router.post("/track", guestTrackingLimiter, trackGuestOrder);

// Get all orders (admin only)
router.get("/", authenticateAdmin, getAllOrders);

// Update order status (admin only)
router.patch(
  "/:orderNumber/status",
  authenticateAdmin,
  updateOrderStatus,
);

// Mark payment as paid (admin only, PAY_AT_STORE orders)
router.post(
  "/:orderNumber/mark-paid",
  authenticateAdmin,
  markOrderPaid,
);

// Archive and restore orders (admin only)
router.patch(
  "/:orderNumber/archive",
  authenticateAdmin,
  archiveOrder,
);

router.patch(
  "/:orderNumber/restore",
  authenticateAdmin,
  restoreOrder,
);

// Customer-owned order cancellation
router.post(
  "/:orderNumber/cancel",
  authenticateCustomer,
  cancelCustomerOrder,
);

// Customer proposal actions
router.post(
  "/:id/proposal/accept",
  authenticateCustomer,
  acceptProposal,
);

router.post(
  "/:id/proposal/decline",
  authenticateCustomer,
  declineProposal,
);

router.post(
  "/:id/proposal/request-alternative",
  authenticateCustomer,
  requestAlternativeSlot,
);

// Get one order by order number (public)
router.get(
  "/:orderNumber",
  optionalCustomerAuth,
  getOrderByNumber,
);

export default router;
