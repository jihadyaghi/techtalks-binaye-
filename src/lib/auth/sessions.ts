import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { RowDataPacket } from "mysql2";
import pool from "@/lib/db";
import type { AuthUser } from "./users";

/**
 * Server-side sessions stored in the `auth_sessions` table.
 *
 * The browser only ever holds the random token (inside the encrypted Auth.js
 * cookie). The database stores a SHA-256 hash of it, so a leaked database dump
 * can't be used to hijack sessions.
 */

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: string, maxAgeSeconds: number) {
  const token = randomBytes(32).toString("base64url");
  await pool.execute(
    `INSERT INTO auth_sessions (user_id, session_token, expires_at)
     VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(3), INTERVAL ? SECOND))`,
    [userId, hashToken(token), maxAgeSeconds],
  );
  return token;
}

type SessionUserRow = RowDataPacket & {
  id: string;
  name: string;
  email: string;
  is_platform_admin: number;
};

/**
 * Returns the session's user if the session exists, hasn't expired and the
 * user is still active. Returns null otherwise.
 */
export async function validateSession(token: string): Promise<AuthUser | null> {
  const [rows] = await pool.execute<SessionUserRow[]>(
    `SELECT u.id, u.name, u.email, u.is_platform_admin
       FROM auth_sessions s
       JOIN users u ON u.id = s.user_id
      WHERE s.session_token = ?
        AND s.expires_at > UTC_TIMESTAMP(3)
        AND u.is_active = 1
      LIMIT 1`,
    [hashToken(token)],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    id: String(row.id),
    name: row.name,
    email: row.email,
    isPlatformAdmin: row.is_platform_admin === 1,
  };
}

export async function deleteSession(token: string) {
  await pool.execute("DELETE FROM auth_sessions WHERE session_token = ?", [hashToken(token)]);
}

/** Signs a user out everywhere (e.g. after a password change). */
export async function deleteAllSessionsForUser(userId: string) {
  await pool.execute("DELETE FROM auth_sessions WHERE user_id = ?", [userId]);
}

/** Housekeeping: removes expired rows. Called opportunistically on login. */
export async function deleteExpiredSessions() {
  await pool.execute("DELETE FROM auth_sessions WHERE expires_at <= UTC_TIMESTAMP(3)");
}
