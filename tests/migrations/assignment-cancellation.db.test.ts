
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { RowDataPacket } from "mysql2";

import {
  adminConnection,
  createTestDatabase,
  applyAssignmentCancellationMigration,
  testDb,
} from "../support/payments-db";

const PRESERVATION_DATABASE =
  "binaye_preservation_test";

const PRESERVED_TABLES = [
  "users",
  "roles",
  "buildings",
  "building_requests",
  "building_memberships",
  "membership_roles",
  "apartments",
  "share_versions",
  "dues_batches",
  "apartment_dues",
] as const;

const ORIGINAL_ASSIGNMENT_COLUMNS = `
  id,
  apartment_id,
  user_id,
  assignment_type,
  start_date,
  end_date,
  notes,
  created_by,
  ended_by,
  ended_at,
  created_at,
  updated_at
`;

async function captureSnapshot() {
  const db = await adminConnection();

  try {
    const tables: Record<string, RowDataPacket[]> = {};

    for (const table of PRESERVED_TABLES) {
      const [rows] = await db.query<RowDataPacket[]>(
        `SELECT * FROM \`${table}\` ORDER BY id`
      );

      tables[table] = rows;
    }

    const [assignments] =
      await db.query<RowDataPacket[]>(`
        SELECT ${ORIGINAL_ASSIGNMENT_COLUMNS}
        FROM apartment_assignments
        ORDER BY id
      `);

    return {
      tables,
      assignments,
    };
  } finally {
    await db.end();
  }
}

describe(
  "Migration 009 existing data preservation",
  {
    skip: !testDb.enabled,
  },
  () => {
    it(
      "preserves existing records during the 008 to 009 upgrade",
      { timeout: 120_000 },
      async () => {
        assert.equal(
          testDb.name,
          PRESERVATION_DATABASE,
          "Use the dedicated preservation test database."
        );

        // Create the old database schema.
        await createTestDatabase("008");

        const beforeDb = await adminConnection();

        try {
          const [oldColumns] =
            await beforeDb.query<RowDataPacket[]>(`
              SELECT COLUMN_NAME
              FROM information_schema.COLUMNS
              WHERE TABLE_SCHEMA = DATABASE()
                AND TABLE_NAME = 'apartment_assignments'
                AND COLUMN_NAME IN (
                  'cancelled_at',
                  'cancelled_by',
                  'cancellation_reason'
                )
            `);

          assert.equal(
            oldColumns.length,
            0,
            "Migration 009 must not be applied yet."
          );

          // Seed historical, current and future assignments.
          await beforeDb.execute(`
            INSERT INTO apartment_assignments (
              id,
              apartment_id,
              user_id,
              assignment_type,
              start_date,
              end_date,
              notes,
              created_by,
              ended_by,
              ended_at,
              created_at,
              updated_at
            )
            VALUES
            (
              1001, 11, 4, 'TENANT',
              DATE_SUB(UTC_DATE(), INTERVAL 2 YEAR),
              DATE_SUB(UTC_DATE(), INTERVAL 1 YEAR),
              'Historical tenant assignment',
              1, 1,
              DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 1 YEAR),
              DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 2 YEAR),
              DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 1 YEAR)
            ),
            (
              1002, 11, 4, 'OWNER',
              DATE_SUB(UTC_DATE(), INTERVAL 6 MONTH),
              NULL,
              'Current open-ended owner assignment',
              1, NULL, NULL,
              DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 6 MONTH),
              DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 6 MONTH)
            ),
            (
              1003, 12, 4, 'TENANT',
              DATE_ADD(UTC_DATE(), INTERVAL 1 MONTH),
              DATE_ADD(UTC_DATE(), INTERVAL 1 YEAR),
              'Future tenant assignment',
              2, NULL, NULL,
              UTC_TIMESTAMP(3),
              UTC_TIMESTAMP(3)
            ),
            (
              1004, 12, 4, 'OWNER',
              UTC_DATE(),
              DATE_ADD(UTC_DATE(), INTERVAL 6 MONTH),
              NULL,
              2, NULL, NULL,
              UTC_TIMESTAMP(3),
              UTC_TIMESTAMP(3)
            )
          `);
        } finally {
          await beforeDb.end();
        }

        const before = await captureSnapshot();

        assert.equal(
          before.assignments.length,
          4
        );

        for (const table of PRESERVED_TABLES) {
          assert.ok(
            before.tables[table].length > 0,
            `${table} must contain existing data.`
          );
        }

        // Upgrade the populated database.
        applyAssignmentCancellationMigration();

        const after = await captureSnapshot();

        // Verify every captured original field.
        for (const table of PRESERVED_TABLES) {
          assert.deepEqual(
            after.tables[table],
            before.tables[table],
            `${table} changed during migration.`
          );
        }

        assert.deepEqual(
          after.assignments,
          before.assignments,
          "Existing assignment records changed."
        );

        const afterDb = await adminConnection();

        try {
          const [columns] =
            await afterDb.query<RowDataPacket[]>(`
              SELECT COLUMN_NAME, IS_NULLABLE
              FROM information_schema.COLUMNS
              WHERE TABLE_SCHEMA = DATABASE()
                AND TABLE_NAME = 'apartment_assignments'
                AND COLUMN_NAME IN (
                  'cancelled_at',
                  'cancelled_by',
                  'cancellation_reason'
                )
              ORDER BY COLUMN_NAME
            `);

          assert.equal(columns.length, 3);

          for (const column of columns) {
            assert.equal(
              column.IS_NULLABLE,
              "YES"
            );
          }

          const [assignments] =
            await afterDb.query<RowDataPacket[]>(`
              SELECT
                id,
                cancelled_at,
                cancelled_by,
                cancellation_reason
              FROM apartment_assignments
              ORDER BY id
            `);

          assert.equal(assignments.length, 4);

          for (const assignment of assignments) {
            assert.equal(
              assignment.cancelled_at,
              null
            );

            assert.equal(
              assignment.cancelled_by,
              null
            );

            assert.equal(
              assignment.cancellation_reason,
              null
            );
          }

          const [constraints] =
            await afterDb.query<RowDataPacket[]>(`
              SELECT CONSTRAINT_NAME, CONSTRAINT_TYPE
              FROM information_schema.TABLE_CONSTRAINTS
              WHERE TABLE_SCHEMA = DATABASE()
                AND TABLE_NAME = 'apartment_assignments'
            `);

          const constraintMap = new Map(
            constraints.map((row) => [
              row.CONSTRAINT_NAME,
              row.CONSTRAINT_TYPE,
            ])
          );

          assert.equal(
            constraintMap.get("PRIMARY"),
            "PRIMARY KEY"
          );

          for (const name of [
            "fk_assignment_apartment",
            "fk_assignment_user",
            "fk_assignment_created_by",
            "fk_assignment_ended_by",
            "fk_assignment_cancelled_by",
          ]) {
            assert.equal(
              constraintMap.get(name),
              "FOREIGN KEY"
            );
          }

          assert.equal(
            constraintMap.get("chk_assignment_dates"),
            "CHECK"
          );

          assert.equal(
            constraintMap.get(
              "chk_assignment_cancellation"
            ),
            "CHECK"
          );

          const [indexes] =
            await afterDb.query<RowDataPacket[]>(`
              SELECT DISTINCT INDEX_NAME
              FROM information_schema.STATISTICS
              WHERE TABLE_SCHEMA = DATABASE()
                AND TABLE_NAME = 'apartment_assignments'
            `);

          const indexNames = new Set(
            indexes.map((row) => row.INDEX_NAME)
          );

          for (const name of [
            "idx_assignment_apartment_type_dates",
            "idx_assignment_user",
            "idx_assignment_cancelled_by",
            "idx_assignment_user_cancelled_dates",
            "idx_assignment_apartment_cancelled_dates",
          ]) {
            assert.ok(
              indexNames.has(name),
              `Missing index: ${name}`
            );
          }
        } finally {
          await afterDb.end();
        }
      }
    );
  }
);
