// Share Management types, shared by the API and the frontend.

/** An apartment as seen by share validation. eligible = ACTIVE (required in every new version). */
export type ApartmentForShares = {
  id: string;
  buildingId: string;
  apartmentNumber: string;
  eligible: boolean;
};

export type ShareVersionStatus = "DRAFT" | "APPROVED";

export type ShareVersion = {
  id: string;
  buildingId: string;
  versionNumber: number;
  status: ShareVersionStatus;
  /** First day of the effective billing month, YYYY-MM-01. */
  effectiveFrom: string;
  createdBy: string;
  approvedBy: string | null;
  approvedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ShareVersionItem = {
  id: string;
  shareVersionId: string;
  apartmentId: string;
  apartmentNumber: string;
  /** Exact decimal as a string, e.g. "30.0000". */
  percentage: string;
};

export type ShareIssue = { code: string; message: string; apartmentId?: string };

export type ShareValidationResult = {
  valid: boolean;
  issues: ShareIssue[];
  /** Exact total as a string, e.g. "100.0000". */
  total: string;
};
