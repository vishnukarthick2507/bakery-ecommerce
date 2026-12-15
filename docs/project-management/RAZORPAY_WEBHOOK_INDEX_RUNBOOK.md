# Razorpay Webhook Event Index Runbook

## Status
- **Type:** Controlled deployment runbook (documentation only)
- **Execution:** **NOT EXECUTED** by this task
- **Owner approval required before any DB/index command**
- **Scope:** `RazorpayWebhookEvent` ledger unique index readiness

## Why this exists
The Razorpay webhook ledger (`backend/src/models/RazorpayWebhookEvent.ts`) relies on a MongoDB unique index on `eventId` for safe dedupe under concurrent/retried webhook deliveries. Application code now performs a **read-only** startup/runtime readiness check and blocks webhook ledger processing with retryable `503` when the required unique index is missing/unverified. This runbook documents the controlled manual index verification/creation procedure.

## Runtime readiness behavior (application)
- **In-memory, per-process state:** readiness is held in process memory (`backend/src/config/razorpayWebhookIndexReadiness.ts`). Each instance verifies independently; there is no cross-instance/shared readiness store.
- **Fail-closed:** default state is not ready. Webhooks return retryable `503` (`RAZORPAY_WEBHOOK_INDEX_NOT_READY`) before ledger claim/business processing when index is missing/unverified.
- **Startup verification:** after successful DB connect, server performs a read-only index metadata check. `/health` remains degraded until DB is connected **and** index is verified.
- **Reconnection verification:** on mongoose `disconnected`, readiness is marked not ready (and in-flight refreshes invalidated). On `connected`, a read-only recheck is triggered.
- **Stale-refresh prevention:** readiness updates use a monotonic generation/token. Only the latest refresh/mark operation may mutate state; stale async completions (success or failure) cannot overwrite newer state.
- **Post-await disconnect check:** after read-only index metadata is fetched, the app rechecks generation and live DB connection before applying a verified result. If generation is stale, it returns current state; if the same generation is still current but DB is disconnected, it marks readiness not-ready (`database_not_connected`) fail-closed.

## Required unique index definition
- **Collection (expected):** `razorpaywebhookevents` (Mongoose default for model `RazorpayWebhookEvent`; no collection override in schema). Confirm actual collection name in target DB.
- **Required key:** `{ eventId: 1 }`
- **Required option:** `unique: true`
- **Expected index name (Mongoose default):** `eventId_1` (schema declares field-level `unique: true, index: true` with no custom name)
- **Source:** `backend/src/models/RazorpayWebhookEvent.ts` (eventId field), readiness check `backend/src/config/razorpayWebhookIndexReadiness.ts`

Related non-unique recovery index (schema-declared): `{ processingStatus: 1, leaseExpiresAt: 1 }` name `processingStatus_leaseExpiresAt_idx`.

## Preconditions / safety
- No automatic index creation during app startup or deployment.
- Do not run against an unknown DB target.
- Obtain owner approval before any command that can modify DB/index state.
- Take/confirm backup/snapshot before migration.
- Do not expose DB URIs/credentials/secrets in tickets/logs.

## 1) Read-only existing-index inspection (NOT a mutation)
```javascript
// READ-ONLY
db.getName();
db.razorpaywebhookevents.getIndexes();
```
Confirm whether an index exists with key `{ eventId: 1 }` and `unique: true`.

## 2) Duplicate eventId detection (READ-ONLY)
Run before creating unique index. **If any duplicates are returned: STOP and escalate for approved manual reconciliation.**

```javascript
// READ-ONLY
db.razorpaywebhookevents.aggregate([
  { $group: { _id: "$eventId", count: { $sum: 1 }, ids: { $push: "$_id" } } },
  { $match: { count: { $gt: 1 }, _id: { $ne: null } } },
  { $project: { _id: 0, eventId: "$_id", count: 1, ids: 1 } },
  { $sort: { count: -1, eventId: 1 } }
]);
```

Optional count-only check:
```javascript
// READ-ONLY
db.razorpaywebhookevents.aggregate([
  { $group: { _id: "$eventId", count: { $sum: 1 } } },
  { $match: { count: { $gt: 1 }, _id: { $ne: null } } },
  { $count: "duplicateEventIdGroups" }
]);
```

## 3) Proposed createIndex command (NOT EXECUTED)
Only run after approval, backup confirmation, correct target DB confirmation, and zero duplicates.

```javascript
// NOT EXECUTED - requires owner approval + controlled window
db.razorpaywebhookevents.createIndex(
  { eventId: 1 },
  { unique: true, name: "eventId_1" }
);
```

If an equivalent unique index already exists, do not create a conflicting duplicate. If same key exists with conflicting options/name, STOP and reconcile manually.

## 4) Post-migration verification (READ-ONLY)
```javascript
// READ-ONLY
db.razorpaywebhookevents.getIndexes();
```
Expected: `eventId_1` (or equivalent approved name) present with key `{ eventId: 1 }` and `unique: true`.

## 5) Application verification
- Deploy/restart app after index is confirmed.
- Check `/health`: expect `razorpayWebhook.indexReady=true` and `status` not degraded due to webhook index.
- If index is missing/unverified, `/health` remains degraded for readiness and Razorpay webhook endpoint returns retryable `503` (`RAZORPAY_WEBHOOK_INDEX_NOT_READY`) without ledger claim/business processing.

## Required database permissions
- Read-only inspection: ability to run `getIndexes` / list indexes and aggregate on `razorpaywebhookevents`.
- Index creation (controlled migration only): `createIndex` privilege on target DB/collection (role details environment-specific; confirm with DBA/owner). **Do not use production credentials in code or logs.**

## Backup and rollback precautions
- Backup/snapshot before index creation.
- If duplicate eventIds exist: do not create index; do not delete records blindly.
- If index creation fails: stop rollout, capture error, restore/retry only under approved procedure.
- If wrong DB targeted: stop immediately and escalate.
- Application rollback: revert app release if needed; do **not** drop indexes unless explicitly approved.

## Staging verification checklist
- [ ] Owner approval recorded.
- [ ] Correct staging DB confirmed.
- [ ] Backup/snapshot confirmed.
- [ ] Existing indexes inspected (read-only).
- [ ] Duplicate eventId check returned zero.
- [ ] Unique index created in controlled window (manual, approved).
- [ ] Post-create `getIndexes()` verified.
- [ ] App `/health` shows webhook index ready.
- [ ] Sandbox/controlled webhook test: valid signed event processed once.
- [ ] Duplicate same `x-razorpay-event-id` does not duplicate business side effects.
- [ ] Missing index scenario (non-prod simulation) blocks webhook with 503 and no ledger row.

## Production owner approval requirement
- Production DB name/URI/credentials: owner-managed, **never stored in repo**.
- Production migration/index creation requires explicit owner approval, approved window, backup confirmation, and post-verification signoff.
- This repository task does **not** execute any production/staging migration.
