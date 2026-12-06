import type {
  FinancialStatus,
} from "@/lib/apartments/constants";

export type Apartment = {
  id: string;
  buildingId: string;
  apartmentNumber: string;
  floorNumber: number;
  status: FinancialStatus;
  eligible: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ApartmentDetail = Apartment & {
  canManage: boolean;
};

export type ApartmentPayload = {
  apartmentNumber: string;
  floorNumber: number;
};