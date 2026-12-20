import { apiRequest } from "@/lib/api/frontend-client";

import type {
  AddMemberInput,
  UpdateMemberRolesInput,
  UpdateMemberStatusInput,
  MembersResult,
  MembershipMutationResult,
} from "@/lib/memberships/types";

function base(buildingId: string): string {
  return `/api/buildings/${encodeURIComponent(buildingId)}/members`;
}

function memberPath(
  buildingId: string,
  membershipId: string
): string {
  return `${base(buildingId)}/${encodeURIComponent(membershipId)}`;
}

export function fetchBuildingMembers(
  buildingId: string,
  signal?: AbortSignal
) {
  return apiRequest<MembersResult>(
    base(buildingId),
    { signal }
  );
}

export function fetchMemberDetails(
  buildingId: string,
  membershipId: string,
  signal?: AbortSignal
) {
  return apiRequest<MembershipMutationResult>(
    memberPath(buildingId, membershipId),
    { signal }
  );
}

export function addBuildingMember(
  buildingId: string,
  input: AddMemberInput
) {
  return apiRequest<MembershipMutationResult>(
    base(buildingId),
    {
      method: "POST",
      body: JSON.stringify(input),
    }
  );
}

export function updateBuildingMemberRoles(
  buildingId: string,
  membershipId: string,
  input: UpdateMemberRolesInput
) {
  return apiRequest<MembershipMutationResult>(
    `${memberPath(buildingId, membershipId)}/roles`,
    {
      method: "PATCH",
      body: JSON.stringify(input),
    }
  );
}

export function updateBuildingMemberStatus(
  buildingId: string,
  membershipId: string,
  input: UpdateMemberStatusInput
) {
  return apiRequest<MembershipMutationResult>(
    `${memberPath(buildingId, membershipId)}/status`,
    {
      method: "PATCH",
      body: JSON.stringify(input),
    }
  );
}