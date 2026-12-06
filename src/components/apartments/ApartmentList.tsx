"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { listApartments } from "@/lib/api/apartments";
import { ApiRequestError, errorMessage } from "@/lib/api/frontend-client";
import type { Apartment } from "@/types/apartment";
import { ErrorState, LoadingState, Notice, PageHeader, primaryButton } from "@/components/ui/states";
import ApartmentEmptyState from "./ApartmentEmptyState";
import ApartmentTable from "./ApartmentTable";

type State =
  | { status: "loading" }
  | { status: "error"; title: string; message: string; canRetry: boolean }
  | { status: "ready"; apartments: Apartment[] };

export default function ApartmentList({
  buildingId,
  buildingName,
  canManage,
  notice,
}: {
  buildingId: string;
  buildingName: string;
  canManage: boolean;
  notice?: string;
}) {
  const [state, setState] = useState<State>({ status: "loading" });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    listApartments(buildingId, controller.signal)
      .then((apartments) => setState({ status: "ready", apartments }))
      .catch((error) => {
        if (controller.signal.aborted) return; // stale request (unmounted or reloaded)
        const forbidden = error instanceof ApiRequestError && error.status === 403;
        setState({
          status: "error",
          title: forbidden ? "You don't have access" : "We couldn't load the apartments",
          message: errorMessage(error),
          canRetry: !forbidden,
        });
      });
    return () => controller.abort();
  }, [buildingId, reloadKey]);

  function retry() {
    setState({ status: "loading" });
    setReloadKey((key) => key + 1);
  }

  const count = state.status === "ready" ? state.apartments.length : null;

  return (
    <div className="space-y-6">
      <PageHeader
        crumbs={[{ label: "Workspace", href: "/dashboard" }, { label: buildingName }, { label: "Apartments" }]}
        title="Apartments"
        description={`Apartments registered in ${buildingName}. Financial status determines whether an apartment is eligible for contribution shares.; financial status decides whether an apartment takes part in shares and dues.`}
        action={canManage ? <Link href={`/buildings/${buildingId}/apartments/new`} className={primaryButton}>Add apartment</Link> : undefined}
      />

      {notice && <Notice>{notice}</Notice>}

      {state.status === "loading" && <LoadingState label="Loading apartments…" />}
      {state.status === "error" && <ErrorState title={state.title} message={state.message} onRetry={state.canRetry ? retry : undefined} />}
      {state.status === "ready" &&
        (state.apartments.length === 0 ? (
          <ApartmentEmptyState buildingId={buildingId} canManage={canManage} />
        ) : (
          <>
            <p className="text-xs text-[#7c8981]" aria-live="polite">
              {count} {count === 1 ? "apartment" : "apartments"} · sorted by floor, then apartment number
            </p>
            <ApartmentTable apartments={state.apartments} buildingId={buildingId} canManage={canManage} />
          </>
        ))}
    </div>
  );
}
