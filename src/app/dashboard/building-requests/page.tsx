"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import BuildingIcon from "@/app/components/buildings/BuildingIcon";
import BuildingRequestTable from "@/app/components/buildings/BuildingRequestTable";
import { getMyBuildingRequests } from "@/lib/buildings/client";
import { ApiClientError } from "@/lib/api/client";
import type {BuildingRequest,BuildingRequestFilter} from "@/types/buildings";

const filters: {
  label: string;
  value: BuildingRequestFilter;
}[] = [
  { label: "All Requests", value: "ALL" },
  { label: "Pending", value: "PENDING" },
  { label: "Approved", value: "APPROVED" },
  { label: "Rejected", value: "REJECTED" },
];
export default function MyBuildingRequestsPage() {
  const [requests, setRequests] = useState<BuildingRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<BuildingRequestFilter>("ALL");
  const [refreshKey, setRefreshKey] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function loadRequests() {
      setLoading(true);
      setError("");
      try {
        const data = await getMyBuildingRequests(controller.signal);
        if (!controller.signal.aborted) {
          setRequests(data);
        }
      } 
      catch (error) {
        if (controller.signal.aborted) {
          return;
        }
        if (error instanceof ApiClientError) {
          setError(error.message);
        } 
        else {
          setError("Unable to load your requests. Please try again.");
        }
      } 
      finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }
    void loadRequests();
    return () => controller.abort();
  }, [refreshKey]);
  const totalRequests = requests.length;
  const pendingRequests = requests.filter((request) => request.status === "PENDING").length;
  const approvedRequests = requests.filter((request) => request.status === "APPROVED").length;
  const rejectedRequests = requests.filter((request) => request.status === "REJECTED").length;
  const statistics = [
    {
      label: "Total Requests",
      value: totalRequests,
      color: "text-[#173b34]",
    },
    {
      label: "Pending Review",
      value: pendingRequests,
      color: "text-amber-700",
    },
    {
      label: "Approved",
      value: approvedRequests,
      color: "text-[#196e58]",
    },
    {
      label: "Rejected",
      value: rejectedRequests,
      color: "text-red-600",
    },
  ];
  const normalizedSearch = search.trim().toLowerCase();
  const filteredRequests = requests.filter(
    (request) => {
      const matchesStatus = statusFilter === "ALL" || request.status === statusFilter;
      const searchableText = [
        request.id,
        request.name,
        request.city,
        request.area,
        request.street,
        request.building_number ?? "",
      ].join(" ").toLowerCase();
      const matchesSearch = searchableText.includes(normalizedSearch);
      return matchesStatus && matchesSearch;
    }
  );
  function clearFilters() {
    setSearch("");
    setStatusFilter("ALL");
  }
  return (
    <main className="min-h-screen bg-[#f8faf8] px-5 py-8 text-[#173b34] sm:px-8 lg:px-12">
      <div className="mx-auto max-w-7xl space-y-8">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-sm text-[#68766e]">
          <Link href="/dashboard" className="hover:text-[#196e58]">
            Dashboard
          </Link>
          <BuildingIcon name="chevron" size={14}/>
          <span aria-current="page" className="font-medium text-[#173b34]">
            My Building Requests
          </span>
        </nav>
        <header className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#5c8a6a]">
              Building Management
            </p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
              My Building Requests
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#68766e]">
              Track the status of your submitted
              building requests.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/dashboard/buildings"
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#dce5df] bg-white px-4 py-3 text-sm font-medium text-[#196e58] transition hover:bg-[#e9f3ee]">
              <BuildingIcon name="building" size={18}/>
              My Buildings
            </Link>
            <Link
              href="/dashboard/buildings/request"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1a6b57] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#155947]">
              <BuildingIcon name="plus" size={18}/>
              New Request
            </Link>
          </div>
        </header>
        {loading && (
          <div role="status" aria-live="polite" className="space-y-6">
            <p className="sr-only">
              Loading building requests...
            </p>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[1, 2, 3, 4].map((item) => (
                <div key={item} className="h-28 animate-pulse rounded-xl border border-[#e8ece9] bg-white p-5">
                  <div className="h-4 w-28 rounded bg-[#e9f3ee]" />
                  <div className="mt-5 h-8 w-12 rounded bg-[#e9f3ee]" />
                </div>
              ))}
            </div>
            <div className="animate-pulse rounded-xl border border-[#e8ece9] bg-white p-6">
              {[1, 2, 3, 4].map((item) => (
                <div key={item} className="mb-4 h-14 rounded-lg bg-[#f0f5f1]"/>
              ))}
            </div>
          </div>
        )}
        {!loading && error && (
          <section role="alert" className="rounded-xl border border-red-200 bg-red-50 p-6">
            <div className="flex items-start gap-3">
              <BuildingIcon name="alert" size={22} className="shrink-0 text-red-600"/>
              <div>
                <h2 className="font-semibold text-red-800">
                  Unable to load requests
                </h2>
                <p className="mt-2 text-sm text-red-700">
                  {error}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    setRefreshKey((previous) => previous + 1)
                  }
                  className="mt-4 inline-flex items-center gap-2 rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-100">
                  <BuildingIcon name="refresh" size={16}/>
                  Try again
                </button>
              </div>
            </div>
          </section>
        )}
        {!loading && !error && (
          <>
            <section
              aria-label="Request statistics"
              className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {statistics.map((statistic) => (
                <div
                  key={statistic.label}
                  className="rounded-2xl border border-[#e8ece9] bg-white p-6 shadow-sm">
                  <p className="text-sm font-medium text-[#68766e]">
                    {statistic.label}
                  </p>
                  <p className={`mt-4 text-3xl font-semibold ${statistic.color}`}>
                    {statistic.value}
                  </p>
                </div>
              ))}
            </section>
            {requests.length === 0 ? (
              <section className="rounded-2xl border border-dashed border-[#cbdcd0] bg-white px-6 py-16 text-center">
                <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-[#e9f3ee] text-[#196e58]">
                  <BuildingIcon name="requests" size={32}/>
                </div>
                <h2 className="mt-6 text-xl font-semibold">
                  No building requests yet
                </h2>
                <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[#68766e]">
                  You have not submitted any building
                  requests. Create your first request
                  to get started.
                </p>
                <Link href="/dashboard/buildings/request" className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#1a6b57] px-5 py-3 text-sm font-semibold text-white hover:bg-[#155947]">
                  <BuildingIcon name="plus" size={18}/>
                  Create Building Request
                </Link>
              </section>
            ) : (
              <section className="overflow-hidden rounded-2xl border border-[#e8ece9] bg-white shadow-sm">
                <div className="p-5 sm:p-6">
                  <h2 className="text-lg font-semibold">
                    Request History
                  </h2>
                  <p className="mt-2 text-sm text-[#68766e]">
                    View and track all your submitted
                    requests.
                  </p>
                  <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                    <div className="relative flex-1">
                      <label htmlFor="request-search" className="sr-only">
                        Search building requests
                      </label>
                      <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.7"
                        aria-hidden="true"
                        className="absolute left-3 top-3.5 text-[#89968e]">
                        <circle cx="11" cy="11" r="7"/>
                        <path d="m20 20-4-4" />
                      </svg>
                      <input
                        id="request-search"
                        type="search"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search by name, city or request ID..."
                        className="w-full rounded-lg border border-[#dce5df] bg-[#f8faf8] py-3 pl-10 pr-4 text-sm outline-none placeholder:text-[#89968e] focus:border-[#1a6b57] focus:ring-2 focus:ring-[#1a6b57]/15"/>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setRefreshKey((previous) => previous + 1)}
                      className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#dce5df] px-4 py-3 text-sm font-medium text-[#196e58] hover:bg-[#e9f3ee]">
                      <BuildingIcon name="refresh" size={17}/>
                      Refresh
                    </button>
                  </div>
                  <div role="group" aria-label="Filter requests by status" className="mt-5 flex flex-wrap gap-2">
                    {filters.map((filter) => (
                      <button
                        key={filter.value}
                        type="button"
                        aria-pressed={statusFilter === filter.value}
                        onClick={() => setStatusFilter(filter.value)}
                        className={`rounded-lg border px-4 py-2 text-sm font-medium transition ${
                          statusFilter === filter.value
                            ? "border-[#dce9e1] bg-[#e9f3ee] text-[#196e58]"
                            : "border-[#e8ece9] bg-white text-[#68766e] hover:bg-[#f8faf8]"
                        }`}>
                        {filter.label}
                      </button>
                    ))}
                  </div>
                </div>
                {filteredRequests.length === 0 ? (
                  <div className="border-t border-[#e8ece9] px-6 py-12 text-center">
                    <h3 className="font-semibold">
                      No matching requests
                    </h3>
                    <p className="mt-2 text-sm text-[#68766e]">
                      Try a different search or status
                      filter.
                    </p>
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="mt-4 text-sm font-semibold text-[#196e58] hover:underline">
                      Clear filters
                    </button>
                  </div>
                ) : (
                  <BuildingRequestTable requests={filteredRequests}/>
                )}
                <div className="border-t border-[#e8ece9] px-6 py-4">
                  <p aria-live="polite" className="text-sm text-[#68766e]">
                    Showing {filteredRequests.length} of{" "}
                    {totalRequests} requests
                  </p>
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}
