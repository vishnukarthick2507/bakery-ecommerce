# BLB-MASTER-118 — Environment Presence Matrix

**Date:** 2026-12-04  
**Mode:** STRICTLY READ-ONLY

## Constraint

Presence checks for Render/Vercel env values cannot be completed safely in this session:
- `vercel env ls` printed encrypted value blobs in BLB-116 and was **not rerun** (forbidden by mission rules).
- No Render read-only metadata interface available that guarantees no value exposure.
- Therefore Render-side variable presence is **UNKNOWN** (not guessed).

## Production (Render `bakery-ecommerce`) — presence only

| Variable | Presence | Status | Evidence |
|---|---|---|---|
| `JWT_SECRET` | UNKNOWN | UNKNOWN | `render.yaml` declares `sync:false` (expected) |
| `MONGODB_URI` | UNKNOWN | UNKNOWN | declared in `render.yaml` |
| `OTP_SECRET` | UNKNOWN | UNKNOWN | declared in `render.yaml` |
| `NEXT_PUBLIC_SITE_URL` | UNKNOWN | UNKNOWN | not in render.yaml; backend code may use fallback |
| Razorpay (`RAZORPAY_KEY_ID/SECRET/WEBHOOK_SECRET`) | UNKNOWN | UNKNOWN | declared in `render.yaml` |
| Brevo/email (`BREVO_API_KEY/FROM_EMAIL/FROM_NAME/ADMIN_NOTIFICATION_EMAIL`) | UNKNOWN | UNKNOWN | declared in `render.yaml` |
| Cloudinary (`CLOUDINARY_CLOUD_NAME/API_KEY/API_SECRET`) | UNKNOWN | UNKNOWN | declared in `render.yaml` |
| Google OAuth config | UNKNOWN | UNKNOWN | not in render.yaml; app uses `NEXT_PUBLIC_GOOGLE_CLIENT_ID` on frontend |
| WhatsApp (`WHATSAPP_*`) | UNKNOWN | UNKNOWN | not in render.yaml; present in backend .env.example |
| `CORS_ORIGIN` | UNKNOWN | UNKNOWN | declared in `render.yaml` |

## Staging (Render `bakery-ecommerce-staging`) — presence only

| Variable | Presence | Status | Evidence |
|---|---|---|---|
| `JWT_SECRET` | UNKNOWN | UNKNOWN | no safe inspection path |
| `MONGODB_URI` | UNKNOWN | UNKNOWN | critical for isolation; unknown |
| `OTP_SECRET` | UNKNOWN | UNKNOWN | unknown |
| `NEXT_PUBLIC_SITE_URL` | UNKNOWN | UNKNOWN | unknown |
| Razorpay config | UNKNOWN | UNKNOWN | must be test-mode for staging if used; unknown |
| Brevo/email config | UNKNOWN | UNKNOWN | unknown |
| Cloudinary config | UNKNOWN | UNKNOWN | unknown |
| Google OAuth config | UNKNOWN | UNKNOWN | unknown |
| WhatsApp config | UNKNOWN | UNKNOWN | unknown |
| `CORS_ORIGIN` | UNKNOWN | UNKNOWN | unknown |
| `STAGING_SAFE_MODE` | UNKNOWN | UNKNOWN | code on staging branch supports it; runtime env unknown |
| `EMAIL_EXTERNAL_DELIVERY_BLOCKED` | UNKNOWN | UNKNOWN | code supports it; runtime env unknown |

## Vercel (frontend project) — from BLB-116 metadata (names/targets only, no values)

| Variable | Preview | Production | Status |
|---|---|---|---|
| `BACKEND_INTERNAL_URL` | Present | Present | PARTIALLY VERIFIED (name/target only) |
| `NEXT_PUBLIC_API_URL` | Present | Present | PARTIALLY VERIFIED |
| `NEXT_PUBLIC_SITE_URL` | Missing | Present | PARTIALLY VERIFIED |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | Present | Present | PARTIALLY VERIFIED |
| `JWT_SECRET` | Missing | Missing | PARTIALLY VERIFIED (missing in inventory) |

## Conclusion

Environment presence matrix is **incomplete/unknown** for Render staging and production. Vercel only partially verified by name/target from BLB-116. No values exposed.