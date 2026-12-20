import type { MembershipPermissions } from "./types";

export function membershipPermissionsFor(
  roles: ReadonlySet<string>
): MembershipPermissions {
  const isAdmin = roles.has("BUILDING_ADMIN");

  return {
    canViewMembers: isAdmin,
    canAddMembers: isAdmin,
    canUpdateRoles: isAdmin,
    canUpdateStatus: isAdmin,
  };
}