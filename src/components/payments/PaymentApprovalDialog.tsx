"use client";
// Approval and rejection dialogs for pending payments and reversals (Building Admins).
// The server re-checks everything; these dialogs make the financial effect explicit first.
import { useState } from "react";
import { errorMessage } from "@/lib/api/frontend-client";
import { formatCents } from "@/lib/payments/money";
import type { PaymentDetail } from "@/lib/payments/types";
import { primaryButton, secondaryButton } from "@/components/ui/states";
import { approvePayment, formatDate, formatMonth, rejectPayment } from "./api";
import Dialog from "./Dialog";

const REASON_MIN = 5;

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 text-sm">
      <dt className="text-[#7c8981]">{label}</dt>
      <dd className="text-right font-medium text-[#173b34]">{children}</dd>
    </div>
  );
}

function balanceText(cents: string, currency: string) {
  const value = BigInt(cents);
  if (value < BigInt(0)) return `${formatCents(-value, currency)} credit`;
  if (value === BigInt(0)) return "Settled";
  return `${formatCents(value, currency)} outstanding`;
}

export function PaymentApprovalDialog({ buildingId, payment, onClose, onDone }: { buildingId: string; payment: PaymentDetail; onClose: () => void; onDone: (updated: PaymentDetail) => void }) {
  const [confirmed, setConfirmed] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const isReversal = payment.entryType === "REVERSAL";
  const selfApproval = payment.selfApproval.isRecorder;
  const blocked = selfApproval && payment.selfApproval.otherApproverAvailable;
  const reasonOk = !selfApproval || reason.trim().length >= REASON_MIN;
  const currency = payment.currencyCode;

  async function submit() {
    if (!confirmed || !reasonOk || busy || blocked) return;
    setBusy(true);
    setError("");
    try {
      onDone(await approvePayment(buildingId, payment.id, selfApproval ? reason.trim() : undefined));
    } catch (reasonError) {
      setError(errorMessage(reasonError, "The entry could not be approved."));
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={isReversal ? `Approve reversal #${payment.id}` : `Approve payment #${payment.id}`}
      description={isReversal ? "Approving restores the original payment's amount to the apartment's outstanding balance." : "Approving reduces the apartment's confirmed outstanding balance."}
      onClose={onClose}
      busy={busy}
    >
      <dl className="divide-y divide-[#eef1ef] rounded-xl border border-[#e4e9e6] px-4">
        <Row label="Apartment">{payment.apartmentNumber}</Row>
        <Row label="Amount">{formatCents(payment.amountCents, currency)}</Row>
        <Row label="Payment date">{formatDate(payment.paymentDate)}</Row>
        {isReversal && payment.originalPayment && <Row label="Reverses">Payment #{payment.originalPayment.id}</Row>}
        <Row label="Current balance">{balanceText(payment.balance.currentBalanceCents, currency)}</Row>
        <Row label="After approval">{balanceText(payment.balance.projectedBalanceCents, currency)}</Row>
      </dl>

      <div className="mt-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-[#87938d]">Allocations</p>
        <ul className="mt-2 space-y-1 text-sm">
          {payment.allocations.map((line) => (
            <li key={line.id} className="flex justify-between gap-4">
              <span className="text-[#55635b]">{formatMonth(line.billingMonth)}</span>
              <span className="font-medium">{isReversal ? "+" : "−"}{formatCents(line.amountCents, currency)}</span>
            </li>
          ))}
        </ul>
      </div>

      {blocked && (
        <p role="alert" className="mt-4 rounded-lg border border-[#ece3cf] bg-[#fbf7ee] px-3 py-2 text-sm text-[#896b33]">
          You recorded this entry. Another building administrator is available and must approve it.
        </p>
      )}

      {selfApproval && !blocked && (
        <div className="mt-4">
          <label htmlFor="self-approval-reason" className="text-sm font-medium text-[#2b4339]">
            Self-approval reason <span className="text-[#a2463c]">*</span>
          </label>
          <p className="mt-1 text-xs text-[#7c8981]">You recorded this entry and no other administrator is available. Your reason is kept in the audit history.</p>
          <textarea
            id="self-approval-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={2000}
            rows={3}
            aria-invalid={reason.length > 0 && !reasonOk}
            className="mt-2 w-full rounded-lg border border-[#dce6df] px-3 py-2 text-sm focus:border-[#1c765a] focus:outline-none focus:ring-2 focus:ring-[#1c765a]/20"
          />
          {reason.length > 0 && !reasonOk && <p className="mt-1 text-xs text-[#a2463c]">Enter at least {REASON_MIN} characters.</p>}
        </div>
      )}

      {!blocked && (
        <label className="mt-4 flex items-start gap-3 text-sm text-[#2b4339]">
          <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#1c765a]" />
          <span>I have checked the cash received and the allocations, and I confirm this approval. Approved entries can&apos;t be edited or deleted.</span>
        </label>
      )}

      {error && <p role="alert" className="mt-4 rounded-lg border border-[#edd7d5] bg-[#fff8f7] px-3 py-2 text-sm text-[#a2463c]">{error}</p>}

      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" onClick={onClose} disabled={busy} className={secondaryButton}>Cancel</button>
        {!blocked && (
          <button type="button" onClick={submit} disabled={!confirmed || !reasonOk || busy} className={primaryButton}>
            {busy ? "Approving…" : isReversal ? "Approve reversal" : "Approve payment"}
          </button>
        )}
      </div>
    </Dialog>
  );
}

export function PaymentRejectionDialog({ buildingId, payment, onClose, onDone }: { buildingId: string; payment: PaymentDetail; onClose: () => void; onDone: (updated: PaymentDetail) => void }) {
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const valid = reason.trim().length >= REASON_MIN;
  const isReversal = payment.entryType === "REVERSAL";

  async function submit() {
    setTouched(true);
    if (!valid || busy) return;
    setBusy(true);
    setError("");
    try {
      onDone(await rejectPayment(buildingId, payment.id, reason.trim()));
    } catch (reasonError) {
      setError(errorMessage(reasonError, "The entry could not be rejected."));
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={isReversal ? `Reject reversal #${payment.id}` : `Reject payment #${payment.id}`}
      description={isReversal ? "The original payment stays approved and keeps its effect." : "Rejected payments never affect the apartment's confirmed balance."}
      onClose={onClose}
      busy={busy}
    >
      <dl className="divide-y divide-[#eef1ef] rounded-xl border border-[#e4e9e6] px-4">
        <Row label="Apartment">{payment.apartmentNumber}</Row>
        <Row label="Amount">{formatCents(payment.amountCents, payment.currencyCode)}</Row>
        <Row label="Payment date">{formatDate(payment.paymentDate)}</Row>
        <Row label="Recorded by">{payment.createdByName}</Row>
      </dl>
      <label htmlFor="rejection-reason" className="mt-4 block text-sm font-medium text-[#2b4339]">
        Rejection reason <span className="text-[#a2463c]">*</span>
      </label>
      <textarea
        id="rejection-reason"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        onBlur={() => setTouched(true)}
        maxLength={2000}
        rows={3}
        aria-invalid={touched && !valid}
        aria-describedby="rejection-reason-help"
        className="mt-2 w-full rounded-lg border border-[#dce6df] px-3 py-2 text-sm focus:border-[#1c765a] focus:outline-none focus:ring-2 focus:ring-[#1c765a]/20"
      />
      <p id="rejection-reason-help" className={`mt-1 text-xs ${touched && !valid ? "text-[#a2463c]" : "text-[#7c8981]"}`}>
        {touched && !valid ? `Enter a reason of at least ${REASON_MIN} characters.` : "The recorder will see this reason."}
      </p>
      {error && <p role="alert" className="mt-4 rounded-lg border border-[#edd7d5] bg-[#fff8f7] px-3 py-2 text-sm text-[#a2463c]">{error}</p>}
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" onClick={onClose} disabled={busy} className={secondaryButton}>Cancel</button>
        <button type="button" onClick={submit} disabled={busy || (touched && !valid)} className={`${primaryButton} bg-[#a2463c] hover:bg-[#8f3b32] focus-visible:ring-[#a2463c]`}>
          {busy ? "Rejecting…" : "Reject"}
        </button>
      </div>
    </Dialog>
  );
}

export default PaymentApprovalDialog;
