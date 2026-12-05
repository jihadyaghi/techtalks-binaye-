// Typed calls to the Apartment Management API (Sprint 2).
import type { Apartment, ApartmentDetail, ApartmentPayload } from "@/types/apartment";
import { apiRequest } from "./client";

const base = (buildingId: string) => `/api/buildings/${encodeURIComponent(buildingId)}/apartments`;

export function listApartments(buildingId: string, signal?: AbortSignal) {
  return apiRequest<Apartment[]>(base(buildingId), { signal });
}

export function getApartment(buildingId: string, apartmentId: string, signal?: AbortSignal) {
  return apiRequest<ApartmentDetail>(`${base(buildingId)}/${encodeURIComponent(apartmentId)}`, { signal });
}

export function createApartment(buildingId: string, payload: ApartmentPayload) {
  return apiRequest<Apartment>(base(buildingId), { method: "POST", body: JSON.stringify(payload) });
}

export function updateApartment(buildingId: string, apartmentId: string, payload: Partial<ApartmentPayload>) {
  return apiRequest<Apartment>(`${base(buildingId)}/${encodeURIComponent(apartmentId)}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}
