"use client";
// /buildings/:buildingId/payments — list, filter and review building payments (BIN-18).
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { errorMessage } from "@/lib/api/frontend-client";
import { formatCents } from "@/lib/payments/money";
import type { PaymentDetail, PaymentListResult, PaymentSummary } from "@/lib/payments/types";
import { ErrorState, LoadingState, Notice, PageHeader, primaryButton, secondaryButton } from "@/components/ui/states";
import { fetchPayment, fetchPayments } from "./api";
import { PaymentApprovalDialog, PaymentRejectionDialog } from "./PaymentApprovalDialog";
import PaymentFilters, { EMPTY_FILTERS, type PaymentFilterValues } from "./PaymentFilters";
import PaymentTable from "./PaymentTable";

const PAGE_SIZE = 20;

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-[#e4e9e6] bg-white p-4">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-[#87938d]">{label}</p>
      <p className="mt-2 text-xl font-semibold tabular-nums text-[#173b34]">{value}</p>
      {hint && <p className="mt-1 text-[11px] text-[#9aa49f]">{hint}</p>}
    </div>
  );
}

export default function PaymentsWorkspace({ buildingId, buildingName, notice }: { buildingId: string; buildingName: string; notice?: string }) {
  const [filters, setFilters] = useState<PaymentFilterValues>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<PaymentListResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState(notice ?? "");
  const [dialog, setDialog] = useState<{ kind: "approve" | "reject"; payment: PaymentDetail } | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  const query = useMemo(() => {
    const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
    for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
    return params;
  }, [filters, page]);

  const rangeInvalid = Boolean(filters.dateFrom && filters.dateTo && filters.dateFrom > filters.dateTo);

  useEffect(() => {
    if (rangeInvalid) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError("");
      fetchPayments(buildingId, query, controller.signal)
        .then(setData)
        .catch((reason) => {
          if ((reason as Error).name !== "AbortError") setError(errorMessage(reason, "Payments could not be loaded."));
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 150);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [buildingId, query, rangeInvalid, reload]);

  const openDialog = useCallback(
    async (kind: "approve" | "reject", summary: PaymentSummary) => {
      setOpening(summary.id);
      setError("");
      try {
        setDialog({ kind, payment: await fetchPayment(buildingId, summary.id) });
      } catch (reason) {
        setError(errorMessage(reason, "The payment could not be opened."));
      } finally {
        setOpening(null);
      }
    },
    [buildingId],
  );

  function onReviewed(updated: PaymentDetail) {
    setDialog(null);
    const what = updated.entryType === "REVERSAL" ? "Reversal" : "Payment";
    setMessage(`${what} #${updated.id} was ${updated.status.toLowerCase()}.`);
    setReload((n) => n + 1);
  }

  const currency = data?.currencyCode ?? "USD";
  const permissions = data?.permissions;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const periodHint = filters.dateFrom || filters.dateTo ? "For the selected period" : "All time";

  return (
    <div className="space-y-6">
      <PageHeader
        crumbs={[{ label: "My Buildings", href: "/dashboard/buildings" }, { label: buildingName }, { label: "Payments" }]}
        title="Payments"
        description="Record cash payments, review them, and keep a complete history of confirmed payments and reversals."
        action={permissions?.canRecord ? <Link href={`/buildings/${buildingId}/payments/new`} className={primaryButton}>Record payment</Link> : undefined}
      />

      {message && <Notice>{message}</Notice>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Confirmed payments" value={data ? formatCents(data.stats.confirmedTotalCents, currency) : "—"} hint={`${periodHint}, net of reversals`} />
        <Stat label="Pending" value={data ? String(data.stats.pendingCount) : "—"} hint="Waiting for approval" />
        <Stat label="Approved" value={data ? String(data.stats.approvedCount) : "—"} />
        <Stat label="Rejected" value={data ? String(data.stats.rejectedCount) : "—"} />
      </div>

      <PaymentFilters
        value={filters}
        apartments={data?.apartments ?? []}
        onChange={(next) => {
          setFilters(next);
          setPage(1);
        }}
      />

      {error && <ErrorState message={error} onRetry={() => setReload((n) => n + 1)} />}

      {loading && !data ? (
        <LoadingState label="Loading payments…" />
      ) : data && data.items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#dce6df] bg-[#fbfcfb] p-10 text-center">
          <p className="text-base font-semibold text-[#2b4339]">{Object.values(filters).some(Boolean) ? "No payments match these filters" : "No payments yet"}</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#7c8981]">
            {Object.values(filters).some(Boolean)
              ? "Try a different apartment, date range or status."
              : permissions?.canRecord
                ? "Record the first cash payment received from an apartment."
                : "Payments recorded by the treasurer will appear here for review."}
          </p>
        </div>
      ) : data ? (
        <div className={loading ? "opacity-60 transition-opacity" : ""} aria-busy={loading}>
          <PaymentTable
            buildingId={buildingId}
            items={data.items}
            currencyCode={currency}
            actions={{
              canReview: Boolean(permissions?.canReview),
              canRequestReversal: Boolean(permissions?.canRequestReversal),
              onApprove: (p) => opening === null && void openDialog("approve", p),
              onReject: (p) => opening === null && void openDialog("reject", p),
            }}
          />
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-[#7c8981]">
            <span>
              {data.total} {data.total === 1 ? "entry" : "entries"} · page {data.page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <button type="button" className={secondaryButton} disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}>Previous</button>
              <button type="button" className={secondaryButton} disabled={page >= totalPages || loading} onClick={() => setPage((p) => p + 1)}>Next</button>
            </div>
          </div>
        </div>
      ) : null}

      {dialog?.kind === "approve" && <PaymentApprovalDialog buildingId={buildingId} payment={dialog.payment} onClose={() => setDialog(null)} onDone={onReviewed} />}
      {dialog?.kind === "reject" && <PaymentRejectionDialog buildingId={buildingId} payment={dialog.payment} onClose={() => setDialog(null)} onDone={onReviewed} />}
    </div>
  );
}
