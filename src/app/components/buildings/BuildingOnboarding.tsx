
"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import BuildingIcon from "./BuildingIcon";
import BuildingCard from "./BuildingCard";
import RequestStatusBadge from "./RequestStatusBadge";
import LogoutButton from "../LogoutButton";
import {getMyBuildings,getMyBuildingRequests} from "@/lib/buildings/client";
import { ApiClientError } from "@/lib/api/client";
import type {MyBuilding,BuildingRequest} from "@/types/buildings";

interface BuildingOnboardingProps {
  userName: string;
  userEmail: string;
  isPlatformAdmin: boolean;
}
export default function BuildingOnboarding({userName, userEmail, isPlatformAdmin}: BuildingOnboardingProps) {
  const [buildings, setBuildings] = useState<MyBuilding[]>([]);
  const [requests, setRequests] = useState<BuildingRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function loadData() {
      try {
        const [buildingData, requestData] = await Promise.all([
            getMyBuildings(controller.signal),
            getMyBuildingRequests(controller.signal),
          ]);
        if (controller.signal.aborted) return;
        setBuildings(buildingData);
        setRequests(requestData);
        setError("");
      } catch (error) {
        if (controller.signal.aborted) return;
        setBuildings([]);
        setRequests([]);
        if (error instanceof ApiClientError) {
          setError(error.message);
        } 
        else {
          setError("Unable to load your workspace. Please try again.");
        }
      } 
      finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }
    void loadData();
    return () => controller.abort();
  }, [refreshKey]);
  function refreshWorkspace() {
    setLoading(true);
    setError("");
    setRefreshKey((previous) => previous + 1);
  }
  const pendingRequests = requests.filter(
    (request) => request.status === "PENDING"
  );
  const resubmittedRequestIds = new Set(requests
      .map((request) => request.previous_request_id)
      .filter(Boolean)
  );
  const rejectedRequests = requests.filter(
    (request) => request.status === "REJECTED" && !resubmittedRequestIds.has(request.id));
  const hasBuildings = buildings.length > 0;
  const firstName = userName.trim().split(/\s+/)[0] || "there";
  return (
    <div className="min-h-screen bg-[#f8faf8] text-[#173b34]">
      <header className="border-b border-[#e8ece9] bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-6 sm:px-8">
          <Link
            href="/onboarding"
            aria-label="Binaye workspace"
            className="flex items-center gap-3">
            <span className="flex h-9 items-end gap-[3px]">
              <i className="mb-1 h-5 w-[7px] skew-y-[-22deg] bg-[#258368]" />
              <i className="mb-1 h-7 w-[7px] skew-y-[-22deg] bg-[#258368]" />
              <i className="mb-1 h-9 w-[7px] skew-y-[-22deg] bg-[#258368]" />
            </span>
            <span className="text-[27px] font-bold tracking-[-1.6px] text-[#173c34]">
              binaye
              <span className="text-[#408970]">.</span>
            </span>
          </Link>
          <div className="flex items-center gap-4">
            <span className="hidden text-sm font-medium text-[#68766e] sm:block">
              {userName}
            </span>
            <LogoutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-14">
        <section className="text-center">
          <div className="mx-auto grid h-20 w-20 place-items-center rounded-2xl bg-[#e9f3ee] text-[#196e58]">
            <BuildingIcon
              name="building"
              size={40}/>
          </div>
          <p className="mt-6 text-xs font-semibold uppercase tracking-[0.2em] text-[#5c8a6a]">
            Your residential workspace
          </p>
          <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">
            {loading || error
              ? `Welcome, ${firstName}.`
              : hasBuildings
                ? `Welcome back, ${firstName}.`
                : `Welcome to Binaye, ${firstName}.`}
          </h1>
          <p className="mx-auto mt-4 max-w-lg text-sm leading-relaxed text-[#68766e] sm:text-base">
            Manage your buildings, track your
            registration requests, and simplify
            your shared living experience.
          </p>
        </section>
        {loading && (
          <div
            role="status"
            aria-live="polite"
            className="mt-10 grid gap-5 md:grid-cols-2">
            <span className="sr-only">
              Loading your workspace...
            </span>
            {[1, 2].map((item) => (
              <div
                key={item}
                className="h-56 animate-pulse rounded-2xl border border-[#e8ece9] bg-white p-6">
                <div className="h-12 w-12 rounded-xl bg-[#e9f3ee]" />
                <div className="mt-6 h-5 w-40 rounded bg-[#e9f3ee]" />
                <div className="mt-4 h-4 w-3/4 rounded bg-[#e9f3ee]" />
              </div>
            ))}
          </div>
        )}
        {!loading && error && (
          <section
            role="alert"
            className="mt-10 rounded-2xl border border-red-200 bg-red-50 p-6">
            <h2 className="font-semibold text-red-800">
              Unable to load your workspace
            </h2>
            <p className="mt-2 text-sm text-red-700">
              {error}
            </p>
            <button
              type="button"
              onClick={refreshWorkspace}
              className="mt-4 inline-flex items-center gap-2 rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-medium text-red-700">
              <BuildingIcon name="refresh" size={16}/>
              Try Again
            </button>
          </section>
        )}
        {!loading && !error && (
          <div className="mt-10 space-y-8">
            {isPlatformAdmin && (
              <section className="flex flex-col gap-4 rounded-2xl border border-[#dce9e1] bg-[#e9f3ee] p-6 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-4">
                  <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white text-[#196e58]">
                    <BuildingIcon name="shield" size={25}/>
                  </div>
                  <div>
                    <h2 className="font-semibold text-[#196e58]">
                      Platform Administration
                    </h2>
                    <p className="mt-2 text-sm text-[#426c57]">
                      Review and manage building
                      registration requests.
                    </p>
                  </div>
                </div>
                <Link href="/admin/building-requests" className="shrink-0 rounded-lg bg-[#1a6b57] px-5 py-3 text-center text-sm font-semibold text-white hover:bg-[#155947]">
                  Open Administration
                </Link>
              </section>
            )}
            {pendingRequests.length > 0 && (
              <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
                <div className="flex items-start gap-3">
                  <BuildingIcon name="requests" size={24} className="shrink-0 text-amber-700"/>
                  <div>
                    <h2 className="font-semibold text-amber-900">
                      Building Requests Under Review
                    </h2>
                    <p className="mt-2 text-sm text-amber-800">
                      Your submitted requests are
                      awaiting administrator approval.
                    </p>
                  </div>
                </div>
                <div className="mt-5 space-y-3">
                  {pendingRequests.map((request) => (
                    <div
                      key={request.id}
                      className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-200 bg-white p-4">
                      <div className="min-w-0">
                        <h3 className="break-words text-sm font-semibold">
                          {request.name}
                        </h3>
                        <p className="mt-1 text-xs text-[#68766e]">
                          Request #{request.id}
                        </p>
                      </div>
                      <RequestStatusBadge status={request.status}/>
                      <Link
                        href={`/dashboard/building-requests/${encodeURIComponent(request.id)}`}
                        className="text-sm font-semibold text-[#196e58] hover:underline">
                        View Details
                      </Link>
                    </div>
                  ))}
                </div>
              </section>
            )}
            {rejectedRequests.length > 0 && (
              <section className="rounded-2xl border border-red-200 bg-red-50 p-6">
                <div className="flex items-start gap-3">
                  <BuildingIcon name="alert" size={24} className="shrink-0 text-red-600"/>
                  <div>
                    <h2 className="font-semibold text-red-800">
                      Requests Requiring Correction
                    </h2>
                    <p className="mt-2 text-sm text-red-700">
                      Review the rejection reasons
                      before submitting corrected
                      requests.
                    </p>
                  </div>
                </div>
                <div className="mt-5 space-y-3">
                  {rejectedRequests.map((request) => (
                    <div
                      key={request.id}
                      className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-red-200 bg-white p-4">
                      <div className="min-w-0">
                        <h3 className="break-words text-sm font-semibold">
                          {request.name}
                        </h3>
                        <p className="mt-1 text-xs text-[#68766e]">
                          Request #{request.id}
                        </p>
                      </div>
                      <RequestStatusBadge status={request.status}/>
                      <Link
                        href={`/dashboard/building-requests/${encodeURIComponent(request.id)}`}
                        className="text-sm font-semibold text-red-700 hover:underline">
                        View &amp; Resubmit
                      </Link>
                    </div>
                  ))}
                </div>
              </section>
            )}
            {hasBuildings && (
              <section>
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-semibold">
                      Your Buildings
                    </h2>
                    <p className="mt-2 text-sm text-[#68766e]">
                      Buildings you are currently a
                      member of.
                    </p>
                  </div>
                  <Link
                    href="/dashboard/buildings"
                    className="inline-flex items-center gap-2 text-sm font-semibold text-[#196e58] hover:underline">
                    View My Buildings
                    <BuildingIcon name="chevron" size={16}/>
                  </Link>
                </div>
                <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                  {buildings.map((building) => (
                    <BuildingCard key={building.id} building={building}/>
                  ))}
                </div>
              </section>
            )}
            <section>
              <h2 className="mb-5 text-xl font-semibold">
                {hasBuildings
                  ? "Expand Your Workspace"
                  : "Get Started"}
              </h2>
              <div className="grid gap-5 md:grid-cols-2">
                <article className="flex flex-col rounded-2xl border border-[#dce9e1] bg-white p-7 shadow-sm">
                  <div className="grid h-14 w-14 place-items-center rounded-xl bg-[#e9f3ee] text-[#196e58]">
                    <BuildingIcon name="building" size={28}/>
                  </div>
                  <h3 className="mt-6 text-xl font-semibold">
                    Create a Building
                  </h3>
                  <p className="mt-3 flex-1 text-sm leading-relaxed text-[#68766e]">
                    Register your residential building
                    and submit a request for platform
                    administrator approval.
                  </p>
                  <Link
                    href="/dashboard/buildings/request"
                    className="mt-7 inline-flex items-center justify-center gap-2 rounded-lg bg-[#1a6b57] px-5 py-3 text-sm font-semibold text-white hover:bg-[#155947]">
                    <BuildingIcon name="plus" size={18}/>
                    Create Building
                  </Link>
                </article>
                <article className="flex flex-col rounded-2xl border border-[#e8ece9] bg-white p-7 shadow-sm">
                  <div className="grid h-14 w-14 place-items-center rounded-xl bg-[#f0f3f1] text-[#68766e]">
                    <svg
                      width="28"
                      height="28"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true">
                      <circle cx="9" cy="8" r="3" />
                      <path d="M3 21v-3a6 6 0 0 1 12 0v3M16 5a3 3 0 0 1 0 6M21 21v-3a6 6 0 0 0-4-5" />
                    </svg>
                  </div>
                  <h3 className="mt-6 text-xl font-semibold">
                    Join a Building
                  </h3>
                  <p className="mt-3 flex-1 text-sm leading-relaxed text-[#68766e]">
                    Ask the administrator of your building to add you
                    from the Members page, using the email of this
                    account. The building then appears here.
                  </p>
                  <p className="mt-7 break-all rounded-lg bg-[#f0f3f1] px-5 py-3 text-center text-sm font-semibold text-[#426c57]">
                    {userEmail}
                  </p>
                </article>
              </div>
            </section>
            <nav aria-label="Building workspace navigation" className="flex flex-wrap items-center justify-center gap-5">
              <Link
                href="/dashboard/building-requests"
                className="inline-flex items-center gap-2 text-sm font-semibold text-[#196e58] hover:underline">
                <BuildingIcon name="requests" size={18}/>
                My Building Requests
              </Link>
              <Link
                href="/dashboard/buildings"
                className="inline-flex items-center gap-2 text-sm font-semibold text-[#196e58] hover:underline">
                <BuildingIcon
                  name="building"
                  size={18}/>
                My Buildings
              </Link>
              <button
                type="button"
                onClick={refreshWorkspace}
                className="inline-flex items-center gap-2 text-sm font-medium text-[#68766e] hover:text-[#196e58]">
                <BuildingIcon name="refresh" size={16}/>
                Refresh
              </button>
            </nav>
          </div>
        )}
        <footer className="mt-14 border-t border-[#e8ece9] pt-6 text-center">
          <p className="text-xs text-[#68766e]">
            Good neighbors. Clear numbers.
          </p>
          <p className="mt-2 text-xs text-[#68766e]">
            Binaye — Thoughtfully built for the
            place you call home.
          </p>
        </footer>
      </main>
    </div>
  );
}
