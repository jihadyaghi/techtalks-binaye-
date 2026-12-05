// Apartment Management backend (Sprint 2): database operations with building-level permissions.
import "server-only";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import pool from "@/lib/db";
import { requireBuildingRole, type BuildingRole } from "@/lib/buildings/access";
import { HttpError } from "@/lib/http";
import type { FinancialStatus, OccupancyStatus } from "./constants";
import type { ApartmentInput } from "./validation";

// Residents can't see the building's apartment list until apartment-level access (BIN-12) is wired in.
const VIEW_ROLES: readonly BuildingRole[] = ["BUILDING_ADMIN", "TREASURER"];
const MANAGE_ROLES: readonly BuildingRole[] = ["BUILDING_ADMIN"];

export type Apartment = {
  id: string;
  buildingId: string;
  apartmentNumber: string;
  floorNumber: number | null;
  occupancyStatus: OccupancyStatus;
  status: FinancialStatus;
  /** True when the apartment takes part in shares and dues (status ACTIVE). */
  eligible: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ApartmentDetail = Apartment & { buildingName: string; canManage: boolean };

type ApartmentRow = RowDataPacket & {
  id: string; building_id: string; apartment_number: string; floor_number: number | null;
  occupancy_status: OccupancyStatus; status: FinancialStatus; created_at: Date | string; updated_at: Date | string;
};

const COLUMNS = "id, building_id, apartment_number, floor_number, occupancy_status, status, created_at, updated_at";

function iso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function toApartment(row: ApartmentRow): Apartment {
  return {
    id: String(row.id),
    buildingId: String(row.building_id),
    apartmentNumber: row.apartment_number,
    floorNumber: row.floor_number === null ? null : Number(row.floor_number),
    occupancyStatus: row.occupancy_status,
    status: row.status,
    eligible: row.status === "ACTIVE",
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

function isDuplicate(error: unknown): boolean {
  return (error as { code?: string })?.code === "ER_DUP_ENTRY";
}

const DUPLICATE_MESSAGE = "An apartment with this number already exists in this building.";

async function findApartment(buildingId: string, apartmentId: string): Promise<Apartment> {
  const [rows] = await pool.execute<ApartmentRow[]>(
    `SELECT ${COLUMNS} FROM apartments WHERE id = ? AND building_id = ? LIMIT 1`,
    [apartmentId, buildingId],
  );
  if (!rows[0]) throw new HttpError(404, "Apartment not found.", "APARTMENT_NOT_FOUND");
  return toApartment(rows[0]);
}

/** Apartments of the building in a stable order: by floor (unknown last), then apartment number. */
export async function listApartments(userId: string, buildingId: string): Promise<Apartment[]> {
  await requireBuildingRole(userId, buildingId, VIEW_ROLES);
  const [rows] = await pool.execute<ApartmentRow[]>(
    `SELECT ${COLUMNS} FROM apartments
      WHERE building_id = ?
      ORDER BY floor_number IS NULL, floor_number, CHAR_LENGTH(apartment_number), apartment_number, id`,
    [buildingId],
  );
  return rows.map(toApartment);
}

export async function getApartment(userId: string, buildingId: string, apartmentId: string): Promise<ApartmentDetail> {
  const context = await requireBuildingRole(userId, buildingId, VIEW_ROLES);
  const apartment = await findApartment(buildingId, apartmentId);
  return { ...apartment, buildingName: context.building.name, canManage: MANAGE_ROLES.includes(context.role) };
}

/** building_id always comes from the URL (the selected building), never from the request body. */
export async function createApartment(userId: string, buildingId: string, input: ApartmentInput): Promise<Apartment> {
  await requireBuildingRole(userId, buildingId, MANAGE_ROLES);
  try {
    const [result] = await pool.execute<ResultSetHeader>(
      `INSERT INTO apartments (building_id, apartment_number, floor_number, occupancy_status, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [buildingId, input.apartmentNumber, input.floorNumber, input.occupancyStatus, input.status, userId],
    );
    return findApartment(buildingId, String(result.insertId));
  } catch (error) {
    if (isDuplicate(error)) {
      throw new HttpError(409, DUPLICATE_MESSAGE, "DUPLICATE_APARTMENT_NUMBER", undefined, { apartmentNumber: DUPLICATE_MESSAGE });
    }
    throw error;
  }
}

/** Updates only the editable fields: number, floor, occupancy and financial status. */
export async function updateApartment(
  userId: string,
  buildingId: string,
  apartmentId: string,
  changes: Partial<ApartmentInput>,
): Promise<Apartment> {
  await requireBuildingRole(userId, buildingId, MANAGE_ROLES);
  await findApartment(buildingId, apartmentId); // 404 if it isn't in this building

  const columns: Record<keyof ApartmentInput, string> = {
    apartmentNumber: "apartment_number",
    floorNumber: "floor_number",
    occupancyStatus: "occupancy_status",
    status: "status",
  };
  const keys = (Object.keys(changes) as (keyof ApartmentInput)[]).filter((key) => key in columns);
  if (keys.length === 0) throw new HttpError(400, "There is nothing to update.", "NO_CHANGES");

  try {
    await pool.execute(
      `UPDATE apartments SET ${keys.map((key) => `${columns[key]} = ?`).join(", ")} WHERE id = ? AND building_id = ?`,
      [...keys.map((key) => changes[key] ?? null), apartmentId, buildingId],
    );
  } catch (error) {
    if (isDuplicate(error)) {
      throw new HttpError(409, DUPLICATE_MESSAGE, "DUPLICATE_APARTMENT_NUMBER", undefined, { apartmentNumber: DUPLICATE_MESSAGE });
    }
    throw error;
  }
  return findApartment(buildingId, apartmentId);
}
