export type BuildingRequestStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED";

export interface CreateBuildingRequestInput {
  name: string;
  city: string;
  area: string;
  street: string;
  building_number?: string | null;
  number_of_floors?: number | null;
  description?: string | null;
}

export interface BuildingRequest {
  id: string;
  requested_by: string;

  name: string;
  city: string;
  area: string;
  street: string;
  building_number: string | null;
  number_of_floors: number | null;
  description: string | null;

  status: BuildingRequestStatus;

  reviewed_by: string | null;
  reviewed_at: Date | null;
  rejection_reason: string | null;

  approved_building_id: string | null;
  previous_request_id: string | null;

  created_at: Date;
  updated_at: Date;
}

export interface RejectBuildingRequestInput {
  rejection_reason: string;
}
export interface AdminBuildingRequest extends BuildingRequest {
  requester_name: string;
  requester_email: string;
}

export type BuildingRequestFilter = | BuildingRequestStatus | "ALL";

export interface DuplicateCandidate {
  id: string;
  name: string;
  city: string;
  area: string;
  street: string;
  building_number: string | null;
}
export interface AdminBuildingRequestDetails {
  request: AdminBuildingRequest;
  duplicates: {
    hasPotentialDuplicates: boolean;
    existingBuildings: DuplicateCandidate[];
    pendingRequests: DuplicateCandidate[];
    duplicateReviewToken: string;
  };
}
export interface BuildingRole {
  id: string;
  code: string;
  name: string;
}

export interface MyBuilding {
  id: string;
  name: string;
  city: string;
  area: string;
  street: string;
  building_number: string | null;
  address: string;
  number_of_floors: number | null;
  description: string | null;
  currency_code: string;
  is_active: boolean;
  membership: {
    id: string;
    status: "ACTIVE";
    joined_at: Date;
    roles: BuildingRole[];
  };
}