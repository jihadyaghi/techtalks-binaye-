# Dependency migrations (test-only copies)

Payment Management (BIN-18, migration 008) depends on tables from two Sprint 04 tasks that are not
merged into `main` yet:

| File | Source branch | Task |
| --- | --- | --- |
| `006_expense_management.sql` | `origin/feature/expense-management` | Task 01 — Shared Expense Management |
| `007_monthly_dues.sql` | `origin/feature/BIN-17-monthly-dues` | Task 02 — Monthly Dues (`dues_batches`, `apartment_dues`) |

The database integration tests apply `database/migrations/*.sql` in order and, for 006 and 007, fall back
to these copies only while the real files are missing from `database/migrations`. Once Tasks 01 and 02
are merged, the real migrations are used automatically and this folder can be deleted.

These copies are never applied to a real environment.

**Known issue in Task 01's 006 (as of this branch):** applied on top of `main`, `006_expense_management.sql`
fails with `ERROR 1822 … Missing index for constraint 'fk_expense_category_building'`, because migration 002
already created `expense_categories` without `UNIQUE (id, building_id)` (so 006's `CREATE TABLE IF NOT EXISTS`
is skipped). The test copy here prepends one `ALTER TABLE … ADD UNIQUE KEY` line, clearly marked, so the
payment tests can run. Task 01 should fix this in its own migration.

**Second issue in the same file:** its `audit_log` table names its foreign keys `fk_audit_building` and
`fk_audit_actor`, which already exist on 002's `audit_logs` (`ERROR 1826 Duplicate foreign key constraint name`).
The test copy renames them to `fk_audit_log_*`.
