export const MEMBERSHIP_ROLES = [
  "BUILDING_ADMIN",
  "TREASURER",
  "RESIDENT",
] as const;

export type MembershipRole =
  (typeof MEMBERSHIP_ROLES)[number];

export const MEMBERSHIP_STATUSES = [
  "ACTIVE",
  "INACTIVE",
] as const;

export type MembershipStatus =
  (typeof MEMBERSHIP_STATUSES)[number];

export type BuildingMember = {
  membershipId: string;
  buildingId: string;
  userId: string;
  name: string;
  email: string;
  isUserActive: boolean;
  status: MembershipStatus;
  roles: MembershipRole[];
  joinedAt: string;
  deactivatedAt: string | null;
};

export type AddMemberInput = {
  email: string;
  roles: MembershipRole[];
};

export type UpdateMemberRolesInput = {
  roles: MembershipRole[];
};

export type UpdateMemberStatusInput = {
  status: MembershipStatus;
};

export type MembershipAccess = {
  userId: string;
  buildingId: string;
  roles: ReadonlySet<string>;
};

export type MembershipPermissions = {
  canViewMembers: boolean;
  canAddMembers: boolean;
  canUpdateRoles: boolean;
  canUpdateStatus: boolean;
};

export type MembersResult = {
  members: BuildingMember[];
  permissions: MembershipPermissions;
};

export type MembershipMutationResult = {
  member: BuildingMember;
};

export type RegisteredUser = {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
};