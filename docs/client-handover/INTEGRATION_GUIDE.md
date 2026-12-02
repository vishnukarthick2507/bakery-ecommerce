# Bluebell Bakehouse — Third-Party Integration Guide

## 1. Razorpay (`backend/src/controllers/paymentController.ts`, `services/razorpay.ts`)
- **Implemented:** Order creation (`/api/payments/create-order`), payment retry (`/api/payments/retry`), client verification (`/api/payments/verify`), and raw-body webhook (`/api/payments/webhook`) with `crypto.timingSafeEqual` HMAC-SHA256 verification. Failed/mismatched payments trigger inventory restoration or `REVIEW_REQUIRED` reconciliation flags cleanly.
- **Verification Status:** Verified in automated Vitest integration suite (`payment.test.ts`); **live Razorpay test-mode sandbox verification against staging is pending external environment setup**.

## 2. Brevo Email (`backend/src/services/emailService.ts`)
- **Implemented:** OTP registration/password reset emails, admin login alerts, order confirmations, and reschedule expiry notifications. Supports `EMAIL_EXTERNAL_DELIVERY_BLOCKED` and `UAT_SAFE_MODE` fail-closed safety controls.
- **Verification Status:** Verified in Vitest (`emailService.test.ts`, `emailDeliverySafety.test.ts`, `emailService.adminLoginAlert.test.ts`); **live Brevo delivery on staging is pending credentials**.

## 3. Cloudinary (`backend/src/services/cloudinary.ts`, `uploadController.ts`)
- **Implemented:** Admin product image upload/deletion and authenticated customer custom-cake reference image upload with MIME/size validation.
- **Verification Status:** Verified in Vitest (`upload.test.ts`, `customerUpload.test.ts`); **live Cloudinary upload/delete on staging is pending credentials**.

## 4. Google OAuth (`backend/src/services/googleAuth.ts`, `customerAuthController.ts`)
- **Implemented:** Google ID token verification, account creation/linking, safe relative `redirectTo` validation, and rejection of deactivated (`active: false`) accounts (`401`).
- **Verification Status:** Verified with mocked Google verifier in `customerAuth.test.ts` and `auditDefectsRegression.test.ts`; **live OAuth redirect/origin test on Vercel/Render is pending deployment**.

## 5. Meta WhatsApp Business Cloud API (`whatsappService.ts`, `whatsappTemplateRegistry.ts`, `notificationOutboxWorker.ts`, `whatsappWebhookController.ts`)
- **Implemented:** Explicit checkout/custom-cake consent capture, outbox worker with lease/retry/reconciliation, signature-verified webhook, and fail-closed template registry (`NOT_SUBMITTED`, `enabled: false`).
- **Verification Status:** Verified in Vitest (`whatsapp*.test.ts`, `notificationOutbox*.test.ts`); **live messaging remains blocked pending Meta Business verification, template approval, and owner GO decision**.
