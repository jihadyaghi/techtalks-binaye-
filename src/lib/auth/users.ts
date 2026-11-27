import "server-only";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import pool from "@/lib/db";

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  isPlatformAdmin: boolean;
};

type UserRow = RowDataPacket & {
  id: string;
  name: string;
  email: string;
  password_hash: string | null;
  is_platform_admin: number;
  is_active: number;
};

function toAuthUser(row: UserRow): AuthUser {
  return {
    id: String(row.id),
    name: row.name,
    email: row.email,
    isPlatformAdmin: row.is_platform_admin === 1,
  };
}

/** Returns the user with their password hash, for credential checks only. */
export async function findUserForLogin(email: string) {
  const [rows] = await pool.execute<UserRow[]>(
    `SELECT id, name, email, password_hash, is_platform_admin, is_active
       FROM users
      WHERE email = ?
      LIMIT 1`,
    [email],
  );
  const row = rows[0];
  if (!row) return null;
  return { user: toAuthUser(row), passwordHash: row.password_hash, isActive: row.is_active === 1 };
}

/** Creates a user. Throws `EmailTakenError` if the email is already registered. */
export async function createUser(input: { name: string; email: string; passwordHash: string }) {
  try {
    const [result] = await pool.execute<ResultSetHeader>(
      "INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)",
      [input.name, input.email, input.passwordHash],
    );
    return String(result.insertId);
  } catch (error) {
    if ((error as { code?: string }).code === "ER_DUP_ENTRY") throw new EmailTakenError();
    throw error;
  }
}

export class EmailTakenError extends Error {
  constructor() {
    super("An account with this email already exists.");
  }
}
