// Database setup, local or hosted: creates DB_NAME if needed and applies every migration that isn't applied yet.
// Reads the DB_* settings from .env.local (or the environment). Safe to run again: a migration is skipped
// when everything it creates exists, and a half-applied one is reported instead of being ignored.
//
//   npm run db:setup
//
// For a hosted database, see docs/DEPLOYMENT_GUIDE.md: DB_SSL applies to every connection made here.
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { rootCertificates } from "node:tls";
import { fileURLToPath } from "node:url";
import mysql from "mysql2/promise";
import { readTls, toMysqlSsl } from "../src/lib/database/connection-config.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function loadEnvFile(file) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (match && process.env[match[1]] === undefined) process.env[match[1]] = match[2].replace(/^["']|["']$/g, "");
  }
}
loadEnvFile(path.join(ROOT, ".env.local"));
loadEnvFile(path.join(ROOT, ".env"));

const db = {
  host: process.env.DB_HOST || "127.0.0.1",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD ?? "",
  database: process.env.DB_NAME || "binaye_dev",
};

let tls;
try {
  tls = readTls(process.env, db.host);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

/** The same TLS rules for the mysql client, which reads certificates only from a file. */
function cliTls() {
  if (!tls) return [];
  const dir = mkdtempSync(path.join(tmpdir(), "binaye-ca-"));
  process.on("exit", () => rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "ca.pem");
  writeFileSync(file, tls.ca ?? rootCertificates.join("\n"));
  return [`--ssl-mode=${tls.mode === "verify-ca" ? "VERIFY_CA" : "VERIFY_IDENTITY"}`, `--ssl-ca=${file}`];
}
const cliTlsArgs = cliTls();

const WINDOWS_CLI = "C:/Program Files/MySQL/MySQL Server 8.0/bin/mysql.exe";
const cli = process.env.MYSQL_CLI || (existsSync(WINDOWS_CLI) ? WINDOWS_CLI : "mysql");

// Everything each schema migration creates. MySQL commits after every DDL statement, so a migration that
// stops halfway stays half applied. Checking only its first table would hide that, so every object is
// checked: all present = already applied, none = apply it, some = stop and report (see main()).
const MIGRATION_OBJECTS = {
  "001": { tables: ["users", "roles", "buildings", "building_memberships", "membership_roles", "auth_accounts", "auth_sessions"] },
  "002": { tables: ["building_requests", "expense_categories", "audit_logs"], columns: ["buildings.city", "buildings.area", "buildings.street"] },
  "003": { tables: ["apartments"] },
  "004": { tables: ["apartment_assignments"] },
  "005": { tables: ["share_versions", "share_version_items"], columns: ["apartments.status"], indexes: ["apartments.uq_apartment_building"] },
  "006": { tables: ["expenses", "audit_log"], indexes: ["expense_categories.uq_expense_category_building"] },
  "007": { tables: ["dues_batches", "dues_batch_expenses", "apartment_dues"] },
  "008": {
    tables: ["payments", "payment_allocations"],
    indexes: ["apartment_dues.uq_apartment_dues_apartment_building"],
    triggers: [
      "trg_payments_before_insert", "trg_payments_before_update", "trg_payments_before_delete",
      "trg_payment_allocations_before_insert", "trg_payment_allocations_before_update", "trg_payment_allocations_before_delete",
    ],
  },
  "009": {
    columns: ["apartment_assignments.cancelled_at", "apartment_assignments.cancelled_by", "apartment_assignments.cancellation_reason"],
    indexes: [
      "apartment_assignments.idx_assignment_cancelled_by",
      "apartment_assignments.idx_assignment_user_cancelled_dates",
      "apartment_assignments.idx_assignment_apartment_cancelled_dates",
    ],
    constraints: ["apartment_assignments.fk_assignment_cancelled_by", "apartment_assignments.chk_assignment_cancellation"],
  },
  "010": {
    columns: ["expense_categories.created_by"],
    indexes: ["expense_categories.idx_expense_category_created_by"],
    constraints: ["expense_categories.fk_expense_category_created_by"],
  },
};

// Data-only migrations that are safe to repeat: they run every time and change nothing once applied.
const REPEATABLE = new Set(["011"]);

const SINGULAR = { tables: "table", columns: "column", indexes: "index", constraints: "constraint", triggers: "trigger" };

/** Which objects of a migration exist in the database, and which are missing. */
async function inspectMigration(connection, number) {
  const expected = MIGRATION_OBJECTS[number];
  const queries = {
    tables: "SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?",
    columns: "SELECT CONCAT(TABLE_NAME, '.', COLUMN_NAME) AS name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ?",
    indexes: "SELECT DISTINCT CONCAT(TABLE_NAME, '.', INDEX_NAME) AS name FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = ?",
    constraints: "SELECT CONCAT(TABLE_NAME, '.', CONSTRAINT_NAME) AS name FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA = ?",
    triggers: "SELECT TRIGGER_NAME AS name FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA = ?",
  };
  const present = [];
  const missing = [];
  for (const [kind, names] of Object.entries(expected)) {
    const [rows] = await connection.query(queries[kind], [db.database]);
    const existing = new Set(rows.map((row) => String(row.name).toLowerCase()));
    for (const name of names) (existing.has(name.toLowerCase()) ? present : missing).push({ kind, name });
  }
  return { present, missing };
}

function migrations() {
  const files = new Map();
  const dir = path.join(ROOT, "database/migrations");
  for (const name of readdirSync(dir).filter((f) => f.endsWith(".sql"))) files.set(name.slice(0, 3), path.join(dir, name));
  return [...files.entries()].sort(([a], [b]) => a.localeCompare(b));
}

function runSql(file, sql = readFileSync(file)) {
  const result = spawnSync(cli, ["--no-defaults", `-h${db.host}`, `-P${db.port}`, `-u${db.user}`, "--protocol=TCP", ...cliTlsArgs, "--default-character-set=utf8mb4", db.database], {
    input: sql,
    env: { ...process.env, MYSQL_PWD: db.password },
    encoding: "utf8",
  });
  if (result.error) throw new Error(`Could not run the mysql client (${cli}). Set MYSQL_CLI to its path. ${result.error.message}`);
  if (result.status !== 0) {
    const details = result.stderr.trim();
    const hint = /ERROR 1419/.test(details)
      ? "\n\nMySQL refused to create the payment triggers because binary logging is on and this user has no SUPER privilege." +
        "\nRun this script once as a MySQL administrator, or ask one to set log_bin_trust_function_creators = 1 for the" +
        "\nduration of the setup. Then run it again: it continues where it stopped."
      : "";
    throw new Error(`${path.basename(file)} failed:\n${details}${hint}`);
  }
}

/**
 * The one partial state that is safe to finish automatically: 008 created its tables and key, but MySQL
 * refused some or all triggers. Its trigger section drops and recreates them, and touches no data.
 */
function finishPaymentTriggers(file) {
  const sql = readFileSync(file, "utf8");
  const start = sql.indexOf("DROP TRIGGER IF EXISTS");
  if (start === -1) throw new Error(`${path.basename(file)} has no trigger section.`);
  runSql(file, sql.slice(start));
}

async function main() {
  console.log(`Database ${db.database} on ${db.host}:${db.port} as ${db.user}`);
  let server;
  try {
    server = await mysql.createConnection({ host: db.host, port: db.port, user: db.user, password: db.password, ssl: toMysqlSsl(tls) });
  } catch (error) {
    console.error(`\nCan't connect to MySQL: ${error.code ?? ""} ${error.message}`);
    if (error.code === "HANDSHAKE_SSL_ERROR") console.error("The server's certificate was refused. Check DB_HOST and DB_SSL, and copy ca.pem from this database server again.");
    if (error.code === "ECONNREFUSED") console.error("Is the MySQL server running? On Windows: open Services and start MySQL80.");
    if (error.code === "ER_ACCESS_DENIED_ERROR") console.error("Check DB_USER and DB_PASSWORD.");
    process.exit(1);
  }
  const [[status]] = await server.query("SELECT VERSION() AS version");
  const [[cipher]] = await server.query("SHOW SESSION STATUS LIKE 'Ssl_version'");
  console.log(`Server ${status.version}, ${tls ? `${cipher.Value}, ${tls.mode}` : "TLS off"}`);
  await server.query(`CREATE DATABASE IF NOT EXISTS \`${db.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`);
  await server.changeUser({ database: db.database });

  for (const [number, file] of migrations()) {
    const label = path.relative(ROOT, file);
    if (REPEATABLE.has(number)) {
      runSql(file);
      console.log(`  check ${label} (repeatable)`);
      continue;
    }
    // Never guess: an unlisted migration would be re-applied on every run.
    if (!MIGRATION_OBJECTS[number]) {
      throw new Error(`${label} is not listed in MIGRATION_OBJECTS or REPEATABLE in scripts/db-setup.mjs. Add it before running the setup.`);
    }
    const { present, missing } = await inspectMigration(server, number);
    if (missing.length === 0) {
      console.log(`  skip  ${label} (already applied)`);
      continue;
    }
    if (present.length > 0) {
      if (number === "008" && missing.every((item) => item.kind === "triggers")) {
        finishPaymentTriggers(file);
        console.log(`  fix   ${label} (created the missing payment triggers)`);
        continue;
      }
      throw new Error(
        `Migration ${number} is partially applied, so it was left as it is.\n` +
          `  Missing: ${missing.map((item) => `${SINGULAR[item.kind]} ${item.name}`).join(", ")}\n` +
          "Back up the database, then complete or undo that migration by hand before running the setup again.",
      );
    }
    runSql(file);
    console.log(`  apply ${label}`);
    if (number === "001") {
      runSql(path.join(ROOT, "database/seeds/001_default_roles.sql"));
      console.log("  apply database/seeds/001_default_roles.sql");
    }
  }
  // Roles are idempotent (ON DUPLICATE KEY UPDATE): make sure they exist even on an older database.
  runSql(path.join(ROOT, "database/seeds/001_default_roles.sql"));
  await server.end();
  console.log("Done.");
}

main().catch((error) => {
  console.error(`\n${error.message}`);
  process.exit(1);
});
