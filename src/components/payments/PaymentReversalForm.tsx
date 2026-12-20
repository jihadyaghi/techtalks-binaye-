"use client";
// /buildings/:buildingId/payments/:paymentId/reverse — request a linked full reversal of an approved payment.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { errorMessage } from "@/lib/api/frontend-client";
import { formatCents } from "@/lib/payments/money";
import type { PaymentDetail } from "@/lib/payments/types";
import { AccessNotice, ErrorState, LoadingState, PageHeader, primaryButton, secondaryButton } from "@/components/ui/states";
import { fetchPayment, formatDate, formatMonth, newRequestKey, requestReversal } from "./api";

const REASON_MIN = 5;

export default function PaymentReversalForm({ buildingId, buildingName, paymentId }: { buildingId: string; buildingName: string; paymentId: string }) {
  const router = useRouter();
  const [payment, setPayment] = useState<PaymentDetail | null>(null);
  const [loadError, setLoadError] = useState("");
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const key = useRef("");

  useEffect(() => {
    key.current = newRequestKey();
    fetchPayment(buildingId, paymentId)
      .then(setPayment)
      .catch((reasonError) => setLoadError(errorMessage(reasonError, "The payment could not be loaded.")));
  }, [buildingId, paymentId]);

  const crumbs = [
    { label: "My Buildings", href: "/dashboard/buildings" },
    { label: buildingName },
    { label: "Payments", href: `/buildings/${buildingId}/payments` },
    { label: `#${paymentId}`, href: `/buildings/${buildingId}/payments/${paymentId}` },
    { label: "Reverse" },
  ];
  const header = <PageHeader crumbs={crumbs} title={`Reverse payment #${paymentId}`} description="A full reversal cancels the original payment's financial effect once an administrator approves it. Both records stay in the history." />;

  if (loadError) return <div className="space-y-6">{header}<ErrorState message={loadError} /></div>;
  if (!payment) return <div className="space-y-6">{header}<LoadingState label="Loading payment…" /></div>;

  if (!payment.actions.reverse) {
    const why = !payment.permissions.canRequestReversal
      ? "Only treasurers can request payment reversals."
      : payment.entryType === "REVERSAL"
        ? "A reversal entry can't itself be reversed."
        : payment.status !== "APPROVED"
          ? "Only approved payments can be reversed. Pending payments can be rejected instead."
          : "This payment already has a pending or approved reversal.";
    return (
      <div className="space-y-6">
        {header}
        <AccessNotice title="This payment can't be reversed" message={why} backHref={`/buildings/${buildingId}/payments/${paymentId}`} backLabel="Back to payment" />
      </div>
    );
  }

  const currency = payment.currencyCode;
  const valid = reason.trim().length >= REASON_MIN;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (!valid || !confirmed || busy) return;
    setBusy(true);
    setError("");
    try {
      const reversal = await requestReversal(buildingId, paymentId, reason.trim(), key.current);
      router.push(`/buildings/${buildingId}/payments/${reversal.id}?requested=1`);
    } catch (reasonError) {
      setError(errorMessage(reasonError, "The reversal could not be requested."));
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {header}
      <form noValidate onSubmit={submit} className="space-y-6">
        <section className="rounded-xl border border-[#e4e9e6] p-5">
          <h2 className="text-base font-semibold text-[#173b34]">Original approved payment</h2>
          <dl className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div><dt className="text-[11px] uppercase tracking-wide text-[#87938d]">Apartment</dt><dd className="mt-1 font-semibold">{payment.apartmentNumber}</dd></div>
            <div><dt className="text-[11px] uppercase tracking-wide text-[#87938d]">Amount</dt><dd className="mt-1 font-semibold tabular-nums">{formatCents(payment.amountCents, currency)}</dd></div>
            <div><dt className="text-[11px] uppercase tracking-wide text-[#87938d]">Payment date</dt><dd className="mt-1">{formatDate(payment.paymentDate)}</dd></div>
            <div><dt className="text-[11px] uppercase tracking-wide text-[#87938d]">Approved by</dt><dd className="mt-1">{payment.reviewedByName ?? "—"}</dd></div>
          </dl>
          <h3 className="mt-5 text-[11px] font-semibold uppercase tracking-wide text-[#87938d]">Original allocations → effect of the reversal</h3>
          <ul className="mt-2 divide-y divide-[#eef1ef] text-sm">
            {payment.allocations.map((line) => (
              <li key={line.id} className="flex justify-between gap-4 py-2">
                <span>{formatMonth(line.billingMonth)}</span>
                <span className="tabular-nums">
                  {formatCents(line.amountCents, currency)} paid → <strong className="text-[#3d5a80]">+{formatCents(line.amountCents, currency)} outstanding again</strong>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-4 rounded-lg border border-[#d8e1ee] bg-[#f3f6fb] px-3 py-2 text-sm text-[#3d5a80]">
            After approval the apartment&apos;s confirmed balance goes from {formatCents(payment.balance.currentBalanceCents, currency)} to{" "}
            {formatCents(BigInt(payment.balance.currentBalanceCents) + BigInt(payment.amountCents), currency)}. Record the correct payment separately if needed. Partial reversals are not supported.
          </p>
        </section>

        <section className="rounded-xl border border-[#e4e9e6] p-5">
          <label htmlFor="correction-reason" className="text-sm font-medium text-[#2b4339]">Correction reason <span className="text-[#a2463c]">*</span></label>
          <textarea
            id="correction-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            onBlur={() => setTouched(true)}
            rows={3}
            maxLength={2000}
            aria-invalid={touched && !valid}
            className="mt-2 w-full rounded-lg border border-[#dce6df] px-3 py-2 text-sm focus:border-[#1c765a] focus:outline-none focus:ring-2 focus:ring-[#1c765a]/20"
            placeholder="e.g. Recorded $80.00 but $50.00 was actually received."
          />
          {touched && !valid && <p className="mt-1 text-xs text-[#a2463c]">Explain the correction in at least {REASON_MIN} characters.</p>}
          <label className="mt-4 flex items-start gap-3 text-sm text-[#2b4339]">
            <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#1c765a]" />
            <span>I understand this requests a full reversal of {formatCents(payment.amountCents, currency)} that a building administrator must approve.</span>
          </label>
        </section>

        {error && <p role="alert" className="rounded-lg border border-[#edd7d5] bg-[#fff8f7] px-3 py-2 text-sm text-[#a2463c]">{error}</p>}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Link href={`/buildings/${buildingId}/payments/${paymentId}`} className={secondaryButton}>Cancel</Link>
          <button type="submit" disabled={busy || !confirmed} className={primaryButton}>{busy ? "Submitting…" : "Request reversal"}</button>
        </div>
      </form>
    </div>
  );
}
