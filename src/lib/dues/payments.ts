// Integration contract for Payment Management (BIN-18) and Apartment Statements (BIN-19).
//
// Only ISSUED dues are payable. Drafts and rejected runs are never returned.
// Payments should reference apartment_dues(id, building_id) with a composite foreign key, and record
// a payment inside a transaction that first calls lockIssuedApartmentDue() (it takes a row lock), so
// the due can't be paid against a run that isn't issued.
import "server-only";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import pool from "@/lib/db";
import { requirePathId } from "@/lib/http";
import { DuesError } from "./errors";
import { requireDuesPermission } from "./permissions";
import type { DuesBatchType } from "./types";

export type IssuedApartmentDue = {
  apartmentDueId: string;
  batchId: string;
  apartmentId: string;
  apartmentNumber: string;
  billingMonth: string;
  batchType: DuesBatchType;
  sequenceNumber: number;
  dueDate: string;
  sharePercentage: string;
  /** Signed integer cents; negative means a credit from an adjustment. */
  amountCents: string;
  issuedAt: string;
};

const ISSUED_DUE_SELECT = `
  SELECT d.id AS apartment_due_id, d.batch_id, d.apartment_id, d.apartment_number,
         DATE_FORMAT(b.billing_month, '%Y-%m-%d') AS billing_month, b.batch_type, b.sequence_number,
         DATE_FORMAT(b.due_date, '%Y-%m-%d') AS due_date, CAST(d.share_percentage AS CHAR) AS share_percentage,
         CAST(d.amount_cents AS CHAR) AS amount_cents, DATE_FORMAT(b.issued_at, '%Y-%m-%dT%H:%i:%sZ') AS issued_at
    FROM apartment_dues d
    JOIN dues_batches b ON b.id = d.batch_id AND b.building_id = d.building_id`;

type IssuedDueRow = RowDataPacket & {
  apartment_due_id: string;
  batch_id: string;
  apartment_id: string;
  apartment_number: string;
  billing_month: string;
  batch_type: DuesBatchType;
  sequence_number: number;
  due_date: string;
  share_percentage: string;
  amount_cents: string;
  issued_at: string;
};

function mapIssuedDue(row: IssuedDueRow): IssuedApartmentDue {
  return {
    apartmentDueId: String(row.apartment_due_id),
    batchId: String(row.batch_id),
    apartmentId: String(row.apartment_id),
    apartmentNumber: row.apartment_number,
    billingMonth: row.billing_month,
    batchType: row.batch_type,
    sequenceNumber: Number(row.sequence_number),
    dueDate: row.due_date,
    sharePercentage: String(row.share_percentage),
    amountCents: String(row.amount_cents),
    issuedAt: row.issued_at,
  };
}

/** All ISSUED dues of one apartment, oldest first. Use inside your own connection or transaction. */
export async function listIssuedDuesForApartment(connection: PoolConnection, buildingId: string, apartmentId: string): Promise<IssuedApartmentDue[]> {
  const [rows] = await connection.execute<IssuedDueRow[]>(
    `${ISSUED_DUE_SELECT}
      WHERE d.building_id = ? AND d.apartment_id = ? AND b.status = 'ISSUED'
      ORDER BY b.billing_month, b.sequence_number`,
    [buildingId, apartmentId],
  );
  return rows.map(mapIssuedDue);
}

/**
 * Locks one ISSUED apartment due (FOR UPDATE) for recording a payment against it.
 * Returns null when it doesn't exist in this building or its run isn't issued.
 */
export async function lockIssuedApartmentDue(connection: PoolConnection, buildingId: string, apartmentDueId: string): Promise<IssuedApartmentDue | null> {
  const [rows] = await connection.execute<IssuedDueRow[]>(
    `${ISSUED_DUE_SELECT}
      WHERE d.id = ? AND d.building_id = ? AND b.status = 'ISSUED'
      FOR UPDATE`,
    [apartmentDueId, buildingId],
  );
  return rows[0] ? mapIssuedDue(rows[0]) : null;
}

/** For GET /api/buildings/:buildingId/apartments/:apartmentId/dues (Admin or Treasurer). */
export async function getIssuedDuesForApartment(buildingId: string, apartmentId: string, userId: string): Promise<IssuedApartmentDue[]> {
  requirePathId(buildingId, "Building");
  requirePathId(apartmentId, "Apartment");
  const connection = await pool.getConnection();
  try {
    await requireDuesPermission(connection, userId, buildingId, "canView");
    const [apartments] = await connection.execute<RowDataPacket[]>("SELECT 1 FROM apartments WHERE id = ? AND building_id = ?", [apartmentId, buildingId]);
    if (apartments.length === 0) throw new DuesError(404, "Apartment not found.", "APARTMENT_NOT_FOUND");
    return await listIssuedDuesForApartment(connection, buildingId, apartmentId);
  } finally {
    connection.release();
  }
}
