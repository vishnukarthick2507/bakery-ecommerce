# BLB-MASTER-117 — Hosting Architecture

**Date:** 2026-12-04  
**Mode:** STRICTLY READ-ONLY

## Verified architecture

| Component | Provider | Evidence | Status |
|---|---|---|---|
| Frontend (Next.js) | Vercel | `.vercel/repo.json` links project `bakery-ecommerce` (IDs redacted); `vercel.json`; DEPLOYMENT_WORKFLOW.md | VERIFIED |
| Backend (Express/Node) | Render | `render.yaml` (`type: web`, `name: bakery-ecommerce-backend`, `env: node`, `region: oregon`, `branch: main`); DEPLOYMENT_WORKFLOW.md references `https://bakery-ecommerce-txuz.onrender.com` | VERIFIED (repo config/docs) |
| Database | MongoDB (Atlas implied by env name `MONGODB_URI` sync:false) | `render.yaml`/backend env examples | PARTIALLY VERIFIED (provider account not inspected) |

## Services/environments

| Item | Finding | Evidence |
|---|---|---|
| Frontend production | Vercel project `bakery-ecommerce` (production deployments) | Vercel linkage/BLB-116 |
| Frontend preview | Vercel preview deployments for PRs/branches | PR #5/#6 Vercel contexts; `vercel ls` showed previews |
| Backend production service | Render web service `bakery-ecommerce-backend` (main branch per render.yaml) | `render.yaml` |
| Backend preview/staging service | No preview/staging Render service defined in repo | `render.yaml` contains single service; no other render manifests found |
| Shared frontend/backend deployment env | NO — separate providers (Vercel frontend, Render backend) | verified by config |
| Backend separate env-var config | YES — Render dashboard env vars (render.yaml uses `sync: false` for secrets) | `render.yaml` |

## Limitations

- No Render dashboard/API access used; live Render service/env configuration not verified.
- No Vercel dashboard value inspection.
- DEPLOYMENT_WORKFLOW.md contains stale note "No `render.yaml` exists" while `render.yaml` exists (doc drift). Also says Vercel needs `JWT_SECRET` shared secret.
- Render URL in docs may be real deployment endpoint but live service health not rechecked in this mission.