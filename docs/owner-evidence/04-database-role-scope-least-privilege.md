# Owner Evidence 04 — Database Role Scope / Least Privilege

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers  
**Phase:** 13G owner evidence (documentation-only review input)  
**Request reference:** `docs/PHASE-13F-A-OWNER-EVIDENCE-REQUEST.md` (Item 4)  
**Status:** TEMPLATE — NOT OWNER EVIDENCE (contains CONNECTED-ACCOUNT METADATA notes; owner confirmation still required)

## Provenance / safety
- This template is preparation only. It contains **no owner-supplied evidence** until completed by the owner.
- CONNECTED-ACCOUNT METADATA may be recorded here only with explicit provenance and must **not** be relabeled as owner-supplied evidence.
- Do **not** include passwords, API keys, tokens, cookies, private keys, connection strings, or full environment-variable values.

## Evidence source
- Evidence source (dashboard/export/screenshot/attestation): OWNER INPUT REQUIRED (owner-supplied)
- Connected-account metadata source (if used): CONNECTED-ACCOUNT METADATA retrieved by ChatGPT through the user's connected provider accounts on 2026-12-07 (read-only).
- Provider/account context (name/ID only): Atlas connected account (Project 0 / `6abd6da25a17dbebbf3fd156`, cluster `BluebellBakehouse` / `6abd6ed56a34473d34f61346`) — CONNECTED-ACCOUNT METADATA (2026-12-07).
- Evidence captured by (name/role): OWNER INPUT REQUIRED
- Capture date/time (include timezone): 2026-12-07 (connected-account metadata retrieval date; not owner-supplied)

## Service/resource identity
- Staging DB user name (name only): OWNER INPUT REQUIRED (no service-to-user mapping evidence)
- Production DB user name (name only): OWNER INPUT REQUIRED (no service-to-user mapping evidence)
- Atlas project/cluster/database(s) in scope: `Project 0` (`6abd6da25a17dbebbf3fd156`) / `BluebellBakehouse` (`6abd6ed56a34473d34f61346`) (CONNECTED-ACCOUNT METADATA, 2026-12-07); actual staging/production DB names OWNER INPUT REQUIRED

## Connected-account Atlas metadata (2026-12-07) — NOT owner-supplied / NOT runtime verification

| Database user (name only) | Retrieved role information | Provenance / limitation |
|---|---|---|
| `vishnukarthick2507_db_user` | `readWriteAnyDatabase` on `admin` | CONNECTED-ACCOUNT METADATA (ChatGPT, 2026-12-07). Role fact only; **not** assigned to a specific Render service by evidence. |
| `bakery_staging_user` | `readWriteAnyDatabase` on `admin` | CONNECTED-ACCOUNT METADATA (ChatGPT, 2026-12-07). Name suggests staging but **does not prove** staging-service assignment or DB isolation. |
| `catalog_migration_temp` | Read on `test.products`; read/write on `bakery_staging.products` | CONNECTED-ACCOUNT METADATA (ChatGPT, 2026-12-07). Role fact only; scope/appropriateness requires owner review. |

**Security observation (connected-account metadata):** Broad roles (`readWriteAnyDatabase` on `admin`) require least-privilege review. No service-to-user mapping or actual DB name verified.

## Findings (owner input required)
| Field | Staging user | Production user | Notes / limitation |
|---|---|---|---|
| User name (name only) | OWNER INPUT REQUIRED | OWNER INPUT REQUIRED | Do not infer from username. |
| Role(s) / scope | OWNER INPUT REQUIRED | OWNER INPUT REQUIRED | Connected-account role facts listed above; service mapping unverified. |
| Database(s) granted | OWNER INPUT REQUIRED | OWNER INPUT REQUIRED | OWNER INPUT REQUIRED |
| Broad `readWriteAnyDatabase` on `admin` present? | OWNER INPUT REQUIRED (owner confirmation for mapped user) | OWNER INPUT REQUIRED (owner confirmation for mapped user) | Connected-account metadata shows two users with this role; mapping unknown. |
| Least-privilege compliant? (owner assessment) | OWNER INPUT REQUIRED | OWNER INPUT REQUIRED | Requires evidence. |
| If broad roles remain: remediation plan/timeline/owner | OWNER INPUT REQUIRED | OWNER INPUT REQUIRED | OWNER INPUT REQUIRED |

## Screenshot references
- Screenshot/file name(s): OWNER INPUT REQUIRED
- What each screenshot shows: OWNER INPUT REQUIRED
- Redaction confirmation (secrets/connection strings/values removed): OWNER INPUT REQUIRED

## Outstanding questions / gaps
- Which DB user is used by Render staging service (`bakery-ecommerce-staging` / `srv-dbhprv67bikc73f8m8n0`)? OWNER INPUT REQUIRED
- Which DB user is used by Render production service (`bakery-ecommerce` / `srv-dbg6qauk1f9s73bh4u6g`)? OWNER INPUT REQUIRED
- Are `readWriteAnyDatabase@admin` roles still present for mapped users? OWNER INPUT REQUIRED
- Owner-approved least-privilege remediation plan/timeline/risk owner: OWNER INPUT REQUIRED

## Reviewer classification (leave blank for Phase 13G review)
- Status (VERIFIED / PARTIALLY VERIFIED / MISSING / CONFLICTING / NOT APPLICABLE): OWNER INPUT REQUIRED (reviewer)
- Reviewer note: OWNER INPUT REQUIRED (reviewer)
