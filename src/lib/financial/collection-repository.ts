import "server-only";
import type {PoolConnection,RowDataPacket} from "mysql2/promise";
import { financialIntegrityError } from "./errors";
import type {
  CollectionRate,
  FinancialPeriod,
} from "./types";

type CollectionRow = RowDataPacket & {
  due_id: string;
  due_cents: string;
  allocated_cents: string;
};
export async function getCollectionRate(connection: PoolConnection,buildingId: string,period: FinancialPeriod): Promise<CollectionRate> {
  const [rows] = await connection.execute<CollectionRow[]>(
    `
      SELECT
        CAST(d.id AS CHAR) AS due_id,
        CAST(d.amount_cents AS CHAR)
          AS due_cents,
        CAST(
          COALESCE(
            SUM(
              CASE
                WHEN p.status = 'APPROVED'
                  AND p.entry_type = 'PAYMENT'
                THEN CAST(
                  pa.amount_cents AS DECIMAL(65, 0)
                )
                WHEN p.status = 'APPROVED'
                  AND p.entry_type = 'REVERSAL'
                THEN -CAST(
                  pa.amount_cents AS DECIMAL(65, 0)
                )
                ELSE 0
              END
            ),
            0
          ) AS CHAR
        ) AS allocated_cents
      FROM apartment_dues d
      INNER JOIN dues_batches b
        ON b.id = d.batch_id
        AND b.building_id = d.building_id
      LEFT JOIN payment_allocations pa
        ON pa.apartment_due_id = d.id
        AND pa.building_id = d.building_id
        AND pa.apartment_id = d.apartment_id
      LEFT JOIN payments p
        ON p.id = pa.payment_id
        AND p.building_id = pa.building_id
        AND p.apartment_id = pa.apartment_id
      WHERE d.building_id = ?
        AND b.billing_month = ?
        AND b.status = 'ISSUED'
        AND d.amount_cents > 0
      GROUP BY
        d.id,
        d.amount_cents
    `,
    [
      buildingId,
      period.billingMonth,
    ]
  );
  const zero = BigInt(0);
  let eligibleDues = zero;
  let effectiveAllocated = zero;
  for (const row of rows) {
    const due = BigInt(row.due_cents);
    const allocated = BigInt(row.allocated_cents);
    if (due <= zero || allocated < zero || allocated > due) {
      throw financialIntegrityError();
    }
    eligibleDues += due;
    effectiveAllocated += allocated;
  }
  if (eligibleDues === zero) {
    return {
      eligibleDuesCents: "0",
      effectiveAllocatedCents: "0",
      percentage: null,
    };
  }
  const basisPoints = (effectiveAllocated * BigInt(10000) + eligibleDues / BigInt(2)) / eligibleDues;
  return {
    eligibleDuesCents: eligibleDues.toString(),
    effectiveAllocatedCents: effectiveAllocated.toString(),
    percentage: Number(basisPoints) / 100,
  };
}