import "server-only";
import pool from "@/lib/db";
import { getCurrentUser } from "@/lib/dal";
import type { RowDataPacket } from "mysql2/promise";

interface UserAccessRow extends RowDataPacket {
  is_active: number;
  is_platform_admin: number;
}
export async function authorizeBuildingUser(requirePlatformAdmin = false) {
  const user = await getCurrentUser();
  if (!user) {
    return {
      authorized: false as const,
      status: 401,
      code: "UNAUTHENTICATED",
      message: "Authentication is required",
    };
  }
  const [rows] = await pool.execute<UserAccessRow[]>(
    `SELECT is_active, is_platform_admin
     FROM users
     WHERE id = ?
     LIMIT 1`,
    [user.id]
  );
  const account = rows[0];
  if (!account || account.is_active !== 1) {
    return {
      authorized: false as const,
      status: 403,
      code: "ACCOUNT_INACTIVE",
      message: "Your account is inactive",
    };
  }
  if (requirePlatformAdmin && account.is_platform_admin !== 1) {
    return {
      authorized: false as const,
      status: 403,
      code: "FORBIDDEN",
      message: "Platform administrator access is required",
    };
  }
  return {
    authorized: true as const,
    userId: user.id,
    isPlatformAdmin: account.is_platform_admin === 1,
  };
}