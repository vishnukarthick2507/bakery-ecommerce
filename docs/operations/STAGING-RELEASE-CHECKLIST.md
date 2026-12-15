# Staging and release-candidate gate checklist

Use one row per release candidate and attach redacted evidence. A checked box means the stated evidence exists for the exact candidate; it does not imply production approval.

## Required gates

- [ ] Candidate revision and source state are reviewed and reproducible; all included work is authorized and accounted for.
- [ ] CI frozen-lockfile install, frontend/backend typechecks, backend tests, Playwright tests and production build pass on the candidate.
- [ ] Staging Vercel/Render service identities and frontend-to-backend mapping are recorded.
- [ ] Staging MongoDB provider/project/cluster/resource/database identity is verified independently from production; credentials and inherited environment groups are separate.
- [ ] Effective runtime safety settings are confirmed without recording values in this checklist; staging provider credentials are test/sandbox credentials and external notifications are controlled.
- [ ] Backup policy and recent recovery point are confirmed; isolated restore drill includes database-level read and integrity verification and meets owner-approved RPO/RTO.
- [ ] Required webhook/index readiness is verified in the approved staging target; signed sandbox success, invalid signature, duplicate and reconciliation behavior are evidenced.
- [ ] Customer and admin critical journeys pass in isolated staging with synthetic data; authorization, ownership and inventory/payment invariants are checked.
- [ ] Monitoring and alert ownership for availability, errors, DB readiness and webhook-index readiness is confirmed by a controlled alert test.
- [ ] Release owner, deployment window, support contact, rollback authority and rollback procedure are recorded; rollback rehearsal passes in a safe environment.
- [ ] Product/security/business owners record acceptance or explicit deferral of every remaining defect and risk.

## Decision

Any failed or unknown isolation, backup, payment integrity, required test, monitoring or rollback gate means **NO-GO**. Record `GO` only after all required gates are evidenced and authorized owners sign the decision. No checklist state in this repository constitutes an approval.

Current evidence references: `docs/security/RELEASE_READINESS_CHECKLIST.md`, `docs/release/BLB-03S-RELEASE-READINESS.md`, `docs/PHASE-13B-STAGING-ISOLATION-AND-OWNER-READINESS-PACKAGE.md`, and `docs/owner-evidence/09-backup-restore-recovery-rollback.md`.
