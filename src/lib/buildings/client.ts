
import { apiRequest } from "@/lib/api/client";
import type {MyBuilding,BuildingRequest,BuildingRequestInput,BuildingRequestFilter,AdminBuildingRequest,AdminBuildingRequestDetails,ApproveBuildingRequestInput,RejectBuildingRequestInput,ApprovalResult} from "@/types/buildings";

export function submitBuildingRequest(input: BuildingRequestInput): Promise<BuildingRequest> {
  return apiRequest<BuildingRequest>(
    "/api/building-requests",
    {
      method: "POST",
      body: JSON.stringify(input),
    }
  );
}
export function getMyBuildingRequests(signal?: AbortSignal): Promise<BuildingRequest[]> {
  return apiRequest<BuildingRequest[]>(
    "/api/building-requests",
    { signal }
  );
}
export function getMyBuildingRequest(requestId: string, signal?: AbortSignal): Promise<BuildingRequest> {
  return apiRequest<BuildingRequest>(
    `/api/building-requests/${encodeURIComponent(requestId)}`,
    { signal }
  );
}
export function resubmitBuildingRequest(requestId: string, input: BuildingRequestInput): Promise<BuildingRequest> {
  return apiRequest<BuildingRequest>(
    `/api/building-requests/${encodeURIComponent(requestId)}/resubmit`,
    {
      method: "POST",
      body: JSON.stringify(input),
    }
  );
}
export function getAdminBuildingRequests(status: BuildingRequestFilter = "ALL", signal?: AbortSignal): Promise<AdminBuildingRequest[]> {
  const params = new URLSearchParams({ status });
  return apiRequest<AdminBuildingRequest[]>(
    `/api/admin/building-requests?${params.toString()}`,
    { signal }
  );
}
export function getAdminBuildingRequest(requestId: string, signal?: AbortSignal): Promise<AdminBuildingRequestDetails> {
  return apiRequest<AdminBuildingRequestDetails>(
    `/api/admin/building-requests/${encodeURIComponent(requestId)}`,
    { signal }
  );
}
export function approveBuildingRequest(requestId: string, input: ApproveBuildingRequestInput): Promise<ApprovalResult> {
  return apiRequest<ApprovalResult>(
    `/api/admin/building-requests/${encodeURIComponent(requestId)}/approve`,
    {
      method: "POST",
      body: JSON.stringify(input),
    }
  );
}
export function rejectBuildingRequest(requestId: string, input: RejectBuildingRequestInput): Promise<BuildingRequest> {
  return apiRequest<BuildingRequest>(
    `/api/admin/building-requests/${encodeURIComponent(requestId)}/reject`,
    {
      method: "POST",
      body: JSON.stringify(input),
    }
  );
}
export function getMyBuildings(signal?: AbortSignal): Promise<MyBuilding[]> {
  return apiRequest<MyBuilding[]>(
    "/api/buildings",
    { signal }
  );
}
