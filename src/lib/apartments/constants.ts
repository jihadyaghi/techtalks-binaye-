// Apartment field rules and status values, shared by the API and the frontend.
// They match database/migrations/002_apartments.sql exactly. Don't add values here
// without changing the database enum too.

export const APARTMENT_NUMBER_MAX_LENGTH = 20;
export const FLOOR_MIN = -10; // basements are negative
export const FLOOR_MAX = 200;

export const OCCUPANCY_STATUSES = ["VACANT", "OWNER_OCCUPIED", "TENANT_OCCUPIED"] as const;
export type OccupancyStatus = (typeof OCCUPANCY_STATUSES)[number];

export const OCCUPANCY_LABELS: Record<OccupancyStatus, string> = {
  VACANT: "Vacant",
  OWNER_OCCUPIED: "Owner-occupied",
  TENANT_OCCUPIED: "Tenant-occupied",
};

/** Financial status: only ACTIVE apartments take part in share versions and dues. */
export const FINANCIAL_STATUSES = ["ACTIVE", "INACTIVE", "ARCHIVED"] as const;
export type FinancialStatus = (typeof FINANCIAL_STATUSES)[number];

export const FINANCIAL_LABELS: Record<FinancialStatus, string> = {
  ACTIVE: "Active",
  INACTIVE: "Inactive",
  ARCHIVED: "Archived",
};

export const FINANCIAL_DESCRIPTIONS: Record<FinancialStatus, string> = {
  ACTIVE: "Included in contribution shares and dues",
  INACTIVE: "Temporarily excluded from new shares and dues",
  ARCHIVED: "No longer part of the building's finances",
};
