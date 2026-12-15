# Backup, restore and recovery procedure

**Operational status: NOT VERIFIED.** This procedure describes gates and evidence to collect. It is not proof of a configured backup schedule or a successful recovery drill. The existing owner-evidence form is `docs/owner-evidence/09-backup-restore-recovery-rollback.md`.

## Before the drill

- Database owner records service/resource identity, backup mechanism, schedule, retention, point-in-time recovery availability, latest successful backup, recovery owner, target RPO/RTO and approval.
- Obtain explicit authorization for a named non-production restore target and window.
- Confirm the restore target is isolated from production and outbound integrations are disabled.
- Select a backup using the provider's documented recovery procedure. Do not include credentials or customer records in evidence.

## Restore and verify

1. Restore to a separate isolated resource; never overwrite the source.
2. Record backup identifier/time, target resource identifier, operator, start/end and redacted result.
3. Verify service startup and database-level read access using approved synthetic or non-sensitive checks. Startup alone is not a completed restore validation.
4. Validate required indexes and representative schema/integrity checks without exporting personal data.
5. Record measured recovery time and data-loss window against approved RPO/RTO.
6. Confirm test resources and temporary access are removed or disabled through the provider's approved procedure.

## Recovery decision

For a real incident, incident commander and database owner determine whether to restore or use point-in-time recovery, identify the exact target and recovery point, approve customer-impacting actions, and coordinate application compatibility. Preserve the source and incident evidence. Do not run destructive restore commands without explicit target-specific authorization.

Current project evidence reports isolated restore startup only; database-level read verification and production-grade recoverability are not verified. No restore was run for this phase.
