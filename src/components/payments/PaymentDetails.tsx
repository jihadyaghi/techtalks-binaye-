"use client";
// /buildings/:buildingId/payments/:paymentId — full payment record, allocations, linked reversals, actions.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/lib/api/frontend-client";
import { formatCents } from "@/lib/payments/money";
import type { PaymentDetail as Detail, PaymentSummary } from "@/lib/payments/types";
import { ErrorState, LoadingState, Notice, PageHeader, primaryButton, secondaryButton } from "@/components/ui/states";
import { fetchPayment, formatDate, formatDateTime, formatMonth } from "./api";
import { PaymentApprovalDialog, PaymentRejectionDialog } from "./PaymentApprovalDialog";
import { EntryTypeBadge, PaymentStatusBadge } from "./PaymentStatusBadge";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#87938d]">{label}</dt>
      <dd className="mt-1 break-words text-sm text-[#173b34]">{children}</dd>
    </div>
  );
}

function LinkedRow({ buildingId, payment, currency }: { buildingId: string; payment: PaymentSummary; currency: string }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/buildings/${buildingId}/payments/${payment.id}`} className="font-mono text-sm font-semibold text-[#1c765a] hover:underline">#{payment.id}</Link>
        <EntryTypeBadge entryType={payment.entryType} />
        <PaymentStatusBadge status={payment.status} />
      </div>
      <span className="text-sm text-[#55635b]">
        {formatCents(payment.amountCents, currency)} · {formatDate(payment.paymentDate)} · {payment.createdByName}
      </span>
    </li>
  );
}

export default function PaymentDetails({ buildingId, buildingName, paymentId, notice }: { buildingId: string; buildingName: string; paymentId: string; notice?: string }) {
  const [payment, setPayment] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState(notice ?? "");
  const [dialog, setDialog] = useState<"approve" | "reject" | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setPayment(await fetchPayment(buildingId, paymentId));
    } catch (reason) {
      setError(errorMessage(reason, "The payment could not be loaded."));
    } finally {
      setLoading(false);
    }
  }, [buildingId, paymentId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data load (same pattern as share management)
    void load();
  }, [load]);

  const crumbs = [{ label: "My Buildings", href: "/dashboard/buildings" }, { label: buildingName }, { label: "Payments", href: `/buildings/${buildingId}/payments` }, { label: `#${paymentId}` }];

  if (loading && !payment) return <div className="space-y-6"><PageHeader crumbs={crumbs} title={`Payment #${paymentId}`} /><LoadingState label="Loading payment…" /></div>;
  if (error && !payment) return <div className="space-y-6"><PageHeader crumbs={crumbs} title={`Payment #${paymentId}`} /><ErrorState message={error} onRetry={load} /></div>;
  if (!payment) return null;

  const currency = payment.currencyCode;
  const isReversal = payment.entryType === "REVERSAL";
  const approvedReversal = payment.reversals.find((r) => r.status === "APPROVED");

  return (
    <div className="space-y-6">
      <PageHeader
        crumbs={crumbs}
        title={`${isReversal ? "Reversal" : "Payment"} #${payment.id}`}
        description={isReversal ? "A linked full reversal. Once approved it cancels the original payment's effect; both records stay in the history." : "Cash payment record. Approved payments can't be edited or deleted — corrections use a linked reversal."}
        action={
          <div className="flex flex-wrap gap-2">
            {payment.actions.approve && <button type="button" className={primaryButton} onClick={() => setDialog("approve")}>Approve</button>}
            {payment.permissions.canReview && payment.status === "PENDING" && !payment.actions.approve && (
              <span className="self-center text-xs text-[#896b33]">Another administrator must approve this entry.</span>
            )}
            {payment.actions.reject && <button type="button" className={`${secondaryButton} text-[#a2463c]`} onClick={() => setDialog("reject")}>Reject</button>}
            {payment.actions.reverse && <Link href={`/buildings/${buildingId}/payments/${payment.id}/reverse`} className={secondaryButton}>Request reversal</Link>}
          </div>
        }
      />

      {message && <Notice>{message}</Notice>}
      {error && <ErrorState message={error} onRetry={load} />}

      {approvedReversal && (
        <div role="status" className="rounded-lg border border-[#d8e1ee] bg-[#f3f6fb] px-4 py-3 text-sm text-[#3d5a80]">
          ↺ This payment was reversed by <Link className="font-semibold underline" href={`/buildings/${buildingId}/payments/${approvedReversal.id}`}>reversal #{approvedReversal.id}</Link>. It no longer counts towards the apartment&apos;s confirmed payments.
        </div>
      )}
      {payment.status === "REJECTED" && (
        <div role="status" className="rounded-lg border border-[#edd7d5] bg-[#fff8f7] px-4 py-3 text-sm text-[#a2463c]">
          This entry was rejected and has no effect on confirmed balances.
        </div>
      )}
      {payment.status === "PENDING" && (
        <div role="status" className="rounded-lg border border-[#ece3cf] bg-[#fbf7ee] px-4 py-3 text-sm text-[#896b33]">
          Waiting for approval. Until it is approved this entry doesn&apos;t change the apartment&apos;s confirmed balance.
        </div>
      )}

      <section className="rounded-xl border border-[#e4e9e6] p-5">
        <div className="flex flex-wrap items-center gap-2">
          <PaymentStatusBadge status={payment.status} />
          <EntryTypeBadge entryType={payment.entryType} />
        </div>
        <dl className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Payment ID">#{payment.id}</Field>
          <Field label="Apartment">{payment.apartmentNumber}</Field>
          <Field label="Amount"><span className="text-lg font-semibold tabular-nums">{isReversal ? "−" : ""}{formatCents(payment.amountCents, currency)}</span></Field>
          <Field label="Payment method">Cash</Field>
          <Field label="Payment date">{formatDate(payment.paymentDate)}</Field>
          <Field label="Recorded by">{payment.createdByName}</Field>
          <Field label="Created">{formatDateTime(payment.createdAt)}</Field>
          <Field label="Reviewed by">{payment.reviewedByName ?? "—"}</Field>
          <Field label="Reviewed">{formatDateTime(payment.reviewedAt)}</Field>
          {payment.originalPayment && (
            <Field label="Original payment">
              <Link href={`/buildings/${buildingId}/payments/${payment.originalPayment.id}`} className="font-semibold text-[#1c765a] hover:underline">#{payment.originalPayment.id}</Link>
            </Field>
          )}
          {payment.correctionReason && <Field label="Correction reason">{payment.correctionReason}</Field>}
          {payment.rejectionReason && <Field label="Rejection reason">{payment.rejectionReason}</Field>}
          {payment.approvalReason && <Field label="Self-approval reason">{payment.approvalReason}</Field>}
          <Field label="Notes">{payment.notes || "—"}</Field>
        </dl>
      </section>

      <section>
        <h2 className="text-base font-semibold text-[#173b34]">Allocations</h2>
        <div className="mt-3 overflow-x-auto rounded-xl border border-[#e4e9e6]">
          <table className="w-full min-w-[420px] text-left text-sm">
            <thead className="bg-[#f8faf9] text-[11px] font-semibold uppercase tracking-wide text-[#87938d]">
              <tr>
                <th scope="col" className="px-4 py-3">Billing month</th>
                <th scope="col" className="px-4 py-3 text-right">Original due</th>
                <th scope="col" className="px-4 py-3 text-right">{isReversal ? "Restored" : "Allocated"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef1ef]">
              {payment.allocations.map((line) => (
                <tr key={line.id}>
                  <td className="px-4 py-3">{formatMonth(line.billingMonth)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{formatCents(line.dueAmountCents, currency)}</td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatCents(line.amountCents, currency)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-[#fbfcfb] text-sm font-semibold">
              <tr>
                <td className="px-4 py-3" colSpan={2}>Total</td>
                <td className="px-4 py-3 text-right tabular-nums">{formatCents(payment.allocations.reduce((s, l) => s + BigInt(l.amountCents), BigInt(0)), currency)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {payment.reversals.length > 0 && (
        <section>
          <h2 className="text-base font-semibold text-[#173b34]">Linked reversals</h2>
          <ul className="mt-2 divide-y divide-[#eef1ef] rounded-xl border border-[#e4e9e6] px-4">
            {payment.reversals.map((r) => <LinkedRow key={r.id} buildingId={buildingId} payment={r} currency={currency} />)}
          </ul>
        </section>
      )}

      {dialog === "approve" && (
        <PaymentApprovalDialog
          buildingId={buildingId}
          payment={payment}
          onClose={() => setDialog(null)}
          onDone={(updated) => {
            setDialog(null);
            setPayment(updated);
            setMessage(`${isReversal ? "Reversal" : "Payment"} approved.`);
          }}
        />
      )}
      {dialog === "reject" && (
        <PaymentRejectionDialog
          buildingId={buildingId}
          payment={payment}
          onClose={() => setDialog(null)}
          onDone={(updated) => {
            setDialog(null);
            setPayment(updated);
            setMessage(`${isReversal ? "Reversal" : "Payment"} rejected.`);
          }}
        />
      )}
    </div>
  );
}
