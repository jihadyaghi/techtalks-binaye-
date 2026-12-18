import type {StatementTransactionType} from "@/lib/statements/types";

export type StatementDateRange = {
  dateFrom: string;
  dateTo: string;
};
export function getDefaultStatementRange(): StatementDateRange {
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const firstDay = new Date(Date.UTC(year, month, 1));
  const lastDay = new Date(Date.UTC(year, month + 1, 0));
  return {
    dateFrom: firstDay.toISOString().slice(0, 10),
    dateTo: lastDay.toISOString().slice(0, 10),
  };
}
export function isValidStatementDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) {
    return false;
  }
  return date.toISOString().slice(0, 10) === value;
}
export function toExclusiveDate(inclusiveDate: string): string {
  if (!isValidStatementDate(inclusiveDate)) {
    throw new Error("Invalid statement date.");
  }
  const date = new Date(`${inclusiveDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}
export function toInclusiveDate(exclusiveDate: string): string {
  if (!isValidStatementDate(exclusiveDate)) {
    throw new Error("Invalid statement date.");
  }
  const date = new Date(`${exclusiveDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}
export function validateStatementRange(range: StatementDateRange): string | null {
  if (!isValidStatementDate(range.dateFrom) || !isValidStatementDate(range.dateTo)) {
    return "Please enter valid start and end dates.";
  }
  if (range.dateFrom > range.dateTo) {
    return "The end date must be on or after the start date.";
  }
  const start = new Date(`${range.dateFrom}T00:00:00Z`);
  const end = new Date(`${range.dateTo}T00:00:00Z`);
  const days = (end.getTime() - start.getTime()) / 86400000 + 1;
  if (days > 366) {
    return "The statement period cannot exceed 366 days.";
  }
  return null;
}
export function getTransactionLabel(type: StatementTransactionType): string {
  switch (type) {
    case "DUE":
      return "Issued due";
    case "ADJUSTMENT":
      return "Adjustment";
    case "PAYMENT":
      return "Payment";
    case "REVERSAL":
      return "Payment reversal";
    default:
      return "Transaction";
  }
}
export function getTransactionStyle(type: StatementTransactionType): string {
  switch (type) {
    case "DUE":
      return "bg-slate-100 text-slate-700";
    case "ADJUSTMENT":
      return "bg-blue-50 text-blue-700";
    case "PAYMENT":
      return "bg-emerald-50 text-emerald-700";
    case "REVERSAL":
      return "bg-amber-50 text-amber-700";
    default:
      return "bg-slate-100 text-slate-600";
  }
}