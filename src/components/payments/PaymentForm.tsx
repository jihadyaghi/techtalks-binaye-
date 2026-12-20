"use client";
// /buildings/:buildingId/payments/new — record a cash payment with FIFO or manual allocation (BIN-18).
// The browser only proposes; the server recalculates and validates every allocation.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ApiRequestError, errorMessage } from "@/lib/api/frontend-client";
import { centsToInput, formatCents, MAX_PAYMENT_CENTS, parseMoneyInput } from "@/lib/payments/money";
import type { AllocationMode, ApartmentFinancialSummary, PaymentPreview } from "@/lib/payments/types";
import { ErrorState, LoadingState, PageHeader, primaryButton, secondaryButton } from "@/components/ui/states";
import { fetchOutstandingDues, formatMonth, newRequestKey, previewPayment, recordPayment, todayLocal, type PaymentDraft } from "./api";
import PaymentAllocationTable from "./PaymentAllocationTable";
import { SettlementBadge } from "./PaymentStatusBadge";

const field = "mt-1 h-11 w-full rounded-lg border bg-white px-3 text-sm text-[#173b34] focus:outline-none focus:ring-2";
const ok = "border-[#dce6df] focus:border-[#1c765a] focus:ring-[#1c765a]/20";
const bad = "border-[#e2b7b1] focus:ring-[#a2463c]/20";

function balanceLabel(cents: string, currency: string) {
  const value = BigInt(cents);
  if (value < BigInt(0)) return { label: "Credit", value: formatCents(-value, currency) };
  return { label: value === BigInt(0) ? "Settled" : "Outstanding", value: formatCents(value, currency) };
}

function Summary({ summary }: { summary: ApartmentFinancialSummary }) {
  const balance = balanceLabel(summary.balanceCents, summary.currencyCode);
  const items = [
    { label: "Apartment", value: summary.apartmentNumber },
    { label: "Total issued dues", value: formatCents(summary.totalIssuedCents, summary.currencyCode) },
    { label: "Confirmed payments", value: formatCents(summary.totalConfirmedPaidCents, summary.currencyCode) },
    { label: `Current ${balance.label.toLowerCase()}`, value: balance.value },
  ];
  return (
    <div className="rounded-xl border border-[#e4e9e6] bg-[#fbfcfb] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-[#2b4339]">Confirmed financial position</p>
        <SettlementBadge status={summary.settlementStatus} />
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {items.map((item) => (
          <div key={item.label}>
            <dt className="text-[11px] uppercase tracking-wide text-[#87938d]">{item.label}</dt>
            <dd className="mt-1 text-base font-semibold tabular-nums text-[#173b34]">{item.value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-xs text-[#7c8981]">
        Payable now: <strong className="text-[#173b34]">{formatCents(summary.payableCents, summary.currencyCode)}</strong>
        {BigInt(summary.pendingPaymentsCents) > BigInt(0) && (
          <> · {formatCents(summary.pendingPaymentsCents, summary.currencyCode)} in pending payments is not counted until approved</>
        )}
      </p>
    </div>
  );
}

export default function PaymentForm({ buildingId, buildingName, apartments, currencyCode, initialApartmentId }: { buildingId: string; buildingName: string; apartments: { id: string; apartmentNumber: string; status: string }[]; currencyCode: string; initialApartmentId?: string }) {
  const router = useRouter();
  const [apartmentId, setApartmentId] = useState(initialApartmentId && apartments.some((a) => a.id === initialApartmentId) ? initialApartmentId : "");
  const [amount, setAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState(todayLocal);
  const [notes, setNotes] = useState("");
  const [mode, setMode] = useState<AllocationMode>("FIFO");
  const [manual, setManual] = useState<Record<string, string>>({});
  // Async results are stored with the key they belong to, so stale answers are ignored by derivation.
  const [summaryState, setSummaryState] = useState<{ apartmentId: string; summary?: ApartmentFinancialSummary; error?: string } | null>(null);
  const [previewState, setPreviewState] = useState<{ key: string; preview?: PaymentPreview; error?: string } | null>(null);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [reviewedKey, setReviewedKey] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<{ key: string; message: string } | null>(null);
  // One idempotency key per draft: retrying the same draft reuses it, any change gets a new one.
  const requestKey = useRef<{ draftKey: string; key: string } | null>(null);

  const amountCents = useMemo(() => (amount.trim() ? parseMoneyInput(amount) : null), [amount]);
  const amountError = !amount.trim() ? "Enter the cash amount received." : amountCents === null ? "Enter a valid amount such as 1250 or 1,250.50 (a comma only separates thousands)." : amountCents <= BigInt(0) ? "The amount must be greater than zero." : amountCents > MAX_PAYMENT_CENTS ? "The payment amount is too large." : "";
  const dateError = !paymentDate ? "Choose the payment date." : paymentDate > todayLocal() ? "The payment date can't be in the future." : "";
  const apartmentError = apartmentId ? "" : "Choose an apartment.";

  const manualLines = useMemo(() => {
    const lines: { apartmentDueId: string; amountCents: string }[] = [];
    let invalid = false;
    for (const [id, raw] of Object.entries(manual)) {
      if (!raw.trim()) continue;
      const cents = parseMoneyInput(raw);
      if (cents === null) invalid = true;
      else if (cents > BigInt(0)) lines.push({ apartmentDueId: id, amountCents: cents.toString() });
    }
    return { lines, invalid };
  }, [manual]);
  const manualTotal = manualLines.lines.reduce((sum, line) => sum + BigInt(line.amountCents), BigInt(0));

  const draft: PaymentDraft | null =
    apartmentId && amountCents && !amountError && !dateError
      ? {
          apartmentId,
          amountCents: amountCents.toString(),
          paymentDate,
          paymentMethod: "CASH",
          notes: notes.trim(),
          allocationMode: mode,
          ...(mode === "MANUAL" ? { allocations: manualLines.lines } : {}),
        }
      : null;
  const draftKey = draft ? JSON.stringify(draft) : "";

  const reviewing = reviewedKey !== null && reviewedKey === draftKey;
  const summary = summaryState?.apartmentId === apartmentId ? (summaryState.summary ?? null) : null;
  const summaryError = summaryState?.apartmentId === apartmentId ? (summaryState.error ?? "") : "";
  const loadingSummary = Boolean(apartmentId) && summaryState?.apartmentId !== apartmentId;
  const previewWanted = Boolean(draft && summary) && !(mode === "MANUAL" && (manualLines.invalid || manualLines.lines.length === 0));
  const current = previewWanted && previewState?.key === draftKey ? previewState : null;
  const preview = current?.preview ?? null;
  const previewError = current?.error ?? "";
  const previewing = previewWanted && previewState?.key !== draftKey;
  const shownSubmitError = submitError?.key === draftKey ? submitError.message : "";

  // Load the apartment's issued dues and confirmed balance.
  useEffect(() => {
    if (!apartmentId) return;
    const controller = new AbortController();
    fetchOutstandingDues(buildingId, apartmentId, controller.signal)
      .then((result) => setSummaryState({ apartmentId, summary: result }))
      .catch((reason) => {
        if ((reason as Error).name !== "AbortError") setSummaryState({ apartmentId, error: errorMessage(reason, "The apartment's dues could not be loaded.") });
      });
    return () => controller.abort();
  }, [buildingId, apartmentId]);

  // Server preview (FIFO proposal, or validation of manual allocations).
  useEffect(() => {
    if (!previewWanted || !draft) return;
    const key = draftKey;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      previewPayment(buildingId, draft, controller.signal)
        .then((result) => setPreviewState({ key, preview: result }))
        .catch((reason) => {
          if ((reason as Error).name !== "AbortError") setPreviewState({ key, error: errorMessage(reason, "The allocation could not be previewed.") });
        });
    }, 300);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- draftKey captures every draft field
  }, [buildingId, draftKey, previewWanted]);

  function switchMode(next: AllocationMode) {
    if (next === mode) return;
    if (next === "MANUAL") {
      // Start manual editing from the current FIFO proposal.
      const seeded: Record<string, string> = {};
      for (const line of preview?.allocations ?? []) seeded[line.apartmentDueId] = centsToInput(line.amountCents);
      setManual(seeded);
    }
    setMode(next);
  }

  const shownAllocations: Record<string, string> =
    mode === "MANUAL" ? manual : Object.fromEntries((preview?.allocations ?? []).map((line) => [line.apartmentDueId, centsToInput(line.amountCents)]));

  const formValid = !amountError && !dateError && !apartmentError && Boolean(preview) && !previewError && !previewing;

  async function submit() {
    if (!draft || !formValid || submitting) return;
    if (requestKey.current?.draftKey !== draftKey) requestKey.current = { draftKey, key: newRequestKey() };
    setSubmitting(true);
    setSubmitError(null);
    try {
      const payment = await recordPayment(buildingId, draft, requestKey.current.key);
      router.push(`/buildings/${buildingId}/payments/${payment.id}?recorded=1`);
    } catch (reason) {
      setSubmitError({ key: draftKey, message: errorMessage(reason, "The payment could not be recorded.") });
      // A validation or conflict answer means the draft must change; a network error can be retried with the same key.
      if (reason instanceof ApiRequestError && reason.status >= 400 && reason.status < 500) requestKey.current = null;
      setSubmitting(false);
    }
  }

  const show = (key: string, error: string) => (touched[key] ? error : "");

  return (
    <div className="space-y-6">
      <PageHeader
        crumbs={[{ label: "My Buildings", href: "/dashboard/buildings" }, { label: buildingName }, { label: "Payments", href: `/buildings/${buildingId}/payments` }, { label: "Record payment" }]}
        title="Record cash payment"
        description="New payments are saved as pending and only change the apartment's confirmed balance after a building administrator approves them."
      />

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setTouched({ apartment: true, amount: true, date: true });
          if (formValid) setReviewedKey(draftKey);
        }}
        className="space-y-6"
      >
        <section className="grid grid-cols-1 gap-4 rounded-xl border border-[#e4e9e6] p-5 sm:grid-cols-2">
          <label className="block">
            <span className="text-sm font-medium text-[#2b4339]">Apartment <span className="text-[#a2463c]">*</span></span>
            <select
              value={apartmentId}
              onChange={(e) => {
                setApartmentId(e.target.value);
                setManual({});
              }}
              onBlur={() => setTouched((t) => ({ ...t, apartment: true }))}
              className={`${field} ${show("apartment", apartmentError) ? bad : ok}`}
              aria-invalid={Boolean(show("apartment", apartmentError))}
            >
              <option value="">Select an apartment</option>
              {apartments.map((apartment) => (
                <option key={apartment.id} value={apartment.id}>
                  Apartment {apartment.apartmentNumber}
                  {apartment.status !== "ACTIVE" ? ` (${apartment.status.toLowerCase()})` : ""}
                </option>
              ))}
            </select>
            {show("apartment", apartmentError) && <span className="mt-1 block text-xs text-[#a2463c]">{apartmentError}</span>}
          </label>

          <label className="block">
            <span className="text-sm font-medium text-[#2b4339]">Amount ({currencyCode}) <span className="text-[#a2463c]">*</span></span>
            <input
              inputMode="decimal"
              value={amount}
              placeholder="0.00"
              onChange={(e) => setAmount(e.target.value)}
              onBlur={() => setTouched((t) => ({ ...t, amount: true }))}
              className={`${field} tabular-nums ${show("amount", amountError) ? bad : ok}`}
              aria-invalid={Boolean(show("amount", amountError))}
            />
            {show("amount", amountError) && <span className="mt-1 block text-xs text-[#a2463c]">{amountError}</span>}
          </label>

          <label className="block">
            <span className="text-sm font-medium text-[#2b4339]">Payment date <span className="text-[#a2463c]">*</span></span>
            <input
              type="date"
              value={paymentDate}
              max={todayLocal()}
              onChange={(e) => setPaymentDate(e.target.value)}
              onBlur={() => setTouched((t) => ({ ...t, date: true }))}
              className={`${field} ${show("date", dateError) ? bad : ok}`}
              aria-invalid={Boolean(show("date", dateError))}
            />
            {show("date", dateError) && <span className="mt-1 block text-xs text-[#a2463c]">{dateError}</span>}
          </label>

          <div>
            <span className="text-sm font-medium text-[#2b4339]">Payment method</span>
            <p className={`${field} ${ok} flex items-center bg-[#f8faf9] text-[#55635b]`}>Cash</p>
          </div>

          <label className="block sm:col-span-2">
            <span className="text-sm font-medium text-[#2b4339]">Notes <span className="font-normal text-[#87938d]">(optional)</span></span>
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} rows={2} className={`${field} h-auto py-2 ${ok}`} />
          </label>
        </section>

        {apartmentId && (
          <section className="space-y-4">
            {loadingSummary && <LoadingState label="Loading issued dues…" />}
            {summaryError && <ErrorState message={summaryError} />}
            {summary && !loadingSummary && (
              <>
                <Summary summary={summary} />

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-base font-semibold text-[#173b34]">Payment allocation</h2>
                  <div role="radiogroup" aria-label="Allocation method" className="inline-flex rounded-lg border border-[#dce6df] p-1">
                    {(["FIFO", "MANUAL"] as const).map((option) => (
                      <button
                        key={option}
                        type="button"
                        role="radio"
                        aria-checked={mode === option}
                        onClick={() => switchMode(option)}
                        className={`rounded-md px-3 py-1.5 text-xs font-semibold ${mode === option ? "bg-[#1c765a] text-white" : "text-[#456952] hover:bg-[#f1f6f3]"}`}
                      >
                        {option === "FIFO" ? "Oldest first (FIFO)" : "Manual"}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="text-xs text-[#7c8981]">
                  {mode === "FIFO"
                    ? "The payment is applied to the oldest outstanding dues first. Switch to manual to adjust it."
                    : "Enter how much of the payment goes to each due. The total must equal the payment amount exactly."}
                </p>

                <PaymentAllocationTable
                  dues={summary.dues}
                  currencyCode={currencyCode}
                  values={shownAllocations}
                  editable={mode === "MANUAL"}
                  onChange={(id, value) => setManual((m) => ({ ...m, [id]: value }))}
                />

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e4e9e6] bg-white p-4 text-sm">
                  <div>
                    <p className="text-[#7c8981]">
                      Total allocated:{" "}
                      <strong className="tabular-nums text-[#173b34]">
                        {formatCents(mode === "MANUAL" ? manualTotal : BigInt(preview?.totalAllocatedCents ?? "0"), currencyCode)}
                      </strong>
                      {amountCents && amountCents > BigInt(0) && <> of {formatCents(amountCents, currencyCode)}</>}
                    </p>
                    {preview && (
                      <p className="mt-1 text-[#7c8981]">
                        Projected balance after approval:{" "}
                        <strong className="tabular-nums text-[#173b34]">
                          {(() => {
                            const b = balanceLabel(preview.projectedBalanceCents, currencyCode);
                            return `${b.value} ${b.label.toLowerCase()}`;
                          })()}
                        </strong>
                      </p>
                    )}
                  </div>
                  {mode === "MANUAL" && (
                    <button type="button" className={secondaryButton} onClick={() => switchMode("FIFO")}>
                      Reset to FIFO
                    </button>
                  )}
                </div>

                {previewing && <p className="text-xs text-[#7c8981]" role="status">Checking allocation…</p>}
                {previewError && <p role="alert" className="rounded-lg border border-[#edd7d5] bg-[#fff8f7] px-3 py-2 text-sm text-[#a2463c]">{previewError}</p>}
              </>
            )}
          </section>
        )}

        {reviewing && preview && (
          <section aria-labelledby="confirm-title" className="rounded-xl border-2 border-[#1c765a] bg-[#f3faf5] p-5">
            <h2 id="confirm-title" className="text-base font-semibold text-[#173b34]">Confirm payment</h2>
            <p className="mt-1 text-sm text-[#55635b]">
              {formatCents(preview.amountCents, currencyCode)} in cash from apartment {preview.summary.apartmentNumber} on {paymentDate}, allocated to:
            </p>
            <ul className="mt-3 space-y-1 text-sm">
              {preview.allocations.map((line) => (
                <li key={line.apartmentDueId} className="flex justify-between gap-4">
                  <span>{formatMonth(line.billingMonth)}</span>
                  <span className="font-semibold tabular-nums">{formatCents(line.amountCents, currencyCode)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-[#55635b]">The payment will be saved as pending until a building administrator approves it.</p>
            {shownSubmitError && <p role="alert" className="mt-3 rounded-lg border border-[#edd7d5] bg-white px-3 py-2 text-sm text-[#a2463c]">{shownSubmitError}</p>}
            <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" className={secondaryButton} disabled={submitting} onClick={() => setReviewedKey(null)}>Back to edit</button>
              <button type="button" className={primaryButton} disabled={submitting} onClick={submit}>
                {submitting ? "Saving…" : "Submit for approval"}
              </button>
            </div>
          </section>
        )}

        {!reviewing && (
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Link href={`/buildings/${buildingId}/payments`} className={secondaryButton}>Cancel</Link>
            <button type="submit" className={primaryButton} disabled={previewing || Boolean(previewError)}>Review payment</button>
          </div>
        )}
      </form>
    </div>
  );
}
