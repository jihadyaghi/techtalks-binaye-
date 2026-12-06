
"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import BuildingIcon from "@/app/components/buildings/BuildingIcon";
import BuildingRequestDetails from "@/app/components/buildings/BuildingRequestDetails";
import BuildingRequestForm from "@/app/components/buildings/BuildingRequestForm";
import RequestStatusBadge from "@/app/components/buildings/RequestStatusBadge";
import RequestTimeline from "@/app/components/buildings/RequestTimeline";
import RequestSuccess from "@/app/components/buildings/RequestSuccess";
import {getMyBuildingRequest,getMyBuildingRequests,resubmitBuildingRequest} from "@/lib/buildings/client";
import { ApiClientError } from "@/lib/api/client";
import type {BuildingRequest,BuildingRequestInput} from "@/types/buildings";

const BASE_PATH = "/dashboard/building-requests";
export default function BuildingRequestDetailsPage() {
  const params = useParams<{ id: string }>();
  return (
    <RequestDetailsContent key={params.id} requestId={params.id}/>
  );
}
function RequestDetailsContent({requestId}: {requestId: string;}) {
  const [request, setRequest] = useState<BuildingRequest | null>(null);
  const [subsequentRequest, setSubsequentRequest] = useState<BuildingRequest | null>(null);
  const [submittedRequest, setSubmittedRequest] = useState<BuildingRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function loadRequest() {
      try {
        const [currentRequest, requests] = await Promise.all([
            getMyBuildingRequest(requestId, controller.signal),
            getMyBuildingRequests(controller.signal),
          ]);
        if (controller.signal.aborted) return;
        const nextRequest = requests.find(
          (item) => item.previous_request_id === requestId
        );
        setRequest(currentRequest);
        setSubsequentRequest(nextRequest ?? null);
        setError("");
        setErrorStatus(null);
      } 
      catch (error) {
        if (controller.signal.aborted) return;
        if (error instanceof ApiClientError) {
          setError(error.message);
          setErrorStatus(error.status);
        } 
        else {
          setError("Unable to load request details. Please try again.");
        }
      } 
      finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }
    void loadRequest();
    return () => controller.abort();
  }, [requestId, refreshKey]);
  function refreshRequest() {
    setLoading(true);
    setError("");
    setErrorStatus(null);
    setEditing(false);
    setRefreshKey((previous) => previous + 1);
  }
  async function handleResubmit(input: BuildingRequestInput): Promise<BuildingRequest> {
    return resubmitBuildingRequest(requestId, input);
  }
  function handleResubmissionSuccess(newRequest: BuildingRequest) {
    setSubmittedRequest(newRequest);
    setSubsequentRequest(newRequest);
    setEditing(false);
  }
  const canResubmit = request?.status === "REJECTED" && !subsequentRequest;
  return (
    <main className="min-h-screen bg-[#f8faf8] px-5 py-8 text-[#173b34] sm:px-8 lg:px-12">
      <div className="mx-auto max-w-6xl space-y-8">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-sm text-[#68766e]">
          <Link href="/dashboard" className="hover:text-[#196e58]">
            Dashboard
          </Link>
          <BuildingIcon name="chevron" size={14}/>
          <Link href={BASE_PATH} className="hover:text-[#196e58]">
            Building Requests
          </Link>
          <BuildingIcon name="chevron" size={14}/>
          <span aria-current="page" className="font-medium text-[#173b34]">
            Request Details
          </span>
        </nav>
        <Link href={BASE_PATH} className="inline-flex items-center gap-2 text-sm font-medium text-[#196e58] hover:underline">
          <BuildingIcon name="arrow-left" size={17}/>
          Back to My Requests
        </Link>
        {loading && (
          <div role="status" className="space-y-5">
            <p className="sr-only">
              Loading request details...
            </p>
            <div className="animate-pulse rounded-2xl border border-[#e8ece9] bg-white p-6">
              <div className="h-7 w-48 rounded bg-[#e9f3ee]" />
              <div className="mt-4 h-4 w-32 rounded bg-[#e9f3ee]" />
            </div>
            <div className="grid gap-5 lg:grid-cols-3">
              <div className="h-80 animate-pulse rounded-2xl border border-[#e8ece9] bg-white lg:col-span-2" />
              <div className="h-80 animate-pulse rounded-2xl border border-[#e8ece9] bg-white" />
            </div>
          </div>
        )}
        {!loading && error && (
          <section role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-6">
            <div className="flex items-start gap-3">
              <BuildingIcon name="alert" size={23} className="shrink-0 text-red-600"/>
              <div>
                <h2 className="font-semibold text-red-800">
                  {errorStatus === 404
                    ? "Request not found"
                    : "Unable to load request"}
                </h2>
                <p className="mt-2 text-sm text-red-700">
                  {error}
                </p>
                <div className="mt-5 flex flex-wrap gap-3">
                  {errorStatus !== 404 && (
                    <button
                      type="button"
                      onClick={refreshRequest}
                      className="rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-100">
                      Try again
                    </button>
                  )}
                  <Link
                    href={BASE_PATH}
                    className="rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-100">
                    Back to My Requests
                  </Link>
                </div>
              </div>
            </div>
          </section>
        )}
        {!loading && !error && submittedRequest && (
          <div className="mx-auto max-w-3xl space-y-4">
            <RequestSuccess request={submittedRequest}/>
            <Link
              href={`${BASE_PATH}/${encodeURIComponent(
                submittedRequest.id
              )}`}
              className="block text-center text-sm font-semibold text-[#196e58] hover:underline">
              View New Request
            </Link>
          </div>
        )}
        {!loading &&
          !error &&
          !submittedRequest &&
          request && (
            <>
              <header className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#5c8a6a]">
                    Building Request #{request.id}
                  </p>
                  <h1 className="mt-3 break-words text-3xl font-semibold tracking-tight sm:text-4xl">
                    {request.name}
                  </h1>
                  <p className="mt-3 text-sm text-[#68766e]">
                    {request.area}, {request.city}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <RequestStatusBadge status={request.status}/>
                  {!editing && (
                    <button type="button" onClick={refreshRequest} className="inline-flex items-center gap-2 rounded-lg border border-[#dce5df] bg-white px-4 py-2 text-sm font-medium text-[#196e58] hover:bg-[#e9f3ee]">
                      <BuildingIcon name="refresh" size={16}/>
                      Refresh
                    </button>
                  )}
                </div>
              </header>
              {request.status === "PENDING" && (
                <section className="flex items-start gap-4 rounded-xl border border-amber-200 bg-amber-50 p-5">
                  <BuildingIcon name="requests" size={23} className="shrink-0 text-amber-700"/>
                  <div>
                    <h2 className="font-semibold text-amber-800">
                      Pending Review
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-amber-800">
                      Your request is waiting for
                      approval by a platform
                      administrator.
                    </p>
                  </div>
                </section>
              )}
              {request.status === "APPROVED" && (
                <section className="flex flex-col gap-4 rounded-xl border border-[#dce9e1] bg-[#e9f3ee] p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    <BuildingIcon name="check" size={24} className="shrink-0 text-[#196e58]"/>
                    <div>
                      <h2 className="font-semibold text-[#196e58]">
                        Request Approved
                      </h2>
                      <p className="mt-2 text-sm leading-relaxed text-[#426c57]">
                        Your building has been created.
                        You can find it in My Buildings
                        if your membership is active.
                      </p>
                    </div>
                  </div>
                  <Link
                    href="/dashboard/buildings"
                    className="shrink-0 rounded-lg bg-[#1a6b57] px-4 py-3 text-center text-sm font-semibold text-white hover:bg-[#155947]">
                    My Buildings
                  </Link>
                </section>
              )}
              {request.status === "REJECTED" && (
                <section className="rounded-xl border border-red-200 bg-red-50 p-5">
                  <div className="flex items-start gap-3">
                    <BuildingIcon name="alert" size={24} className="shrink-0 text-red-600"/>
                    <div className="min-w-0">
                      <h2 className="font-semibold text-red-800">
                        Request Rejected
                      </h2>
                      <h3 className="mt-4 text-xs font-semibold uppercase tracking-wide text-red-700">
                        Rejection Reason
                      </h3>
                      <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-red-800">
                        {request.rejection_reason || "No rejection reason available."}
                      </p>
                      {canResubmit && (
                        <p className="mt-4 text-sm text-red-700">
                          Correct the information and
                          submit a new request.
                        </p>
                      )}
                    </div>
                  </div>
                </section>
              )}
              {subsequentRequest && (
                <section className="rounded-xl border border-[#dce9e1] bg-[#e9f3ee] p-5">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h2 className="font-semibold text-[#196e58]">
                        Request Already Resubmitted
                      </h2>
                      <p className="mt-2 text-sm text-[#426c57]">
                        A corrected request has already
                        been submitted.
                      </p>
                      <div className="mt-3 flex flex-wrap items-center gap-3">
                        <span className="text-sm font-medium">
                          Request #{subsequentRequest.id}
                        </span>
                        <RequestStatusBadge status={subsequentRequest.status}/>
                      </div>
                    </div>

                    <Link
                      href={`${BASE_PATH}/${encodeURIComponent(subsequentRequest.id)}`}
                      className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1a6b57] px-4 py-3 text-sm font-semibold text-white hover:bg-[#155947]">
                      View New Request
                      <BuildingIcon name="chevron" size={15}/>
                    </Link>
                  </div>
                </section>
              )}
              {request.previous_request_id && (
                <section className="rounded-xl border border-[#e8ece9] bg-white p-5">
                  <h2 className="text-sm font-semibold">
                    Previous Request
                  </h2>
                  <p className="mt-2 text-sm text-[#68766e]">
                    This request was submitted as a
                    correction to a previous request.
                  </p>
                  <Link
                    href={`${BASE_PATH}/${encodeURIComponent(request.previous_request_id)}`}
                    className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-[#196e58] hover:underline">
                    View Request #
                    {request.previous_request_id}
                    <BuildingIcon name="chevron" size={15}/>
                  </Link>
                </section>
              )}
              {!editing && (
                <>
                  <div className="grid items-start gap-6 lg:grid-cols-3">
                    <div className="lg:col-span-2">
                      <BuildingRequestDetails request={request}/>
                    </div>
                    <RequestTimeline request={request}/>
                  </div>
                  {canResubmit && (
                    <div className="flex justify-end">
                      <button type="button"
                        onClick={() => setEditing(true)}
                        className="inline-flex items-center gap-2 rounded-lg bg-[#1a6b57] px-5 py-3 text-sm font-semibold text-white hover:bg-[#155947]">
                        <BuildingIcon name="refresh" size={18}/>
                        Edit & Resubmit Request
                      </button>
                    </div>
                  )}
                </>
              )}
              {editing && canResubmit && (
                <section className="mx-auto max-w-4xl space-y-5">
                  <div>
                    <button
                      type="button"
                      onClick={() => setEditing(false)}
                      className="inline-flex items-center gap-2 text-sm font-medium text-[#196e58] hover:underline">
                      <BuildingIcon name="arrow-left" size={16}/>
                      Back to Details
                    </button>
                    <h2 className="mt-4 text-2xl font-semibold">
                      Correct Building Information
                    </h2>
                    <p className="mt-2 text-sm text-[#68766e]">
                      Update the necessary fields based
                      on the rejection reason.
                    </p>
                  </div>
                  <BuildingRequestForm
                    initialValues={{
                      name: request.name,
                      city: request.city,
                      area: request.area,
                      street: request.street,
                      building_number:
                        request.building_number,
                      number_of_floors:
                        request.number_of_floors,
                      description:
                        request.description,
                    }}
                    submitLabel="Resubmit Request"
                    cancelHref={BASE_PATH}
                    onSubmit={handleResubmit}
                    onSuccess={
                      handleResubmissionSuccess
                    }/>
                </section>
              )}
            </>
          )}
      </div>
    </main>
  );
}
