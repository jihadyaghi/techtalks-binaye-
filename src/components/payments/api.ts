// Browser calls to the payment APIs (BIN-18). Money is sent and received as integer-cent strings.
import { apiRequest } from "@/lib/api/frontend-client";
import type { AllocationMode, ApartmentFinancialSummary, PaymentDetail, PaymentListResult, PaymentPreview } from "@/lib/payments/types";

const base = (buildingId: string) => `/api/buildings/${encodeURIComponent(buildingId)}`;

export type PaymentDraft = {
  apartmentId: string;
  amountCents: string;
  paymentDate: string;
  paymentMethod: "CASH";
  notes: string;
  allocationMode: AllocationMode;
  allocations?: { apartmentDueId: string; amountCents: string }[];
};

export function fetchPayments(buildingId: string, query: URLSearchParams, signal?: AbortSignal) {
  return apiRequest<PaymentListResult>(`${base(buildingId)}/payments?${query.toString()}`, { signal });
}

export function fetchPayment(buildingId: string, paymentId: string) {
  return apiRequest<PaymentDetail>(`${base(buildingId)}/payments/${encodeURIComponent(paymentId)}`);
}

export function fetchOutstandingDues(buildingId: string, apartmentId: string, signal?: AbortSignal) {
  return apiRequest<ApartmentFinancialSummary>(`${base(buildingId)}/apartments/${encodeURIComponent(apartmentId)}/outstanding-dues`, { signal });
}

export function previewPayment(buildingId: string, draft: PaymentDraft, signal?: AbortSignal) {
  return apiRequest<PaymentPreview>(`${base(buildingId)}/payments/preview`, { method: "POST", body: JSON.stringify(draft), signal });
}

export function recordPayment(buildingId: string, draft: PaymentDraft, idempotencyKey: string) {
  return apiRequest<PaymentDetail>(`${base(buildingId)}/payments`, { method: "POST", body: JSON.stringify({ ...draft, idempotencyKey }) });
}

export function approvePayment(buildingId: string, paymentId: string, selfApprovalReason?: string) {
  return apiRequest<PaymentDetail>(`${base(buildingId)}/payments/${encodeURIComponent(paymentId)}/approve`, {
    method: "POST",
    body: JSON.stringify({ confirm: true, selfApprovalReason: selfApprovalReason || null }),
  });
}

export function rejectPayment(buildingId: string, paymentId: string, reason: string) {
  return apiRequest<PaymentDetail>(`${base(buildingId)}/payments/${encodeURIComponent(paymentId)}/reject`, { method: "POST", body: JSON.stringify({ reason }) });
}

export function requestReversal(buildingId: string, paymentId: string, reason: string, idempotencyKey: string) {
  return apiRequest<PaymentDetail>(`${base(buildingId)}/payments/${encodeURIComponent(paymentId)}/reverse`, {
    method: "POST",
    body: JSON.stringify({ reason, idempotencyKey }),
  });
}

/** A fresh idempotency key; one per form submission attempt so retries don't create duplicates. */
export function newRequestKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  // Fallback for very old browsers: RFC 4122 v4 from getRandomValues.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const [y, m, d] = value.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return value;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
}

export function formatMonth(value: string): string {
  const [y, m] = value.split("-").map(Number);
  if (!y || !m) return value;
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
}

export function todayLocal(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}
