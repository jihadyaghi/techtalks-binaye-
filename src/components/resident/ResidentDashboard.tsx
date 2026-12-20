"use client";
import {useEffect,useState} from "react";
import {
  PageHeader,
  LoadingState,
  ErrorState,
  AccessNotice,
  Notice,
  secondaryButton,
} from "@/components/ui/states";
import type {ResidentApartment,ResidentFinancialSummary} from "@/lib/financial/types";
import {fetchResidentApartments,fetchResidentFinancialSummary} from "@/components/financial/api";
import ResidentApartmentSelector from "./ResidentApartmentSelector";
import ResidentFinancialCards from "./ResidentFinancialCards";
import ResidentStatementCard from "./ResidentStatementCard";

type Props = {
  buildingId: string;
  buildingName: string;
};
function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unable to load your apartment information.";
}
export default function ResidentDashboard({buildingId,buildingName}: Props) {
  const [apartments, setApartments] = useState<ResidentApartment[]>([]);
  const [selectedApartmentId, setSelectedApartmentId] = useState("");
  const [summary, setSummary] = useState<ResidentFinancialSummary | null>(null);
  const [apartmentsLoading, setApartmentsLoading] = useState(true);
  const [summaryLoading, setSummaryLoading,] = useState(false);
  const [apartmentsError, setApartmentsError] = useState<string | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [summaryRefreshKey, setSummaryRefreshKey] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function loadApartments() {
      setApartmentsLoading(true);
      setApartmentsError(null);
      setSummary(null);
      setSummaryLoading(false);
      setSummaryError(null);
      try {
        const result = await fetchResidentApartments(buildingId, controller.signal);
        if (controller.signal.aborted) {
          return;
        }
        setApartments(result.apartments);
        setSelectedApartmentId((previous) => {
          const stillAuthorized = result.apartments.some(
              (apartment) => apartment.apartmentId === previous
            );
          if (stillAuthorized) {
            return previous;
          }
          return result.apartments[0]?.apartmentId ?? "";
        });
      } 
      catch (error) {
        if (!controller.signal.aborted) {
          setApartments([]);
          setSelectedApartmentId("");
          setApartmentsError(
            getErrorMessage(error)
          );
        }
      } 
      finally {
        if (!controller.signal.aborted) {
          setApartmentsLoading(false);
        }
      }
    }
    void loadApartments();
    return () => controller.abort();
  }, [buildingId, refreshKey]);
  useEffect(() => {
    if (apartmentsLoading || apartmentsError || !selectedApartmentId) {
      return;
    }
    const controller = new AbortController();
    async function loadSummary() {
      setSummaryLoading(true);
      setSummaryError(null);
      setSummary(null);
      try {
        const result = await fetchResidentFinancialSummary(buildingId,selectedApartmentId,controller.signal);
        if (!controller.signal.aborted) {
          setSummary(result);
        }
      } 
      catch (error) {
        if (!controller.signal.aborted) {
          setSummaryError(getErrorMessage(error));
        }
      } 
      finally {
        if (!controller.signal.aborted) {
          setSummaryLoading(false);
        }
      }
    }
    void loadSummary();
    return () => controller.abort();
  }, [
    buildingId,
    selectedApartmentId,
    apartmentsLoading,
    apartmentsError,
    summaryRefreshKey,
  ]);
  function refresh() {
    setSummary(null);
    setApartmentsLoading(true);
    setRefreshKey((previous) => previous + 1);
  }
  function changeApartment(apartmentId: string) {
    const isAuthorized = apartments.some(
      (apartment) => apartment.apartmentId === apartmentId
    );
    if (!isAuthorized) {
      return;
    }
    setSummary(null);
    setSummaryError(null);
    setSelectedApartmentId(apartmentId);
  }
  const loading = apartmentsLoading || summaryLoading;
  const visibleSummary = !apartmentsLoading && summary?.apartment.apartmentId === selectedApartmentId ? summary : null;
  return (
    <div className="space-y-8">
      <PageHeader
        crumbs={[
          {
            label: "My Buildings",
            href: "/dashboard/buildings",
          },
          {
            label: buildingName,
          },
          {
            label: "My Apartment",
          },
        ]}
        title="My Apartment"
        description="Review your apartment's financial information, outstanding balance and confirmed transactions."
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
        }/>
      {apartmentsLoading && (
        <LoadingState label="Loading your apartments..."/>
      )}
      {!apartmentsLoading && apartmentsError && (
        <ErrorState
          title="Unable to load your apartments"
          message={apartmentsError}
          onRetry={refresh}/>
      )}
      {!apartmentsLoading &&
        !apartmentsError &&
        apartments.length === 0 && (
          <AccessNotice
            title="No assigned apartments"
            message="You do not currently have an authorized apartment assignment in this building. Please contact your building administrator."
            backHref="/dashboard/buildings"
            backLabel="Back to my buildings"/>
        )}
      {!apartmentsLoading &&
        !apartmentsError &&
        apartments.length > 0 && (
          <>
            <ResidentApartmentSelector
              apartments={apartments}
              selectedApartmentId={selectedApartmentId}
              onChange={changeApartment}
              loading={summaryLoading}/>
            {summaryLoading && (
              <LoadingState label="Loading your financial information..."/>
            )}
            {!summaryLoading && summaryError && (
              <ErrorState
                title="Unable to load financial information"
                message={summaryError}
                onRetry={() => setSummaryRefreshKey((previous) => previous + 1)}/>
            )}
            {!summaryLoading && !summaryError && visibleSummary && (
                <>
                  <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#e4e9e6] bg-[#f8faf9] p-6">
                    <div className="flex min-w-0 items-center gap-4">
                      <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl border border-[#dce6df] bg-white text-[#1c765a]">
                        <svg
                          width="26"
                          height="26"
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
                      <div className="min-w-0">
                        <h2 className="break-words text-lg font-semibold text-[#173b34]">
                          Apartment{" "}
                          {visibleSummary.apartment.apartmentNumber}
                        </h2>
                        <p className="mt-1 text-sm text-[#77857d]">
                          {visibleSummary.building.name}
                          {visibleSummary.apartment.floor !== null ? ` · Floor ${visibleSummary.apartment.floor}` : ""}
                        </p>
                        <p className="mt-1 text-xs text-[#77857d]">
                          Currency:{" "}
                          {visibleSummary.building.currencyCode}
                        </p>
                      </div>
                    </div>
                  </section>
                  <ResidentFinancialCards summary={visibleSummary}/>
                  <ResidentStatementCard
                    buildingId={buildingId}
                    apartmentId={visibleSummary.apartment.apartmentId}/>
                  <Notice>
                    Your financial information is restricted
                    to your authorized apartment assignment.
                    Historical balances may be displayed as
                    aggregated amounts.
                  </Notice>
                </>
              )}
          </>
        )}
    </div>
  );
}