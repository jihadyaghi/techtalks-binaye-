"use client";
// Issued dues of one apartment with their confirmed position and the amount this payment assigns to each.
import { formatCents, parseMoneyInput } from "@/lib/payments/money";
import type { DuePosition } from "@/lib/payments/types";
import { formatMonth } from "./api";

export default function PaymentAllocationTable({
  dues,
  currencyCode,
  values,
  editable,
  onChange,
}: {
  dues: DuePosition[];
  currencyCode: string;
  /** Allocation per due as typed (e.g. "70.00"); empty = nothing allocated. */
  values: Record<string, string>;
  editable: boolean;
  onChange?: (apartmentDueId: string, value: string) => void;
}) {
  if (dues.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[#dce6df] bg-[#fbfcfb] p-6 text-center text-sm text-[#7c8981]">
        This apartment has no issued dues yet. Payments can only be recorded against issued dues.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-[#e4e9e6]">
      <table className="w-full min-w-[640px] text-left text-sm">
        <caption className="sr-only">Eligible issued dues and payment allocation</caption>
        <thead className="bg-[#f8faf9] text-[11px] font-semibold uppercase tracking-wide text-[#87938d]">
          <tr>
            <th scope="col" className="px-3 py-3">Billing month</th>
            <th scope="col" className="px-3 py-3">Expense</th>
            <th scope="col" className="px-3 py-3 text-right">Original due</th>
            <th scope="col" className="px-3 py-3 text-right">Confirmed paid</th>
            <th scope="col" className="px-3 py-3 text-right">Remaining</th>
            <th scope="col" className="px-3 py-3 text-right">Payment allocation</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#eef1ef]">
          {dues.map((due) => {
            const raw = values[due.apartmentDueId] ?? "";
            const parsed = raw.trim() ? parseMoneyInput(raw) : BigInt(0);
            const over = parsed !== null && parsed > BigInt(due.remainingCents);
            const bad = raw.trim() !== "" && (parsed === null || over);
            const credit = BigInt(due.amountCents) < BigInt(0);
            return (
              <tr key={due.apartmentDueId} className={due.eligible ? "" : "bg-[#fbfcfb] text-[#9aa49f]"}>
                <td className="px-3 py-3">
                  <span className="font-medium text-[#173b34]">{formatMonth(due.billingMonth)}</span>
                  {due.batchType === "SUPPLEMENTAL" && <span className="ml-2 text-[10px] uppercase text-[#87938d]">supplemental</span>}
                </td>
                <td className="max-w-[220px] truncate px-3 py-3" title={due.expenseTitles.join(", ")}>
                  {due.expenseTitles.length > 0 ? due.expenseTitles.join(", ") : `Dues run #${due.batchId}`}
                </td>
                <td className="px-3 py-3 text-right tabular-nums">
                  {formatCents(due.amountCents, currencyCode)}
                  {credit && <span className="block text-[10px] text-[#3d5a80]">credit</span>}
                </td>
                <td className="px-3 py-3 text-right tabular-nums">{formatCents(due.confirmedPaidCents, currencyCode)}</td>
                <td className="px-3 py-3 text-right tabular-nums">
                  {formatCents(due.remainingCents, currencyCode)}
                  {BigInt(due.pendingAllocatedCents) > BigInt(0) && (
                    <span className="block text-[10px] text-[#896b33]">{formatCents(due.pendingAllocatedCents, currencyCode)} pending</span>
                  )}
                </td>
                <td className="px-3 py-3 text-right">
                  {!due.eligible ? (
                    <span className="text-xs">{credit ? "Not payable" : "Settled"}</span>
                  ) : editable ? (
                    <div>
                      <label className="sr-only" htmlFor={`alloc-${due.apartmentDueId}`}>Allocation for {formatMonth(due.billingMonth)}</label>
                      <input
                        id={`alloc-${due.apartmentDueId}`}
                        inputMode="decimal"
                        value={raw}
                        placeholder="0.00"
                        onChange={(e) => onChange?.(due.apartmentDueId, e.target.value)}
                        aria-invalid={bad}
                        className={`h-9 w-28 rounded-lg border px-2 text-right text-sm tabular-nums focus:outline-none focus:ring-2 ${bad ? "border-[#e2b7b1] focus:ring-[#a2463c]/20" : "border-[#dce6df] focus:border-[#1c765a] focus:ring-[#1c765a]/20"}`}
                      />
                      {over && <span className="mt-1 block text-[10px] text-[#a2463c]">More than remaining</span>}
                      {parsed === null && <span className="mt-1 block text-[10px] text-[#a2463c]">Invalid amount</span>}
                    </div>
                  ) : (
                    <span className="font-semibold tabular-nums text-[#173b34]">{raw && parsed ? formatCents(parsed, currencyCode) : "—"}</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
