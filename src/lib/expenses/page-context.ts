import "server-only";
import { notFound, redirect } from "next/navigation";
import type { RowDataPacket } from "mysql2/promise";
import pool from "@/lib/db";
import { getCurrentUser } from "@/lib/dal";
import { loadExpensePermissions } from "./permissions";

export async function getExpensePageContext(buildingId: string) {
  if (!/^[1-9]\d*$/.test(buildingId)) notFound();
  const user = await getCurrentUser();
  if (!user?.id) redirect("/login");
  const connection = await pool.getConnection();
  try {
    const permissions = await loadExpensePermissions(connection, String(user.id), buildingId);
    if (!permissions.canView) return null;
    const [rows] = await connection.execute<(RowDataPacket & { name: string; currency_code: string })[]>("SELECT name,currency_code FROM buildings WHERE id=? AND is_active=1 LIMIT 1", [buildingId]);
    if (!rows[0]) notFound();
    return { buildingId, buildingName: rows[0].name, currencyCode: rows[0].currency_code, permissions };
  } finally { connection.release(); }
}
