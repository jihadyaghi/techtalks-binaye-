export type ExpenseStatus = "PENDING" | "APPROVED" | "REJECTED";
export type ExpenseEntryType = "EXPENSE" | "ADJUSTMENT";
export type ExpenseRole = "BUILDING_ADMIN" | "TREASURER" | "RESIDENT";

export type Expense = {
  id: string;
  buildingId: string;
  categoryId: string;
  categoryName: string;
  title: string;
  description: string | null;
  amountCents: string;
  expenseDate: string;
  billingMonth: string;
  entryType: ExpenseEntryType;
  originalExpenseId: string | null;
  correctionReason: string | null;
  status: ExpenseStatus;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  reviewedBy: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  rejectionReason: string | null;
};

export type ExpenseCategory = { id: string; name: string; isDefault: boolean; isActive: boolean };
export type ExpenseSummary = { approvedTotalCents: string; pendingCount: number; approvedCount: number; rejectedCount: number };
