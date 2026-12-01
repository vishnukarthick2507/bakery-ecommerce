# Bluebell Bakehouse — Project Overview

**Brand:** Bluebell Bakehouse (*S.V. Sweets & Bakers*)  
**Repository:** `https://github.com/vishnukarthick2507/bakery-ecommerce`  
**Release Candidate Branch:** `fix/pr4-unknown-product-stock` (local HEAD `9268d65`, built on PR #4 head `9640af5`)  
**Current Project Status:** `IMPLEMENTATION COMPLETE — RELEASE VERIFICATION PENDING`

## 1. Purpose
Bluebell Bakehouse is a full-stack bakery e-commerce web application enabling customers to browse freshly baked products, configure pickup or local delivery orders with IST (`Asia/Kolkata`) time slots, pay via Cash on Delivery (`COD`), Pay at Store (`PAY_AT_STORE`), or online Razorpay checkout, track orders, and submit bespoke custom cake requests. Store administrators manage inventory, orders, reschedule proposals, custom cake quotes, customer accounts, store settings, analytics, and WhatsApp notification operations through a dedicated admin portal.

## 2. Technology Stack
- **Frontend:** Next.js 16.3.3 (App Router), React 19, TypeScript, Tailwind CSS 4
- **Backend API:** Express 5.2.1, TypeScript (`tsx` runtime), Mongoose 9.10.3, Zod validation
- **Database:** MongoDB Atlas (cluster: `BluebellBakehouse`)
- **Integrations:** Razorpay (online payments + webhooks), Brevo (transactional email + OTP/alerts), Cloudinary (product & custom-cake image uploads), Google OAuth (customer sign-in), Meta WhatsApp Business Cloud API (opt-in transactional notifications + webhook)
- **Hosting Targets:** Vercel (frontend) and Render (backend)

## 3. Release Readiness Summary
- **Implemented & Locally Verified:** Core storefront, customer auth, guest & authenticated checkout, order lifecycle & rescheduling, custom cake quote-to-order workflow, admin dashboard/analytics/inventory/settings, CSRF/CORS/rate-limiting/sanitization security controls, 740/740 backend Vitest tests, 50/50 Playwright safe-CI E2E tests, and CI-configured Next.js production build.
- **Pending External / Client Actions:** Pushing/merging PR #4, configuring Vercel `NEXT_PUBLIC_API_URL` / `BACKEND_INTERNAL_URL` and Render staging/production environment variables, verifying live MongoDB Atlas isolation, completing live sandbox provider & staging UAT, and formal client sign-off.
