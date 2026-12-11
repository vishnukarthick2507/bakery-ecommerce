# PHASE 13G-C — OWNER EVIDENCE COLLECTION GUIDE (Render + MongoDB Atlas)

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Phase:** 13G-C (documentation-only preparation)  
**Date:** 2026-12-07  
**Status:** GUIDE ONLY — no DB/provider access authorized by this document

## Purpose

This guide tells the owner exactly what to capture manually in Render and MongoDB Atlas dashboards (and related Vercel/staging confirmations) so the missing Phase 13 evidence can be reviewed in a documentation-only Phase 13G review.

This guide does **not** authorize database connections, production access, migrations, index creation, deployment, provider configuration changes, or runtime inspection.

## Safety rules (must follow)

- **Do NOT share:** passwords, API keys, tokens, cookies, private keys, connection strings, or full environment-variable values.
- **Do NOT connect** to MongoDB or run database queries.
- **Do NOT** open/copy secret values from Render/Vercel/Atlas env settings. Capture **names/status/IDs only**.
- **Do NOT** change provider settings while collecting evidence.
- If a screenshot accidentally shows a secret, **do not send it**. Re-take with redaction.
- Provide metadata only: resource names/IDs, roles/scopes, timestamps, non-secret URLs, and redacted screenshots.

## Provenance labels (use these exactly)

Every submitted item must be labeled as one of these:

1. **CONNECTED-ACCOUNT METADATA retrieved by ChatGPT** — previously retrieved by ChatGPT through connected provider accounts (read-only). *Not owner-supplied evidence.*
2. **Owner-supplied screenshot** — dashboard screenshot/export captured by owner (redacted).
3. **Owner-written confirmation** — written statement by owner (with date/name/role).
4. **Independently verified runtime evidence** — only if a separate authorized runtime check was performed and documented (none authorized by this guide).

**Never classify #1, #2, or #3 as runtime verification.** Screenshots of variable names are **not** proof of runtime values/behavior.

## Before you start (5 minutes)

1. Create a folder on your computer for captures (example: `Bluebell-Phase13G-Evidence-2026-12-07`).
2. Use one verification window (same day/time range) for staging + production captures where possible.
3. For each screenshot, write down: filename, provider, dashboard page/section, capture date/time + timezone, what it proves, and “secrets redacted: YES”.
4. Use the templates in `docs/owner-evidence/` (files 02-10) to paste the metadata.

---

## A. Render dashboard (metadata only)

### A1. Identify staging and production services
**Where:** Render Dashboard → Services (workspace view)

For each service (staging and production), capture a screenshot of the service overview/header showing:
- Service name
- Service ID
- Service type (web service) / status (if shown)

**Record (metadata only):**
- Staging service name and service ID
- Production service name and service ID

**Template targets:** `docs/owner-evidence/02-render-staging-atlas-mapping.md`, `03-render-production-atlas-mapping.md`, `06-render-environment-groups.md`

### A2. Confirm Git branch and deployed commit
**Where:** Render Dashboard → Service → Deploys / Events (latest deploy)

Capture the latest deploy details for **staging** and **production** showing:
- Branch
- Commit SHA (short or full)
- Deploy time/status (if visible)

**Record:** branch + deployed commit for staging and production (with capture date/time).

### A3. Identify environment-group names and associated services
**Where:** Render Dashboard → Environment Groups (or Service → Environment / linked env groups)

Capture screenshots showing:
- Environment-group names (names only)
- Which services are linked/associated to each group

**Record:**
- Environment-group names
- Associated services (staging/production/other)
- Whether staging and production share any environment group (**yes/no** + which one)

If no environment groups are used, capture the page/section that shows that (or provide owner-written confirmation).

**Template target:** `docs/owner-evidence/06-render-environment-groups.md`

### A4. Environment-variable names only (never values)
**Where:** Render Dashboard → Service → Environment

For staging and production, capture screenshots showing **variable names only**.
- Before screenshotting, **hide/blur/redact values**. If values cannot be hidden safely, do **not** screenshot; instead write an owner confirmation listing variable names only.
- Do not copy values into any file.

**Record (names only):**
- Whether `MONGODB_URI` variable name exists (staging/prod)
- Whether staging safety variable names exist: `UAT_SAFE_MODE`, `STAGING_SAFE_MODE` (if used), `EMAIL_EXTERNAL_DELIVERY_BLOCKED`

**Template target:** `docs/owner-evidence/07-staging-runtime-safety-settings.md`

---

## B. MongoDB Atlas dashboard (metadata only)

### B1. Identify organization/project/cluster
**Where:** Atlas → Organization/Project selector; Project → Database/Clusters

Capture screenshots showing:
- Organization name (and project name/ID if visible)
- Cluster name
- Region/provider/tier (if visible)

**Record:** org/project, cluster name/ID/region (metadata only).

**Template targets:** `02-render-staging-atlas-mapping.md`, `03-render-production-atlas-mapping.md`, `04-database-role-scope-least-privilege.md`, `05-atlas-network-access-0-0-0-0.md`, `09-backup-restore-recovery-rollback.md`

### B2. Identify actual database names (safe dashboard metadata only)
**Where:** Atlas → Project → Database → Browse Collections (or Data Explorer view) / cluster databases list

Capture screenshot(s) showing the **database names list** (not collection data).
- Do **not** open customer collections.
- Do **not** run queries.
- If collection documents are visible, close them before screenshotting.

**Record:**
- Actual staging database name
- Actual production database name
- If uncertain, mark as `MISSING`/unknown (do not guess)

**Template target:** `02-render-staging-atlas-mapping.md` / `03-render-production-atlas-mapping.md` (and note in 01 template if used)

### B3. Identify database usernames and roles/scopes
**Where:** Atlas → Project → Database Access

Capture screenshot(s) showing (redacted as needed):
- Database username (name only)
- Role(s) and scope (database/cluster/admin)
- Whether `readWriteAnyDatabase` on `admin` is present for any user

**Record (for staging and production service users):**
- Username (name only)
- Assigned role(s) and scope
- Whether role is least-privilege for the mapped DB (owner assessment + evidence)
- If broad role remains: owner-approved remediation plan/timeline

**Template target:** `04-database-role-scope-least-privilege.md`

### B4. Network access entries (including `0.0.0.0/0`)
**Where:** Atlas → Project → Network Access (IP Access List)

Capture screenshot(s) showing:
- Presence of `0.0.0.0/0` entry (if present)
- Entry comment/label (if visible)
- General list context (count/other entries may be partially redacted)

Do **not** expose sensitive internal IPs if owner considers them sensitive; redact as needed but keep enough context to prove whether `0.0.0.0/0` exists.

**Record:**
- `0.0.0.0/0` present? (yes/no)
- Comment/label
- Owner-approved justification OR remediation plan/timeline/risk owner

**Template target:** `05-atlas-network-access-0-0-0-0.md`

### B5. Backup configuration and latest backup metadata (if available)
**Where:** Atlas → Cluster → Backups / Backup

Capture screenshot(s) showing (if available):
- Backup enabled/policy type
- Latest successful backup/snapshot timestamp
- Retention/PITR info (if shown)

Do **not** trigger restore. Do **not** download snapshots.

**Record:** backup policy, latest successful backup timestamp, retention (if shown), restore procedure location (doc/runbook name only), last restore drill, recovery owner, rollback owner.

**Template target:** `09-backup-restore-recovery-rollback.md`

---

## C. Staging safety checklist (owner confirmation; state-only)

Use this checklist for staging (and note production separation where relevant). Provide **state only** (Enabled / Disabled / Test / Live / Separated / Not configured / Unknown).

| Control | Required state evidence (no values) | Owner response | Evidence ref (screenshot/confirmation) |
|---|---|---|---|
| `UAT_SAFE_MODE` | Enabled/Disabled | OWNER INPUT REQUIRED | OWNER INPUT REQUIRED |
| `STAGING_SAFE_MODE` (if used) | Enabled/Disabled/Not used | OWNER INPUT REQUIRED | OWNER INPUT REQUIRED |
| `EMAIL_EXTERNAL_DELIVERY_BLOCKED` | Enabled/Disabled | OWNER INPUT REQUIRED | OWNER INPUT REQUIRED |
| Razorpay mode | Test/Live | OWNER INPUT REQUIRED | OWNER INPUT REQUIRED |
| Razorpay webhook separation | Separated/Shared/Unknown | OWNER INPUT REQUIRED | OWNER INPUT REQUIRED |
| Brevo external email delivery protection | Protected/Not protected/Unknown | OWNER INPUT REQUIRED | OWNER INPUT REQUIRED |
| WhatsApp external messaging protection | Protected/Not protected/Unknown | OWNER INPUT REQUIRED | OWNER INPUT REQUIRED |

**Important:** A screenshot showing a variable name exists is **not** proof it is enabled or safe at runtime. If you can only prove the name exists, label it “name observed only; runtime state unverified”.

**Template target:** `07-staging-runtime-safety-settings.md`

---

## D. Vercel (production mapping, redacted metadata only)

### D1. Identify production deployment
**Where:** Vercel → Project → Deployments (filter Production)

Capture screenshot showing:
- Production deployment ID
- Target/environment = Production
- Branch and commit
- Domain/URL (non-secret)

### D2. Frontend-to-backend API destination mapping (metadata only)
**Where:** Vercel → Project → Settings → Environment Variables (names only) and/or deployment details (redacted)

Capture screenshot showing **names/targets only** for the variable that controls backend API destination (e.g. `NEXT_PUBLIC_API_URL` / `BACKEND_INTERNAL_URL` name presence), with values redacted.

**Record:**
- Production frontend domain
- Production backend destination (Render service/URL name only, non-secret)
- Staging/preview mapping if used
- Classification of deployment `dpl_9cwgoKE3P6YxZKXFM2ZYMLgUju6p` (`fix/api-product-data-access`, commit `02b14f8...`, READY, target unresolved): Production / Preview / Neither / Unknown

**Template target:** `08-vercel-production-mapping.md`

---

## E. Evidence submission requirements (for every screenshot)

For **every** screenshot or export, provide this record (in the relevant template or a companion note):

| Field | Value |
|---|---|
| Screenshot filename | OWNER INPUT REQUIRED |
| Provider and dashboard section | OWNER INPUT REQUIRED |
| Capture date and timezone | OWNER INPUT REQUIRED |
| What the screenshot proves | OWNER INPUT REQUIRED |
| What it does NOT prove | OWNER INPUT REQUIRED |
| Secrets/sensitive values redacted? | YES (required) |

### Owner confirmation section (when screenshots cannot prove a fact)

Use owner-written confirmation for facts screenshots cannot establish (state only / metadata only):

- “Staging service uses Atlas DB name: ___ (owner confirmation, date/time, source).”
- “Production service uses Atlas DB name: ___ (owner confirmation, date/time, source).”
- “Staging and production do not share unintended env groups/credentials: ___.”
- “Staging safety controls state (UAT_SAFE_MODE / STAGING_SAFE_MODE / EMAIL_EXTERNAL_DELIVERY_BLOCKED / Razorpay mode): ___.”
- “Backup/restore owner and rollback owner: ___.”

Owner confirmations are **owner-supplied evidence**, but still **not runtime verification**.

## Final handoff

1. Place completed templates/screenshots metadata in `docs/owner-evidence/`.
2. Do not include secrets/values/connection strings.
3. Request a documentation-only Phase 13G review after evidence is supplied.

**Phase 13H is not started by this guide.**