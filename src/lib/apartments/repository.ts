import "server-only";
import type {PoolConnection,ResultSetHeader,RowDataPacket} from "mysql2/promise";
import type {Apartment,CreateApartmentInput} from "./types";

interface ApartmentRow
  extends RowDataPacket, Apartment {}
export async function insertApartment(connection: PoolConnection, buildingId: string, input: CreateApartmentInput): Promise<string> {
  await connection.execute<ResultSetHeader>(
    `INSERT INTO apartments (
        building_id,
        apartment_number,
        floor_number
    ) VALUES (?, ?, ?)`,
    [
      buildingId,
      input.apartment_number,
      input.floor_number,
    ]
  );
  const [rows] = await connection.query<(RowDataPacket & { id: string })[]>(
    "SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id"
  );
  return rows[0].id;
}
export async function getBuildingApartments(connection: PoolConnection,buildingId: string): Promise<Apartment[]> {
  const [rows] = await connection.execute<ApartmentRow[]>(
      `SELECT
          id,
          building_id,
          apartment_number,
          floor_number,
          created_at,
          updated_at
       FROM apartments
       WHERE building_id = ?
       ORDER BY floor_number ASC,
                apartment_number ASC,
                id ASC`,
      [buildingId]
    );
  return rows;
}
export async function getApartmentById(connection: PoolConnection,buildingId: string,apartmentId: string): Promise<Apartment | null> {
  const [rows] = await connection.execute<ApartmentRow[]>(
      `SELECT
          id,
          building_id,
          apartment_number,
          floor_number,
          created_at,
          updated_at
       FROM apartments
       WHERE id = ?
         AND building_id = ?
       LIMIT 1`,
      [apartmentId, buildingId]
    );
  return rows[0] ?? null;
}
export async function getApartmentForUpdate(connection: PoolConnection,buildingId: string,apartmentId: string): Promise<Apartment | null> {
  const [rows] = await connection.execute<ApartmentRow[]>(
      `SELECT
          id,
          building_id,
          apartment_number,
          floor_number,
          created_at,
          updated_at
       FROM apartments
       WHERE id = ?
         AND building_id = ?
       LIMIT 1
       FOR UPDATE`,
      [apartmentId, buildingId]
    );
  return rows[0] ?? null;
}
export async function updateApartmentRecord(connection: PoolConnection,buildingId: string, apartmentId: string,input: CreateApartmentInput): Promise<void> {
  await connection.execute<ResultSetHeader>(
    `UPDATE apartments
     SET
        apartment_number = ?,
        floor_number = ?
     WHERE id = ?
       AND building_id = ?`,
    [
      input.apartment_number,
      input.floor_number,
      apartmentId,
      buildingId,
    ]
  );
}