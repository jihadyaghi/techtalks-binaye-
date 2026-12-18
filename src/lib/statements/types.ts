import type {
  MoneyCents,
  FinancialSettlementStatus,
  FinancialBuilding,
  ResidentSettlementStatus,
} from "@/lib/financial/types";

export type StatementTransactionType =
  | "DUE"
  | "ADJUSTMENT"
  | "PAYMENT"
  | "REVERSAL";

export type StatementPeriod = {
  dateFrom: string;
  dateToExclusive: string;
  billingMonth?: string;
};
export type StatementApartment = {
  id: string;
  buildingId: string;
  apartmentNumber: string;
  floor: string | null;
};
export type StatementAccess = {
  userId: string;
  buildingId: string;
  apartmentId: string;
  accessType: "MANAGEMENT" | "RESIDENT";
  authorizedFrom: string | null;
  authorizedToExclusive: string | null;
};
export type StatementTransaction = {
  id: string;
  sourceId: string;
  type: StatementTransactionType;
  description: string;
  postedAt: string;
  transactionDate: string | null;
  billingMonth: string | null;
  originDate?: string;
  signedAmountCents: MoneyCents;
  relatedRecordId: string | null;
};
export type StatementEntry = {
  id: string;
  sourceId: string;
  type: StatementTransactionType;
  description: string;
  postedAt: string;
  transactionDate: string | null;
  billingMonth: string | null;
  debitCents: MoneyCents;
  creditCents: MoneyCents;
  signedAmountCents: MoneyCents;
  runningBalanceCents: MoneyCents;
  relatedRecordId: string | null;
};
export type StatementTotals = {
  openingBalanceCents: MoneyCents;
  issuedDuesCents: MoneyCents;
  signedAdjustmentsCents: MoneyCents;
  approvedPaymentsCents: MoneyCents;
  approvedReversalsCents: MoneyCents;
  netApprovedPaymentsCents: MoneyCents;
  totalDebitsCents: MoneyCents;
  totalCreditsCents: MoneyCents;
  closingBalanceCents: MoneyCents;
};
export type StatementFinancialPosition = {
  totalIssuedDuesCents: MoneyCents | null;
  totalNetPaymentsCents: MoneyCents | null;
  balanceCents: MoneyCents;
  outstandingCents: MoneyCents;
  availableCreditCents: MoneyCents;
  settlementStatus: FinancialSettlementStatus;
};

export type ResidentStatementFinancialPosition = Omit<
  StatementFinancialPosition,
  | "settlementStatus"
  | "totalIssuedDuesCents"
  | "totalNetPaymentsCents"
> & {
  totalIssuedDuesCents: null;
  totalNetPaymentsCents: null;
  settlementStatus: ResidentSettlementStatus;
};
export type StatementPagination = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};
export type StatementFilters = {
  dateFrom: string;
  dateToExclusive: string;
  billingMonth?: string;
  page: number;
  pageSize: number;
};
export type ApartmentStatementResult = {
  building: FinancialBuilding;
  apartment: StatementApartment;
  period: StatementPeriod;
  totals: StatementTotals;
  currentPosition: | StatementFinancialPosition | ResidentStatementFinancialPosition;
  entries: StatementEntry[];
  pagination: StatementPagination;
  generatedAt: string;
};
export type CalculateLedgerInput = {
  openingBalanceCents: MoneyCents;
  transactions: StatementTransaction[];
};
export type CalculateLedgerResult = {
  entries: StatementEntry[];
  totals: StatementTotals;
};