# Owner Evidence 03 — Render Production Service → Atlas Mapping

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers  
**Phase:** 13G owner evidence (documentation-only review input)  
**Request reference:** `docs/PHASE-13F-A-OWNER-EVIDENCE-REQUEST.md` (Item 3)  
**Status:** TEMPLATE — NOT OWNER EVIDENCE (contains CONNECTED-ACCOUNT METADATA notes; owner confirmation still required)

## Provenance / safety
- This template is preparation only. It contains **no owner-supplied evidence** until completed by the owner.
- CONNECTED-ACCOUNT METADATA may be recorded here only with explicit provenance and must **not** be relabeled as owner-supplied evidence.
- Do **not** include passwords, API keys, tokens, cookies, private keys, connection strings, or full environment-variable values.
- Provide metadata only and redacted screenshots where needed.

## Evidence source
- Evidence source (dashboard/export/screenshot/attestation): OWNER INPUT REQUIRED (owner-supplied)
- Connected-account metadata source (if used): CONNECTED-ACCOUNT METADATA retrieved by ChatGPT through the user's connected provider accounts on 2026-12-07 (read-only).
- Provider/account context (name/ID only): Render connected account (workspace ID `tea-d664c49r0fns73chfl7g`); Atlas connected account (Project 0 / `6abd6da25a17dbebbf3fd156`, cluster `BluebellBakehouse` / `6abd6ed56a34473d34f61346`) — CONNECTED-ACCOUNT METADATA (2026-12-07).
- Evidence captured by (name/role): OWNER INPUT REQUIRED
- Capture date/time (include timezone): 2026-12-07 (connected-account metadata retrieval date; not owner-supplied)

## Service/resource identity
- Render service (production) name: `bakery-ecommerce` (CONNECTED-ACCOUNT METADATA, 2026-12-07)
- Render service (production) ID: `srv-dbg6qauk1f9s73bh4u6g` (CONNECTED-ACCOUNT METADATA, 2026-12-07)
- Render workspace/project (if shown): Workspace ID `tea-d664c49r0fns73chfl7g` (CONNECTED-ACCOUNT METADATA, 2026-12-07)
- Atlas org/project name/ID: `Vishnu's Org` / Project `Project 0` (`6abd6da25a17dbebbf3fd156`) (CONNECTED-ACCOUNT METADATA, 2026-12-07) — project identity only, not service mapping proof
- Atlas cluster name/ID: `BluebellBakehouse` (`6abd6ed56a34473d34f61346`) (CONNECTED-ACCOUNT METADATA, 2026-12-07) — cluster identity only, not service mapping proof

## Connected-account metadata (Render/Atlas, 2026-12-07) — NOT owner-supplied / NOT runtime verification
| Field | Value | Provenance / limitation |
|---|---|---|
| Render service name / ID | `bakery-ecommerce` / `srv-dbg6qauk1f9s73bh4u6g` | CONNECTED-ACCOUNT METADATA (ChatGPT, 2026-12-07, read-only). |
| Render branch / commit | `main` / `6c916a51e1b513718e204fce4c74096495bf4986` | CONNECTED-ACCOUNT METADATA. Dashboard metadata only. |
| Render auto-deploy / health check / public network | On / Not configured / Everywhere | CONNECTED-ACCOUNT METADATA. |
| Render env var names listed (names only) | `MONGODB_URI` | CONNECTED-ACCOUNT METADATA. Name only; value NOT retrieved. |
| Atlas org/project | `Vishnu's Org` / `Project 0` (`6abd6da25a17dbebbf3fd156`) | CONNECTED-ACCOUNT METADATA. Project identity only. |
| Atlas cluster | `BluebellBakehouse` (`6abd6ed56a34473d34f61346`), AWS Mumbai (`AP_SOUTH_1`), Free, MongoDB 8.0.39 | CONNECTED-ACCOUNT METADATA. Cluster identity only. |
| Atlas DB users observed (names/roles only) | `vishnukarthick2507_db_user` (`readWriteAnyDatabase@admin`), `bakery_staging_user` (`readWriteAnyDatabase@admin`), `catalog_migration_temp` (read `test.products`, readWrite `bakery_staging.products`) | CONNECTED-ACCOUNT METADATA. **No service-to-user mapping evidence.** |

## Findings (owner input required for mapping)
| Field | Value | Notes / limitation |
|---|---|---|
| Atlas project used by production service | OWNER INPUT REQUIRED | Atlas project known by connected-account metadata, but service-to-project mapping not owner-verified. |
| Atlas cluster used by production service | OWNER INPUT REQUIRED | Atlas cluster known by connected-account metadata, but service-to-cluster mapping not owner-verified. |
| Database name used by production service | OWNER INPUT REQUIRED | No mapping verified. |
| Database user name used by production service (name only) | OWNER INPUT REQUIRED | No mapping verified. Do not infer from username. |
| Environment/group or config source proving mapping (name only) | OWNER INPUT REQUIRED | No values. |
| Mapping independently confirmed (how)? | OWNER INPUT REQUIRED | OWNER INPUT REQUIRED |

## Screenshot references
- Screenshot/file name(s): OWNER INPUT REQUIRED
- What each screenshot shows: OWNER INPUT REQUIRED
- Redaction confirmation (secrets/connection strings/values removed): OWNER INPUT REQUIRED

## Outstanding questions / gaps
- Actual production database name: OWNER INPUT REQUIRED
- Atlas cluster-to-service mapping for production: OWNER INPUT REQUIRED
- Database username used by production service: OWNER INPUT REQUIRED
- Render environment-group names/associations: OWNER INPUT REQUIRED
- Production frontend/backend mapping: OWNER INPUT REQUIRED

## Reviewer classification (leave blank for Phase 13G review)
- Status (VERIFIED / PARTIALLY VERIFIED / MISSING / CONFLICTING / NOT APPLICABLE): OWNER INPUT REQUIRED (reviewer)
- Reviewer note: OWNER INPUT REQUIRED (reviewer)
