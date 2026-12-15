# BLB-MASTER-118 — Render Deployment Status

**Date:** 2026-12-04  
**Mode:** STRICTLY READ-ONLY

## Known inventory (user-provided starting evidence, 2026-12-04)

| Field | Production | Staging |
|---|---|---|
| Service name | `bakery-ecommerce` | `bakery-ecommerce-staging` |
| Service ID | `srv-dbg6qauk1f9s73bh4u6g` | `srv-dbhprv67bikc73f8m8n0` |
| Branch | `main` | `fix/api-product-data-access` |
| URL | `https://bakery-ecommerce-txuz.onrender.com` | `https://bakery-ecommerce-staging.onrender.com` |
| Auto-deploy | enabled | disabled |
| PR previews | not stated | disabled |
| Reported status | not suspended | not suspended |

**Verification status:** PARTIALLY VERIFIED (inventory reported by user; no Render API/dashboard read-only metadata available in this session).

## Repo evidence

| Check | Result | Status |
|---|---|---|
| `origin/main` HEAD | `06b8475` | VERIFIED |
| `origin/fix/api-product-data-access` HEAD | `02b14f8` (PR #4, OPEN/DRAFT/CLEAN, CI+Vercel green on 2026-12-02) | VERIFIED |
| PR #4 base/head | `main` <- `fix/api-product-data-access` @ `02b14f8` | VERIFIED |
| Render production configured branch (render.yaml) | `main` | VERIFIED (repo config) |
| Render staging configured branch | no staging service in `render.yaml` | VERIFIED (repo absence) |

## Deployment metadata (Render)

| Question | Result | Status |
|---|---|---|
| Production latest deployment ID/status/commit/timestamp | Not accessible via available safe tooling | UNKNOWN |
| Staging latest deployment ID/status/commit/timestamp | Not accessible via available safe tooling | UNKNOWN |
| Staging actually deployed from `fix/api-product-data-access` | Claimed by inventory; not verified from Render deployment metadata | UNVERIFIED |
| Staging deployed commit matches intended candidate (`02b14f8`) | Unknown | UNKNOWN |
| Production remains deployed from `main` | Claimed by inventory/render.yaml intent; not verified from Render deployment metadata | PARTIALLY VERIFIED |
| Either service suspended/failed/unavailable | Reported not suspended; live status not verified | UNVERIFIED |
| Staging health-check configuration | Not inspectable from Render; backend has `/health` endpoint in code | PARTIALLY VERIFIED |
| Staging stale vs branch | Cannot determine without deployed commit SHA | UNKNOWN |

## Safety note

No Render API calls were made. No deployments/restarts triggered. No credentials used.