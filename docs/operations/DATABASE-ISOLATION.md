# Database isolation and access procedure

## Required environment separation

| Context | Permitted data target | Gate |
|---|---|---|
| Unit/integration tests | Test doubles or disposable in-memory MongoDB replica set | Confirm fixture teardown and no external URI is selected |
| Developer local runtime | Explicitly designated developer database | Use a separate credential/resource; never copy production data |
| Staging/UAT | Owner-identified staging resource and credentials | Blocked until provider/project/cluster/database identity and credential separation are evidenced |
| Production | Production resource | Restricted to authorized operators and approved operational procedures |

MongoDB transactions require a replica-set-capable target. Tests in this repository use in-memory replica-set fixtures for database-backed suites and mocks for connection/readiness tests. This does not establish hosted isolation.

## Before any staging database operation

1. Record the service, provider account/project, cluster/resource and database name from an authorized dashboard.
2. Have an owner independently confirm that staging and production use separate targets and credentials, including inherited environment groups.
3. Verify the URI maps to the recorded staging resource without copying its value into notes or command output.
4. Confirm UAT safety mode and external-side-effect suppression. If identity or effective configuration is uncertain, stop.
5. Obtain explicit approval for the exact read or mutation, target and time window. Use least-privilege credentials.
6. Record redacted command, operator, time, target identifier, result and cleanup evidence.

Never test a staging URI by connecting from this workstation until target identity and authorization are established. Never use production data as a fixture. Current staging/production resource mapping, effective variables and full isolation evidence are not verified; see `docs/security/RELEASE_READINESS_CHECKLIST.md` and `docs/PHASE-13B-STAGING-ISOLATION-AND-OWNER-READINESS-PACKAGE.md`.
