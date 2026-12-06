export type BuildingRequestStatus = | "PENDING" | "APPROVED" | "REJECTED";
export type BuildingRequestFilter = | BuildingRequestStatus | "ALL";
export interface BuildingRequestInput {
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
  reviewed_at: string | null;
  rejection_reason: string | null;
  approved_building_id: string | null;
  previous_request_id: string | null;
  created_at: string;
  updated_at: string;
}
export interface AdminBuildingRequest extends BuildingRequest {
  requester_name: string;
  requester_email: string;
}
export interface DuplicateCandidate {
  id: string;
  name: string;
  city: string;
  area: string;
  street: string;
  building_number: string | null;
}
export interface DuplicateDetectionResult {
  hasPotentialDuplicates: boolean;
  existingBuildings: DuplicateCandidate[];
  pendingRequests: DuplicateCandidate[];
  duplicateReviewToken: string;
}
export interface AdminBuildingRequestDetails {
  request: AdminBuildingRequest;
  duplicates: DuplicateDetectionResult;
}
export interface BuildingRole {
  id: string;
  code: string;
  name: string;
}
export interface BuildingMembership {
  id: string;
  status: "ACTIVE";
  joined_at: string;
  roles: BuildingRole[];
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
  membership: BuildingMembership;
}
export interface ApproveBuildingRequestInput {
  confirm_duplicates?: boolean;
  duplicate_review_reason?: string;
  duplicate_review_token: string;
}
export interface RejectBuildingRequestInput {
  rejection_reason: string;
}
export interface ApprovalResult {
  request: BuildingRequest;
  buildingId: string;
  membershipId: string;
}
