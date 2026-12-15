# PHASE 13G-A — CONNECTED-ACCOUNT INFRASTRUCTURE EVIDENCE REPORT

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers  
**Evidence date:** 2026-12-07  
**Evidence source:** ChatGPT connected Render, MongoDB Atlas and Vercel accounts  
**Mode:** Documentation-only consolidation of previously retrieved metadata  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Status:** Infrastructure isolation not verified — production NO-GO

---

## 1. Executive summary

Previously retrieved connected-account metadata establishes the existence of separate Render staging and production services, one identified MongoDB Atlas project and cluster, and a Vercel project with Production and Preview deployment targets.

However, the available metadata does not establish that staging and production are connected to separate databases or that their runtime configurations are safely isolated.

Important findings:

- Two Render services exist: `bakery-ecommerce-staging` and `bakery-ecommerce`.
- Both Render services have public network access configured as Everywhere.
- One Atlas project and one cluster were identified.
- Three Atlas database users were identified, including two users with `readWriteAnyDatabase`.
- The Atlas network access list contains 27 entries, including `0.0.0.0/0`.
- Vercel has Production and Preview environment targets, but frontend-to-backend URL mapping remains unverified.
- Staging safety variable names were retrieved, but their values and runtime effects were not verified.
- Backup, restore and recovery evidence remains unavailable.

**Conclusion:** The connected-account metadata is useful infrastructure evidence, but it does not establish staging isolation or production readiness.

## 2. Evidence provenance

The following sources are distinguished:

| Evidence class | Description |
|---|---|
| Connected-account metadata | Previously retrieved by ChatGPT through the user's connected provider accounts |
| Local repository evidence | Static configuration and documentation previously inspected in the repository |
| Historical evidence | Earlier investigation findings that have not necessarily been revalidated |
| Owner-supplied evidence | Not received as of this report |
| Runtime/database evidence | Not collected; no database or runtime inspection was performed |

No metadata in this report should be described as newly owner-supplied.

## 3. Render account evidence

**Workspace ID:** `tea-d664c49r0fns73chfl7g`

### 3.1 Staging service

| Field | Retrieved metadata |
|---|---|
| Service name | `bakery-ecommerce-staging` |
| Service ID | `srv-dbhprv67bikc73f8m8n0` |
| URL | `https://bakery-ecommerce-staging.onrender.com` |
| Branch | `fix/api-product-data-access` |
| Commit | `02b14f8237bbc9eccafecbfb75c29f24b880428b` |
| Region | Oregon |
| Root directory | `backend` |
| Build command | `npm install` |
| Start command | `npm start` |
| Auto deploy | Off |
| PR previews | Off |
| Health check | Not configured |
| Public network access | Everywhere |

Latest previously retrieved deployment:

- Deployment ID: `dep-dc82bvc9v7es73fu6lsg`
- Status: Live
- Created: `2026-12-02T14:06:53.932979Z`
- Finished: `2026-12-02T14:08:01.778024Z`
- Last updated: `2026-12-05T13:46:28.274484Z`

### 3.2 Production service

| Field | Retrieved metadata |
|---|---|
| Service name | `bakery-ecommerce` |
| Service ID | `srv-dbg6qauk1f9s73bh4u6g` |
| Branch | `main` |
| Commit | `6c916a51e1b513718e204fce4c74096495bf4986` |
| Region | Oregon |
| Root directory | `backend/` |
| Build command | `npm install` |
| Start command | `npm start` |
| Auto deploy | On |
| Health check | Not configured |
| Public network access | Everywhere |

Latest previously retrieved deployment:

- Deployment ID: `dep-dc2aq8uc6qcc73eampv0`
- Status: Live
- Created: `2026-11-23T21:16:19.583138Z`
- Finished: `2026-11-23T21:17:28.229387Z`
- Last updated: `2026-12-05T16:09:12.399259Z`

### 3.3 Render environment metadata

Environment-variable names were inspected previously. Values were not retrieved.

The staging service's variable-name listing included:

- `STAGING_SAFE_MODE`
- `UAT_SAFE_MODE`
- `EMAIL_EXTERNAL_DELIVERY_BLOCKED`
- `MONGODB_URI`

The production listing included `MONGODB_URI`. The three staging safety variable names were not shown in the production listing.

**Limitations:**

- Variable names do not prove their values.
- Variable names do not prove that controls are active at runtime.
- The actual Atlas database target for either service is unknown.
- Environment-group associations remain unverified.
- Public network access set to Everywhere is a Render service setting; it is not the same setting as Atlas IP access-list rules.

## 4. MongoDB Atlas account evidence

**Organization:** `Vishnu's Org`  
**Project:** `Project 0`  
**Project ID:** `6abd6da25a17dbebbf3fd156`

Previously identified cluster:

| Field | Retrieved metadata |
|---|---|
| Cluster | `BluebellBakehouse` |
| Cluster ID | `6abd6ed56a34473d34f61346` |
| Provider | AWS |
| Region | Mumbai (`AP_SOUTH_1`) |
| Tier | Free |
| MongoDB version | 8.0.39 |

One Atlas project and one cluster appeared in the previously retrieved account listing.

### 4.1 Database users and permissions

| Database user | Retrieved role information |
|---|---|
| `vishnukarthick2507_db_user` | `readWriteAnyDatabase` on `admin` |
| `bakery_staging_user` | `readWriteAnyDatabase` on `admin` |
| `catalog_migration_temp` | Read on `test.products`; read/write on `bakery_staging.products` |

**Security observation:** The two broad roles require a least-privilege review. The existence of a staging-named user does not establish that the user is exclusively used by staging.

No service-to-user mapping or actual database name was verified.

### 4.2 Atlas network access

Previously retrieved metadata:

- Total access-list entries: 27.
- An entry for `0.0.0.0/0` was present.
- Its comment was `for deploy`.

This is a broad network allowance and requires owner review and an approved restriction plan.

Its presence does not establish unauthenticated database access.

### 4.3 Atlas evidence limitations

Not established:

- Actual staging database name.
- Actual production database name.
- Which database user each Render service uses.
- Whether staging and production share the same database.
- Whether separate Atlas projects or clusters are required.
- Backup schedule and latest successful backup.
- Restore procedure and restore-drill evidence.

No database connection or query was made.

## 5. Vercel account evidence

**Project:** `bakery-ecommerce`  
**Project ID:** `prj_b73gpTmsCt6RCV1xZWHSG2qbCDnc`  
**Team ID:** `team_CWu6Av7JRWv91YfWsmAqUFbs`  
**Framework:** Next.js

Previously retrieved metadata:

- Built-in Production and Preview environment targets exist.
- No custom environments were configured.
- Production and Preview environment-variable target configurations exist.
- Environment-variable values were not retrieved.

### 5.1 Latest overall deployment

| Field | Retrieved metadata |
|---|---|
| Deployment ID | `dpl_9cwgoKE3P6YxZKXFM2ZYMLgUju6p` |
| URL | `bakery-ecommerce-mjg6baygv-vishnukarthick2507-4760.vercel.app` |
| State | READY |
| Branch | `fix/api-product-data-access` |
| Commit | `02b14f8237bbc9eccafecbfb75c29f24b880428b` |
| Target | Unresolved / null |

This deployment must not be classified as Production or Preview because its target was unresolved.

### 5.2 Production-targeted deployment query

A separate previously retrieved query for Production-targeted deployments returned a `main` branch deployment with commit:

`fefd62f92f64c1d88a2fd1fcc97f9c723e1e5e61`

This is separate from the latest overall deployment result. The two results must not be conflated.

### 5.3 Vercel evidence limitations

Not established:

- Definitive production deployment identity.
- Production frontend-to-backend API URL mapping.
- Preview frontend-to-backend API URL mapping.
- Whether frontend and backend deployment environments are correctly separated.
- Whether the deployed frontend and backend commits are compatible.

## 6. Deployment drift

Previously recorded commit references:

| Component | Branch | Commit |
|---|---|---|
| Locally audited repository | `fix/public-product-api-security-pr5-ci-remediation` | `b5d0008fccf04b852f178f8ebab405ba12b66edc` |
| Render staging | `fix/api-product-data-access` | `02b14f8237bbc9eccafecbfb75c29f24b880428b` |
| Render production | `main` | `6c916a51e1b513718e204fce4c74096495bf4986` |
| Vercel latest overall | `fix/api-product-data-access` | `02b14f8237bbc9eccafecbfb75c29f24b880428b` |

These references establish different deployed and locally audited commit identities. They do not establish ancestry, code equivalence or release compatibility.

## 7. Consolidated evidence classification

Statuses apply to the currently available evidence, not assumptions about the actual infrastructure.

| Evidence requirement | Status | Reason |
|---|---|---|
| Render staging service identity | VERIFIED | Service metadata retrieved |
| Render production service identity | VERIFIED | Service metadata retrieved |
| Actual staging database name | MISSING | No verified mapping |
| Actual production database name | MISSING | No verified mapping |
| Render-to-Atlas service/user mapping | MISSING | No mapping evidence |
| Atlas database user role information | VERIFIED | Roles retrieved |
| Least-privilege compliance | CONFLICTING | Broad roles identified; suitability not established |
| Atlas `0.0.0.0/0` rule | VERIFIED | Access-list entry retrieved |
| Owner-approved network remediation | MISSING | No owner decision supplied |
| Render environment-group associations | MISSING | Not established |
| Staging safety variable names | VERIFIED | Names retrieved |
| Staging safety runtime values | MISSING | Values and runtime behavior not verified |
| Razorpay separation | MISSING | No evidence |
| Brevo staging protection | MISSING | No evidence |
| WhatsApp staging protection | MISSING | No evidence |
| Vercel project identity | VERIFIED | Project metadata retrieved |
| Production frontend/backend URL mapping | MISSING | Not established |
| Backup and restore evidence | MISSING | Not retrieved |
| Recovery and rollback ownership | MISSING | Not supplied |
| Written read-only staging authorization | MISSING | Not supplied |

## 8. Outstanding infrastructure gaps

### P0 — Critical blockers

- **GAP-13F-01:** Actual staging and production database names.
- **GAP-13F-02:** Render service-to-Atlas cluster/database/user mappings.
- **GAP-13F-03:** Least-privilege database role verification and owner-approved remediation.
- **GAP-13F-04:** Owner-approved justification or remediation for `0.0.0.0/0`.
- **GAP-13F-05:** Backup policy, latest backup, restore evidence and recovery ownership.

### P1 — High-priority gaps

- **GAP-13F-06:** Render environment-group names and service associations.
- **GAP-13F-07:** Staging runtime safety settings and provider protections.
- **GAP-13F-08:** Vercel production deployment target and frontend/backend mapping.
- **GAP-13F-09:** Production backend URL and environment mapping.

### P2 — Authorization and release evidence

- **GAP-13F-10:** Separate written authorization package for any read-only staging inspection.
- **GAP-13F-11:** Code equivalence and release ancestry.

## 9. Gate assessment

| Gate / decision | Current status | Reason |
|---|---|---|
| P0-01 — Staging isolation | BLOCKED | Database mappings and isolation not verified |
| P0-02 — Read-only inspection authorization | BLOCKED | Separate authorization package not supplied |
| Gate 3 | NO-GO | Isolation and staging evidence incomplete |
| Gate 5 | NO-GO | Runtime, provider and recovery evidence incomplete |
| Production readiness | NO-GO | Critical infrastructure evidence missing |

## 10. Required next actions

1. Obtain owner confirmation of actual staging and production database names and service mappings.
2. Obtain database role and network access review evidence.
3. Obtain Render environment-group associations and staging runtime safety evidence.
4. Obtain provider separation evidence for Razorpay, Brevo and WhatsApp.
5. Obtain Vercel production deployment and frontend/backend mapping evidence.
6. Obtain backup, restore, recovery and rollback documentation.
7. Obtain the separate written read-only inspection authorization package, including exact target, named operator, method, approved window, stop conditions and backup confirmation.
8. Conduct a documentation-only evidence review before considering any infrastructure inspection.

## 11. Scope and safety declaration

This report consolidates previously retrieved connected-account metadata only.

No new provider calls were made for this report.

No database connections, queries, migrations or customer-record access occurred.

No environment-variable values, credentials, tokens, cookies, passwords, private keys or connection strings were retrieved or recorded.

No Render, MongoDB Atlas, Vercel or other provider configuration was changed.

No runtime requests, deployments, restarts or infrastructure modifications were performed.

No application code, tests, dependencies, manifests or lockfiles were modified.

No Git staging, commit, push, merge, rebase, reset or clean operation was performed.

**Final decision: Connected-account evidence consolidation is complete. Infrastructure isolation remains unverified. P0-01 and P0-02 remain BLOCKED. Gate 3, Gate 5 and production readiness remain NO-GO.**