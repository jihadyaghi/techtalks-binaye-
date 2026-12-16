import "server-only";
import type { PoolConnection } from "mysql2/promise";
import { requireApiUser } from "@/lib/buildings/access";
import { loadRoleCodes } from "@/lib/payments/permissions";
import { forbidden } from "./errors";
import type { FinancialPermissions } from "./types";

export type FinancialAction = keyof FinancialPermissions;
export type FinancialAccessContext = {
  userId: string;
  buildingId: string;
  roles: ReadonlySet<string>;
  permissions: FinancialPermissions;
};
export function financialPermissionsFor(roles: ReadonlySet<string>): FinancialPermissions {
  const isAdmin = roles.has("BUILDING_ADMIN");
  const isTreasurer = roles.has("TREASURER");
  const isResident = roles.has("RESIDENT");
  const canManageFinancialData = isAdmin || isTreasurer;
  return {
    canViewBuildingDashboard: canManageFinancialData,
    canViewAllStatements: canManageFinancialData,
    canViewOwnStatements: isResident,
    canViewPendingApprovals: canManageFinancialData,
  };
}
const ACTION_MESSAGES: Record<FinancialAction,string> = {
  canViewBuildingDashboard: "Only building administrators and treasurers can view the building financial dashboard.",
  canViewAllStatements: "You do not have permission to view all apartment statements.",
  canViewOwnStatements: "You do not have permission to view resident financial statements.",
  canViewPendingApprovals: "You do not have permission to view pending financial approvals.",
};
export async function loadFinancialAccess(connection: PoolConnection,buildingId: string): Promise<FinancialAccessContext> {
  const user = await requireApiUser();
  const roles = await loadRoleCodes(connection,user.id,buildingId);
  if (roles.size === 0) {
    throw forbidden("You do not have access to this building.");
  }
  const permissions = financialPermissionsFor(roles);
  return {
    userId: user.id,
    buildingId,
    roles,
    permissions,
  };
}
export async function requireFinancialPermission(connection: PoolConnection,buildingId: string,action: FinancialAction): Promise<FinancialAccessContext> {
  const access = await loadFinancialAccess(connection,buildingId);
  if (!access.permissions[action]) {
    throw forbidden(ACTION_MESSAGES[action]);
  }
  return access;
}
export async function requireBuildingFinancialAccess(connection: PoolConnection,buildingId: string): Promise<FinancialAccessContext> {
  return requireFinancialPermission(connection,buildingId,"canViewBuildingDashboard");
}