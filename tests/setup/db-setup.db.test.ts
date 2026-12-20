// Runs scripts/db-setup.mjs itself against an isolated database: fresh install, upgrade, repeat, partial states.
// Run: TEST_DB_HOST=... TEST_DB_NAME=binaye_setup_test npm run test:setup:db
import { strict as assert } from "node:assert";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { rootCertificates } from "node:tls";
import { before, describe, it } from "node:test";
import mysql from "mysql2/promise";
import { adminConnection, createTestDatabase, testDb } from "../support/payments-db.ts";

const DATABASE = "binaye_setup_test";
const SCRIPT = path.resolve(import.meta.dirname, "../../scripts/db-setup.mjs");

// The server's own certificate authority (ca.pem in its data directory); SETUP-05 is skipped without it.
const CA_FILE = process.env.TEST_DB_SSL_CA_FILE;

function setup(extra: Record<string, string> = {}) {
  assert.equal(testDb.name, DATABASE, "Unsafe database name.");
  const result = spawnSync(process.execPath, [SCRIPT], {
    // Explicit values win over .env.local, so this can only ever reach the test database.
    env: { ...process.env, DB_HOST: testDb.host, DB_PORT: String(testDb.port), DB_USER: testDb.user, DB_PASSWORD: testDb.password, DB_NAME: DATABASE, DB_SSL: "", DB_SSL_CA: "", ...extra },
    encoding: "utf8",
  });
  const output = `${result.stdout}${result.stderr}`;
  assert.ok(output.includes(`Database ${DATABASE} on`), output);
  return { status: result.status, output };
}

async function sql<T = unknown>(query: string): Promise<T> {
  const db = await adminConnection();
  try {
    const [rows] = await db.query(query);
    return rows as T;
  } finally {
    await db.end();
  }
}

async function drop() {
  assert.equal(testDb.name, DATABASE, "Unsafe database name.");
  const server = await mysql.createConnection({ host: testDb.host, port: testDb.port, user: testDb.user, password: testDb.password });
  await server.query(`DROP DATABASE IF EXISTS \`${DATABASE}\``);
  await server.end();
}

async function schema() {
  return {
    columns: await sql("SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() ORDER BY 1, 2"),
    constraints: await sql("SELECT TABLE_NAME, CONSTRAINT_NAME, CONSTRAINT_TYPE FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA = DATABASE() ORDER BY 1, 2"),
    indexes: await sql("SELECT DISTINCT TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX, COLUMN_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() ORDER BY 1, 2, 3"),
    triggers: await sql("SELECT TRIGGER_NAME FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA = DATABASE() ORDER BY 1"),
  };
}

let fresh: Awaited<ReturnType<typeof schema>>;

describe("Database setup script", { skip: !testDb.enabled && "set TEST_DB_HOST to run", concurrency: false }, () => {
  before(() => assert.equal(testDb.name, DATABASE, `Use the dedicated ${DATABASE} database.`));

  it("SETUP-01 installs a fresh database, and repeating it changes nothing", async () => {
    await drop();
    const first = setup();
    assert.equal(first.status, 0, first.output);
    assert.equal((first.output.match(/ {2}apply database.migrations/g) ?? []).length, 10, first.output);
    fresh = await schema();
    const second = setup();
    assert.equal(second.status, 0, second.output);
    assert.doesNotMatch(second.output, / {2}(apply|fix) /);
    assert.deepEqual(await schema(), fresh);
  });

  it("SETUP-02 upgrades a populated 009 database, keeping categories and adding missing defaults only", async () => {
    await createTestDatabase("009");
    await sql("INSERT INTO expense_categories (id, building_id, name, is_default, is_active) VALUES (1, 1, 'Diesel', 1, 0), (2, 2, 'water', 0, 1)");
    const result = setup();
    assert.equal(result.status, 0, result.output);
    assert.deepEqual(await schema(), fresh, "an upgraded schema must equal a fresh one");
    const rows = await sql<{ id: string; building_id: string; name: string; is_default: number; is_active: number; created_by: string | null }[]>("SELECT id, building_id, name, is_default, is_active, created_by FROM expense_categories ORDER BY id");
    const of = (id: string) => rows.filter((row) => String(row.building_id) === id);
    assert.deepEqual(of("1").map((row) => [row.name, row.is_active]), [["Diesel", 0]], "a building with defaults is left alone");
    assert.equal(of("2").length, 9, "the existing 'water' is kept and not duplicated");
    assert.deepEqual(of("2").filter((row) => row.name === "water").map((row) => row.is_default), [0]);
    assert.equal(of("3").length, 9);
    assert.ok(rows.every((row) => row.created_by === null));
    assert.equal(setup().status, 0);
    assert.equal((await sql<unknown[]>("SELECT id FROM expense_categories")).length, rows.length);
  });

  it("SETUP-03 finishes 008 when only its triggers are missing, keeping the data", async () => {
    await sql("DROP TRIGGER trg_payments_before_update");
    await sql("DROP TRIGGER trg_payment_allocations_before_delete");
    const dues = await sql("SELECT * FROM apartment_dues ORDER BY id");
    const result = setup();
    assert.equal(result.status, 0, result.output);
    assert.match(result.output, /fix .*008_payment_management/);
    assert.deepEqual(await schema(), fresh);
    assert.deepEqual(await sql("SELECT * FROM apartment_dues ORDER BY id"), dues);
  });

  it("SETUP-04 stops and names what is missing for any other partial migration", async () => {
    await sql("ALTER TABLE expense_categories DROP FOREIGN KEY fk_expense_category_created_by");
    const ten = setup();
    assert.equal(ten.status, 1);
    assert.match(ten.output, /Migration 010 is partially applied/);
    assert.match(ten.output, /constraint expense_categories\.fk_expense_category_created_by/);
    await sql("ALTER TABLE expense_categories ADD CONSTRAINT fk_expense_category_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE RESTRICT");

    await sql("DROP TABLE payment_allocations");
    const eight = setup();
    assert.equal(eight.status, 1);
    assert.match(eight.output, /Migration 008 is partially applied/);
    assert.match(eight.output, /table payment_allocations/);
  });

  it("SETUP-05 uses verified TLS when asked, and stops on a certificate it can't verify", { skip: !CA_FILE && "set TEST_DB_SSL_CA_FILE to run" }, async () => {
    await drop();
    const ca = readFileSync(CA_FILE!, "utf8").replace(/\0/g, "");
    const wrong = setup({ DB_SSL: "verify-ca", DB_SSL_CA: rootCertificates[0] });
    assert.equal(wrong.status, 1);
    assert.match(wrong.output, /server's certificate was refused/);
    const good = setup({ DB_SSL: "verify-ca", DB_SSL_CA: ca });
    assert.equal(good.status, 0, good.output);
    assert.match(good.output, /TLSv1\.[23], verify-ca/);
    assert.deepEqual(await schema(), fresh, "the schema is the same as without TLS");
    // MySQL's automatic certificate names no host, so the stricter mode must refuse it.
    const identity = setup({ DB_HOST: "localhost", DB_SSL: "verify-identity", DB_SSL_CA: ca });
    assert.equal(identity.status, 1);
    assert.match(identity.output, /does not match certificate/);
  });
});
