// Apartment types used by the frontend. IDs are strings (MySQL BIGINT can exceed JS safe integers).
import type { FinancialStatus, OccupancyStatus } from "@/lib/apartments/constants";

export type Apartment = {
  id: string;
  buildingId: string;
  apartmentNumber: string;
  floorNumber: number | null;
  occupancyStatus: OccupancyStatus;
  status: FinancialStatus;
  eligible: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ApartmentDetail = Apartment & { buildingName: string; canManage: boolean };

/** What the Add/Edit form sends. building_id is never sent: it comes from the URL. */
export type ApartmentPayload = {
  apartmentNumber: string;
  floorNumber: number | null;
  occupancyStatus: OccupancyStatus;
  status: FinancialStatus;
};
