# Phase 14B — Custom Cake Workflow Completion Report

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers  
**Repository:** `C:\Users\Admin\Documents\bakery-ecommerce`  
**Branch:** `fix/public-product-api-security-pr5-ci-remediation`  
**HEAD:** `b5d0008fccf04b852f178f8ebab405ba12b66edc`

## Executive summary

The existing custom cake request, proposal, customer response, and admin conversion workflow is substantially implemented. Local tests cover request idempotency and abuse controls, customer/admin ownership, proposals, conversion retry and concurrency, payment state, and the made-to-order inventory policy. This phase reproduced and fixed a quote date validation defect: a calendar-impossible date such as `2028-02-31` was accepted because JavaScript normalized it into March.

The defect fix and focused verification pass. **Phase 14B is not declared fully passed**: browser workflows and live provider sandbox behavior were not run, and external provider, staging, and operational evidence is unavailable.

## Workflow evidence

| Area | Existing implementation and evidence | Assessment |
|---|---|---|
| Customer request submission | Controller validates required name, Indian phone, flavour, weight (0.1–5 kg), theme, optional text lengths, Cloudinary custom-cake URL, honeypot, request rate limit, and optional idempotency key. `customCake.test.ts` and `customCakeAbuseProtection.s07.test.ts` cover validation/idempotency/abuse behavior. | Implemented; local API tests pass. Browser UX not run. |
| Reference image upload | Authenticated customer route issues a signed upload signature scoped to the custom-cakes folder, rate limits requests, and blocks UAT external side effects. Cloudinary secret is not returned. `customerUpload.test.ts` exercises authorization/signature behavior with test configuration. Request endpoint only accepts allowed Cloudinary image URLs. | Local boundaries implemented/tested. No Cloudinary upload was made; byte-level provider MIME/size enforcement and actual asset lifecycle are not verified here. |
| Admin request management | Admin-only list, status update, quote/proposal, and conversion routes. Detail reads allow an admin or owning customer; unrelated customer is denied. | Implemented with local authorization tests. Admin UI browser behavior not run. |
| Quote lifecycle | Admin validates positive finite price, date, delivery time, and note length; customer ownership required for accept/decline; only contacted, pending-response requests may be answered. Invalid repeat responses are rejected. | Implemented; invalid calendar date was fixed. Expiry behavior is not implemented/evidenced in this workflow. |
| Order conversion | Transactionally claims eligible accepted requests, links the created order and request, returns the linked order on replay, and serializes concurrent conversions. Generated order is `PAY_AT_STORE`, `PENDING`, `PLACED`, PICKUP; no stock is reserved for this made-to-order item. | Locally tested. Payment remains pending; quote acceptance does not imply payment. |
| Notifications | Custom cake events enqueue through the notification outbox after state changes; helper is best-effort, consent-gated, idempotent by request/event key, and template-registry fail-closed. Notification validation suite uses mocks. | Local integration boundary tested; real email/WhatsApp delivery not tested. |

## Confirmed defect and change

Before the fix, the new test sent `proposedDeliveryDate: "2028-02-31"` and observed HTTP 200, with request state eligible to be changed. The date schema enforced the text shape but `new Date("2028-02-31")` normalized to a valid March date.

The quote controller now round-trips parsed year/month/day through a UTC calendar date and returns HTTP 400 `Invalid delivery date` when the parts do not match. The regression asserts the request remains `PENDING` and has no proposed price after rejection.

Changed files:

- `backend/src/controllers/customCakeController.ts` — strict calendar date validation (file already contained unrelated pre-existing dirty changes; those are preserved).
- `backend/tests/customCake.test.ts` — one regression test (file already contained unrelated pre-existing dirty changes; those are preserved).
- `docs/PHASE-14B-CUSTOM-CAKE-COMPLETION-REPORT-2026-12-10.md` — this report.

## Test evidence

Commands used the installed backend Vitest binary and local in-memory MongoDB fixtures. No live provider or staging/production database was contacted.

| Command | Result | Exit | Duration |
|---|---:|---:|---:|
| `backend: vitest run tests/customCake.test.ts -t 'calendar-impossible delivery date'` before production fix | 1 failed (expected 400, received 200); 35 skipped by test-name filter | 1 | 16.0 sec |
| `backend: vitest run tests/customCake.test.ts` after fix | 36 passed, 0 failed, 0 skipped | 0 | 21.3 sec |
| `backend: vitest run tests/customCake.test.ts tests/customCakeAbuseProtection.s07.test.ts tests/customCakeNotificationValidation.test.ts tests/customCakeRateLimit.s03.test.ts tests/customerUpload.test.ts` | 5 files passed; 59 passed, 0 failed, 0 skipped | 0 | 30.6 sec |
| `backend: tsc --noEmit` | Passed | 0 | 4.3 sec |
| `root: tsc --noEmit` | Passed | 0 | 4.3 sec |

The initial focused failure is the reproduced application defect, not an infrastructure failure. The full test file and combined adjacent suites passed after correction.

## Security and data integrity

- Customer request detail and proposal response enforce customer phone ownership; admin changes are protected by admin middleware.
- Submission idempotency uses a database record and request fingerprint; existing tests cover duplicate/retry cases.
- Conversion uses a transaction and an atomic claim; existing tests cover duplicate and concurrent requests and ensure one linked order.
- Converted order starts unpaid (`PENDING`) and is not automatically linked to a customer based on phone alone.
- Custom cakes do not reserve ordinary product inventory; existing conversion tests assert the made-to-order contract.
- Reference image URL is constrained to the configured Cloudinary custom-cake image folder. Signed upload route is customer-authenticated and rate-limited. Actual provider-side upload restrictions and deletion/expiry of orphaned assets remain unverified.
- Notifications are best-effort/outbox-based and use consent and template checks; no real notifications were sent.

## Integration readiness matrix

| Integration | Local implementation | Mock/local tests | Sandbox evidence | Remaining gap |
|---|---|---|---|---|
| Cloudinary | Signed role-scoped upload signatures and configured-folder URL validation | Customer upload tests and request validation; no upload call | Not performed | Verify real account folder, accepted formats/size constraints, upload failure and asset cleanup in an isolated sandbox. |
| Brevo/SMTP | Existing email service/outbox abstractions | Custom-cake notification validation uses mocks; no custom-cake email delivery run | Not performed | Validate templates, sender/configuration, retry and delivery in provider sandbox. |
| WhatsApp Business | Consent-gated event outbox, template registry and idempotency | Notification validation uses mocked outbox and registry states | Not performed | Meta approval/configuration for disabled custom-cake templates and sandbox delivery evidence. |
| Razorpay | Existing payment/order/webhook implementation; conversion produces unpaid Pay at Store order | Prior local payment regression evidence exists; not rerun in this phase | Not performed | No Razorpay calls made; sandbox capture/webhook verification remains separate. |

## Outstanding issues and release blockers

**P0:** No new critical defect confirmed in this scoped local work. This does not establish production safety.

**P1:** Customer and admin custom-cake browser flows are not run because the previously diagnosed local Playwright requirements (pnpm 12.3.4 and Chromium revision 1255) are missing. Provider upload/delivery and actual deployment integration remain unverified.

**P2:** Confirm the intended quote expiry policy; no expiry mechanism was found in the inspected request model/controller flow. Verify admin request search/filter and customer status UX in browser when existing local prerequisites are available. Verify Cloudinary orphan cleanup policy.

**External:** Isolated staging configuration, provider sandbox access/approval, operational monitoring, backup/restore, rollback, and owner/client UAT sign-off remain required before release.

## Git preservation

Initial Phase 14B worktree baseline: 59 modified tracked files, 165 untracked paths, 1 deleted tracked file (`middleware.ts`), 0 staged files (225 paths). The relevant controller, route and test files already contained extensive dirty changes; complete diffs were inspected before editing. No existing file was replaced or restored.

Final worktree count: 59 modified tracked files, 166 untracked paths, 1 deleted tracked file, 0 staged files (226 paths). Branch and HEAD remain unchanged. No dependency changes, destructive Git operations, external requests, provider calls, deployment, or database outside local in-memory fixtures occurred.

## Outcome and next milestone

The reproduced quote-date integrity defect is fixed and covered. Customer submission, security boundaries, proposal handling, notification abstraction, and conversion are locally implemented and have relevant test coverage. Because browser/provider behavior and some operational controls remain unverified, the overall Phase 14B acceptance criteria are **partially verified, not fully passed**.

Next, run the isolated custom-cake customer/admin browser journey once local pnpm and Chromium are already available, then conduct explicitly isolated Cloudinary/email/WhatsApp sandbox checks and confirm quote expiry policy with the business owner.
