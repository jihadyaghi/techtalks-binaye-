"use client";

// /buildings/:buildingId/dues/:batchId — one dues run (BIN-17).
// Building Admin can issue or reject a DRAFT. Issued and rejected runs are read-only.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ApiRequestError, apiRequest, errorMessage } from "@/lib/api/frontend-client";
import type { DuesBatchDetail, DuesPermissions } from "@/lib/dues/types";
import { ErrorState, LoadingState, PageHeader, primaryButton, secondaryButton } from "@/components/ui/states";
import { AllocationTable, ExpenseTable } from "./DuesWorkspace";
import { STATUS_LABELS, STATUS_STYLES, dateLabel, formatMoney, monthLabel, runLabel } from "./format";

type Detail = { permissions: DuesPermissions; batch: DuesBatchDetail };

export default function DuesBatchDetails({ buildingId, buildingName, batchId }: { buildingId: string; buildingName: string; batchId: string }) {
  const [data, setData] = useState<Detail | null>(null);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<"issue" | "reject" | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState("");

  const load = useCallback(async () => {
    setLoadError("");
    try {
      setData(await apiRequest<Detail>(`/api/buildings/${buildingId}/dues/${batchId}`));
    } catch (error) {
      setLoadError(errorMessage(error, "Couldn't load this dues run."));
    }
  }, [buildingId, batchId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data load
    void load();
  }, [load]);

  async function issue() {
    if (!data) return;
    const confirmed = window.confirm(
      `Issue ${formatMoney(data.batch.totalCents, data.batch.currencyCode)} of dues for ${monthLabel(data.batch.billingMonth)}? Issued dues are final and can't be edited.`,
    );
    if (!confirmed) return;
    setBusy("issue");
    setActionError("");
    try {
      const batch = await apiRequest<DuesBatchDetail>(`/api/buildings/${buildingId}/dues/${batchId}/issue`, { method: "POST", body: "{}" });
      setData({ ...data, batch });
      setNotice("Dues issued. Apartments can now be billed for these amounts.");
    } catch (error) {
      setActionError(errorMessage(error, "Couldn't issue these dues."));
    } finally {
      setBusy(null);
    }
  }

  async function reject() {
    if (!data) return;
    if (!reason.trim()) {
      setReasonError("A reason is required.");
      return;
    }
    setBusy("reject");
    setActionError("");
    setReasonError("");
    try {
      const batch = await apiRequest<DuesBatchDetail>(`/api/buildings/${buildingId}/dues/${batchId}/reject`, {
        method: "POST",
        body: JSON.stringify({ reason: reason.trim() }),
      });
      setData({ ...data, batch });
      setRejecting(false);
      setNotice("Draft rejected. Its expenses can be included in a new draft.");
    } catch (error) {
      if (error instanceof ApiRequestError && error.fieldErrors?.reason) setReasonError(error.fieldErrors.reason);
      setActionError(errorMessage(error, "Couldn't reject this draft."));
    } finally {
      setBusy(null);
    }
  }

  const crumbs = [
    { label: "Workspace" },
    { label: buildingName },
    { label: "Monthly dues", href: `/buildings/${buildingId}/dues` },
    { label: data ? monthLabel(data.batch.billingMonth) : "Dues run" },
  ];

  if (loadError) {
    return (
      <div>
        <PageHeader crumbs={crumbs} title="Dues run" />
        <div className="mt-6"><ErrorState message={loadError} onRetry={() => void load()} /></div>
      </div>
    );
  }
  if (!data) {
    return (
      <div>
        <PageHeader crumbs={crumbs} title="Dues run" />
        <div className="mt-6"><LoadingState label="Loading dues run…" /></div>
      </div>
    );
  }

  const { batch, permissions } = data;
  const canAct = permissions.canReview && batch.status === "DRAFT";

  return (
    <div>
      <PageHeader
        crumbs={crumbs}
        title={`${monthLabel(batch.billingMonth)} dues`}
        description={`${runLabel(batch.batchType, batch.sequenceNumber)} run · uses share version ${batch.shareVersion.versionNumber} (effective ${monthLabel(batch.shareVersion.effectiveFrom)})`}
        action={<span className={`rounded-full px-3 py-1.5 text-[11px] font-semibold ${STATUS_STYLES[batch.status]}`}>{STATUS_LABELS[batch.status]}</span>}
      />

      {notice && (
        <div role="status" className="mt-6 rounded-lg border border-[#d5e8dc] bg-[#f3faf5] px-4 py-3 text-sm text-[#2f6b47]">{notice}</div>
      )}
      {actionError && (
        <div role="alert" className="mt-6 rounded-lg border border-[#edd7d5] bg-[#fff8f7] px-4 py-3 text-sm text-[#a2463c]">{actionError}</div>
      )}

      <div className="mt-6 grid gap-3 sm:grid-cols-4">
        <Fact label="Total billed" value={formatMoney(batch.totalCents, batch.currencyCode)} />
        <Fact label="Apartments" value={String(batch.apartmentCount)} />
        <Fact label="Due date" value={dateLabel(batch.dueDate)} />
        <Fact label="Reconciles" value={batch.reconciles ? "Yes, to the cent" : "No"} tone={batch.reconciles ? "good" : "bad"} />
      </div>

      <section className="mt-6 rounded-xl border border-[#e2e8e4] bg-white p-5 sm:p-6">
        <div className="grid gap-2 text-xs text-[#68766e] sm:grid-cols-3">
          <p>Generated by <span className="font-medium text-[#34483d]">{batch.createdByName}</span> on {dateLabel(batch.createdAt)}</p>
          {batch.issuedByName && <p>Issued by <span className="font-medium text-[#34483d]">{batch.issuedByName}</span> on {dateLabel(batch.issuedAt)}</p>}
          {batch.rejectedByName && <p>Rejected by <span className="font-medium text-[#34483d]">{batch.rejectedByName}</span> on {dateLabel(batch.rejectedAt)}</p>}
        </div>
        {batch.notes && <p className="mt-3 rounded-lg bg-[#f7f9f7] px-4 py-3 text-xs text-[#536259]">Treasurer&rsquo;s note: {batch.notes}</p>}
        {batch.rejectionReason && (
          <p className="mt-3 rounded-lg bg-[#fff8f7] px-4 py-3 text-xs text-[#a2463c]">Rejection reason: {batch.rejectionReason}</p>
        )}

        <AllocationTable rows={batch.apartments} currencyCode={batch.currencyCode} totalCents={batch.totalCents} />
        <ExpenseTable expenses={batch.expenses} currencyCode={batch.currencyCode} />

        {batch.status === "ISSUED" && (
          <p className="mt-5 rounded-lg bg-[#f4f8f5] px-4 py-3 text-xs leading-5 text-[#668070]">
            Issued dues are final and can&rsquo;t be changed. Later expenses or corrections for {monthLabel(batch.billingMonth)} go into a supplemental run.
          </p>
        )}
        {batch.status === "DRAFT" && !permissions.canReview && (
          <p className="mt-5 rounded-lg bg-[#fffaf0] px-4 py-3 text-xs leading-5 text-[#7a6531]">
            Waiting for the building administrator to issue or reject this draft.
          </p>
        )}

        {canAct && (
          <div className="mt-6 border-t border-[#edf0ee] pt-5">
            {!rejecting ? (
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={busy !== null || !batch.reconciles} onClick={() => void issue()} className={primaryButton}>
                  {busy === "issue" ? "Issuing…" : "Issue dues"}
                </button>
                <button type="button" disabled={busy !== null} onClick={() => setRejecting(true)} className={secondaryButton}>
                  Reject draft
                </button>
              </div>
            ) : (
              <div className="max-w-xl">
                <label className="block text-xs font-medium text-[#536259]">
                  Why are you rejecting this draft?
                  <textarea
                    value={reason}
                    maxLength={2000}
                    rows={3}
                    onChange={(event) => setReason(event.target.value)}
                    className={`mt-1.5 block w-full rounded-lg border px-3 py-2 text-sm outline-none focus:border-[#60a07b] ${reasonError ? "border-[#e0a59d]" : "border-[#dfe6e1]"}`}
                  />
                  {reasonError && <span className="mt-1 block text-[11px] text-[#a2463c]">{reasonError}</span>}
                </label>
                <div className="mt-3 flex gap-2">
                  <button type="button" disabled={busy !== null} onClick={() => void reject()} className={primaryButton}>
                    {busy === "reject" ? "Rejecting…" : "Confirm rejection"}
                  </button>
                  <button type="button" disabled={busy !== null} onClick={() => setRejecting(false)} className={secondaryButton}>
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      <Link href={`/buildings/${buildingId}/dues`} className="mt-6 inline-block text-xs font-semibold text-[#1c765a] hover:underline">
        ← Back to monthly dues
      </Link>
    </div>
  );
}

function Fact({ label, value, tone }: { label: string; value: string; tone?: "good" | "bad" }) {
  const color = tone === "good" ? "text-[#257453]" : tone === "bad" ? "text-[#a2463c]" : "text-[#253c33]";
  return (
    <div className="rounded-lg border border-[#e7ece8] bg-white px-4 py-3">
      <div className="text-[10px] uppercase tracking-[.12em] text-[#89958e]">{label}</div>
      <div className={`mt-1 text-base font-semibold tabular-nums ${color}`}>{value}</div>
    </div>
  );
}
