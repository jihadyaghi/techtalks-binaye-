import type {
  Apartment,
  ApartmentDetail,
  ApartmentPayload,
} from "@/types/apartment";

import { apiRequest } from "./frontend-client";

type ApartmentResponse = {
  id: string;
  building_id: string;
  apartment_number: string;
  floor_number: number;
  status: "ACTIVE" | "INACTIVE" | "ARCHIVED";
  created_at: string;
  updated_at: string;
};

const base = (buildingId: string) =>
  `/api/buildings/${encodeURIComponent(buildingId)}/apartments`;

function mapApartment(row: ApartmentResponse): Apartment {
  return {
    id: String(row.id),
    buildingId: String(row.building_id),
    apartmentNumber: row.apartment_number,
    floorNumber: row.floor_number,
    status: row.status,
    eligible: row.status === "ACTIVE",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listApartments(
  buildingId: string,
  signal?: AbortSignal
): Promise<Apartment[]> {
  const rows = await apiRequest<ApartmentResponse[]>(
    base(buildingId),
    { signal }
  );

  return rows.map(mapApartment);
}

export async function getApartment(
  buildingId: string,
  apartmentId: string,
  signal?: AbortSignal
): Promise<ApartmentDetail> {
  const row = await apiRequest<ApartmentResponse>(
    `${base(buildingId)}/${encodeURIComponent(apartmentId)}`,
    { signal }
  );

  return {
    ...mapApartment(row),
    canManage: true,
  };
}

export async function createApartment(
  buildingId: string,
  payload: ApartmentPayload
): Promise<Apartment> {
  const row = await apiRequest<ApartmentResponse>(
    base(buildingId),
    {
      method: "POST",
      body: JSON.stringify({
        apartment_number: payload.apartmentNumber,
        floor_number: payload.floorNumber,
      }),
    }
  );

  return mapApartment(row);
}

export async function updateApartment(
  buildingId: string,
  apartmentId: string,
  payload: Partial<ApartmentPayload>
): Promise<Apartment> {
  const row = await apiRequest<ApartmentResponse>(
    `${base(buildingId)}/${encodeURIComponent(apartmentId)}`,
    {
      method: "PATCH",
      body: JSON.stringify({
        apartment_number: payload.apartmentNumber,
        floor_number: payload.floorNumber,
      }),
    }
  );

  return mapApartment(row);
}