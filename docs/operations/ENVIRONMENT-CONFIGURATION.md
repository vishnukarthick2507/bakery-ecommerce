# Environment configuration inventory

This is a source-derived inventory, not evidence that any hosted environment is configured correctly. Never record secret values here. Confirm names and presence in the platform dashboard; verify actual values only through approved, access-controlled procedures.

## Frontend

| Variable | Use | Classification |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | Browser API origin | Public; must target the intended environment |
| `NEXT_PUBLIC_SITE_URL` | Public site origin and canonical URL construction | Public |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | Browser-side Google sign-in configuration | Public identifier |
| `BACKEND_INTERNAL_URL` | Server-side backend origin | Private configuration; never expose its value in reports |

## Backend

| Variable | Use | Classification |
|---|---|---|
| `MONGODB_URI` | MongoDB connection | Secret; environment-specific and isolated |
| `PORT`, `NODE_ENV`, `CORS_ORIGIN` | Listener/runtime/CORS configuration | Configuration; CORS must match the intended frontend |
| `JWT_SECRET`, `OTP_SECRET`, `OTP_EMAIL_ENCRYPTION_ACTIVE_KEY_ID`, `OTP_EMAIL_ENCRYPTION_KEYS` | Authentication and protected OTP data | Secrets; rotation and key identifiers require an owner procedure |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Server-side Google OAuth | Client ID is an identifier; client secret is secret |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Payment and webhook verification | Secrets/configuration; staging must use sandbox credentials |
| `BREVO_API_KEY`, `BREVO_FROM_EMAIL`, `BREVO_FROM_NAME`, `ADMIN_NOTIFICATION_EMAIL` | Email delivery and recipient | API key is secret; addresses are sensitive operational data |
| `EMAIL_EXTERNAL_DELIVERY_BLOCKED` | Suppresses external email side effects in protected modes | Safety control; confirm enabled for isolated tests/UAT |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Media storage | API secret is secret; account must be environment appropriate |
| `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_API_VERSION`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN` | WhatsApp integration/webhooks | Tokens and secrets are secret |
| `UAT_SAFE_MODE` | Enables UAT database target guard | Safety control; verify effective runtime state |
| `ADMIN_SEED_USERNAME`, `ADMIN_SEED_PASSWORD` | Admin seed/bootstrap configuration where enabled | Password is secret; disable or tightly control after bootstrap |

`E2E_MONGODB_URI` and E2E credentials are test-only names used by scripts and must point to disposable isolated resources. Do not configure them in production. Variable use and validation are distributed across source; this inventory does not prove that every deployment supplies the required set.

## Release checks

1. Confirm the target service, environment, domain and backend mapping.
2. Confirm database resource and credentials are dedicated to that environment; compare resource identifiers without exposing connection strings.
3. Confirm provider sandbox/test mode and outbound email/message suppression for staging.
4. Confirm required keys are present and access-controlled; never paste values into tickets or logs.
5. Confirm runtime health/readiness and record redacted evidence.

Hosted values, effective environment groups, credential inheritance and production configuration remain owner-verification items.
