"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FINANCIAL_DESCRIPTIONS } from "@/lib/apartments/constants";
import { getApartment } from "@/lib/api/apartments";
import { ApiRequestError, errorMessage } from "@/lib/api/client";
import type { ApartmentDetail } from "@/types/apartment";
import { ErrorState, LoadingState, Notice, PageHeader, primaryButton } from "@/components/ui/states";
import { FinancialBadge, OccupancyBadge, floorLabel } from "./StatusBadge";

type State =
  | { status: "loading" }
  | { status: "error"; title: string; message: string; canRetry: boolean }
  | { status: "ready"; apartment: ApartmentDetail };

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
}

export default function ApartmentDetails({
  buildingId,
  buildingName,
  apartmentId,
  notice,
}: {
  buildingId: string;
  buildingName: string;
  apartmentId: string;
  notice?: string;
}) {
  const [state, setState] = useState<State>({ status: "loading" });
  const [reloadKey, setReloadKey] = useState(0);
  const listHref = `/buildings/${buildingId}/apartments`;

  useEffect(() => {
    const controller = new AbortController();
    getApartment(buildingId, apartmentId, controller.signal)
      .then((apartment) => setState({ status: "ready", apartment }))
      .catch((error) => {
        if (controller.signal.aborted) return;
        const status = error instanceof ApiRequestError ? error.status : 0;
        setState({
          status: "error",
          title: status === 404 ? "Apartment not found" : status === 403 ? "You don't have access" : "We couldn't load this apartment",
          message: status === 404 ? "This apartment doesn't exist in this building, or it was removed." : errorMessage(error),
          canRetry: status !== 404 && status !== 403,
        });
      });
    return () => controller.abort();
  }, [buildingId, apartmentId, reloadKey]);

  const title = state.status === "ready" ? `Apartment ${state.apartment.apartmentNumber}` : "Apartment details";

  return (
    <div className="space-y-6">
      <PageHeader
        crumbs={[{ label: "Workspace", href: "/dashboard" }, { label: buildingName }, { label: "Apartments", href: listHref }, { label: title }]}
        title={title}
        action={
          state.status === "ready" && state.apartment.canManage ? (
            <Link href={`${listHref}/${apartmentId}/edit`} className={primaryButton} aria-label={`Edit apartment ${state.apartment.apartmentNumber}`}>
              Edit apartment
            </Link>
          ) : undefined
        }
      />

      {notice && <Notice>{notice}</Notice>}
      {state.status === "loading" && <LoadingState label="Loading apartment…" />}
      {state.status === "error" && (
        <>
          <ErrorState
            title={state.title}
            message={state.message}
            onRetry={state.canRetry ? () => { setState({ status: "loading" }); setReloadKey((key) => key + 1); } : undefined}
          />
          <Link href={listHref} className="inline-block text-sm font-semibold text-[#1c765a] hover:underline">← Back to apartments</Link>
        </>
      )}

      {state.status === "ready" && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
          <section aria-labelledby="details-heading" className="rounded-xl border border-[#e2e8e4] bg-white p-5 sm:p-7">
            <h2 id="details-heading" className="text-sm font-semibold text-[#2b4339]">Apartment information</h2>
            <dl className="mt-5 grid gap-x-6 gap-y-5 sm:grid-cols-2">
              <div>
                <dt className="text-[11px] uppercase tracking-[.1em] text-[#89958e]">Apartment number</dt>
                <dd className="mt-1.5 break-words text-sm font-semibold text-[#253c33]">{state.apartment.apartmentNumber}</dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-[.1em] text-[#89958e]">Floor</dt>
                <dd className="mt-1.5 text-sm text-[#253c33]">{floorLabel(state.apartment.floorNumber)}</dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-[.1em] text-[#89958e]">Occupancy status</dt>
                <dd className="mt-1.5"><OccupancyBadge status={state.apartment.occupancyStatus} /></dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-[.1em] text-[#89958e]">Financial status</dt>
                <dd className="mt-1.5">
                  <FinancialBadge status={state.apartment.status} />
                  <p className="mt-1.5 text-[11px] text-[#7c8981]">{FINANCIAL_DESCRIPTIONS[state.apartment.status]}</p>
                </dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-[.1em] text-[#89958e]">Building</dt>
                <dd className="mt-1.5 text-sm text-[#253c33]">{state.apartment.buildingName}</dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-[.1em] text-[#89958e]">Created</dt>
                <dd className="mt-1.5 text-sm text-[#253c33]">{formatDate(state.apartment.createdAt)}</dd>
              </div>
            </dl>
          </section>

          <aside className="space-y-4">
            <section aria-labelledby="residents-heading" className="rounded-xl border border-[#e2e8e4] bg-white p-5">
              <h2 id="residents-heading" className="text-sm font-semibold text-[#2b4339]">Owners &amp; tenants</h2>
              <p className="mt-2 text-xs leading-5 text-[#7c8981]">Current and past owners and tenants of this apartment.</p>
              <Link href={`/apartments/${apartmentId}/residents`} className="mt-4 inline-block text-xs font-semibold text-[#1c765a] hover:underline">
                Open owners &amp; tenants →
              </Link>
            </section>
            <section aria-labelledby="shares-heading" className="rounded-xl border border-[#e2e8e4] bg-white p-5">
              <h2 id="shares-heading" className="text-sm font-semibold text-[#2b4339]">Contribution share</h2>
              <p className="mt-2 text-xs leading-5 text-[#7c8981]">Percentages are set per version in Apartment shares, not on the apartment.</p>
              <Link href={`/buildings/${buildingId}/shares`} className="mt-4 inline-block text-xs font-semibold text-[#1c765a] hover:underline">
                Open apartment shares →
              </Link>
            </section>
            <section className="rounded-xl border border-dashed border-[#dce5df] bg-[#fbfcfb] p-5">
              <h2 className="text-sm font-semibold text-[#52645a]">Balance &amp; payments</h2>
              <p className="mt-2 text-xs leading-5 text-[#88948d]">Will appear here once dues and payments are added in a later sprint.</p>
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}
