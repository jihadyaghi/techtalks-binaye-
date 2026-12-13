// Local database setup: creates DB_NAME if needed and applies every migration that isn't applied yet.
// Reads the DB_* settings from .env.local (or the environment). Safe to run again: a migration is
// skipped when the table it creates already exists.
//
//   npm run db:setup
//
// Migrations 006 (expenses) and 007 (monthly dues) are not on main yet; until they are, the test-only
// copies in tests/fixtures/dependency-migrations are used for them.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mysql from "mysql2/promise";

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

const WINDOWS_CLI = "C:/Program Files/MySQL/MySQL Server 8.0/bin/mysql.exe";
const cli = process.env.MYSQL_CLI || (existsSync(WINDOWS_CLI) ? WINDOWS_CLI : "mysql");

// The table each migration creates; when it exists, the migration is treated as applied.
const MARKERS = {
  "001": "users",
  "002": "building_requests",
  "003": "apartments",
  "004": "apartment_assignments",
  "005": "share_versions",
  "006": "expenses",
  "007": "apartment_dues",
  "008": "payments",
};

function migrations() {
  const files = new Map();
  const dir = path.join(ROOT, "database/migrations");
  for (const name of readdirSync(dir).filter((f) => f.endsWith(".sql"))) files.set(name.slice(0, 3), path.join(dir, name));
  const fixtures = path.join(ROOT, "tests/fixtures/dependency-migrations");
  if (existsSync(fixtures)) {
    for (const name of readdirSync(fixtures).filter((f) => f.endsWith(".sql"))) {
      if (!files.has(name.slice(0, 3))) files.set(name.slice(0, 3), path.join(fixtures, name));
    }
  }
  return [...files.entries()].sort(([a], [b]) => a.localeCompare(b));
}

function runSql(file) {
  const result = spawnSync(cli, ["--no-defaults", `-h${db.host}`, `-P${db.port}`, `-u${db.user}`, "--protocol=TCP", db.database], {
    input: readFileSync(file),
    env: { ...process.env, MYSQL_PWD: db.password },
    encoding: "utf8",
  });
  if (result.error) throw new Error(`Could not run the mysql client (${cli}). Set MYSQL_CLI to its path. ${result.error.message}`);
  if (result.status !== 0) throw new Error(`${path.basename(file)} failed:\n${result.stderr.trim()}`);
}

async function main() {
  console.log(`Database ${db.database} on ${db.host}:${db.port} as ${db.user}`);
  let server;
  try {
    server = await mysql.createConnection({ host: db.host, port: db.port, user: db.user, password: db.password });
  } catch (error) {
    console.error(`\nCan't connect to MySQL: ${error.code ?? ""} ${error.message}`);
    if (error.code === "ECONNREFUSED") console.error("Is the MySQL server running? On Windows: open Services and start MySQL80.");
    if (error.code === "ER_ACCESS_DENIED_ERROR") console.error("Check DB_USER and DB_PASSWORD in .env.local.");
    process.exit(1);
  }
  await server.query(`CREATE DATABASE IF NOT EXISTS \`${db.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`);
  await server.changeUser({ database: db.database });

  for (const [number, file] of migrations()) {
    const marker = MARKERS[number];
    if (marker) {
      const [rows] = await server.query("SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?", [db.database, marker]);
      if (rows.length > 0) {
        console.log(`  skip  ${path.relative(ROOT, file)} (already applied)`);
        continue;
      }
    }
    runSql(file);
    console.log(`  apply ${path.relative(ROOT, file)}`);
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
