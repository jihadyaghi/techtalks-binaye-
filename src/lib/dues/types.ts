// Shapes returned by the Monthly Dues API (BIN-17). Money is always a string of signed integer cents.

export type DuesBatchStatus = "DRAFT" | "ISSUED" | "REJECTED";
export type DuesBatchType = "REGULAR" | "SUPPLEMENTAL";

export type DuesPermissions = { canView: boolean; canGenerate: boolean; canReview: boolean };

export type DuesExpenseLine = {
  expenseId: string;
  title: string;
  categoryName: string;
  entryType: "EXPENSE" | "ADJUSTMENT";
  originalExpenseId: string | null;
  expenseDate: string;
  amountCents: string;
};

export type ApartmentDueLine = {
  id?: string;
  apartmentId: string;
  apartmentNumber: string;
  sharePercentage: string;
  amountCents: string;
};

export type ShareVersionRef = { id: string; versionNumber: number; effectiveFrom: string };

export type DuesPreview = {
  billingMonth: string;
  currencyCode: string;
  batchType: DuesBatchType;
  shareVersion: ShareVersionRef | null;
  expenses: DuesExpenseLine[];
  expenseTotalCents: string;
  allocations: ApartmentDueLine[];
  allocatedTotalCents: string;
  reconciles: boolean;
  openDraftId: string | null;
  /** Reasons a draft can't be generated right now. Empty when it can. */
  blockers: string[];
};

export type DuesBatchSummary = {
  id: string;
  billingMonth: string;
  sequenceNumber: number;
  batchType: DuesBatchType;
  status: DuesBatchStatus;
  totalCents: string;
  expenseCount: number;
  apartmentCount: number;
  dueDate: string;
  shareVersion: ShareVersionRef;
  createdByName: string;
  createdAt: string;
  issuedByName: string | null;
  issuedAt: string | null;
  rejectedByName: string | null;
  rejectedAt: string | null;
  rejectionReason: string | null;
};

export type DuesBatchDetail = DuesBatchSummary & {
  currencyCode: string;
  notes: string | null;
  expenses: DuesExpenseLine[];
  apartments: ApartmentDueLine[];
  reconciles: boolean;
};
