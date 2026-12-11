# Incident response quick procedure

Assign an incident lead, technical lead and communications owner. Use the approved internal escalation channel and maintain a timestamped incident record. Do not include credentials, payment secrets or unnecessary customer data.

## Triage and contain

1. Record start time, affected environment, symptoms, current revision, scope and evidence source.
2. Check platform health/readiness, recent approved change records and redacted logs. Preserve relevant logs before retention windows expire.
3. Classify customer, order, payment, inventory, authentication, availability and data-integrity impact.
4. Contain through approved operational controls. For suspected payment/inventory inconsistency, prevent repeated affected actions using the established operational procedure and reconcile records before resuming. Do not manually alter order or stock records without authorization and audit trail.
5. For suspected credential exposure, use the credential owner's approved revocation/rotation process; never paste the exposed value into the incident record.

## Escalate by incident type

- **Payment/webhook:** preserve event identifiers and redacted status; compare trusted order/payment state and reconciliation queue; involve payment and database owners. No live provider replay without explicit authorization.
- **Inventory/order consistency:** preserve order/reservation/movement references and exact observed counts; pause affected operations if authorized; avoid duplicate compensating actions.
- **Authentication/security:** restrict affected access using approved controls, preserve audit evidence, involve security owner, assess notification duties with responsible leadership.
- **Database/availability:** verify target identity and provider status; database owner decides recovery. Do not connect to an unverified target or restore over a source.
- **Email/WhatsApp/media provider:** isolate integration failures and prevent unintended retries or external messages; contact provider only through the authorized owner.

## Recover and close

Communicate verified impact and next update time through approved channels. Validate recovery against health and business invariants, record decisions/actions/approvals, and complete a blameless follow-up with corrective owners and dates. Monitoring and alert routing are not verified in this repository; owners must provide these before release.
