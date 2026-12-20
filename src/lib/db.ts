import "server-only";
import { attachDatabasePool } from "@vercel/functions/db-connections";
import mysql from "mysql2/promise";
import { readPoolLimits, readTls, toMysqlSsl } from "./database/connection-config.mjs";

const limits = readPoolLimits(process.env);
const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  ssl: toMysqlSsl(readTls(process.env, process.env.DB_HOST ?? "localhost")),
  waitForConnections: true,
  ...limits,
  supportBigNumbers: true,
  bigNumberStrings: true,
  // DATETIME values are stored and read as UTC, whatever the time zone of the server or of MySQL.
  timezone: "Z",
});

// CURRENT_TIMESTAMP (the default of every created_at column) follows the MySQL session time zone, while
// the code writes review timestamps with UTC_TIMESTAMP() and reads all of them as UTC. Commands on one
// connection run in order, so this always takes effect before the first query of a new connection.
pool.pool.on("connection", (connection) => {
  connection.query("SET time_zone = '+00:00'", (error) => {
    if (error) connection.destroy();
  });
});

// Vercel suspends an instance after its last request, which would leave idle connections open on the server.
// This keeps it alive until mysql2 has closed them: it checks once a second, hence the margin. It does
// nothing outside Vercel.
attachDatabasePool({
  on: (event: "release", listener: () => void) => void pool.pool.on(event, listener),
  config: { idleTimeout: limits.idleTimeout + 1_500 },
});

export default pool;
