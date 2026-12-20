"use client";
import { useEffect, useState } from "react";
import {
  PageHeader,
  LoadingState,
  ErrorState,
  Notice,
  secondaryButton,
} from "@/components/ui/states";
import type {ApartmentStatementResult} from "@/lib/statements/types";
import {fetchApartmentStatement} from "@/components/financial/api";
import {formatFinancialDate} from "@/components/financial/format";
import {
  getDefaultStatementRange,
  toExclusiveDate,
  toInclusiveDate,
  type StatementDateRange,
} from "./format";
import StatementPeriodFilter from "./StatementPeriodFilter";
import StatementSummaryCards from "./StatementSummaryCards";
import StatementCurrentPosition from "./StatementCurrentPosition";
import StatementTransactionsTable from "./StatementTransactionsTable";

type Props = {
  buildingId: string;
  buildingName: string;
  apartmentId: string;
  isManagement: boolean;
};
function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unable to load the apartment statement.";
}
export default function ApartmentStatementWorkspace({buildingId,buildingName,apartmentId,isManagement}: Props) {
  const [range, setRange] = useState<StatementDateRange>(getDefaultStatementRange);
  const [page, setPage] = useState(1);
  const [statement, setStatement] = useState<ApartmentStatementResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const pageSize = 20;
  useEffect(() => {
    const controller = new AbortController();
    async function loadStatement() {
      setLoading(true);
      setError(null);
      setStatement(null);
      try {
        const result = await fetchApartmentStatement(buildingId,apartmentId,
          {
            dateFrom: range.dateFrom,
            dateToExclusive: toExclusiveDate(range.dateTo),
            page,
            pageSize,
          },
          controller.signal
        );
        if (!controller.signal.aborted) {
          setStatement(result);
        }
      } 
      catch (error) {
        if (!controller.signal.aborted) {
          setError(getErrorMessage(error));
        }
      } 
      finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }
    void loadStatement();
    return () => controller.abort();
  }, [
    buildingId,
    apartmentId,
    range.dateFrom,
    range.dateTo,
    page,
    refreshKey,
  ]);
  function applyRange(nextRange: StatementDateRange) {
    setPage(1);
    setRange(nextRange);
    setRefreshKey((previous) => previous + 1);
  }
  function refresh() {
    setRefreshKey((previous) => previous + 1);
  }
  function changePage(nextPage: number) {
    if (nextPage < 1 || !statement || nextPage > statement.pagination.totalPages) {
      return;
    }
    setPage(nextPage);
  }
  const currencyCode = statement?.building.currencyCode ?? "USD";
  const apartmentLabel = statement ? `Apartment ${statement.apartment.apartmentNumber}` : "Apartment Statement";
  const base = `/buildings/${encodeURIComponent(buildingId)}`;
  const periodWasAdjusted = statement !== null && (statement.period.dateFrom !== range.dateFrom || statement.period.dateToExclusive !== toExclusiveDate(range.dateTo));
  return (
    <div className="space-y-8">
      <PageHeader crumbs={[
          {
            label: "My Buildings",
            href: "/dashboard/buildings",
          },
          {
            label: buildingName,
            href: isManagement ? `${base}/financial` : base,
          },
          {
            label: "Apartment Statement",
          },
        ]}
        title="Apartment Statement"
        description="Review confirmed financial transactions, issued dues, payments and apartment balances."
        action={
          <button
            type="button"
            onClick={refresh}
            disabled={loading}
            className={secondaryButton}>
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true">
              <path d="M20 7v5h-5M4 17v-5h5" />
              <path d="M6 7a7 7 0 0 1 12-1l2 6M4 12l2 6a7 7 0 0 0 12-1" />
            </svg>
            Refresh
          </button>
        }
      />
      {statement && (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#e4e9e6] bg-[#f8faf9] p-5">
          <div className="flex items-center gap-4">
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-[#dce6df] bg-white text-[#1c765a]">
              <svg
                width="23"
                height="23"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true">
                <rect
                  x="5"
                  y="3"
                  width="14"
                  height="18"
                  rx="2"/>
                <path d="M9 7h2m2 0h2M9 11h2m2 0h2M10 21v-5h4v5" />
              </svg>
            </div>
            <div>
              <h2 className="font-semibold text-[#173b34]">
                {apartmentLabel}
              </h2>
              <p className="mt-1 text-sm text-[#77857d]">
                {statement.building.name}
                {statement.apartment.floor !== null ? ` · Floor ${statement.apartment.floor}` : ""}
              </p>
            </div>
          </div>
          <span className="rounded-lg border border-[#dce6df] bg-white px-3 py-2 text-xs font-semibold text-[#49645a]">
            Currency: {currencyCode}
          </span>
        </section>
      )}
      <StatementPeriodFilter
        value={range}
        onApply={applyRange}
        loading={loading}/>
      {loading && (
        <LoadingState label="Loading apartment statement..."/>
      )}
      {!loading && error && (
        <ErrorState
          title="Unable to load apartment statement"
          message={error}
          onRetry={refresh}/>
      )}
      {!loading && !error && statement && (
        <>
          {periodWasAdjusted && (
            <Notice>
              The statement period has been adjusted
              to your authorized access dates.
            </Notice>
          )}
          {!isManagement && (
            <Notice>
              This statement includes financial
              information available within your
              authorized apartment assignment.
              Previous balances may be shown as
              aggregated amounts.
            </Notice>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e4e9e6] bg-white px-5 py-4">
            <div>
              <p className="text-xs text-[#77857d]">
                Effective statement period
              </p>
              <p className="mt-1 text-sm font-semibold text-[#173b34]">
                {formatFinancialDate(statement.period.dateFrom)}
                {" — "}
                {formatFinancialDate(toInclusiveDate(statement.period.dateToExclusive)
                )}
              </p>
            </div>
            <p className="text-xs text-[#77857d]">
              {statement.pagination.total} transactions
            </p>
          </div>
          <StatementSummaryCards
            totals={statement.totals}
            currencyCode={currencyCode}/>
          <StatementTransactionsTable
            entries={statement.entries}
            totals={statement.totals}
            pagination={statement.pagination}
            currencyCode={currencyCode}
            onPageChange={changePage}
            loading={loading}/>
          <StatementCurrentPosition
            position={statement.currentPosition}
            currencyCode={currencyCode}/>
          <div className="rounded-xl border border-[#e4e9e6] bg-[#f8faf9] p-4 text-xs leading-6 text-[#77857d]">
            <p>
              This is a read-only financial statement.
              Only confirmed financial transactions
              are included.
            </p>
            <p>
              Generated on{" "}
              {formatFinancialDate(statement.generatedAt)}
            </p>
          </div>
        </>
      )}
    </div>
  );
}