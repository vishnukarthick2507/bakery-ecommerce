# BLB-ENG-024 â€” Deployment Owner Evidence Collection (READ-ONLY)

**Date:** 2026-12-02
**Status:** READ-ONLY evidence collection. No deployments, no config changes, no DB writes, no PR merge/draft changes.
**Related:** BLB-ENG-023 staging deployment forensics; PR #4 head `c413793f8c594278b1283c7764333dce726a44b5`.

## 1. Purpose
Collect owner/administrator-provided evidence needed to resolve staging deployment mismatch (public `stock` exposure on Render staging; Vercel preview `/api/products` timeout) before any external mutation.

## 2. Critical rules (do not violate)
- **Do NOT submit secrets:** no passwords, API keys, tokens, database connection strings, JWT secrets, webhook secrets, private keys, or credential values.
- Provide **names/IDs/SHAs/URLs/settings states** only; redact values where needed (e.g., â€œMONGODB_URI present: yes/noâ€).
- Do not perform deployments, env changes, DB writes, or production mutations as part of evidence collection.
- Do not assume access or invent missing provider information. Mark unknowns as **PENDING** or **BLOCKED**.

## 3. Evidence status legend
| Status | Meaning |
|---|---|
| **VERIFIED** | Evidence provided and reviewed; sufficient for decision. |
| **PENDING** | Requested; not yet provided. |
| **BLOCKED** | Cannot be obtained without owner action/access/approval. |

## 4. Render (staging backend) â€” required evidence
| # | Evidence item | Required detail (no secrets) | Owner/Admin | Status | Evidence / notes |
|---:|---|---|---|---|---|
| R1 | Staging service identity | Service name, Render service ID, dashboard URL (redacted if private), environment type (staging/preview/prod). | Render admin / Project owner | PENDING | |
| R2 | Repository connection | Connected GitHub repo, connected branch, auto-deploy on/off, root/build context. | Render admin | PENDING | |
| R3 | Deployed revision | Current deployed commit SHA, deploy time (UTC), deploy status, deploy logs summary (no secrets). | Render admin | PENDING | |
| R4 | Service URL mapping | Confirm which URL is staging: `https://bakery-ecommerce-staging.onrender.com`; confirm relationship to `bakery-ecommerce-txuz.onrender.com` and render.yaml `bakery-ecommerce-backend`. | Render admin | PENDING | |
| R5 | Environment variable NAMES only | List env var names present (values redacted). Confirm presence/state for: `NODE_ENV,PORT,CORS_ORIGIN,MONGODB_URI,JWT_SECRET,OTP_SECRET,RAZORPAY_*,BREVO_*,CLOUDINARY_*,WHATSAPP_*,ADMIN_NOTIFICATION_EMAIL,EMAIL_EXTERNAL_DELIVERY_BLOCKED`. | Render admin | PENDING | Do not send values. |
| R6 | Health/runtime evidence | `/health` response, runtime logs excerpt showing startup/SHA if available (no secrets). | Render admin | PENDING | |
| R7 | Access responsibility | Named person/role with Render access; backup contact; approval path for staging deploy. | Project owner | PENDING | |

## 5. MongoDB Atlas (staging isolation) â€” required evidence
| # | Evidence item | Required detail (no secrets) | Owner/Admin | Status | Evidence / notes |
|---:|---|---|---|---|---|
| M1 | Staging cluster/database identity | Atlas project name, cluster name, database name, environment label (staging). No connection string. | Atlas admin / Project owner | PENDING | Partial: Render Environment settings manually checked (no credentials/connection strings recorded) show staging MONGODB_URI database path = `bakery_staging`. Atlas project/cluster identity still unverified. |
| M2 | Production isolation proof | Evidence staging DB is separate from production (different cluster/project/db/user/role). Provide redacted comparison table. | Atlas admin | PENDING | Partial: Render Environment settings manually checked (no credentials/connection strings recorded) show production MONGODB_URI database path = `test`; staging = `bakery_staging` (different DB names). Full cluster/project/db-user/role/network isolation still unverified. **Critical blocker for any staging writes/UAT.** |
| M3 | Staging DB user/role (redacted) | DB username/role name only, least-privilege confirmation; no password/connection string. | Atlas admin | PENDING | |
| M4 | Network/access controls | IP allowlist/VPC peering summary (no secrets), backup/snapshot policy for staging. | Atlas admin | PENDING | |
| M5 | Access responsibility | Named person/role with Atlas access; backup contact; approval path for DB changes. | Project owner | PENDING | |

## 6. Vercel (frontend/preview) â€” required evidence
| # | Evidence item | Required detail (no secrets) | Owner/Admin | Status | Evidence / notes |
|---:|---|---|---|---|---|
| V1 | Project identity | Vercel project name/ID/team, connected GitHub repo, production branch. | Vercel admin / Project owner | PENDING | |
| V2 | Preview deployment SHA | For `https://bakery-ecommerce-topaz.vercel.app` (or current preview): deployment ID, commit SHA, branch/PR, build status/time. | Vercel admin | PENDING | |
| V3 | Backend target config (names/state only) | Confirm `BACKEND_INTERNAL_URL` and/or `NEXT_PUBLIC_API_URL` are set for Preview/Production (present/missing/secret-ref), and which environment they target (staging/prod). No values. | Vercel admin | PENDING | |
| V4 | Env var names only | List env var names present in Preview/Production (values redacted). | Vercel admin | PENDING | |
| V5 | Rewrite/proxy behavior | Confirm build used expected next.config rewrite; any proxy/error logs for `/api/products` timeout (no secrets). | Vercel admin | PENDING | |
| V6 | Access responsibility | Named person/role with Vercel access; backup contact; approval path for env/deploy changes. | Project owner | PENDING | |

## 7. Ownership and access responsibility matrix
| Provider | Primary owner/role | Backup | Access needed | Approval required for | Current status |
|---|---|---|---|---|---|
| Render | TBD (owner to assign) | TBD | Dashboard/read logs/deploy settings | Staging deploy, env changes | BLOCKED (owner assignment pending) |
| MongoDB Atlas | TBD | TBD | Project/cluster read, user/role review | DB/user/network changes | BLOCKED |
| Vercel | TBD | TBD | Project/env/deployment read | Env changes, redeploy | BLOCKED |
| GitHub | Repo admin/owner | TBD | PR/repo/settings read | Merge, branch protection changes | VERIFIED (read-only PR access used) |

## 8. Known read-only findings (pre-filled)
| # | Finding | Status | Evidence |
|---:|---|---|---|
| K1 | PR #4 head contains `PUBLIC_PRODUCT_FIELDS` fix | VERIFIED | `c413793...`, git history/source inspection |
| K2 | Staging `/api/products`, `/slug/:slug`, `/:id` expose `stock` | VERIFIED | Read-only GET 2026-12-02 |
| K3 | Vercel topaz `/api/products` timed out | VERIFIED | Read-only GET 2026-12-02 |
| K4 | Render staging service identity/SHA/DB isolation | PENDING | Owner/admin evidence required |
| K5 | Vercel preview backend target/env config | PENDING | Owner/admin evidence required |

## 9. Exact information the project owner must obtain
### From Render admin
- Staging service name/ID, repo/branch, auto-deploy, deployed SHA/time, URL mapping, env var **names only**, runtime/health log excerpt (no secrets), confirmation staging is not prod.

### From MongoDB Atlas admin
- Staging project/cluster/db identity, proof separate from production, DB user/role names only (no passwords/connection strings), network/backup summary.

### From Vercel admin
- Project identity, preview deployment ID/SHA/branch for topaz, `BACKEND_INTERNAL_URL`/`NEXT_PUBLIC_API_URL` presence/target by environment (no values), env var names only, proxy error evidence.

### From Project owner
- Assign named responsible person + backup for each provider; confirm approval path; provide evidence in this document or attached redacted screenshots.

**Stop condition:** No external mutations. Collect evidence only until owner/admin responses are received and verified.