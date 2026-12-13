// Display helpers for the Monthly Dues pages (client-safe).
import type { DuesBatchStatus, DuesBatchType } from "@/lib/dues/types";

export { formatMoney } from "@/lib/dues/allocation";

/** "2027-01-01" or "2027-01" -> "January 2027" */
export function monthLabel(value: string): string {
  const [year, month] = value.split("-").map(Number);
  if (!year || !month) return value;
  return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(year, month - 1, 1)));
}

/** "2027-02-10" -> "Feb 10, 2027" */
export function dateLabel(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value.length === 10 ? `${value}T00:00:00.000Z` : value);
  if (!Number.isFinite(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    ...(value.length === 10 ? { timeZone: "UTC" } : {}),
  }).format(date);
}

export function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

/** Default due date: the 10th of the month after the billing month. */
export function defaultDueDate(month: string): string {
  const [year, m] = month.split("-").map(Number);
  if (!year || !m) return "";
  const next = new Date(Date.UTC(year, m, 10));
  return next.toISOString().slice(0, 10);
}

export function runLabel(batchType: DuesBatchType, sequenceNumber: number): string {
  return batchType === "REGULAR" ? "Regular" : `Supplemental (run ${sequenceNumber})`;
}

export const STATUS_STYLES: Record<DuesBatchStatus, string> = {
  DRAFT: "bg-[#f7f1e2] text-[#8a7340]",
  ISSUED: "bg-[#e8f3eb] text-[#3f7550]",
  REJECTED: "bg-[#fbeceb] text-[#a2463c]",
};

export const STATUS_LABELS: Record<DuesBatchStatus, string> = {
  DRAFT: "Awaiting review",
  ISSUED: "Issued",
  REJECTED: "Rejected",
};
