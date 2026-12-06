
"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import BuildingCard from "@/app/components/buildings/BuildingCard";
import BuildingIcon from "@/app/components/buildings/BuildingIcon";
import { getMyBuildings } from "@/lib/buildings/client";
import { ApiClientError } from "@/lib/api/client";
import type { MyBuilding } from "@/types/buildings";

export default function MyBuildingsPage() {
  const [buildings, setBuildings] = useState<MyBuilding[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function loadBuildings() {
      setLoading(true);
      setError("");
      try {
        const data = await getMyBuildings(controller.signal);
        if (!controller.signal.aborted) {
          setBuildings(data);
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
          setError("Unable to load your buildings. Please try again.");
        }
      } 
      finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }
    void loadBuildings();
    return () => controller.abort();
  }, [refreshKey]);
  const adminMemberships = buildings.filter(
    (building) => building.membership.roles.some((role) => role.code === "BUILDING_ADMIN")).length;
  const totalBuildings = buildings.length;
  return (
    <main className="min-h-screen bg-[#f8faf8] px-5 py-8 text-[#173b34] sm:px-8 lg:px-12">
      <div className="mx-auto max-w-7xl space-y-8">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm text-[#68766e]">
          <Link href="/dashboard" className="transition hover:text-[#196e58]">
            Dashboard
          </Link>
          <BuildingIcon name="chevron" size={14} />
          <span aria-current="page" className="font-medium text-[#173b34]">
            My Buildings
          </span>
        </nav>
        <header className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#5c8a6a]">
              Building Management
            </p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
              My Buildings
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#68766e]">
              View your buildings, memberships, and
              assigned roles.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/dashboard/building-requests" className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#dce5df] bg-white px-4 py-3 text-sm font-medium text-[#196e58] transition hover:bg-[#e9f3ee]">
              <BuildingIcon name="requests" size={18} />
              My Requests
            </Link>
            <Link href="/dashboard/buildings/request" className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1a6b57] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#155947]">
              <BuildingIcon name="plus" size={19} />
              New Building Request
            </Link>
          </div>
        </header>
        {loading && (
          <div role="status" aria-live="polite">
            <p className="sr-only">
              Loading your buildings...
            </p>
            <div className="grid gap-5 sm:grid-cols-2">
              {[1, 2].map((item) => (
                <div key={item} className="h-28 animate-pulse rounded-2xl border border-[#e8ece9] bg-white">
                  <div className="m-5 h-4 w-32 rounded bg-[#e9f3ee]" />
                  <div className="m-5 h-8 w-16 rounded bg-[#e9f3ee]" />
                </div>
              ))}
            </div>
            <div className="mt-8 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {[1, 2, 3].map((item) => (
                <div key={item} className="h-80 animate-pulse rounded-2xl border border-[#e8ece9] bg-white p-6">
                  <div className="h-12 w-12 rounded-xl bg-[#e9f3ee]" />
                  <div className="mt-5 h-5 w-2/3 rounded bg-[#e9f3ee]" />
                  <div className="mt-3 h-4 w-1/2 rounded bg-[#e9f3ee]" />
                  <div className="mt-8 h-20 rounded-lg bg-[#f8faf8]" />
                </div>
              ))}
            </div>
          </div>
        )}
        {!loading && error && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-6">
            <div className="flex items-start gap-3">
              <BuildingIcon name="alert" size={22} className="shrink-0 text-red-600"/>
              <div>
                <h2 className="font-semibold text-red-800">
                  Unable to load buildings
                </h2>
                <p className="mt-2 text-sm text-red-700">
                  {error}
                </p>
                <button type="button" onClick={() => setRefreshKey((previous) => previous + 1)}
                  className="mt-4 inline-flex items-center gap-2 rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-100">
                  <BuildingIcon name="refresh" size={16} />
                  Try again
                </button>
              </div>
            </div>
          </div>
        )}
        {!loading && !error && (
          <>
            <section aria-label="Building statistics" className="grid gap-5 sm:grid-cols-2">
              <div className="rounded-2xl border border-[#e8ece9] bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium text-[#68766e]">
                    Total Buildings
                  </p>
                  <div className="rounded-lg bg-[#e9f3ee] p-2 text-[#196e58]">
                    <BuildingIcon name="building" size={21}/>
                  </div>
                </div>
                <p className="mt-3 text-3xl font-semibold">
                  {totalBuildings}
                </p>
                <p className="mt-2 text-xs text-[#68766e]">
                  Your active building memberships
                </p>
              </div>
              <div className="rounded-2xl border border-[#e8ece9] bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium text-[#68766e]">
                    Admin Memberships
                  </p>
                  <div className="rounded-lg bg-[#e9f3ee] p-2 text-[#196e58]">
                    <BuildingIcon name="shield" size={21}/>
                  </div>
                </div>
                <p className="mt-3 text-3xl font-semibold">
                  {adminMemberships}
                </p>
                <p className="mt-2 text-xs text-[#68766e]">
                  Buildings you administer
                </p>
              </div>
            </section>
            {buildings.length === 0 ? (
              <section className="rounded-2xl border border-dashed border-[#cbdcd0] bg-white px-6 py-16 text-center">
                <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-[#e9f3ee] text-[#196e58]">
                  <BuildingIcon name="building" size={32}/>
                </div>
                <h2 className="mt-6 text-xl font-semibold">
                  No buildings yet
                </h2>
                <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[#68766e]">
                  You do not have any active building
                  memberships. Submit a building request
                  to get started.
                </p>
                <Link
                  href="/dashboard/buildings/request"
                  className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#1a6b57] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#155947]">
                  <BuildingIcon name="plus" size={18} />
                  Create Building Request
                </Link>
              </section>
            ) : (
              <section>
                <div className="mb-5 flex items-center justify-between">
                  <h2 className="text-xl font-semibold">
                    Your Buildings
                  </h2>
                  <span className="text-sm text-[#68766e]">
                    {buildings.length}{" "}
                    {buildings.length === 1
                      ? "building"
                      : "buildings"}
                  </span>
                </div>
                <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                  {buildings.map((building) => (
                    <BuildingCard key={building.id} building={building}/>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}
