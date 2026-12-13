# Security Open Risk Register

**Project:** Bluebell Bakehouse / S.V. Sweets & Bakers (`bakery-ecommerce`)
**Branch:** `fix/backend-dependency-security-dec-2026`
**Owner:** Project owner
**Register updated:** 2026-12-13
**Mode:** Documentation only. No application code, tests, configuration,
database, provider or deployment setting is changed by this file.

This register lists risks that are **known, accepted and still open**. A risk
leaves this list only when the owner reviews the evidence and closes it. Do not
mark an entry CLOSED without evidence.

Related documents:

- `docs/PROJECT-STATUS-CHECKPOINT-2026-12-13.md` — audit checkpoint and the
  SEC-001 to SEC-008 item list.
- `docs/STAGING-VERIFICATION-CHECKLIST.md` — staging verification steps.

---

## SEC-009 — Legacy custom cake guest-request ownership (privacy)

| Field | Value |
|---|---|
| ID | SEC-009 |
| Severity | P1 (privacy) |
| Status | **OPEN** |
| Introduced by | Custom cake request flow that predates account ownership |
| Mitigated in | Commit `f171dd0` — `fix(security): enforce custom cake request ownership` |
| Closes with | S-2b OTP-based ownership verification (proposed, not implemented) |

### Description

Custom cake requests can be submitted as a guest, with no signed-in account.
Those legacy rows have no `userId`. Because of that, read access to them falls
back to matching the phone number on the request against the phone number on
the signed-in account. The phone is normalized to its last 10 digits before the
comparison.

The application currently has **no phone verification**. A phone number on an
account is only what the person typed. Nothing proves the person controls that
number.

So a person who registers an account with another person's phone number can
read that person's **legacy guest requests**. This includes request details and
admin proposal fields.

### What is protected (verified)

- **Account-linked requests** are protected by the S-2 ownership check.
  `customCakeController.ts` treats a request with a `userId` as owned by that
  account only. A matching phone number never grants access to it.
- This covers detail read, proposal response and the `/my` list.
- The `/my` list reaches legacy rows only through an explicit
  `{ userId: null, phone: <account phone> }` guard, so the phone branch cannot
  touch another account's linked row.
- A client cannot set `userId` in the request payload. The input schema strips
  unknown keys, and only the verified customer token sets the field.
- Regression tests in `backend/tests/customCake.test.ts`
  ("Custom cake account ownership (S-2)") cover same-phone read, same-phone
  response, list scoping, guest submission and admin access.

### What is not protected

- Legacy rows: any row created before `f171dd0`, and any guest row created
  later with no account, has no `userId`. Phone matching is the only access
  rule for those rows.
- A shared phone number is enough to read those rows. Two accounts can hold the
  same phone number; the `User` model does not make phone unique and does not
  verify it.
- Proposal response on a legacy row has the same weakness: a same-phone account
  can accept or decline an admin proposal for a legacy request.

### Impact

- Disclosure of a customer's cake request details to a third party: name,
  phone, flavour, weight, theme, message on cake, instructions, reference image
  URL, and the admin proposal and notes.
- A third party can accept or decline a proposal on the customer's behalf,
  which can lead to an unwanted order conversion by an admin.
- Impact is limited to rows that carry no `userId`. It does not reach orders,
  payments, account data or account-linked requests.
- Likelihood is low to medium. The attacker must know or guess a phone number
  and register an account with it. The prize is limited to legacy cake
  requests, not money or account control.

### Affected scope

- Endpoint: `GET /api/custom-cake-requests/:id` (customer path)
- Endpoint: `PATCH /api/custom-cake-requests/:id/respond`
- Endpoint: `GET /api/custom-cake-requests/my` (legacy branch only)
- Screens: `/account/custom-cake-requests`, `/account/custom-cake-requests/[id]`
- Data: `CustomCakeRequest` rows where `userId` is `null` or missing
- Not affected: guest submission (`POST /api/custom-cake-requests`), admin
  routes, orders, payments, account-linked requests

### Current mitigation

1. Account ownership is enforced for every row that has a `userId`
   (commit `f171dd0`).
2. The phone fallback is fenced by `{ userId: null }`, so it cannot reach a
   linked row.
3. Phone values are normalized to the last 10 digits, so a formatting
   difference does not widen the match.
4. Admin-only operations (`status`, `propose`, `convert`) stay admin-only.
5. Guest submission and guest tracking behaviour are preserved.

### Residual risk

With the mitigations above, the remaining risk is the legacy phone fallback
itself. It stays open until phone ownership is proven before access is granted.
The risk does not shrink by itself: guest submissions keep creating rows with
no `userId`.

### Proposed remediation (S-2b, not implemented)

1. Add an OTP challenge for ownership. Reuse `otpService` and `OtpSession` with
   a new purpose, for example `CUSTOM_CAKE_OWNERSHIP`.
2. Send the OTP to the phone number already stored on the request, never to a
   number supplied by the caller.
3. Short expiry, limited attempts, and rate limits per phone and per account.
4. On success, link the row atomically:
   `updateOne({ _id, userId: null, phone: <stored> }, { $set: { userId, ownershipVerifiedAt } })`.
   A second account cannot claim the row after that.
5. After the change, remove the phone fallback from detail read, proposal
   response and `/my`. Guests keep submitting without an account; they gain a
   way to link and view their request.
6. Add tests: OTP required for a legacy row, wrong OTP rejected, second account
   blocked after linking, guest submission unchanged.

S-2b needs an owner decision on the SMS or WhatsApp channel and its cost before
any code is written.

### Owner decision needed

- Accept SEC-009 as an open privacy risk until S-2b ships, or
- Approve S-2b now, or
- Temporarily hide legacy rows from `/my` and require a reference-number lookup
  instead (removes a working feature, so it needs product sign-off).

### Status

**OPEN** — documented, not closed. Production readiness is **not** passed.
