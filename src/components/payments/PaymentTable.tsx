"use client";
// Payments table on wide screens (xl), cards below that (no horizontal page scroll).
import Link from "next/link";
import { formatCents } from "@/lib/payments/money";
import type { PaymentSummary } from "@/lib/payments/types";
import { formatDate } from "./api";
import { EntryTypeBadge, PaymentStatusBadge } from "./PaymentStatusBadge";

export type RowActions = {
  canReview: boolean;
  canRequestReversal: boolean;
  onApprove: (payment: PaymentSummary) => void;
  onReject: (payment: PaymentSummary) => void;
};

function Actions({ buildingId, payment, actions }: { buildingId: string; payment: PaymentSummary; actions: RowActions }) {
  const base = `/buildings/${buildingId}/payments/${payment.id}`;
  const pending = payment.status === "PENDING";
  const reversible = actions.canRequestReversal && payment.status === "APPROVED" && payment.entryType === "PAYMENT" && !payment.hasOpenReversal;
  const link = "rounded-md px-2 py-1 text-xs font-semibold hover:bg-[#f1f6f3]";
  return (
    <div className="flex flex-wrap items-center gap-1">
      <Link href={base} className={`${link} text-[#456952]`} aria-label={`View payment ${payment.id}`}>View</Link>
      {actions.canReview && pending && (
        <>
          <button type="button" onClick={() => actions.onApprove(payment)} className={`${link} text-[#1c765a]`} aria-label={`Approve ${payment.entryType === "REVERSAL" ? "reversal" : "payment"} ${payment.id}`}>Approve</button>
          <button type="button" onClick={() => actions.onReject(payment)} className={`${link} text-[#a2463c]`} aria-label={`Reject ${payment.entryType === "REVERSAL" ? "reversal" : "payment"} ${payment.id}`}>Reject</button>
        </>
      )}
      {reversible && <Link href={`${base}/reverse`} className={`${link} text-[#3d5a80]`} aria-label={`Reverse payment ${payment.id}`}>Reverse</Link>}
    </div>
  );
}

export default function PaymentTable({ buildingId, items, currencyCode, actions }: { buildingId: string; items: PaymentSummary[]; currencyCode: string; actions: RowActions }) {
  const amount = (p: PaymentSummary) => (
    <span className={p.entryType === "REVERSAL" ? "text-[#3d5a80]" : ""}>
      {p.entryType === "REVERSAL" ? "−" : ""}
      {formatCents(p.amountCents, currencyCode)}
    </span>
  );
  return (
    <>
      <div className="hidden overflow-x-auto rounded-xl border border-[#e4e9e6] xl:block">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Building payments</caption>
          <thead className="bg-[#f8faf9] text-[11px] font-semibold uppercase tracking-wide text-[#87938d]">
            <tr>
              <th scope="col" className="px-4 py-3">Payment ID</th>
              <th scope="col" className="px-4 py-3">Apartment</th>
              <th scope="col" className="px-4 py-3 text-right">Amount</th>
              <th scope="col" className="px-4 py-3">Payment date</th>
              <th scope="col" className="px-4 py-3">Method</th>
              <th scope="col" className="px-4 py-3">Entry type</th>
              <th scope="col" className="px-4 py-3">Status</th>
              <th scope="col" className="px-4 py-3">Recorded by</th>
              <th scope="col" className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#eef1ef]">
            {items.map((p) => (
              <tr key={p.id} className="hover:bg-[#fbfcfb]">
                <td className="px-4 py-3 font-mono text-xs text-[#55635b]">
                  #{p.id}
                  {p.originalPaymentId && <span className="block text-[10px] text-[#3d5a80]">reverses #{p.originalPaymentId}</span>}
                </td>
                <td className="px-4 py-3 font-medium">{p.apartmentNumber}</td>
                <td className="px-4 py-3 text-right font-semibold tabular-nums">{amount(p)}</td>
                <td className="px-4 py-3 text-[#55635b]">{formatDate(p.paymentDate)}</td>
                <td className="px-4 py-3 text-[#55635b]">Cash</td>
                <td className="px-4 py-3"><EntryTypeBadge entryType={p.entryType} /></td>
                <td className="px-4 py-3">
                  <PaymentStatusBadge status={p.status} />
                  {p.hasOpenReversal && p.entryType === "PAYMENT" && <span className="mt-1 block text-[10px] text-[#3d5a80]">↺ reversal open</span>}
                </td>
                <td className="px-4 py-3 text-[#55635b]">{p.createdByName}</td>
                <td className="px-4 py-3"><Actions buildingId={buildingId} payment={p} actions={actions} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:hidden">
        {items.map((p) => (
          <li key={p.id} className="rounded-xl border border-[#e4e9e6] p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold">Apartment {p.apartmentNumber}</p>
                <p className="mt-0.5 font-mono text-[11px] text-[#87938d]">
                  #{p.id}
                  {p.originalPaymentId && ` · reverses #${p.originalPaymentId}`}
                </p>
              </div>
              <p className="shrink-0 text-base font-semibold tabular-nums">{amount(p)}</p>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <PaymentStatusBadge status={p.status} />
              <EntryTypeBadge entryType={p.entryType} />
            </div>
            <p className="mt-3 text-xs text-[#7c8981]">Cash · {formatDate(p.paymentDate)} · recorded by {p.createdByName}</p>
            <div className="mt-2 border-t border-[#eef1ef] pt-2"><Actions buildingId={buildingId} payment={p} actions={actions} /></div>
          </li>
        ))}
      </ul>
    </>
  );
}
