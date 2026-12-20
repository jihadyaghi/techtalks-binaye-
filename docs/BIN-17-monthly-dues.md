# BIN-17 — Monthly Dues Calculation & Issuance

Sprint 4, Task 02. Splits **approved** building expenses between apartments using the **approved share version** that applies to the billing month, in integer cents, with the **Largest Remainder Method**.

## Workflow

1. **Treasurer** opens *Monthly dues*, picks a billing month and clicks **Preview dues**. Nothing is saved.
2. The preview lists the approved, not-yet-billed expenses of that month, the share version used, each apartment's amount, and whether it reconciles. Anything blocking a draft is explained (no approved shares, shares not 100%, nothing to bill, a draft already open).
3. Treasurer sets a due date (default: the 10th of the next month) and clicks **Create draft for review**.
4. **Building Admin** opens the draft and clicks **Issue dues** (final) or **Reject draft** (reason required; the expenses become billable again).
5. Expenses approved later, or approved signed **adjustments**, for an already-issued month are billed in a **supplemental run** for the same month.

## Rules

| Rule | Where it's enforced |
|---|---|
| Only `APPROVED` expenses/adjustments of the billing month are included | `loadUnbilledExpenses` |
| An expense is billed at most once | `uq_dues_expense_billed_once` + service check; a rejected draft sets `billed_expense_id = NULL` |
| Shares = latest `APPROVED` share version with `effective_from <= billing month`, total exactly 100.0000% | `loadApplicableShares` + `validateShares` |
| Money in signed integer cents (`BIGINT`), percentages as integer units of 0.0001% — no floating point | `src/lib/dues/allocation.ts` |
| Largest Remainder Method; ties → larger share, then apartment number, then id; negative totals allocated on the absolute value | `allocateByLargestRemainder` |
| Allocations reconcile exactly (Σ apartments = Σ expenses = run total) | checked on create, re-checked on issue |
| Treasurer generates; Building Admin issues/rejects; both can view; residents and other buildings get 403 | `src/lib/dues/permissions.ts` (server-side, every request) |
| One open draft per building | `uq_dues_one_draft_per_building` (generated column) |
| Concurrent requests can't double-issue | every write locks the building row (`SELECT … FOR UPDATE`, same lock as expenses/shares) + unique keys |
| Issued runs are immutable | no update/delete path; issue/reject only accept `DRAFT` |
| Historical shares preserved | `apartment_dues` copies `apartment_number` and `share_percentage`; `dues_batch_expenses` copies `amount_cents` |
| Every expense/apartment/share version belongs to the run's building | composite foreign keys `(…_id, building_id)` |
| Audit trail | `audit_logs`: `DUES_DRAFT_CREATED`, `DUES_ISSUED`, `DUES_REJECTED` |

## Database — `007_monthly_dues.sql`

- `dues_batches` — one run per building/month (`REGULAR` or `SUPPLEMENTAL`, `DRAFT → ISSUED | REJECTED`), total, due date, share version used, who created/issued/rejected.
- `dues_batch_expenses` — the exact expense entries billed by a run, amounts frozen.
- `apartment_dues` — one row per apartment per run: frozen share % and amount in cents. **Payments reference this table.**

Run after 005 (shares) and 006 (expenses).

## API

| Method | Route | Who |
|---|---|---|
| GET | `/api/buildings/:buildingId/dues?month=YYYY-MM` | Admin, Treasurer |
| GET | `/api/buildings/:buildingId/dues/preview?month=YYYY-MM` | Admin, Treasurer |
| POST | `/api/buildings/:buildingId/dues` `{ month, dueDate, notes?, expectedExpenseIds? }` → 201 | Treasurer |
| GET | `/api/buildings/:buildingId/dues/:batchId` | Admin, Treasurer |
| POST | `/api/buildings/:buildingId/dues/:batchId/issue` | Admin |
| POST | `/api/buildings/:buildingId/dues/:batchId/reject` `{ reason }` | Admin |
| GET | `/api/buildings/:buildingId/apartments/:apartmentId/dues` — issued dues of one apartment | Admin, Treasurer |

Responses use the team envelope from `src/lib/http.ts` (`{ success, data }` / `{ success: false, error: { message, code } }`). Money fields are strings of signed cents. `expectedExpenseIds` (sent by the page) makes the draft fail with `409 PREVIEW_OUTDATED` if the expenses changed after the preview.

## Integration with Payment Management (BIN-18) and Statements (BIN-19)

`src/lib/dues/payments.ts`:

- `listIssuedDuesForApartment(connection, buildingId, apartmentId)` — issued dues only (drafts and rejected runs are never returned).
- `lockIssuedApartmentDue(connection, buildingId, apartmentDueId)` — call inside the payment transaction; returns `null` if the due isn't issued.
- Payments should reference `apartment_dues (id, building_id)` with a composite foreign key. Negative `amountCents` are credits from adjustments.

## Pages

- `/buildings/:buildingId/dues` — preview, create draft, history of runs (sidebar: **Monthly dues**).
- `/buildings/:buildingId/dues/:batchId` — run details, Issue / Reject for the Building Admin.

## Notes for the Expense Management branch (Task 01)

Found while testing against `feature/expense-management` + `main` (not changed in this PR):

1. In `006_expense_management.sql` two constraints share the name `fk_expense_category_building` (one in `expense_categories`, one in `expenses`). MySQL requires unique constraint names per database, so the migration fails.
2. `main` already creates `expense_categories` in `002`, so `CREATE TABLE IF NOT EXISTS expense_categories` in `006` is skipped. The existing table has no `UNIQUE (id, building_id)` (needed by the `expenses` foreign key) and no `created_by` column.
3. `006` creates `audit_log` (singular) with constraint names `fk_audit_building` / `fk_audit_actor`, which are already used by `audit_logs` from `002`; the team's audit table is `audit_logs`.

For testing I applied `006` with those three points patched in the test database only.

## Testing evidence (13 Dec 2026)

Environment: Next.js 16.4.6 production build, MariaDB 10.11 with migrations 001–007, the team's Auth.js login (users signed in through `/login`).

- `npm run lint` (new files) — clean. `tsc --noEmit` — clean. `npm run build` — succeeds; 8 new routes.
- **Unit tests** — `npm run test:dues`: **13/13 pass**, including 2,000 random distributions that all reconcile to the cent and stay within 1 cent of the exact share.
- **API / integration tests** — **68/68 pass**:
  - Authorization: signed out 401; resident 403; another building's admin 403; admin can review but not generate; treasurer can generate but not issue.
  - Preview: only approved, unbilled, same-building expenses (pending, rejected and other-building expenses excluded); Nov 2026 $333.33 at 30/25/25/20 → $100.00 / $83.33 / $83.33 / $66.67; newest effective share version chosen (Jan 2027 → v2: $33.33 / $33.33 / $33.34 / $0.00); clear blockers when there are no shares or no expenses.
  - Draft: admin can't create (403); stale preview 409; invalid due date / month 400; second open draft 409; billed expenses disappear from the next preview.
  - Review: treasurer can't issue (403); rejection needs a reason; rejecting releases the expenses; issuing twice or rejecting an issued run → 409.
  - Supplemental: after issuing, a late expense (+$10.00) and an approved adjustment (−$50.00) produce a SUPPLEMENTAL run of −$40.00 → −$12.00 / −$10.00 / −$10.00 / −$8.00; afterwards nothing is left to bill.
  - Concurrency: 6 simultaneous draft requests → exactly one 201, five 409, one row in the database.
  - Building isolation: runs of building 1 can't be read or issued through building 2 (404/403); building 2 only sees its own expense.
  - Payments contract: apartment 1A returns only issued dues (regular $100.00 and supplemental −$12.00), not the open draft; another building's apartment → 404.
  - Database: refuses billing an expense twice, refuses another building's expense, refuses a second open draft; every run reconciles in SQL; audit log has 4 drafts / 2 issued / 1 rejected.
  - Pages: treasurer preview and history, admin Issue/Reject, issuing from the page, resident blocked, phone layout.
