// Apartment Share Management (Sprint 2): database operations.
// Uses the team's shared MySQL pool (src/lib/db.ts) and building roles (./permissions).
import "server-only";
import type { PoolConnection, RowDataPacket, ResultSetHeader } from "mysql2/promise";
import pool from "@/lib/db";
import { formatPercentage, parsePercentage } from "./decimal";
import { ShareError } from "./errors";
import { getBuildingRole, type BuildingRole } from "./permissions";
import { validateShareItems } from "./validation";
import type { ApartmentForShares, ShareVersion } from "./types";
import { createAuditLog } from "@/lib/audit";

const SHARE_DECIMAL_PLACES = 4;
const ADMIN_AND_TREASURER = ["BUILDING_ADMIN", "TREASURER"] as const;

type VersionRow = RowDataPacket & {
  id: string; building_id: string; version_number: number; status: "DRAFT" | "APPROVED";
  effective_from: string | Date; created_by: string; approved_by: string | null;
  approved_at: string | Date | null; created_at: string | Date; updated_at: string | Date;
};
type ItemRow = RowDataPacket & { id: string; share_version_id: string; apartment_id: string; share_percentage: string; apartment_number: string };
type ApartmentRow = RowDataPacket & { id: string; building_id: string; apartment_number: string; status: string };

const VERSION_COLUMNS =
  "id, building_id, version_number, status, DATE_FORMAT(effective_from, '%Y-%m-%d') AS effective_from, created_by, approved_by, approved_at, created_at, updated_at";

function formatDate(value: string | Date | null): string | null {
  if (value === null) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

function toIso(value: string | Date): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function mapVersion(row: VersionRow): ShareVersion {
  return {
    id: String(row.id), buildingId: String(row.building_id), versionNumber: Number(row.version_number), status: row.status,
    effectiveFrom: formatDate(row.effective_from)!, createdBy: String(row.created_by),
    approvedBy: row.approved_by === null ? null : String(row.approved_by),
    approvedAt: row.approved_at === null ? null : toIso(row.approved_at),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

function currentMonth(): string {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** "YYYY-MM" -> "YYYY-MM-01". Rejects past months unless allowPast (used for lookups). */
function monthStart(month: unknown, allowPast = false): string {
  if (typeof month !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    throw new ShareError(400, "Choose a valid billing month (YYYY-MM).", "INVALID_MONTH");
  }
  if (!allowPast && month < currentMonth()) {
    throw new ShareError(400, "New versions can take effect this month or later; past months cannot be changed.", "RETROACTIVE_MONTH");
  }
  return `${month}-01`;
}

function requireId(value: string, label: string): void {
  if (
    !/^[1-9][0-9]{0,19}$/.test(value) ||
    BigInt(value) > BigInt("18446744073709551615")
  ) {
    throw new ShareError(
      400,
      `${label} is invalid.`,
      "INVALID_ID"
    );
  }
}

/**
 * Building-level authorization (BR-09, BR-16), checked on every request.
 * adminOnly: Building Administrators only. Otherwise: Building Administrators and Treasurers.
 * Residents, non-members and inactive buildings get 403.
 */
async function checkRole(connection: PoolConnection, userId: string, buildingId: string, adminOnly = false): Promise<BuildingRole> {
  const role = await getBuildingRole(connection, userId, buildingId);
  const allowed = adminOnly
    ? role === "BUILDING_ADMIN"
    : role !== null && (ADMIN_AND_TREASURER as readonly string[]).includes(role);
  if (!allowed) {
    throw new ShareError(403, "You do not have permission to perform this action for this building.", "FORBIDDEN");
  }
  return role!;
}

/** Serializes share changes per building (section 13). */
async function lockBuilding(
  connection: PoolConnection,
  buildingId: string
): Promise<void> {
  const [rows] = await connection.execute<
    (RowDataPacket & { id: string })[]
  >(
    `SELECT b.id
     FROM buildings b
     JOIN building_requests br
       ON br.approved_building_id = b.id
     WHERE b.id = ?
       AND b.is_active = 1
       AND br.status = 'APPROVED'
     FOR UPDATE`,
    [buildingId]
  );

  if (!rows[0]) {
    throw new ShareError(
      404,
      "Active approved building not found.",
      "BUILDING_NOT_FOUND"
    );
  }
}
async function lockDraft(connection: PoolConnection, buildingId: string, versionId: string): Promise<VersionRow> {
  const [rows] = await connection.execute<VersionRow[]>(
    `SELECT ${VERSION_COLUMNS} FROM share_versions WHERE id = ? AND building_id = ? FOR UPDATE`,
    [versionId, buildingId],
  );
  const row = rows[0];
  if (!row) throw new ShareError(404, "Share version not found.", "VERSION_NOT_FOUND");
  if (row.status !== "DRAFT") throw new ShareError(409, "Approved versions are read-only. Create a new version to make a change.", "VERSION_IMMUTABLE");
  return row;
}

/** Apartments of this building, plus any referenced apartments from elsewhere (so validation can reject them). */
async function apartmentRowsForItems(
  connection: PoolConnection,
  buildingId: string,
  _apartmentIds: readonly string[]
): Promise<ApartmentRow[]> {
  const [rows] = await connection.execute<
    ApartmentRow[]
  >(
    `SELECT
        id,
        building_id,
        apartment_number,
        status
     FROM apartments
     WHERE building_id = ?
     ORDER BY id
     FOR UPDATE`,
    [buildingId]
  );

  return rows;
}

function validateItems(buildingId: string, apartmentRows: readonly ApartmentRow[], items: readonly { apartmentId: string; percentage: string }[], approval: boolean) {
  const apartments: ApartmentForShares[] = apartmentRows.map(row => ({
    id: String(row.id), buildingId: String(row.building_id), apartmentNumber: row.apartment_number, eligible: row.status === "ACTIVE",
  }));
  const result = validateShareItems(buildingId, apartments, items, {
    decimalPlaces: SHARE_DECIMAL_PLACES,
    allowZeroShares: false,
    requireAllEligibleApartments: approval,
    requireTotalToEqual100: approval,
  });
  if (!result.valid) throw new ShareError(400, result.issues.map(issue => issue.message).join(" "), "INVALID_SHARES", result);
  return result;
}

async function inTransaction<T>(work: (connection: PoolConnection) => Promise<T>): Promise<T> {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function withConnection<T>(work: (connection: PoolConnection) => Promise<T>): Promise<T> {
  const connection = await pool.getConnection();
  try {
    return await work(connection);
  } finally {
    connection.release();
  }
}

/** A version with its items and exact total (section 8.3). */
async function readVersionDetail(connection: PoolConnection, version: VersionRow) {
  const [items] = await connection.execute<ItemRow[]>(
    `SELECT i.id, i.share_version_id, i.apartment_id, CAST(i.share_percentage AS CHAR) AS share_percentage, a.apartment_number
       FROM share_version_items i JOIN apartments a ON a.id = i.apartment_id
      WHERE i.share_version_id = ? ORDER BY a.apartment_number`, [version.id],
  );
  const exactTotal = items.reduce<bigint>(
    (sum, item) => sum +
    (parsePercentage(
      item.share_percentage,
      SHARE_DECIMAL_PLACES
    ) ?? BigInt(0)),
  BigInt(0)
);
  return {
    ...mapVersion(version),
    items: items.map(item => ({
      id: String(item.id), shareVersionId: String(item.share_version_id), apartmentId: String(item.apartment_id),
      apartmentNumber: item.apartment_number, percentage: item.share_percentage,
    })),
    totalPercentage: formatPercentage(exactTotal, SHARE_DECIMAL_PLACES),
  };
}

export async function listVersions(buildingId: string, userId: string) {
  requireId(buildingId, "Building ID");
  return withConnection(async connection => {
    const role = await checkRole(connection, userId, buildingId);
    const [rows] = await connection.execute<(VersionRow & { item_count: number; total_percentage: string })[]>(
      `SELECT v.id, v.building_id, v.version_number, v.status, DATE_FORMAT(v.effective_from, '%Y-%m-%d') AS effective_from,
              v.created_by, v.approved_by, v.approved_at, v.created_at, v.updated_at, COUNT(i.id) AS item_count,
              CAST(COALESCE(SUM(i.share_percentage), 0) AS CHAR) AS total_percentage
         FROM share_versions v LEFT JOIN share_version_items i ON i.share_version_id = v.id
        WHERE v.building_id = ? ${role === "TREASURER" ? "AND v.status = 'APPROVED'" : ""}
        GROUP BY v.id ORDER BY v.version_number DESC`, [buildingId],
    );
    return rows.map(row => ({ ...mapVersion(row), itemCount: Number(row.item_count), totalPercentage: row.total_percentage }));
  });
}

export async function getVersion(buildingId: string, versionId: string, userId: string) {
  requireId(buildingId, "Building ID");
  requireId(versionId, "Version ID");
  return withConnection(async connection => {
    const role = await checkRole(connection, userId, buildingId);
    const [versions] = await connection.execute<VersionRow[]>(
      `SELECT ${VERSION_COLUMNS} FROM share_versions
        WHERE id = ? AND building_id = ? ${role === "TREASURER" ? "AND status = 'APPROVED'" : ""} LIMIT 1`,
      [versionId, buildingId],
    );
    if (!versions[0]) throw new ShareError(404, "Share version not found.", "VERSION_NOT_FOUND");
    return readVersionDetail(connection, versions[0]);
  });
}

export async function listApartments(buildingId: string, userId: string) {
  requireId(buildingId, "Building ID");
  return withConnection(async connection => {
    await checkRole(connection, userId, buildingId, true);
    const [rows] = await connection.execute<ApartmentRow[]>(
      "SELECT id, building_id, apartment_number, status FROM apartments WHERE building_id = ? ORDER BY apartment_number", [buildingId],
    );
    return rows.map(row => ({
      id: String(row.id), buildingId: String(row.building_id), apartmentNumber: row.apartment_number,
      status: row.status, eligible: row.status === "ACTIVE",
    }));
  });
}

export async function createDraft(buildingId: string, userId: string, effectiveMonth: unknown) {
  requireId(buildingId, "Building ID");
  const effectiveFrom = monthStart(effectiveMonth);
  return inTransaction(async connection => {
    // Permission first, so non-members can't learn whether a building exists.
    await checkRole(connection, userId, buildingId, true);
    await lockBuilding(connection, buildingId);
    const [numbers] = await connection.execute<(RowDataPacket & { next_number: number })[]>(
      "SELECT COALESCE(MAX(version_number), 0) + 1 AS next_number FROM share_versions WHERE building_id = ?", [buildingId],
    );
    const versionNumber = Number(numbers[0].next_number);
    await connection.execute<ResultSetHeader>(
  `INSERT INTO share_versions (
      building_id,
      version_number,
      status,
      effective_from,
      created_by
   ) VALUES (?, ?, 'DRAFT', ?, ?)`,
  [buildingId, versionNumber, effectiveFrom, userId]
);

const [rows] = await connection.query<
  (RowDataPacket & { id: string })[]
>(
  "SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id"
);

return {
  id: rows[0].id,
  buildingId,
  versionNumber,
  status: "DRAFT" as const,
  effectiveFrom,
};
  });
}

export async function updateDraftMonth(buildingId: string, versionId: string, userId: string, effectiveMonth: unknown) {
  requireId(buildingId, "Building ID");
  requireId(versionId, "Version ID");
  const effectiveFrom = monthStart(effectiveMonth);
  return inTransaction(async connection => {
    await checkRole(connection, userId, buildingId, true);
    await lockBuilding(connection, buildingId);
    await lockDraft(connection, buildingId, versionId);
    await connection.execute(
      "UPDATE share_versions SET effective_from = ? WHERE id = ? AND building_id = ? AND status = 'DRAFT'",
      [effectiveFrom, versionId, buildingId],
    );
    const [rows] = await connection.execute<VersionRow[]>(`SELECT ${VERSION_COLUMNS} FROM share_versions WHERE id = ?`, [versionId]);
    return readVersionDetail(connection, rows[0]);
  });
}

/** Replaces a draft's items (section 8.2). Partial totals are allowed for drafts; approval requires 100%. */
export async function saveDraftItems(buildingId: string, versionId: string, userId: string, rawItems: unknown) {
  requireId(buildingId, "Building ID");
  requireId(versionId, "Version ID");
  if (!Array.isArray(rawItems) || rawItems.length > 500) throw new ShareError(400, "Items must be a list of up to 500 apartment shares.", "INVALID_ITEMS");
  const items = rawItems.map((raw, index) => {
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) throw new ShareError(400, `Item ${index + 1} is invalid.`, "INVALID_ITEMS");
    const item = raw as Record<string, unknown>;
    if (typeof item.apartmentId !== "string" || typeof item.percentage !== "string") {
      throw new ShareError(400, `Item ${index + 1} needs an apartment ID and percentage string.`, "INVALID_ITEMS");
    }

requireId(item.apartmentId, "Apartment ID");
    return { apartmentId: item.apartmentId, percentage: item.percentage.trim() };
  });

  return inTransaction(async connection => {
    await checkRole(connection, userId, buildingId, true);
    await lockBuilding(connection, buildingId);
    await lockDraft(connection, buildingId, versionId);
    const apartmentRows = await apartmentRowsForItems(connection, buildingId, items.map(item => item.apartmentId));
    validateItems(buildingId, apartmentRows, items, false);
    await connection.execute("DELETE FROM share_version_items WHERE share_version_id = ?", [versionId]);
    if (items.length) {
      const valueSql = items.map(() => "(?, ?, ?, ?)").join(",");
      const values = items.flatMap(item => [versionId, buildingId, item.apartmentId, item.percentage]);
      await connection.execute(`INSERT INTO share_version_items (share_version_id, building_id, apartment_id, share_percentage) VALUES ${valueSql}`, values);
    }
    await connection.execute("UPDATE share_versions SET updated_at = CURRENT_TIMESTAMP(3) WHERE id = ? AND status = 'DRAFT'", [versionId]);
    const [rows] = await connection.execute<VersionRow[]>(`SELECT ${VERSION_COLUMNS} FROM share_versions WHERE id = ?`, [versionId]);
    return readVersionDetail(connection, rows[0]); // "Return the updated draft."
  });
}

/** Approval workflow (sections 8.4 and 13): one transaction, building + draft locked, everything rechecked. */
export async function approveVersion(
  buildingId: string,
  versionId: string,
  userId: string
) {
  requireId(buildingId, "Building ID");
  requireId(versionId, "Version ID");

  return inTransaction(async (connection) => {
    await checkRole(connection, userId, buildingId, true);
    await lockBuilding(connection, buildingId);

    const version = await lockDraft(
      connection,
      buildingId,
      versionId
    );

    const effectiveFrom = formatDate(version.effective_from)!;
    const month = effectiveFrom.slice(0, 7);

    if (month < currentMonth()) {
      throw new ShareError(
        400,
        `This draft starts in ${month}, which has already passed. Change the effective month to ${currentMonth()} or later, save, then approve.`,
        "RETROACTIVE_MONTH"
      );
    }

    const [items] = await connection.execute<
      (RowDataPacket & {
        apartment_id: string;
        share_percentage: string;
      })[]
    >(
      `SELECT apartment_id,
              CAST(share_percentage AS CHAR) AS share_percentage
       FROM share_version_items
       WHERE share_version_id = ?
       ORDER BY apartment_id
       FOR UPDATE`,
      [versionId]
    );

    const itemInput = items.map((item) => ({
      apartmentId: String(item.apartment_id),
      percentage: item.share_percentage,
    }));

    const apartmentRows = await apartmentRowsForItems(
      connection,
      buildingId,
      itemInput.map((item) => item.apartmentId)
    );

    const validation = validateItems(
      buildingId,
      apartmentRows,
      itemInput,
      true
    );

    const [conflicts] = await connection.execute<
      (RowDataPacket & { id: string })[]
    >(
      `SELECT id
       FROM share_versions
       WHERE building_id = ?
         AND status = 'APPROVED'
         AND effective_from = ?
       LIMIT 1
       FOR UPDATE`,
      [buildingId, effectiveFrom]
    );

    if (conflicts[0]) {
      throw new ShareError(
        409,
        "An approved version already exists for that billing month.",
        "EFFECTIVE_MONTH_CONFLICT"
      );
    }

    await connection.execute(
      `UPDATE share_versions
       SET status = 'APPROVED',
           approved_by = ?,
           approved_at = CURRENT_TIMESTAMP(3)
       WHERE id = ?
         AND building_id = ?
         AND status = 'DRAFT'`,
      [userId, versionId, buildingId]
    );

    // Use the project's unified audit logging system.
    await createAuditLog(connection, {
      actorUserId: userId,
      buildingId,
      action: "SHARE_VERSION_APPROVED",
      entityType: "SHARE_VERSION",
      entityId: versionId,
      metadata: {
        versionNumber: Number(version.version_number),
        effectiveFrom,
        totalPercentage: validation.total,
        itemCount: itemInput.length,
      },
    });

    return {
      versionId,
      status: "APPROVED" as const,
      effectiveFrom,
      totalPercentage: validation.total,
    };
  });
}

/** The latest APPROVED version effective on or before the month (section 8.5). Drafts are never used. Null when none applies. */
export async function getApplicableShares(buildingId: string, month: unknown, userId: string) {
  requireId(buildingId, "Building ID");
  const effectiveOn = monthStart(month, true);
  return withConnection(async connection => {
    await checkRole(connection, userId, buildingId);
    const [versions] = await connection.execute<VersionRow[]>(
      `SELECT ${VERSION_COLUMNS} FROM share_versions
        WHERE building_id = ? AND status = 'APPROVED' AND effective_from <= ?
        ORDER BY effective_from DESC LIMIT 1`,
      [buildingId, effectiveOn],
    );
    if (!versions[0]) return null;
    return readVersionDetail(connection, versions[0]);
  });
}
