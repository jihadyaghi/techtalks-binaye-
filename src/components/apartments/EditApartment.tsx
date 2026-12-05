"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getApartment } from "@/lib/api/apartments";
import { ApiRequestError, errorMessage } from "@/lib/api/client";
import type { ApartmentDetail } from "@/types/apartment";
import { ErrorState, LoadingState, PageHeader } from "@/components/ui/states";
import ApartmentForm from "./ApartmentForm";

type State =
  | { status: "loading" }
  | { status: "error"; title: string; message: string; canRetry: boolean }
  | { status: "ready"; apartment: ApartmentDetail };

/** Loads the current apartment, then shows the form pre-filled with its values. */
export default function EditApartment({ buildingId, buildingName, apartmentId }: { buildingId: string; buildingName: string; apartmentId: string }) {
  const [state, setState] = useState<State>({ status: "loading" });
  const [reloadKey, setReloadKey] = useState(0);
  const listHref = `/buildings/${buildingId}/apartments`;
  const detailHref = `${listHref}/${apartmentId}`;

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
          message: status === 404 ? "This apartment doesn't exist in this building." : errorMessage(error),
          canRetry: status !== 404 && status !== 403,
        });
      });
    return () => controller.abort();
  }, [buildingId, apartmentId, reloadKey]);

  const number = state.status === "ready" ? state.apartment.apartmentNumber : "";

  return (
    <div className="space-y-6">
      <PageHeader
        crumbs={[
          { label: "Workspace", href: "/dashboard" },
          { label: buildingName },
          { label: "Apartments", href: listHref },
          { label: number ? `Apartment ${number}` : "Apartment", href: detailHref },
          { label: "Edit" },
        ]}
        title={number ? `Edit apartment ${number}` : "Edit apartment"}
        description="Update the apartment number, floor, occupancy or financial status."
      />
      {state.status === "loading" && <LoadingState label="Loading apartment…" />}
      {state.status === "error" && (
        <>
          <ErrorState title={state.title} message={state.message} onRetry={state.canRetry ? () => { setState({ status: "loading" }); setReloadKey((key) => key + 1); } : undefined} />
          <Link href={listHref} className="inline-block text-sm font-semibold text-[#1c765a] hover:underline">← Back to apartments</Link>
        </>
      )}
      {state.status === "ready" && (
        state.apartment.canManage ? (
          <ApartmentForm buildingId={buildingId} apartment={state.apartment} cancelHref={detailHref} />
        ) : (
          <ErrorState title="You don't have access" message="Only building administrators can edit apartments." />
        )
      )}
    </div>
  );
}
