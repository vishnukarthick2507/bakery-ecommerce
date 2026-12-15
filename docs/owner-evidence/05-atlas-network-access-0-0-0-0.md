# Owner Evidence 05 — Atlas Network Access (`0.0.0.0/0`)

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers  
**Phase:** 13G owner evidence (documentation-only review input)  
**Request reference:** `docs/PHASE-13F-A-OWNER-EVIDENCE-REQUEST.md` (Item 5)  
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
- Atlas org/project name/ID: `Vishnu's Org` / Project `Project 0` (`6abd6da25a17dbebbf3fd156`) (CONNECTED-ACCOUNT METADATA, 2026-12-07)
- Atlas cluster/project network access scope: Project-level IP access list for Project 0 / cluster `BluebellBakehouse` (`6abd6ed56a34473d34f61346`) (CONNECTED-ACCOUNT METADATA, 2026-12-07)
- Related Render services (if relevant): staging `bakery-ecommerce-staging` (`srv-dbhprv67bikc73f8m8n0`), production `bakery-ecommerce` (`srv-dbg6qauk1f9s73bh4u6g`) (CONNECTED-ACCOUNT METADATA / owner-supplied screenshot for staging)

## Connected-account Atlas metadata (2026-12-07) — NOT owner-supplied / NOT runtime verification

| Field | Value | Provenance / limitation |
|---|---|---|
| IP access list entries (count) | 27 | CONNECTED-ACCOUNT METADATA (ChatGPT, 2026-12-07). |
| `0.0.0.0/0` entry present | Yes (observed) | CONNECTED-ACCOUNT METADATA. **Risk observation only; not proof of unauthenticated DB access.** |
| `0.0.0.0/0` comment/label | `for deploy` | CONNECTED-ACCOUNT METADATA. |
| Owner-approved justification/remediation | OWNER INPUT REQUIRED | No owner decision recorded. |

## Findings (owner input required)
| Field | Value | Notes / limitation |
|---|---|---|
| `0.0.0.0/0` entry present? (yes/no) | Yes (CONNECTED-ACCOUNT METADATA, 2026-12-07) | Owner should confirm current state. |
| Entry comment/label (if any) | `for deploy` (CONNECTED-ACCOUNT METADATA) | OWNER INPUT REQUIRED for current confirmation. |
| Owner-approved explanation / business reason | OWNER INPUT REQUIRED | OWNER INPUT REQUIRED |
| Remediation plan (remove/restrict/replace) | OWNER INPUT REQUIRED | OWNER INPUT REQUIRED |
| Remediation target date/owner | OWNER INPUT REQUIRED | OWNER INPUT REQUIRED |
| Temporary compensating control (if retained) | OWNER INPUT REQUIRED | OWNER INPUT REQUIRED |
| Risk owner | OWNER INPUT REQUIRED | OWNER INPUT REQUIRED |

## Screenshot references
- Screenshot/file name(s): OWNER INPUT REQUIRED
- What each screenshot shows: OWNER INPUT REQUIRED
- Redaction confirmation (secrets/connection strings/values removed): OWNER INPUT REQUIRED

## Outstanding questions / gaps
- Is `0.0.0.0/0` still present now? OWNER INPUT REQUIRED
- Owner-approved justification or remediation plan/timeline/risk owner: OWNER INPUT REQUIRED
- Are there IP-restricted alternatives compatible with Render deployment? OWNER INPUT REQUIRED

## Reviewer classification (leave blank for Phase 13G review)
- Status (VERIFIED / PARTIALLY VERIFIED / MISSING / CONFLICTING / NOT APPLICABLE): OWNER INPUT REQUIRED (reviewer)
- Reviewer note: OWNER INPUT REQUIRED (reviewer)
