# Owner Evidence 01 — Actual Database Names

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers  
**Phase:** 13G owner evidence (documentation-only review input)  
**Request reference:** `docs/PHASE-13F-A-OWNER-EVIDENCE-REQUEST.md` (Item 1)  
**Status:** TEMPLATE — NOT OWNER EVIDENCE (contains CONNECTED-ACCOUNT METADATA notes; owner confirmation still required)

## Provenance / safety
- This template is preparation only. It contains **no owner-supplied evidence** until completed by the owner.
- CONNECTED-ACCOUNT METADATA may be recorded here only with explicit provenance and must **not** be relabeled as owner-supplied evidence.
- Do **not** include passwords, API keys, tokens, cookies, private keys, connection strings, or full environment-variable values.
- Provide metadata only (names/IDs/status/timestamps/non-secret URLs) and redacted screenshots where needed.

## Evidence source
- Evidence source (dashboard/export/screenshot/attestation): OWNER INPUT REQUIRED (owner-supplied)
- Connected-account metadata source (if used): CONNECTED-ACCOUNT METADATA retrieved by ChatGPT through the user's connected provider accounts on 2026-12-07 (read-only).
- Provider/account context (name/ID only): Atlas connected account (Project 0 / `6abd6da25a17dbebbf3fd156`, cluster `BluebellBakehouse` / `6abd6ed56a34473d34f61346`); Render connected account (workspace `tea-d664c49r0fns73chfl7g`) — CONNECTED-ACCOUNT METADATA (2026-12-07).
- Evidence captured by (name/role): OWNER INPUT REQUIRED
- Capture date/time (include timezone): 2026-12-07 (connected-account metadata retrieval date; not owner-supplied)
- Verification window (if different): OWNER INPUT REQUIRED

## Service/resource identity
- Staging Render service name/ID (confirm): `bakery-ecommerce-staging` / `srv-dbhprv67bikc73f8m8n0` (Owner-supplied screenshot + CONNECTED-ACCOUNT METADATA, 2026-12-07)
- Production Render service name/ID (confirm): `bakery-ecommerce` / `srv-dbg6qauk1f9s73bh4u6g` (CONNECTED-ACCOUNT METADATA, 2026-12-07)
- Atlas org/project name/ID (confirm): `Vishnu's Org` / Project `Project 0` (`6abd6da25a17dbebbf3fd156`) (CONNECTED-ACCOUNT METADATA, 2026-12-07)
- Atlas cluster name/ID (confirm): `BluebellBakehouse` (`6abd6ed56a34473d34f61346`) (CONNECTED-ACCOUNT METADATA, 2026-12-07)

## Connected-account Atlas metadata (2026-12-07) — NOT owner-supplied / NOT runtime verification
| Field | Value | Provenance / limitation |
|---|---|---|
| Atlas org / project | `Vishnu's Org` / `Project 0` (`6abd6da25a17dbebbf3fd156`) | CONNECTED-ACCOUNT METADATA (ChatGPT, 2026-12-07). |
| Cluster | `BluebellBakehouse` (`6abd6ed56a34473d34f61346`) | CONNECTED-ACCOUNT METADATA. |
| Provider / region / tier / MongoDB version | AWS / Mumbai (`AP_SOUTH_1`) / Free / 8.0.39 | CONNECTED-ACCOUNT METADATA. |
| Actual staging database name | OWNER INPUT REQUIRED | Not established by connected-account metadata. |
| Actual production database name | OWNER INPUT REQUIRED | Not established by connected-account metadata. |
| Whether staging/production share same DB | UNKNOWN — OWNER INPUT REQUIRED | Shared cluster/project does **not** prove same DB or different DB. |

## Findings (owner input required)
| Field | Staging | Production | Notes / limitation |
|---|---|---|---|
| Actual database name | OWNER INPUT REQUIRED | OWNER INPUT REQUIRED | No DB name verified. |
| Same cluster or different cluster/resource? | OWNER INPUT REQUIRED | OWNER INPUT REQUIRED | Cluster `BluebellBakehouse` is known (connected-account metadata) but service-to-cluster/DB mapping is not owner-verified. |
| Same project or different project? | OWNER INPUT REQUIRED | OWNER INPUT REQUIRED | Project `Project 0` is known (connected-account metadata) but isolation/mapping not verified. |
| Evidence supports separation? (owner statement + metadata) | OWNER INPUT REQUIRED | OWNER INPUT REQUIRED | Do not claim verified isolation without mapping evidence. |

## Screenshot references
- Screenshot/file name(s): OWNER INPUT REQUIRED
- What each screenshot shows: OWNER INPUT REQUIRED
- Redaction confirmation (secrets/connection strings/values removed): OWNER INPUT REQUIRED

## Outstanding questions / gaps
- Actual staging database name: OWNER INPUT REQUIRED
- Actual production database name: OWNER INPUT REQUIRED
- Render staging service -> Atlas cluster/database/user mapping: OWNER INPUT REQUIRED
- Render production service -> Atlas cluster/database/user mapping: OWNER INPUT REQUIRED
- Is staging DB the same as production DB? OWNER INPUT REQUIRED (do not infer)

## Reviewer classification (leave blank for Phase 13G review)
- Status (VERIFIED / PARTIALLY VERIFIED / MISSING / CONFLICTING / NOT APPLICABLE): OWNER INPUT REQUIRED (reviewer)
- Reviewer note: OWNER INPUT REQUIRED (reviewer)
