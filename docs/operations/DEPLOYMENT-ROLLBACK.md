# Deployment and rollback operator procedure

**Status:** Static configuration and repository guidance exist. A release-specific deployment and rollback rehearsal is not verified. Do not use this document as authorization to deploy.

## Release preflight

1. Record approved source revision, branch, CI run and artifact/deployment identifiers. Require a reviewed, reproducible source state; do not release an unexplained dirty worktree.
2. Confirm Vercel frontend and Render backend targets, domains, service identities, environment mappings and database isolation with the owners.
3. Require frontend/backend typechecks, required backend suites, browser tests, build and release acceptance gates to pass on the exact candidate.
4. Review schema/index changes for backward compatibility and obtain a verified backup/recovery point before an approved data mutation.
5. Confirm monitoring, incident owner, rollback authority, rollback target and communication plan.

## Deployment and observation

Use the platform's approved deployment interface and change record. Deploy only after explicit release authorization. Verify the deployed revision and target identity, readiness, core customer/admin journeys, payment webhook readiness and error/latency signals using approved non-production checks first. Stop rollout on unexplained errors, failed readiness, data-integrity concerns or environment mismatch.

## Rollback

1. Incident/release owner declares rollback and records the trigger and time.
2. Revert application traffic/artifact using the platform's documented, approved mechanism; do not assume data changes are reversible with an application rollback.
3. Preserve database state and logs. Never reset or restore a database as an automatic rollback step.
4. Verify the prior application revision, readiness and critical workflows, then monitor and record outcome.
5. If schema or data changed, database owner follows a separately approved recovery plan; maintain forward/backward compatibility where possible.

The repository statically configures Vercel for Next.js and a Render Node service (`render.yaml`). Actual hosted mappings, candidate deployment, rollback owner and rollback rehearsal are not verified. See `docs/release/BLB-03S-RELEASE-READINESS.md`.
