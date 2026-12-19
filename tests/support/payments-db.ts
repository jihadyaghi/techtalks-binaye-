// Test database for the payment integration tests (BIN-18).
// Creates a fresh database, applies every migration with the mysql command-line client (the 008 triggers
// use DELIMITER), and seeds buildings, users, roles, apartments and issued/draft dues.
//
// Environment: TEST_DB_HOST, TEST_DB_PORT, TEST_DB_USER, TEST_DB_PASSWORD, TEST_DB_NAME (must end in _test),
//              MYSQL_CLI (path to the mysql client, default "mysql").
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import mysql from "mysql2/promise";

const ROOT = path.resolve(import.meta.dirname, "../..");

export const testDb = {
  enabled: Boolean(process.env.TEST_DB_HOST),
  host: process.env.TEST_DB_HOST ?? "127.0.0.1",
  port: Number(process.env.TEST_DB_PORT ?? 3306),
  user: process.env.TEST_DB_USER ?? "root",
  password: process.env.TEST_DB_PASSWORD ?? "",
  name: process.env.TEST_DB_NAME ?? "binaye_payments_test",
};

function migrationFiles(
  throughMigration = "999"
): string[] {
  const dir = path.join(ROOT, "database/migrations");
  const fixtures = path.join(ROOT, "tests/fixtures/dependency-migrations");
  const files = new Map<string, string>();
  for (const name of readdirSync(dir).filter((f) => f.endsWith(".sql"))) files.set(name.slice(0, 3), path.join(dir, name));
  // Tasks 01 and 02 not merged yet: use the test-only copies until the real files exist.
  for (const name of readdirSync(fixtures).filter((f) => f.endsWith(".sql"))) {
    if (!files.has(name.slice(0, 3))) files.set(name.slice(0, 3), path.join(fixtures, name));
  }
  const ordered = [...files.entries()]
  .filter(([number]) => number <= throughMigration)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([, file]) => file);
  // Default roles must exist before anything assigns them.
  ordered.splice(1, 0, path.join(ROOT, "database/seeds/001_default_roles.sql"));
  return ordered;
}

function runSqlFile(file: string) {
  const cli = process.env.MYSQL_CLI ?? "mysql";
  const result = spawnSync(cli, ["--no-defaults", `-h${testDb.host}`, `-P${testDb.port}`, `-u${testDb.user}`, "--protocol=TCP", testDb.name], {
    input: readFileSync(file),
    env: { ...process.env, MYSQL_PWD: testDb.password },
    encoding: "utf8",
  });
  if (result.error) throw new Error(`Could not run the mysql client (${cli}): ${result.error.message}`);
  if (result.status !== 0) throw new Error(`Migration ${path.basename(file)} failed:\n${result.stderr}`);
}

export async function adminConnection() {
  return mysql.createConnection({ host: testDb.host, port: testDb.port, user: testDb.user, password: testDb.password, database: testDb.name, multipleStatements: true, supportBigNumbers: true, bigNumberStrings: true });
}

/** Ids used by the seed. Strings, like the API. */
export const ids = {
  adminA: "1", // BUILDING_ADMIN + TREASURER of building 1
  adminB: "2", // BUILDING_ADMIN of building 1
  treasurer: "3", // TREASURER of building 1
  resident: "4", // RESIDENT of building 1
  outsider: "5", // BUILDING_ADMIN + TREASURER of building 2 only
  solo: "6", // only BUILDING_ADMIN + TREASURER of building 3
  building: "1",
  otherBuilding: "2",
  soloBuilding: "3",
  apt101: "11",
  apt102: "12",
  apt201: "21",
  apt301: "31",
  // apartment_dues ids
  oct101: "101", // $50
  nov101: "102", // $100
  dec101: "103", // $150
  janDraft101: "104", // $70 in a DRAFT run (never payable)
  oct102: "111", // $100
  credit102: "112", // −$30 credit adjustment (supplemental December run)
  oct201: "121", // $90 (building 2)
  oct301: "131", // $100 (building 3)
};

export async function createTestDatabase(
  throughMigration = "999"
) {
  if (
    !/^[a-zA-Z0-9_]+_test$/.test(testDb.name)
  ) {
    throw new Error(
      "TEST_DB_NAME must be a safe database name ending in _test."
    );
  }
  const server = await mysql.createConnection({ host: testDb.host, port: testDb.port, user: testDb.user, password: testDb.password });
  await server.query(`DROP DATABASE IF EXISTS \`${testDb.name}\``);
  await server.query(`CREATE DATABASE \`${testDb.name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`);
  await server.end();
  for (const file of migrationFiles(throughMigration)) {
    if (!existsSync(file)) throw new Error(`Missing migration ${file}`);
    runSqlFile(file);
  }
  const db = await adminConnection();
  try {
    await db.query(SEED);
  } finally {
    await db.end();
  }
}
export function applyAssignmentCancellationMigration() {
  if (testDb.name !== "binaye_preservation_test") {
    throw new Error(
      "Migration preservation tests require binaye_preservation_test."
    );
  }

  const file = path.join(
    ROOT,
    "database/migrations/009_assignment_cancellation.sql"
  );

  if (!existsSync(file)) {
    throw new Error(`Missing migration ${file}`);
  }

  runSqlFile(file);
}
/** Remove all payments between tests. TRUNCATE skips the no-delete triggers; FK checks are off only here. */
export async function resetPayments() {
  const db = await adminConnection();
  try {
    await db.query("SET FOREIGN_KEY_CHECKS = 0; TRUNCATE payment_allocations; TRUNCATE payments; TRUNCATE audit_logs; SET FOREIGN_KEY_CHECKS = 1;");
  } finally {
    await db.end();
  }
}

const SEED = `
INSERT INTO users (id, name, email, password_hash) VALUES
  (1, 'Admin A', 'a@test.local', 'x'), (2, 'Admin B', 'b@test.local', 'x'), (3, 'Treasurer T', 't@test.local', 'x'),
  (4, 'Resident R', 'r@test.local', 'x'), (5, 'Outsider O', 'o@test.local', 'x'), (6, 'Solo S', 's@test.local', 'x');

INSERT INTO buildings (id, name, city, area, street, address, currency_code) VALUES
  (1, 'Cedar Tower', 'Beirut', 'Hamra', 'Main', 'Beirut', 'USD'), (2, 'Olive Court', 'Tripoli', 'Mina', 'Port', 'Tripoli', 'USD'), (3, 'Pine House', 'Saida', 'Old', 'Sea', 'Saida', 'USD');

INSERT INTO building_requests (requested_by, name, city, area, street, status, reviewed_by, reviewed_at, approved_building_id) VALUES
  (1, 'Cedar Tower', 'Beirut', 'Hamra', 'Main', 'APPROVED', 1, NOW(3), 1),
  (5, 'Olive Court', 'Tripoli', 'Mina', 'Port', 'APPROVED', 1, NOW(3), 2),
  (6, 'Pine House', 'Saida', 'Old', 'Sea', 'APPROVED', 1, NOW(3), 3);

INSERT INTO building_memberships (id, building_id, user_id) VALUES (1, 1, 1), (2, 1, 2), (3, 1, 3), (4, 1, 4), (5, 2, 5), (6, 3, 6);
INSERT INTO membership_roles (membership_id, role_id)
  SELECT m, (SELECT id FROM roles WHERE code = c) FROM (
    SELECT 1 AS m, 'BUILDING_ADMIN' AS c UNION ALL SELECT 1, 'TREASURER' UNION ALL SELECT 2, 'BUILDING_ADMIN' UNION ALL SELECT 3, 'TREASURER'
    UNION ALL SELECT 4, 'RESIDENT' UNION ALL SELECT 5, 'BUILDING_ADMIN' UNION ALL SELECT 5, 'TREASURER' UNION ALL SELECT 6, 'BUILDING_ADMIN' UNION ALL SELECT 6, 'TREASURER'
  ) r;

INSERT INTO apartments (id, building_id, apartment_number, floor_number) VALUES (11, 1, '101', 1), (12, 1, '102', 1), (21, 2, '201', 2), (31, 3, '301', 3);

INSERT INTO share_versions (id, building_id, version_number, status, effective_from, created_by, approved_by, approved_at) VALUES
  (1, 1, 1, 'APPROVED', '2026-01-01', 1, 1, NOW(3)), (2, 2, 1, 'APPROVED', '2026-01-01', 5, 5, NOW(3)), (3, 3, 1, 'APPROVED', '2026-01-01', 6, 6, NOW(3));

INSERT INTO dues_batches (id, building_id, billing_month, sequence_number, batch_type, status, share_version_id, total_cents, expense_count, apartment_count, due_date, created_by, issued_by, issued_at) VALUES
  (1, 1, '2026-10-01', 1, 'REGULAR', 'ISSUED', 1, 15000, 1, 2, '2026-10-15', 1, 1, '2026-10-02 09:00:00'),
  (2, 1, '2026-11-01', 1, 'REGULAR', 'ISSUED', 1, 10000, 1, 1, '2026-11-15', 1, 1, '2026-11-02 09:00:00'),
  (3, 1, '2026-12-01', 1, 'REGULAR', 'ISSUED', 1, 15000, 1, 1, '2026-12-15', 1, 1, '2026-12-02 09:00:00'),
  (5, 1, '2026-12-01', 2, 'SUPPLEMENTAL', 'ISSUED', 1, -3000, 1, 1, '2026-12-20', 1, 1, '2026-12-05 09:00:00'),
  (6, 2, '2026-10-01', 1, 'REGULAR', 'ISSUED', 2, 9000, 1, 1, '2026-10-15', 5, 5, '2026-10-02 09:00:00'),
  (7, 3, '2026-10-01', 1, 'REGULAR', 'ISSUED', 3, 10000, 1, 1, '2026-10-15', 6, 6, '2026-10-02 09:00:00');
INSERT INTO dues_batches (id, building_id, billing_month, sequence_number, batch_type, status, share_version_id, total_cents, expense_count, apartment_count, due_date, created_by) VALUES
  (4, 1, '2027-01-01', 1, 'REGULAR', 'DRAFT', 1, 7000, 1, 1, '2027-01-15', 1);

INSERT INTO apartment_dues (id, batch_id, building_id, apartment_id, apartment_number, share_percentage, amount_cents) VALUES
  (101, 1, 1, 11, '101', 50, 5000), (102, 2, 1, 11, '101', 100, 10000), (103, 3, 1, 11, '101', 100, 15000), (104, 4, 1, 11, '101', 100, 7000),
  (111, 1, 1, 12, '102', 50, 10000), (112, 5, 1, 12, '102', 100, -3000),
  (121, 6, 2, 21, '201', 100, 9000),
  (131, 7, 3, 31, '301', 100, 10000);
`;
