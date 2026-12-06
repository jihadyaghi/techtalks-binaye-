
"use client";
import { useEffect, useState } from "react";
import BuildingIcon from "@/app/components/buildings/BuildingIcon";
import AdminBuildingRequestTable from "@/app/components/buildings/admin/AdminBuildingRequestTable";
import { getAdminBuildingRequests } from "@/lib/buildings/client";
import { ApiClientError } from "@/lib/api/client";
import type {AdminBuildingRequest,BuildingRequestFilter} from "@/types/buildings";

const filters: {label: string; value: BuildingRequestFilter;}[] = [
  { label: "All Requests", value: "ALL" },
  { label: "Pending", value: "PENDING" },
  { label: "Approved", value: "APPROVED" },
  { label: "Rejected", value: "REJECTED" },
];
export default function AdminBuildingRequestsPage() {
  const [requests, setRequests] = useState<AdminBuildingRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<BuildingRequestFilter>("ALL");
  const [refreshKey, setRefreshKey] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function loadRequests() {
      try {
        const data = await getAdminBuildingRequests("ALL", controller.signal);
        if (controller.signal.aborted) return;
        setRequests(data);
        setError("");
        setErrorStatus(null);
      } 
      catch (error) {
        if (controller.signal.aborted) return;
        setRequests([]);
        if (error instanceof ApiClientError) {
          setError(error.message);
          setErrorStatus(error.status);
        } 
        else {
          setError("Unable to load building requests. Please try again.");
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
  function refreshRequests() {
    setLoading(true);
    setError("");
    setErrorStatus(null);
    setRefreshKey((previous) => previous + 1);
  }
  const totalRequests = requests.length;
  const pendingRequests = requests.filter(
    (request) => request.status === "PENDING"
  ).length;
  const approvedRequests = requests.filter(
    (request) => request.status === "APPROVED"
  ).length;
  const rejectedRequests = requests.filter(
    (request) => request.status === "REJECTED"
  ).length;
  const statistics = [
    {
      label: "Total Requests",
      value: totalRequests,
      color: "text-[#173b34]",
      icon: "requests",
    },
    {
      label: "Pending Review",
      value: pendingRequests,
      color: "text-amber-700",
      icon: "requests",
    },
    {
      label: "Approved",
      value: approvedRequests,
      color: "text-[#196e58]",
      icon: "check",
    },
    {
      label: "Rejected",
      value: rejectedRequests,
      color: "text-red-600",
      icon: "alert",
    },
  ] as const;
  const normalizedSearch = search.trim().toLowerCase();
  const filteredRequests = requests.filter(
    (request) => {
      const matchesStatus = statusFilter === "ALL" || request.status === statusFilter;
      const searchableText = [
        request.id,
        request.name,
        request.requester_name,
        request.requester_email,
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
    <main className="px-5 py-8 sm:px-8 lg:px-12">
      <div className="mx-auto max-w-7xl space-y-8">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-sm text-[#68766e]">
          <span>Administration</span>
          <BuildingIcon name="chevron" size={14}/>
          <span aria-current="page" className="font-medium text-[#173b34]">
            Building Requests
          </span>
        </nav>
        <header className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#5c8a6a]">
              Platform Administration
            </p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight text-[#173b34] sm:text-4xl">
              Building Requests
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#68766e]">
              Review and manage all building
              registration requests.
            </p>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={refreshRequests}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#dce5df] bg-white px-4 py-3 text-sm font-medium text-[#196e58] transition hover:bg-[#e9f3ee] disabled:cursor-not-allowed disabled:opacity-50">
            <BuildingIcon name="refresh" size={18}/>
            Refresh Requests
          </button>
        </header>
        {loading && (
          <div
            role="status"
            aria-live="polite"
            className="space-y-6">
            <p className="sr-only">
              Loading building requests...
            </p>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[1, 2, 3, 4].map((item) => (
                <div
                  key={item}
                  className="h-32 animate-pulse rounded-2xl border border-[#e8ece9] bg-white p-6">
                  <div className="h-4 w-28 rounded bg-[#e9f3ee]" />
                  <div className="mt-6 h-8 w-12 rounded bg-[#e9f3ee]" />
                </div>
              ))}
            </div>
            <div className="animate-pulse rounded-2xl border border-[#e8ece9] bg-white p-6">
              {[1, 2, 3, 4, 5].map((item) => (
                <div
                  key={item}
                  className="mb-4 h-16 rounded-lg bg-[#f0f5f1]"/>
              ))}
            </div>
          </div>
        )}
        {!loading && error && (
          <section
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-6">
            <div className="flex items-start gap-3">
              <BuildingIcon name="alert" size={23} className="shrink-0 text-red-600"/>
              <div>
                <h2 className="font-semibold text-red-800">
                  {errorStatus === 401 ||
                  errorStatus === 403 ? "Access denied" : "Unable to load requests"}
                </h2>
                <p className="mt-2 text-sm text-red-700">
                  {error}
                </p>
                {errorStatus === 401 ? (
                  <a href="/login" className="mt-4 inline-flex rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-medium text-red-700">
                    Sign In
                  </a>
                ) : errorStatus === 403 ? (
                  <a href="/dashboard" className="mt-4 inline-flex rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-medium text-red-700">
                    Return to Dashboard
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={refreshRequests}
                    className="mt-4 inline-flex items-center gap-2 rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-100">
                    <BuildingIcon name="refresh" size={16}/>
                    Try again
                  </button>
                )}
              </div>
            </div>
          </section>
        )}
        {!loading && !error && (
          <>
            <section
              aria-label="Building request statistics"
              className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {statistics.map((statistic) => (
                <div
                  key={statistic.label}
                  className="rounded-2xl border border-[#e8ece9] bg-white p-6 shadow-sm">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm font-medium text-[#68766e]">
                      {statistic.label}
                    </p>
                    <div className={`rounded-lg bg-[#f0f5f1] p-2 ${statistic.color}`}>
                      <BuildingIcon name={statistic.icon} size={20}/>
                    </div>
                  </div>
                  <p className={`mt-4 text-3xl font-semibold ${statistic.color}`}>
                    {statistic.value}
                  </p>
                </div>
              ))}
            </section>
            {pendingRequests > 0 && (
              <section className="flex flex-col gap-4 rounded-xl border border-amber-200 bg-amber-50 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <BuildingIcon name="alert" size={23} className="shrink-0 text-amber-700"/>
                  <div>
                    <h2 className="font-semibold text-amber-800">
                      Requests awaiting review
                    </h2>
                    <p className="mt-2 text-sm text-amber-800">
                      {pendingRequests}{" "}
                      {pendingRequests === 1
                        ? "request requires"
                        : "requests require"}{" "}
                      administrator review.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setStatusFilter("PENDING");
                  }}
                  className="shrink-0 rounded-lg border border-amber-300 bg-white px-4 py-2.5 text-sm font-medium text-amber-800 hover:bg-amber-100">
                  View Pending Requests
                </button>
              </section>
            )}
            <section className="overflow-hidden rounded-2xl border border-[#e8ece9] bg-white shadow-sm">
              <div className="p-5 sm:p-6">
                <h2 className="text-lg font-semibold text-[#173b34]">
                  All Building Requests
                </h2>
                <p className="mt-2 text-sm text-[#68766e]">
                  Select a request to view its details
                  and review its approval status.
                </p>
                <div className="relative mt-5">
                  <label
                    htmlFor="admin-request-search"
                    className="sr-only">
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
                    <circle cx="11" cy="11" r="7" />
                    <path d="m20 20-4-4" />
                  </svg>
                  <input
                    id="admin-request-search"
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search buildings, requesters, email or request ID..."
                    className="w-full rounded-lg border border-[#dce5df] bg-[#f8faf8] py-3 pl-10 pr-4 text-sm outline-none placeholder:text-[#89968e] focus:border-[#1a6b57] focus:ring-2 focus:ring-[#1a6b57]/15"/>
                </div>
                <div
                  role="group"
                  aria-label="Filter building requests"
                  className="mt-5 flex flex-wrap gap-2">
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
              {requests.length === 0 ? (
                <div className="border-t border-[#e8ece9] px-6 py-16 text-center">
                  <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-[#e9f3ee] text-[#196e58]">
                    <BuildingIcon name="requests" size={32}/>
                  </div>
                  <h3 className="mt-5 text-lg font-semibold">
                    No building requests yet
                  </h3>
                  <p className="mt-3 text-sm text-[#68766e]">
                    Submitted building requests will
                    appear here.
                  </p>
                </div>
              ) : filteredRequests.length === 0 ? (
                <div className="border-t border-[#e8ece9] px-6 py-12 text-center">
                  <h3 className="font-semibold">
                    No matching requests
                  </h3>
                  <p className="mt-2 text-sm text-[#68766e]">
                    Try changing your search or
                    status filter.
                  </p>
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="mt-4 text-sm font-semibold text-[#196e58] hover:underline">
                    Clear filters
                  </button>
                </div>
              ) : (
                <AdminBuildingRequestTable requests={filteredRequests}/>
              )}
              <div className="border-t border-[#e8ece9] px-6 py-4">
                <p aria-live="polite" className="text-sm text-[#68766e]">
                  Showing {filteredRequests.length} of{" "}
                  {totalRequests} requests
                </p>
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  );
}
