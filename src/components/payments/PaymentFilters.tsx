"use client";
// Apartment, date range, status and entry-type filters for the payments list.
import type { PaymentEntryType, PaymentStatus } from "@/lib/payments/types";

export type PaymentFilterValues = {
  apartmentId: string;
  status: "" | PaymentStatus;
  entryType: "" | PaymentEntryType;
  dateFrom: string;
  dateTo: string;
};

export const EMPTY_FILTERS: PaymentFilterValues = { apartmentId: "", status: "", entryType: "", dateFrom: "", dateTo: "" };

const field = "mt-1 h-10 w-full rounded-lg border border-[#dce6df] bg-white px-3 text-sm text-[#173b34] focus:border-[#1c765a] focus:outline-none focus:ring-2 focus:ring-[#1c765a]/20";
const label = "text-[11px] font-semibold uppercase tracking-wide text-[#87938d]";

export default function PaymentFilters({ value, apartments, onChange }: { value: PaymentFilterValues; apartments: { id: string; apartmentNumber: string }[]; onChange: (next: PaymentFilterValues) => void }) {
  const set = <K extends keyof PaymentFilterValues>(key: K, next: PaymentFilterValues[K]) => onChange({ ...value, [key]: next });
  const active = Object.values(value).some(Boolean);
  const rangeError = value.dateFrom && value.dateTo && value.dateFrom > value.dateTo;
  return (
    <fieldset className="rounded-xl border border-[#e4e9e6] bg-[#fbfcfb] p-4">
      <legend className="sr-only">Filter payments</legend>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <label className="block">
          <span className={label}>Apartment</span>
          <select className={field} value={value.apartmentId} onChange={(e) => set("apartmentId", e.target.value)}>
            <option value="">All apartments</option>
            {apartments.map((apartment) => (
              <option key={apartment.id} value={apartment.id}>Apartment {apartment.apartmentNumber}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className={label}>From</span>
          <input type="date" className={field} value={value.dateFrom} max={value.dateTo || undefined} onChange={(e) => set("dateFrom", e.target.value)} />
        </label>
        <label className="block">
          <span className={label}>To</span>
          <input type="date" className={field} value={value.dateTo} min={value.dateFrom || undefined} onChange={(e) => set("dateTo", e.target.value)} aria-invalid={Boolean(rangeError)} />
        </label>
        <label className="block">
          <span className={label}>Status</span>
          <select className={field} value={value.status} onChange={(e) => set("status", e.target.value as PaymentFilterValues["status"])}>
            <option value="">All statuses</option>
            <option value="PENDING">Pending</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
          </select>
        </label>
        <label className="block">
          <span className={label}>Entry type</span>
          <select className={field} value={value.entryType} onChange={(e) => set("entryType", e.target.value as PaymentFilterValues["entryType"])}>
            <option value="">Payments and reversals</option>
            <option value="PAYMENT">Payments</option>
            <option value="REVERSAL">Reversals</option>
          </select>
        </label>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        {rangeError ? <p className="text-xs text-[#a2463c]">The end date is before the start date.</p> : <span />}
        {active && (
          <button type="button" onClick={() => onChange(EMPTY_FILTERS)} className="text-xs font-semibold text-[#1c765a] hover:underline">
            Clear filters
          </button>
        )}
      </div>
    </fieldset>
  );
}
