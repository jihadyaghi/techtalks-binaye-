export interface Apartment {
  id: string;
  building_id: string;
  apartment_number: string;
  floor_number: number;
  status: "ACTIVE" | "INACTIVE" | "ARCHIVED";
  created_at: Date;
  updated_at: Date;
}

export interface CreateApartmentInput {
  apartment_number: string;
  floor_number: number;
}

export interface UpdateApartmentInput {
  apartment_number?: string;
  floor_number?: number;
}