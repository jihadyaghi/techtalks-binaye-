// Shapes used by Payment Management (BIN-18). Money crosses the API as strings of integer cents,
// so nothing is ever rounded through floating point. Safe to import from client components.

export type PaymentStatus = "PENDING" | "APPROVED" | "REJECTED";
export type PaymentEntryType = "PAYMENT" | "REVERSAL";
export type PaymentMethod = "CASH";
export type SettlementStatus = "UNPAID" | "PARTIALLY_PAID" | "PAID" | "CREDIT";
export type AllocationMode = "FIFO" | "MANUAL";

export const PAYMENT_STATUSES: readonly PaymentStatus[] = ["PENDING", "APPROVED", "REJECTED"];
export const PAYMENT_ENTRY_TYPES: readonly PaymentEntryType[] = ["PAYMENT", "REVERSAL"];

/** What the current user may do with payments in one building (from their roles there). */
export type PaymentPermissions = {
  canView: boolean;
  canRecord: boolean;
  canReview: boolean;
  canRequestReversal: boolean;
};

/** One ISSUED apartment due with its confirmed (approved-only) payment position. */
export type DuePosition = {
  apartmentDueId: string;
  batchId: string;
  billingMonth: string; // YYYY-MM-DD, first of month
  batchType: string;
  issuedAt: string;
  dueDate: string;
  /** Signed; negative means a credit adjustment. */
  amountCents: string;
  /** Approved payment allocations minus approved reversal allocations. */
  confirmedPaidCents: string;
  /** amountCents - confirmedPaidCents. */
  remainingCents: string;
  /** Allocations of PENDING payments (shown for information; they don't change the balance). */
  pendingAllocatedCents: string;
  /** Can receive a normal cash allocation (positive due with remaining > 0). */
  eligible: boolean;
  expenseTitles: string[];
};

export type ApartmentFinancialSummary = {
  buildingId: string;
  apartmentId: string;
  apartmentNumber: string;
  currencyCode: string;
  totalIssuedCents: string;
  /** Net approved payments (payments - reversals). */
  totalConfirmedPaidCents: string;
  /** Positive = outstanding, negative = credit. */
  balanceCents: string;
  pendingPaymentsCents: string;
  /** The most a new cash payment may be right now (credits reduce it; never negative). */
  payableCents: string;
  settlementStatus: SettlementStatus;
  dues: DuePosition[];
};

export type AllocationLine = { apartmentDueId: string; amountCents: string };

export type AllocationPreviewLine = AllocationLine & {
  billingMonth: string;
  dueAmountCents: string;
  remainingBeforeCents: string;
  remainingAfterCents: string;
};

export type PaymentPreview = {
  apartmentId: string;
  amountCents: string;
  mode: AllocationMode;
  allocations: AllocationPreviewLine[];
  totalAllocatedCents: string;
  balanceBeforeCents: string;
  projectedBalanceCents: string;
  summary: ApartmentFinancialSummary;
};

export type PaymentAllocationView = {
  id: string;
  apartmentDueId: string;
  billingMonth: string;
  dueAmountCents: string;
  amountCents: string;
};

export type PaymentSummary = {
  id: string;
  buildingId: string;
  apartmentId: string;
  apartmentNumber: string;
  amountCents: string;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  entryType: PaymentEntryType;
  status: PaymentStatus;
  originalPaymentId: string | null;
  createdById: string;
  createdByName: string;
  createdAt: string;
  reviewedByName: string | null;
  reviewedAt: string | null;
  /** True when an APPROVED payment already has a PENDING or APPROVED reversal. */
  hasOpenReversal: boolean;
};

export type PaymentDetail = PaymentSummary & {
  currencyCode: string;
  notes: string | null;
  correctionReason: string | null;
  approvalReason: string | null;
  rejectionReason: string | null;
  reviewedById: string | null;
  allocations: PaymentAllocationView[];
  reversals: PaymentSummary[];
  originalPayment: PaymentSummary | null;
  permissions: PaymentPermissions;
  /** Actions the current user can take on this record right now. */
  actions: { approve: boolean; reject: boolean; reverse: boolean };
  /** Present when the viewer is the recorder and may approve only by the self-approval exception. */
  selfApproval: { isRecorder: boolean; otherApproverAvailable: boolean };
  /** Apartment position, for the approval dialog. */
  balance: { currentBalanceCents: string; projectedBalanceCents: string };
};

export type PaymentListFilters = {
  apartmentId?: string;
  status?: PaymentStatus;
  entryType?: PaymentEntryType;
  dateFrom?: string;
  dateTo?: string;
  page: number;
  pageSize: number;
};

export type PaymentListResult = {
  items: PaymentSummary[];
  page: number;
  pageSize: number;
  total: number;
  currencyCode: string;
  stats: {
    /** Approved payments minus approved reversals within the date filter. */
    confirmedTotalCents: string;
    pendingCount: number;
    approvedCount: number;
    rejectedCount: number;
  };
  permissions: PaymentPermissions;
  /** Apartments of the building, for the apartment filter. */
  apartments: { id: string; apartmentNumber: string }[];
};

/** Integration contract for Apartment Statements and the Financial Dashboard (Task 04). */
export type PaymentLedgerEntry = {
  paymentId: string;
  apartmentId: string;
  buildingId: string;
  amountCents: string;
  entryType: PaymentEntryType;
  status: PaymentStatus;
  paymentDate: string;
  approvedAt: string | null;
  originalPaymentId: string | null;
  allocations: AllocationLine[];
};
