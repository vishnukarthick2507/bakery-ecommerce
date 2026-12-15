# Owner Evidence 02 — Render Staging Service → Atlas Mapping

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers  
**Phase:** 13G owner evidence (documentation-only review input)  
**Request reference:** `docs/PHASE-13F-A-OWNER-EVIDENCE-REQUEST.md` (Item 2)  
**Status:** TEMPLATE — NOT OWNER EVIDENCE (contains CONNECTED-ACCOUNT METADATA + owner-supplied screenshot metadata; owner confirmation/mapping still required)

## Provenance / safety
- This template is preparation only. It contains **no owner-supplied evidence** until completed by the owner.
- CONNECTED-ACCOUNT METADATA may be recorded here only with explicit provenance and must **not** be relabeled as owner-supplied evidence.
- Do **not** include passwords, API keys, tokens, cookies, private keys, connection strings, or full environment-variable values.
- Provide metadata only and redacted screenshots where needed.

## Evidence source
- Evidence source (dashboard/export/screenshot/attestation): Owner-supplied screenshot (shared in ChatGPT conversation on 2026-12-07). Screenshot filename: OWNER INPUT REQUIRED.
- Connected-account metadata source (if used): CONNECTED-ACCOUNT METADATA retrieved by ChatGPT through the user's connected provider accounts on 2026-12-07 (read-only).
- Provider/account context (name/ID only): Render connected account (workspace ID `tea-d664c49r0fns73chfl7g`); Atlas connected account (Project 0 / `6abd6da25a17dbebbf3fd156`, cluster `BluebellBakehouse` / `6abd6ed56a34473d34f61346`) — CONNECTED-ACCOUNT METADATA (2026-12-07).
- Evidence captured by (name/role): OWNER INPUT REQUIRED
- Capture date/time (include timezone): 2026-12-07 (owner-supplied screenshot shared in chat; exact dashboard capture timezone not provided)

## Service/resource identity
- Render service (staging) name: `bakery-ecommerce-staging` (Owner-supplied screenshot, 2026-12-07; also CONNECTED-ACCOUNT METADATA 2026-12-07)
- Render service (staging) ID: `srv-dbhprv67bikc73f8m8n0` (Owner-supplied screenshot, 2026-12-07; also CONNECTED-ACCOUNT METADATA 2026-12-07)
- Service type: Web Service (Owner-supplied screenshot, 2026-12-07)
- Region: Oregon (US West) (Owner-supplied screenshot, 2026-12-07)
- Service URL: `https://bakery-ecommerce-staging.onrender.com` (Owner-supplied screenshot, 2026-12-07)
- Repository: `vishnukarthick2507/bakery-ecommerce` (Owner-supplied screenshot, 2026-12-07)
- Render workspace/project (if shown): Workspace ID `tea-d664c49r0fns73chfl7g` (CONNECTED-ACCOUNT METADATA, 2026-12-07)
- Atlas org/project name/ID: `Vishnu's Org` / Project `Project 0` (`6abd6da25a17dbebbf3fd156`) (CONNECTED-ACCOUNT METADATA, 2026-12-07) — project identity only, not service mapping proof
- Atlas cluster name/ID: `BluebellBakehouse` (`6abd6ed56a34473d34f61346`) (CONNECTED-ACCOUNT METADATA, 2026-12-07) — cluster identity only, not service mapping proof

## Owner-supplied Render staging evidence (2026-12-07) — NOT runtime verification

| Field | Value | Provenance / limitation |
|---|---|---|
| Service name / ID | `bakery-ecommerce-staging` / `srv-dbhprv67bikc73f8m8n0` | Owner-supplied screenshot (2026-12-07). |
| Service type / status | Web Service / Live | Owner-supplied screenshot (2026-12-07). Dashboard status only. |
| Region | Oregon (US West) | Owner-supplied screenshot (2026-12-07). |
| Service URL | `https://bakery-ecommerce-staging.onrender.com` | Owner-supplied screenshot (2026-12-07). |
| Repository | `vishnukarthick2507/bakery-ecommerce` | Owner-supplied screenshot (2026-12-07). |
| Branch / visible commit | `fix/api-product-data-access` / `02b14f8` | Owner-supplied screenshot (2026-12-07). Visible commit short SHA only. |
| Root directory (build context) | `backend` | Owner-supplied screenshot (2026-12-07). |
| Build command | `npm install` | Owner-supplied screenshot (2026-12-07). |
| Auto-deploy | Off | Owner-supplied screenshot (2026-12-07). |
| PR previews | OWNER INPUT REQUIRED (not established by these screenshots) | Not established by supplied screenshots. |
| Health check | OWNER INPUT REQUIRED (not established by these screenshots) | Not established by supplied screenshots. |

## Connected-account metadata (Render/Atlas, 2026-12-07) — NOT owner-supplied / NOT runtime verification
| Field | Value | Provenance / limitation |
|---|---|---|
| Render service name / ID | `bakery-ecommerce-staging` / `srv-dbhprv67bikc73f8m8n0` | CONNECTED-ACCOUNT METADATA (ChatGPT, 2026-12-07, read-only). |
| Render branch / commit | `fix/api-product-data-access` / `02b14f8237bbc9eccafecbfb75c29f24b880428b` | CONNECTED-ACCOUNT METADATA. Dashboard metadata only. |
| Render auto-deploy / PR previews / health check / public network | Off / Off / Not configured / Everywhere | CONNECTED-ACCOUNT METADATA. |
| Render env var names listed (names only) | `STAGING_SAFE_MODE`, `UAT_SAFE_MODE`, `EMAIL_EXTERNAL_DELIVERY_BLOCKED`, `MONGODB_URI` | CONNECTED-ACCOUNT METADATA. Names only; values NOT retrieved. |
| Atlas org/project | `Vishnu's Org` / `Project 0` (`6abd6da25a17dbebbf3fd156`) | CONNECTED-ACCOUNT METADATA. Project identity only. |
| Atlas cluster | `BluebellBakehouse` (`6abd6ed56a34473d34f61346`), AWS Mumbai (`AP_SOUTH_1`), Free, MongoDB 8.0.39 | CONNECTED-ACCOUNT METADATA. Cluster identity only. |
| Atlas DB users observed (names/roles only) | `vishnukarthick2507_db_user` (`readWriteAnyDatabase@admin`), `bakery_staging_user` (`readWriteAnyDatabase@admin`), `catalog_migration_temp` (read `test.products`, readWrite `bakery_staging.products`) | CONNECTED-ACCOUNT METADATA. **No service-to-user mapping evidence.** |

## Findings (owner input required for mapping)
| Field | Value | Notes / limitation |
|---|---|---|
| Atlas project used by staging service | OWNER INPUT REQUIRED | Atlas project known by connected-account metadata, but service-to-project mapping not owner-verified. |
| Atlas cluster used by staging service | OWNER INPUT REQUIRED | Atlas cluster known by connected-account metadata, but service-to-cluster mapping not owner-verified. |
| Database name used by staging service | OWNER INPUT REQUIRED | No mapping verified. |
| Database user name used by staging service (name only) | OWNER INPUT REQUIRED | No mapping verified. Do not infer from username. |
| Environment/group or config source proving mapping (name only) | OWNER INPUT REQUIRED | No values. |
| Mapping independently confirmed (how)? | OWNER INPUT REQUIRED | OWNER INPUT REQUIRED |

## Screenshot references
- Screenshot/file name(s): OWNER INPUT REQUIRED (owner-supplied in chat; filename not recorded)
- What each screenshot shows: Render staging service identity/settings (name/ID/type/region/URL/repo/branch/commit/build command/auto-deploy) and env var names (masked values).
- Redaction confirmation (secrets/connection strings/values removed): Values were masked in supplied screenshots; no values recorded.

## Outstanding questions / gaps
- Actual staging database name: OWNER INPUT REQUIRED
- Atlas cluster-to-service mapping for staging: OWNER INPUT REQUIRED
- Database username used by staging service: OWNER INPUT REQUIRED
- Render environment-group names/associations: see 06 (owner confirmation: none observed)
- Actual runtime safety-setting values/state proof: OWNER INPUT REQUIRED

## Reviewer classification (leave blank for Phase 13G review)
- Status (VERIFIED / PARTIALLY VERIFIED / MISSING / CONFLICTING / NOT APPLICABLE): OWNER INPUT REQUIRED (reviewer)
- Reviewer note: OWNER INPUT REQUIRED (reviewer)
