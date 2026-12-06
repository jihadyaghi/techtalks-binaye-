import "server-only";
import type { PoolConnection } from "mysql2/promise";
export const DEFAULT_EXPENSE_CATEGORIES = [
  "Electricity",
  "Water",
  "Generator",
  "Elevator",
  "Cleaning",
  "Maintenance",
  "Security",
  "Common Area Expenses",
  "Other",
] as const;
export async function createDefaultExpenseCategories(connection: PoolConnection, buildingId: string): Promise<void> {
  for (const category of DEFAULT_EXPENSE_CATEGORIES) {
    await connection.execute(
      `INSERT INTO expense_categories (
          building_id,
          name,
          is_default,
          is_active
       ) VALUES (?, ?, 1, 1)`,
      [buildingId, category]
    );
  }
}