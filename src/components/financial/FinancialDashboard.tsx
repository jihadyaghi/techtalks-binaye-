"use client";
import {useEffect,useState,} from "react";
import {
  PageHeader,
  LoadingState,
  ErrorState,
  secondaryButton,
} from "@/components/ui/states";
import type {BuildingFinancialSummary,FinancialActivityResult} from "@/lib/financial/types";
import {fetchFinancialSummary,fetchFinancialActivity} from "./api";
import {formatMoney,formatBillingMonth} from "./format";
import FinancialMetricCard from "./FinancialMetricCard";
import CollectionRateCard from "./CollectionRateCard";
import SettlementOverview from "./SettlementOverview";
import PendingApprovalsCard from "./PendingApprovalsCard";
import ApartmentBalancesTable from "./ApartmentBalancesTable";
import FinancialActivityList from "./FinancialActivityList";

type Props = {
  buildingId: string;
  buildingName: string;
};
type IconName =
  | "expenses"
  | "dues"
  | "payments"
  | "outstanding"
  | "credit"
  | "apartments"
  | "refresh";
function DashboardIcon({name}: {name: IconName;}) {
  const common = {
    width: 21,
    height: 21,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };
  switch (name) {
    case "expenses":
      return (
        <svg {...common}>
          <path d="M5 3h14v18l-3-2-4 2-4-2-3 2V3Z" />
          <path d="M9 8h6M9 12h6M9 16h3" />
        </svg>
      );
    case "dues":
      return (
        <svg {...common}>
          <rect x="5" y="3" width="14" height="18" rx="2" />
          <path d="M9 8h6M9 12h6M9 16h4" />
        </svg>
      );
    case "payments":
      return (
        <svg {...common}>
          <rect x="3" y="6" width="18" height="12" rx="2" />
          <circle cx="12" cy="12" r="2.5" />
          <path d="M6 10h.01M18 14h.01" />
        </svg>
      );
    case "outstanding":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
      );
    case "credit":
      return (
        <svg {...common}>
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="M3 10h18M7 15h4" />
        </svg>
      );
    case "apartments":
      return (
        <svg {...common}>
          <rect x="5" y="3" width="14" height="18" rx="2" />
          <path d="M9 7h2m2 0h2M9 11h2m2 0h2M10 21v-5h4v5" />
        </svg>
      );
    case "refresh":
      return (
        <svg {...common}>
          <path d="M20 7v5h-5M4 17v-5h5" />
          <path d="M6 7a7 7 0 0 1 12-1l2 6M4 12l2 6a7 7 0 0 0 12-1" />
        </svg>
      );
  }
}
function currentMonth(): string {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(
    now.getUTCMonth() + 1
  ).padStart(2, "0")}`;
}
function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unable to load financial data.";
}
export default function FinancialDashboard({buildingId,buildingName}: Props) {
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [summary, setSummary] = useState<BuildingFinancialSummary | null>(null);
  const [activity, setActivity] = useState<FinancialActivityResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [activityLoading, setActivityLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activityError, setActivityError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [year, month] = selectedMonth.split("-").map(Number);
  useEffect(() => {
    const controller = new AbortController();
    async function loadSummary() {
      setLoading(true);
      setError(null);
      setSummary(null);
      try {
        const result = await fetchFinancialSummary(buildingId,year,month,controller.signal);
        if (!controller.signal.aborted) {
          setSummary(result);
        }
      } 
      catch (error) {
        if (!controller.signal.aborted) {
          setError(errorMessage(error));
        }
      } 
      finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }
    void loadSummary();
    return () => controller.abort();
  }, [buildingId, year, month, refreshKey]);
  useEffect(() => {
    const controller = new AbortController();
    async function loadActivity() {
      setActivityLoading(true);
      setActivityError(null);
      setActivity(null);
      try {
        const result = await fetchFinancialActivity(buildingId,
          {
            page: 1,
            pageSize: 8,
          },
          controller.signal
        );
        if (!controller.signal.aborted) {
          setActivity(result);
        }
      } 
      catch (error) {
        if (!controller.signal.aborted) {
          setActivityError(errorMessage(error));
        }
      } 
      finally {
        if (!controller.signal.aborted) {
          setActivityLoading(false);
        }
      }
    }
    void loadActivity();
    return () => controller.abort();
  }, [buildingId, refreshKey]);
  function refresh() {
    setRefreshKey((previous) => previous + 1);
  }
  const currencyCode = summary?.building.currencyCode ?? "USD";
  const periodLabel = formatBillingMonth(year, month);
  return (
    <div className="space-y-8">
      <PageHeader crumbs={[
          {
            label: "My Buildings",
            href: "/dashboard/buildings",
          },
          {
            label: buildingName,
          },
          {
            label: "Financial Overview",
          }]}
        title="Financial Overview"
        description="Monitor building expenses, monthly dues, collections and apartment financial balances."
        action={
          <button
            type="button"
            onClick={refresh}
            disabled={loading || activityLoading}
            className={secondaryButton}>
            <DashboardIcon name="refresh" />
            Refresh
          </button>
        }/>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#e4e9e6] bg-[#f8faf9] p-4 sm:p-5">
        <div>
          <p className="text-sm font-semibold text-[#173b34]">
            Reporting period
          </p>
          <p className="mt-1 text-xs text-[#77857d]">
            Select a month to review financial performance.
          </p>
        </div>
        <div>
          <label htmlFor="financial-month" className="sr-only">
            Reporting month
          </label>
          <input
            id="financial-month"
            type="month"
            min="2000-01"
            max="2099-12"
            value={selectedMonth}
            onChange={(event) => {
              const value = event.target.value;
              if (/^\d{4}-(0[1-9]|1[0-2])$/.test(value) && value >= "2000-01" && value <= "2099-12") {
                setSelectedMonth(value);
              }
            }}
            className="rounded-xl border border-[#dce6df] bg-white px-4 py-2.5 text-sm font-medium text-[#173b34] outline-none focus:ring-2 focus:ring-[#1c765a]/20"/>
        </div>
      </section>
      {loading && (
        <LoadingState label="Loading financial overview..." />
      )}
      {!loading && error && (
        <ErrorState title="Unable to load financial overview" message={error} onRetry={refresh}/>
      )}
      {!loading && !error && summary && (
        <>
          <section className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-[#173b34]">
                Monthly Financial Performance
              </h2>
              <p className="mt-1 text-sm text-[#77857d]">
                {periodLabel}
              </p>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <FinancialMetricCard
                label="Approved Expenses"
                value={formatMoney(summary.monthly.approvedExpensesCents, currencyCode)}
                description="Expenses for selected billing month"
                icon={<DashboardIcon name="expenses" />}/>
              <FinancialMetricCard label="Issued Dues" value={formatMoney(summary.monthly.issuedDuesCents, currencyCode)}
                description="Dues for selected billing month"
                icon={<DashboardIcon name="dues" />}
                tone="info"/>
              <FinancialMetricCard
                label="Approved Payments"
                value={formatMoney(summary.monthly.approvedPaymentsCents, currencyCode)}
                description="Payments approved during selected month"
                icon={<DashboardIcon name="payments" />}
                tone="success"/>
              <FinancialMetricCard
                label="Net Payments"
                value={formatMoney(summary.monthly.netApprovedPaymentsCents,currencyCode)}
                description={`After ${formatMoney(summary.monthly.approvedReversalsCents,currencyCode)} in approved reversals`}
                icon={<DashboardIcon name="payments" />}
                tone="success"/>
            </div>
          </section>
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            <CollectionRateCard collectionRate={summary.collectionRate} currencyCode={currencyCode}/>
            <SettlementOverview settlement={summary.settlement}/>
          </div>
          <section className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-[#173b34]">
                Current Building Financial Position
              </h2>
              <p className="mt-1 text-sm text-[#77857d]">
                All-time confirmed balances, independent of the selected month.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <FinancialMetricCard
                label="Total Issued Dues"
                value={formatMoney(summary.position.totalIssuedDuesCents,currencyCode)}
                description="All issued dues and adjustments"
                icon={<DashboardIcon name="dues" />}/>
              <FinancialMetricCard
                label="Total Net Payments"
                value={formatMoney(summary.position.totalNetPaymentsCents,currencyCode)}
                description="Approved payments minus reversals"
                icon={<DashboardIcon name="payments" />}
                tone="success"/>
              <FinancialMetricCard
                label="Total Outstanding"
                value={formatMoney(summary.position.totalOutstandingCents,currencyCode)}
                description="Outstanding apartment balances"
                icon={<DashboardIcon name="outstanding" />}
                tone="warning"/>
              <FinancialMetricCard
                label="Available Credits"
                value={formatMoney(summary.position.totalCreditsCents,currencyCode)}
                description="Total apartment credit balances"
                icon={<DashboardIcon name="credit" />}
                tone="info"/>
              <FinancialMetricCard
                label="Net Receivable"
                value={formatMoney(summary.position.netReceivableCents,currencyCode)}
                description="Outstanding balances minus credits"
                icon={<DashboardIcon name="payments" />}/>
              <FinancialMetricCard
                label="Active Apartments"
                value={`${summary.apartments.activeApartments} / ${summary.apartments.totalApartments}`}
                description="Active apartments out of total apartments"
                icon={<DashboardIcon name="apartments" />}/>
            </div>
          </section>
          <ApartmentBalancesTable
            buildingId={buildingId}
            apartments={summary.apartmentBalances}
            currencyCode={currencyCode}
            canViewStatements={summary.permissions.canViewAllStatements}/>
          <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
            {summary.permissions.canViewPendingApprovals && (
              <PendingApprovalsCard buildingId={buildingId} pendingApprovals={summary.pendingApprovals}/>
            )}
            <div className="min-w-0">
              {activityLoading && (
                <LoadingState label="Loading financial activity..." />
              )}
              {!activityLoading && activityError && (
                <ErrorState title="Unable to load financial activity" message={activityError} onRetry={refresh}/>
              )}
              {!activityLoading &&
                !activityError &&
                activity && (
                  <FinancialActivityList items={activity.items} currencyCode={currencyCode}/>
                )}
            </div>
          </div>
        </>
      )}

    </div>
  );
}