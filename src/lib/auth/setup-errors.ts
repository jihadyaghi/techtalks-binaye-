// Turns setup problems (database down, wrong DB settings, missing AUTH_SECRET) into a clear message.
// In development the message says what to fix; in production it stays generic.
import "server-only";

const DATABASE_CODES = new Set([
  "ECONNREFUSED",
  "ENOTFOUND",
  "ETIMEDOUT",
  "EHOSTUNREACH",
  "PROTOCOL_CONNECTION_LOST",
  "ER_ACCESS_DENIED_ERROR",
  "ER_BAD_DB_ERROR",
  "ER_NO_SUCH_TABLE",
  "ER_BAD_FIELD_ERROR",
]);

const isDev = process.env.NODE_ENV !== "production";

/** Walks an error and its causes (Auth.js wraps the original error as cause.err). */
function* causes(error: unknown): Generator<Record<string, unknown>> {
  let current: unknown = error;
  for (let depth = 0; depth < 6 && current && typeof current === "object"; depth++) {
    const record = current as Record<string, unknown>;
    yield record;
    const cause = record.cause as Record<string, unknown> | undefined;
    current = cause && typeof cause === "object" && "err" in cause ? cause.err : cause;
  }
}

export function setupProblemMessage(error: unknown): string | null {
  for (const item of causes(error)) {
    const code = typeof item.code === "string" ? item.code : undefined;
    const type = typeof item.type === "string" ? item.type : undefined;

    if (type === "MissingSecret") {
      return isDev
        ? "AUTH_SECRET is missing. Run `npm run setup` (or restart `npm run dev`), which adds it to .env.local."
        : "Sign-in is temporarily unavailable. Please try again later.";
    }
    if (type === "UntrustedHost") {
      return isDev
        ? "Auth.js doesn't trust this host. Add AUTH_TRUST_HOST=true to .env.local (or run `npm run setup`)."
        : "Sign-in is temporarily unavailable. Please try again later.";
    }
    if (code && DATABASE_CODES.has(code)) {
      if (!isDev) return "The service is temporarily unavailable. Please try again later.";
      if (code === "ER_ACCESS_DENIED_ERROR") return "MySQL refused the login. Check DB_USER and DB_PASSWORD in .env.local.";
      if (code === "ER_BAD_DB_ERROR") return "The database in DB_NAME doesn't exist. Create it, or fix DB_NAME in .env.local.";
      if (code === "ER_NO_SUCH_TABLE" || code === "ER_BAD_FIELD_ERROR") {
        return "The database tables are missing or out of date. Run the migrations in database/migrations (see README).";
      }
      return "Can't connect to MySQL. Make sure MySQL is running and DB_HOST / DB_PORT in .env.local are right.";
    }
  }
  return null;
}
