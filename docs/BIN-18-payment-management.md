# BIN-18 — Payment Management

Sprint 04, Task 03. Cash payments for apartments: full and partial payments, FIFO and manual allocation,
Building Admin approval, linked full reversals, and a shared confirmed-balance service for Apartment
Statements and the Financial Dashboard (Task 04).

Branch: `feature/payment-management` · Migration: `database/migrations/008_payment_management.sql`

## What was built

| Area | Files |
| --- | --- |
| Database | `database/migrations/008_payment_management.sql` |
| Backend | `src/lib/payments/` — `types`, `money`, `validation`, `permissions`, `repository`, `allocation`, `balance`, `balance-service`, `reversal`, `service`, `errors`, `current-user` |
| API | `src/app/api/buildings/[buildingId]/payments/**`, `src/app/api/buildings/[buildingId]/apartments/[apartmentId]/outstanding-dues` |
| Pages | `src/app/buildings/[buildingId]/payments/` (list, `new`, `[paymentId]`, `[paymentId]/reverse`) |
| Components | `src/components/payments/` — `PaymentsWorkspace`, `PaymentTable`, `PaymentFilters`, `PaymentForm`, `PaymentAllocationTable`, `PaymentDetails`, `PaymentApprovalDialog` (approve + reject), `PaymentReversalForm`, `PaymentStatusBadge`, `Dialog`, `api` |
| Shared | `src/lib/audit.ts` (payment audit actions), `src/lib/buildings/locks.ts` (`buildingFinanceLock`), sidebar "Payments" item |
| Tests | `tests/payments/allocation.test.ts` (unit), `tests/payments/payments.db.test.ts` (MySQL integration), `tests/support/*` |

## API

Base path `/api/buildings/:buildingId`. Money is always a string of integer cents. Responses use the
existing `{ success, data }` / `{ success: false, error: { message, code, fieldErrors? } }` envelope.

| Method | Endpoint | Who | Notes |
| --- | --- | --- | --- |
| GET | `/payments?apartmentId&status&entryType&dateFrom&dateTo&page&pageSize` | Admin, Treasurer | List + status counts + net confirmed total for the period |
| POST | `/payments` | Treasurer | `{ apartmentId, amountCents, paymentDate, paymentMethod: "CASH", notes?, allocationMode: "FIFO"\|"MANUAL", allocations?, idempotencyKey }` → 201 PENDING (200 on replay) |
| POST | `/payments/preview` | Treasurer | Same body without the key; returns proposed/validated allocations and projected balance. Saves nothing |
| GET | `/payments/:paymentId` | Admin, Treasurer | Details, allocations, linked original/reversals, allowed actions, current/projected balance |
| POST | `/payments/:paymentId/approve` | Admin | `{ confirm: true, selfApprovalReason? }` — payments **and** reversals |
| POST | `/payments/:paymentId/reject` | Admin | `{ reason }` — payments and reversals |
| POST | `/payments/:paymentId/reverse` | Treasurer | `{ reason, idempotencyKey? }` → linked PENDING full reversal |
| PUT/PATCH/DELETE | `/payments/:paymentId` | — | Always 405 `PAYMENT_IMMUTABLE` |
| GET | `/apartments/:apartmentId/outstanding-dues` | Admin, Treasurer | Issued dues with confirmed paid / remaining, balance or credit, payable amount, settlement status |

Main error codes: `EXCESS_PAYMENT`, `NOTHING_PAYABLE`, `ALLOCATION_TOTAL_MISMATCH`, `ALLOCATION_EXCEEDS_REMAINING`,
`DUE_NOT_ELIGIBLE`, `DUE_NOT_POSITIVE`, `APARTMENT_NOT_FOUND` (422); `FORBIDDEN`, `SELF_APPROVAL_NOT_ALLOWED` (403);
`PAYMENT_NOT_PENDING`, `OUTSTANDING_CHANGED`, `REVERSAL_EXISTS`, `REVERSAL_MISMATCH`, `PAYMENT_NOT_REVERSIBLE`,
`REVERSAL_NOT_REVERSIBLE`, `IDEMPOTENCY_KEY_REUSED`, `FINANCE_BUSY` (409).

## Decisions taken (Notion §20 — please confirm with the team)

The Notion page lists these as open. The implementation uses the choices below; each is isolated so it is
easy to change if the team decides differently.

1. **Currency** — the building's existing `buildings.currency_code` (default USD). Amounts are integer cents.
2. **Credit handling** — negative issued dues (credit adjustments) count in the apartment balance but never
   receive cash. A credit reduces what can be paid:
   `payable = min(Σ remaining of positive dues, max(0, confirmed balance))`.
   Implemented once in `src/lib/payments/balance.ts`; Statements and Dashboard must use the same functions.
3. **Excess cash** — refused (`EXCESS_PAYMENT`). Every cent of a payment must be allocated to an issued due;
   there is no unallocated or prepaid cash.
4. **Shared balance contract** — `src/lib/payments/balance-service.ts`:
   `getApartmentFinancialSummary`, `listBuildingApartmentBalances`, `listPaymentLedger`,
   `listRecentPaymentActivity`, `loadFinancialPosition`. Ledger entries follow Notion §14.3
   (`paymentId, apartmentId, buildingId, amountCents, entryType, status, paymentDate, approvedAt, originalPaymentId, allocations`).
5. **Idempotency** — the client sends a UUID `idempotencyKey` per submission; `UNIQUE (building_id, idempotency_key)`
   plus a SHA-256 request hash. Same key + same body returns the original payment; same key + different body is 409.
6. **Locking** — every financial write runs in one transaction under a per-building MySQL named lock
   `binaye.finance.building.<id>` (`buildingFinanceLock` in `src/lib/buildings/locks.ts`), then row locks
   (`FOR UPDATE`) on the payment(s) (original before reversal), the apartment and its issued due rows.
   **Tasks 01/02 should take the same named lock** when they change issued financial records.
7. **Self-approval** — the recorder may approve their own entry only when no other active Building Admin exists
   in the building, and must give a reason (≥ 5 characters) which is stored in `approval_reason` and in the audit log.
8. **Roles** — permissions use *all* roles a member holds: recording and reversal requests need TREASURER;
   approval/rejection need BUILDING_ADMIN; residents have no access to these pages (statement only).
9. **Reversal date** — a reversal's `payment_date` is the day it is requested (UTC). Partial reversals are out of scope.
10. **One open reversal** — at most one PENDING-or-APPROVED reversal per payment (`uq_payment_open_reversal`),
    which also guarantees at most one approved reversal (`uq_payment_approved_reversal`). A rejected reversal can be
    followed by a new request.

## Database (008)

- `payments` and `payment_allocations` as specified, all money `BIGINT UNSIGNED` cents, `CHECK (amount_cents > 0)`.
- Composite foreign keys keep everything in one building and apartment:
  `payments(apartment_id, building_id) → apartments`, `payments(original_payment_id, apartment_id, building_id) → payments`,
  `payment_allocations(payment_id, apartment_id, building_id) → payments`,
  `payment_allocations(apartment_due_id, apartment_id, building_id) → apartment_dues`.
- Adds `UNIQUE (id, apartment_id, building_id)` to `apartment_dues` (needed by the last FK) — 007 itself is not modified.
- Generated keys `open_reversal_of` / `approved_reversal_of` with UNIQUE constraints prevent duplicate reversals.
- Triggers: new rows must start PENDING; a reversal must reference an APPROVED normal payment; reviewed payments
  can't be updated; payments and allocations can't be deleted; allocations can't change, and can only be added while
  the payment is PENDING, only to dues of an ISSUED run, and (for normal payments) only to positive dues.
- The file uses `DELIMITER` for the triggers: run it with the `mysql` client or MySQL Workbench. With binary logging
  on, creating triggers needs the `TRIGGER` privilege and, for non-SUPER users, `log_bin_trust_function_creators=1`.

## Running the tests

```bash
npm run test:payments          # unit tests, no database
```

Database integration tests create (drop + recreate) a database whose name must end in `_test`, apply all
migrations with the `mysql` client and seed test data:

```bash
TEST_DB_HOST=127.0.0.1 TEST_DB_PORT=3306 TEST_DB_USER=root TEST_DB_PASSWORD=... \
TEST_DB_NAME=binaye_payments_test MYSQL_CLI="C:/Program Files/MySQL/MySQL Server 8.0/bin/mysql.exe" \
npm run test:payments:db
```

Migrations 006 and 007 aren't on `main` yet; the harness uses test-only copies from
`tests/fixtures/dependency-migrations/` until the real files exist (see the README there — it also documents two
problems found in Task 01's `006` when applied on top of `main`).

## Testing evidence (2026-12-13, Node 24.18, MySQL 8.0.46)

- `npx tsc --noEmit` — no errors in new code (the only errors are the pre-existing `LayoutProps` ones that
  `next build` generates types for).
- `npx eslint src tests` — 0 errors (1 pre-existing warning in `src/lib/shares/service.ts`).
- `npm run build` — success; all new pages and API routes compiled.
- `npm run test:payments` — **25/25 passed**.
- `npm run test:payments:db` — **32/32 passed** against a fresh MySQL 8.0.46 with migrations 001–008.
- Manual UI check with `next start` against the test database: treasurer recorded $120 for an apartment owing
  $50/$100/$150 → FIFO proposed $50 + $70 and projected $180; saved as PENDING; Building Admin approved it from the
  list dialog (current $300 → $180); stats and status badges updated.

| Test ID | Scenario | Covered by | Result |
| --- | --- | --- | --- |
| PAY-T01 | Record valid cash payment → PENDING | db | ✅ |
| PAY-T02 | Zero-value payment rejected | unit, db | ✅ |
| PAY-T03 | Negative payment rejected | unit, db | ✅ |
| PAY-T04 | Full payment | unit, db | ✅ |
| PAY-T05 | Partial payment | unit, db | ✅ |
| PAY-T06 | Multiple partial payments | unit, db | ✅ |
| PAY-T07 | One payment across several dues | unit, db | ✅ |
| PAY-T08 | FIFO oldest-first | unit, db, UI | ✅ |
| PAY-T09 | Valid manual allocation | unit, db | ✅ |
| PAY-T10 | Allocation total ≠ amount | unit, db | ✅ |
| PAY-T11 | Allocation above remaining | unit, db | ✅ |
| PAY-T12 | Allocate to draft due | db (service + trigger) | ✅ |
| PAY-T13 | Cash to negative due | unit, db (service + trigger) | ✅ |
| PAY-T14 | Pending doesn't change confirmed balance | unit, db | ✅ |
| PAY-T15 | Approval reduces balance | db, UI | ✅ |
| PAY-T16 | Treasurer can't approve | db | ✅ |
| PAY-T17 | Reject without reason | unit, db | ✅ |
| PAY-T18 | Reject leaves balance unchanged | db | ✅ |
| PAY-T19 | Other building's payment | db | ✅ |
| PAY-T20 | Allocation to another apartment | db (service + composite FK) | ✅ |
| PAY-T21 | Approve the same payment twice (concurrently) | db | ✅ |
| PAY-T22 | Competing approvals concurrently (per-due and credit cap) | db | ✅ |
| PAY-T23 | Create linked reversal → PENDING | db | ✅ |
| PAY-T24 | Approved reversal restores effect (spec §8.9 example) | db | ✅ |
| PAY-T25 | Second reversal rejected | db (service + unique key) | ✅ |
| PAY-T26 | Reverse a pending payment | db | ✅ |
| PAY-T27 | Reverse a reversal | db | ✅ |
| PAY-T28 | Reversal with different allocations | unit, db | ✅ |
| PAY-T29 | Edit/delete approved payment | db (API 405 + triggers) | ✅ |
| PAY-T30 | DB failure during approval rolls back | db | ✅ |
| PAY-T31 | Self-approval while another admin exists | db | ✅ |
| PAY-T32 | Permitted self-approval without reason | unit, db | ✅ |
| PAY-T33 | Permitted self-approval with reason, audited | db | ✅ |
| PAY-T34 | Repeated request with same idempotency key | db (incl. concurrent) | ✅ |
| PAY-T35 | Apartment credit rules | unit, db | ✅ |
