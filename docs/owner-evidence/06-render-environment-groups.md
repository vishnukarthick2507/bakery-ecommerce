# Owner Evidence 06 — Render Environment Groups / Service Associations

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers  
**Phase:** 13G owner evidence (documentation-only review input)  
**Request reference:** `docs/PHASE-13F-A-OWNER-EVIDENCE-REQUEST.md` (Item 6)  
**Status:** TEMPLATE — NOT OWNER EVIDENCE (contains CONNECTED-ACCOUNT METADATA + owner-supplied confirmation; owner confirmation still required)

## Provenance / safety
- This template is preparation only. It contains **no owner-supplied evidence** until completed by the owner.
- CONNECTED-ACCOUNT METADATA may be recorded here only with explicit provenance and must **not** be relabeled as owner-supplied evidence.
- Do **not** include passwords, API keys, tokens, cookies, private keys, connection strings, or full environment-variable values.

## Evidence source
- Evidence source (dashboard/export/screenshot/attestation): Owner-written confirmation (shared in ChatGPT conversation on 2026-12-07): "You have no environment groups."
- Connected-account metadata source (if used): CONNECTED-ACCOUNT METADATA retrieved by ChatGPT through the user's connected provider accounts on 2026-12-07 (read-only).
- Provider/account context (name/ID only): Render connected account (workspace ID `tea-d664c49r0fns73chfl7g`) — CONNECTED-ACCOUNT METADATA (2026-12-07).
- Evidence captured by (name/role): OWNER INPUT REQUIRED
- Capture date/time (include timezone): 2026-12-07 (owner-written confirmation in chat; dashboard capture timezone not provided)

## Service/resource identity
- Render workspace/project: Workspace ID `tea-d664c49r0fns73chfl7g` (CONNECTED-ACCOUNT METADATA, 2026-12-07)
- Staging service name/ID: `bakery-ecommerce-staging` / `srv-dbhprv67bikc73f8m8n0` (Owner-supplied screenshot / CONNECTED-ACCOUNT METADATA, 2026-12-07)
- Production service name/ID: `bakery-ecommerce` / `srv-dbg6qauk1f9s73bh4u6g` (CONNECTED-ACCOUNT METADATA, 2026-12-07)

## Owner-supplied evidence (2026-12-07) — NOT runtime verification

| Field | Value | Provenance / limitation |
|---|---|---|
| Environment groups | None observed ("You have no environment groups.") | Owner-written confirmation (2026-12-07). Establishes the dashboard state represented by the supplied evidence only; **not** runtime isolation and **not** proof of absence of shared credentials elsewhere. |

## Connected-account metadata (Render, 2026-12-07) — NOT owner-supplied / NOT runtime verification
| Field | Staging | Production | Provenance / limitation |
|---|---|---|---|
| Service | `bakery-ecommerce-staging` (`srv-dbhprv67bikc73f8m8n0`) | `bakery-ecommerce` (`srv-dbg6qauk1f9s73bh4u6g`) | CONNECTED-ACCOUNT METADATA (ChatGPT, 2026-12-07). |
| Branch / commit | `fix/api-product-data-access` / `02b14f8237bbc9eccafecbfb75c29f24b880428b` | `main` / `6c916a51e1b513718e204fce4c74096495bf4986` | CONNECTED-ACCOUNT METADATA. |
| Auto-deploy | Off | On | CONNECTED-ACCOUNT METADATA. |
| PR previews | Off | OWNER INPUT REQUIRED | Staging only observed in supplied metadata. |
| Health check | Not configured | Not configured | CONNECTED-ACCOUNT METADATA. |
| Public network access | Everywhere | Everywhere | CONNECTED-ACCOUNT METADATA. |
| Env var names listed (names only) | `STAGING_SAFE_MODE`, `UAT_SAFE_MODE`, `EMAIL_EXTERNAL_DELIVERY_BLOCKED`, `MONGODB_URI` | `MONGODB_URI` | CONNECTED-ACCOUNT METADATA. Names only; values NOT retrieved. Not runtime proof. |

## Findings (owner input required)
| Environment group name | Associated services (names/IDs) | Intended env (staging/prod/shared/other) | Notes / limitation |
|---|---|---|---|
| None observed (per owner confirmation) | N/A | N/A | Owner-written confirmation (2026-12-07). Does not prove credential/DB isolation. |

Additional confirmations:
- Staging and production do not share unintended env groups/credentials (owner confirmation + evidence): OWNER INPUT REQUIRED (no env groups observed; credentials/DB isolation still unproven)
- Any shared group name and justification: None observed per owner confirmation; OWNER INPUT REQUIRED for full confirmation

## Screenshot references
- Screenshot/file name(s): OWNER INPUT REQUIRED (owner confirmation provided in chat; no screenshot filename recorded)
- What each screenshot shows: OWNER INPUT REQUIRED
- Redaction confirmation (secrets/connection strings/values removed): N/A for written confirmation; no secrets recorded

## Outstanding questions / gaps
- Confirm no env groups exist for both staging and production services (dashboard evidence/screenshot): OWNER INPUT REQUIRED
- Whether any env group is shared across staging/production: None observed per owner confirmation; independent screenshot evidence still OWNER INPUT REQUIRED
- Actual runtime/config values (not requested): NOT AUTHORIZED / NOT PROVIDED

## Reviewer classification (leave blank for Phase 13G review)
- Status (VERIFIED / PARTIALLY VERIFIED / MISSING / CONFLICTING / NOT APPLICABLE): OWNER INPUT REQUIRED (reviewer)
- Reviewer note: OWNER INPUT REQUIRED (reviewer)
