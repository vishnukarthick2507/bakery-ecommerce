# BLB-MASTER-118 — Final Decision

**Date:** 2026-12-04  
**Mode:** STRICTLY READ-ONLY

## Decision

**B — STAGING EXISTS, BUT ISOLATION IS INCOMPLETE**

## What is verified

- Two Render services are reported (prod `bakery-ecommerce` / `srv-dbg6qauk1f9s73bh4u6g`, `main`, `https://bakery-ecommerce-txuz.onrender.com`; staging `bakery-ecommerce-staging` / `srv-dbhprv67bikc73f8m8n0`, `fix/api-product-data-access`, `https://bakery-ecommerce-staging.onrender.com`, auto-deploy off, PR previews off). **PARTIALLY VERIFIED** (inventory provided; no Render API confirmation).
- Staging candidate branch is PR #4 (`fix/api-product-data-access`, `02b14f8`, OPEN/DRAFT/CLEAN, CI green, Vercel success on 2026-12-02). **VERIFIED**.
- Staging branch contains safety code: `STAGING_SAFE_MODE` requires `MONGODB_URI` DB name `bakery_staging` and rejects prod DB names. **VERIFIED (code on branch)**.
- Vercel frontend uses `BACKEND_INTERNAL_URL || NEXT_PUBLIC_API_URL` for server-side routing. **VERIFIED (code)**.
- Vercel Preview/Prod env names for backend URLs exist by target (BLB-116). **PARTIALLY VERIFIED**.

## What is not verified

- Render staging/prod latest deployment IDs, deployed commit SHAs, timestamps, health, suspension state. **UNKNOWN**.
- Render env var presence/values for staging and prod (including `MONGODB_URI`, `JWT_SECRET`, Razorpay/Brevo/Cloudinary/WhatsApp/CORS). **UNKNOWN**.
- Actual DB isolation (different URIs/DB names). **UNKNOWN/UNVERIFIED**.
- Whether `STAGING_SAFE_MODE=true` and `EMAIL_EXTERNAL_DELIVERY_BLOCKED=true` are set on staging. **UNKNOWN**.
- Whether Vercel Preview actually points to staging backend URL (vs production). **UNKNOWN**.
- Preview `NEXT_PUBLIC_SITE_URL` missing (known gap from BLB-116).

## Can staging safely receive UAT?

**NO — not yet verified safe.** Separate service exists, but database isolation and Preview routing are unproven. UAT must not proceed until isolation is owner-confirmed.

## Exact owner actions required

1. In Render dashboard (owner only, no secret sharing): confirm staging `MONGODB_URI` is dedicated non-prod DB (`bakery_staging`) and different from production; confirm `STAGING_SAFE_MODE=true`; confirm `EMAIL_EXTERNAL_DELIVERY_BLOCKED=true`; confirm Razorpay test keys only / no live WhatsApp/email side effects.
2. Confirm staging deployed commit SHA equals intended PR #4 head (`02b14f8`) or approved later commit.
3. In Vercel dashboard (owner only): confirm Preview `BACKEND_INTERNAL_URL`/`NEXT_PUBLIC_API_URL` point to `https://bakery-ecommerce-staging.onrender.com` (hostname only) and Production points to `https://bakery-ecommerce-txuz.onrender.com`. Confirm Preview `NEXT_PUBLIC_SITE_URL`.
4. Provide metadata-only confirmation (no values) so audit can be upgraded.

## Can Vercel configuration remediation proceed independently?

**YES, partially/with caution.** The `vercel.json` legacy `@secret` alias cleanup (BLB-115) is independent of staging isolation and can be planned on a fresh branch from `main`. But it must not be merged/applied without confirming required Vercel env vars exist correctly (BLB-116/118 gaps) and without owner approval.

## Next recommended mission

Owner-confirmed metadata follow-up: "BLB-MASTER-119 — Owner-Confirmed Staging Isolation & Vercel Routing Attestation" (metadata only). If confirmed, then proceed with minimal `vercel.json` cleanup implementation mission.

## Safety confirmation

- No secret values accessed or exposed.
- No environment settings changed.
- No source/configuration files modified.
- No branch or worktree switched.
- No PR modified.
- No commit, push, merge, rebase, or cherry-pick.
- No deployment or workflow triggered.
- Existing user changes and worktrees preserved.