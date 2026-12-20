import type {SettlementStatus,PaymentStatus} from "@/lib/payments/types";
import type {ExpenseStatus} from "@/lib/expenses/types";
import type {DuesBatchStatus} from "@/lib/dues/types";

export type MoneyCents = string;
export type FinancialSettlementStatus = | SettlementStatus | "NO_DUES";
export type ResidentSettlementStatus =
  | "OUTSTANDING"
  | "SETTLED"
  | "CREDIT";
export type FinancialPeriod = {
  year: number;
  month: number;
  billingMonth: string;
  dateFrom: string;
  dateToExclusive: string;
};
export type FinancialBuilding = {
  id: string;
  name: string;
  address: string | null;
  currencyCode: string;
};
export type ApartmentStatistics = {
  totalApartments: number;
  activeApartments: number;
};
export type MonthlyFinancialMetrics = {
  approvedExpensesCents: MoneyCents;
  issuedDuesCents: MoneyCents;
  approvedPaymentsCents: MoneyCents;
  approvedReversalsCents: MoneyCents;
  netApprovedPaymentsCents: MoneyCents;
};
export type BuildingFinancialPosition = {
  totalIssuedDuesCents: MoneyCents;
  totalNetPaymentsCents: MoneyCents;
  totalOutstandingCents: MoneyCents;
  totalCreditsCents: MoneyCents;
  netReceivableCents: MoneyCents;
};
export type SettlementStatistics = {
  paid: number;
  partiallyPaid: number;
  unpaid: number;
  credit: number;
  noDues: number;
};
export type PendingApprovals = {
  expenses: number;
  dues: number;
  payments: number;
  total: number;
};
export type FinancialApartmentRow = {
  apartmentId: string;
  apartmentNumber: string;
  totalIssuedCents: MoneyCents;
  totalConfirmedPaidCents: MoneyCents;
  balanceCents: MoneyCents;
  outstandingCents: MoneyCents;
  creditCents: MoneyCents;
  settlementStatus: FinancialSettlementStatus;
};
export type FinancialPermissions = {
  canViewBuildingDashboard: boolean;
  canViewAllStatements: boolean;
  canViewOwnStatements: boolean;
  canViewPendingApprovals: boolean;
};
export type FinancialActivityType =
  | "EXPENSE_CREATED"
  | "EXPENSE_APPROVED"
  | "EXPENSE_REJECTED"
  | "EXPENSE_ADJUSTMENT"
  | "DUES_DRAFT_CREATED"
  | "DUES_ISSUED"
  | "DUES_REJECTED"
  | "PAYMENT_RECORDED"
  | "PAYMENT_APPROVED"
  | "PAYMENT_REJECTED"
  | "PAYMENT_REVERSAL";
export type FinancialActivityStatus =
  | ExpenseStatus
  | DuesBatchStatus
  | PaymentStatus;
export type FinancialActivity = {
  id: string;
  recordId: string;
  buildingId: string;
  apartmentId: string | null;
  type: FinancialActivityType;
  status: FinancialActivityStatus;
  title: string;
  description: string | null;
  amountCents: MoneyCents | null;
  occurredAt: string;
  href: string | null;
};
export type CollectionRate = {
  eligibleDuesCents: MoneyCents;
  effectiveAllocatedCents: MoneyCents;
  percentage: number | null;
};
export type BuildingFinancialSummary = {
  building: FinancialBuilding;
  period: FinancialPeriod;
  apartments: ApartmentStatistics;
  monthly: MonthlyFinancialMetrics;
  position: BuildingFinancialPosition;
  settlement: SettlementStatistics;
  pendingApprovals: PendingApprovals;
  collectionRate: CollectionRate;
  apartmentBalances: FinancialApartmentRow[];
  permissions: FinancialPermissions;
  generatedAt: string;
};
export type FinancialActivityResult = {
  items: FinancialActivity[];
  page: number;
  pageSize: number;
  total: number;
};
export type FinancialActivityFilters = {
  dateFrom?: string;
  dateToExclusive?: string;
  type?: FinancialActivityType;
  page: number;
  pageSize: number;
};
export type ResidentApartment = {
  apartmentId: string;
  apartmentNumber: string;
  floor: string | null;
};
export type ResidentFinancialSummary = {
  building: FinancialBuilding;
  apartment: ResidentApartment;
  authorizedApartments: ResidentApartment[];
  totalIssuedCents: MoneyCents | null;
  totalConfirmedPaidCents: MoneyCents | null;
  balanceCents: MoneyCents;
  outstandingCents: MoneyCents;
  creditCents: MoneyCents;
  settlementStatus: ResidentSettlementStatus;
  statementHref: string;
};