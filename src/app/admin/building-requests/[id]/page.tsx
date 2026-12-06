
"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import BuildingIcon from "@/app/components/buildings/BuildingIcon";
import BuildingRequestDetails from "@/app/components/buildings/BuildingRequestDetails";
import RequestStatusBadge from "@/app/components/buildings/RequestStatusBadge";
import RequestTimeline from "@/app/components/buildings/RequestTimeline";
import RequesterInformation from "@/app/components/buildings/admin/RequesterInformation";
import DuplicateWarning from "@/app/components/buildings/admin/DuplicateWarning";
import ReviewActions from "@/app/components/buildings/admin/ReviewActions";
import { getAdminBuildingRequest } from "@/lib/buildings/client";
import { ApiClientError } from "@/lib/api/client";
import type {AdminBuildingRequestDetails,ApprovalResult,BuildingRequest} from "@/types/buildings";

const BASE_PATH = "/admin/building-requests";
export default function AdminRequestDetailsPage() {
  const params = useParams<{ id: string }>();
  return (
    <AdminRequestDetailsContent key={params.id} requestId={params.id}/>
  );
}
function AdminRequestDetailsContent({requestId,}: {requestId: string;}) {
  const [details, setDetails] = useState<AdminBuildingRequestDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [successMessage, setSuccessMessage] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function loadRequest() {
      try {
        const data = await getAdminBuildingRequest(requestId, controller.signal);
        if (controller.signal.aborted) return;
        setDetails(data);
        setError("");
        setErrorStatus(null);
      } 
      catch (error) {
        if (controller.signal.aborted) return;
        setDetails(null);
        if (error instanceof ApiClientError) {
          setError(error.message);
          setErrorStatus(error.status);
          if (error.status === 401 || error.status === 403) {
            setSuccessMessage("");
          }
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
    setRefreshKey((previous) => previous + 1);
  }
  function handleApprovalSuccess(result: ApprovalResult) {
    setSuccessMessage(`Building request approved successfully. Building #${result.buildingId} has been created.`);
    refreshRequest();
  }
  function handleRejectionSuccess(result: BuildingRequest) {
    setSuccessMessage(`Building request #${result.id} has been rejected successfully.`);
    refreshRequest();
  }
  const request = details?.request;
  const duplicates = details?.duplicates;
  const isPending = request?.status === "PENDING";
  const isApproved = request?.status === "APPROVED";
  const isRejected = request?.status === "REJECTED";
  return (
    <main className="px-5 py-8 text-[#173b34] sm:px-8 lg:px-12">
      <div className="mx-auto max-w-7xl space-y-8">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-sm text-[#68766e]">
          <span>Administration</span>
          <BuildingIcon name="chevron" size={14}/>
          <Link
            href={BASE_PATH}
            className="hover:text-[#196e58]">
            Building Requests
          </Link>
          <BuildingIcon name="chevron" size={14}/>
          <span aria-current="page" className="font-medium text-[#173b34]">
            Request Review
          </span>
        </nav>
        <Link
          href={BASE_PATH}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#196e58] hover:underline">
          <BuildingIcon name="arrow-left" size={17}/>
          Back to Building Requests
        </Link>
        {successMessage && (
          <section
            role="status"
            aria-live="polite"
            className="flex flex-col gap-4 rounded-xl border border-[#dce9e1] bg-[#e9f3ee] p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <BuildingIcon name="check" size={24} className="shrink-0 text-[#196e58]"/>
              <div>
                <h2 className="font-semibold text-[#196e58]">
                  Review Completed Successfully
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#426c57]">
                  {successMessage}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSuccessMessage("")}
              className="shrink-0 text-sm font-medium text-[#196e58] hover:underline">
              Dismiss
            </button>
          </section>
        )}
        {loading && (
          <div
            role="status"
            aria-live="polite"
            className="space-y-6">
            <p className="sr-only">
              Loading request details...
            </p>
            <div className="animate-pulse rounded-2xl border border-[#e8ece9] bg-white p-6">
              <div className="h-7 w-48 rounded bg-[#e9f3ee]" />
              <div className="mt-4 h-4 w-32 rounded bg-[#e9f3ee]" />
            </div>
            <div className="grid gap-6 lg:grid-cols-3">
              <div className="h-80 animate-pulse rounded-2xl border border-[#e8ece9] bg-white lg:col-span-2" />
              <div className="h-80 animate-pulse rounded-2xl border border-[#e8ece9] bg-white" />
            </div>
            <div className="h-40 animate-pulse rounded-2xl border border-[#e8ece9] bg-white" />
          </div>
        )}
        {!loading && error && (
          <section
            role="alert"
            className="rounded-2xl border border-red-200 bg-red-50 p-6">
            <div className="flex items-start gap-3">
              <BuildingIcon name="alert" size={24} className="shrink-0 text-red-600"/>
              <div>
                <h2 className="font-semibold text-red-800">
                  {errorStatus === 401 ||
                  errorStatus === 403
                    ? "Access Denied"
                    : errorStatus === 404
                      ? "Request Not Found"
                      : "Unable to Load Request"}
                </h2>
                <p className="mt-2 text-sm text-red-700">
                  {error}
                </p>
                <div className="mt-5 flex flex-wrap gap-3">
                  {errorStatus === 401 ? (
                    <Link
                      href="/login"
                      className="rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-medium text-red-700">
                      Sign In
                    </Link>
                  ) : errorStatus === 403 ? (
                    <Link
                      href="/dashboard"
                      className="rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-medium text-red-700">
                      Return to Dashboard
                    </Link>
                  ) : (
                    <>
                      {errorStatus !== 404 && (
                        <button
                          type="button"
                          onClick={refreshRequest}
                          className="rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-100">
                          Try Again
                        </button>
                      )}
                      <Link
                        href={BASE_PATH}
                        className="rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-medium text-red-700">
                        Back to Requests
                      </Link>
                    </>
                  )}
                </div>
              </div>
            </div>
          </section>
        )}
        {!loading && !error && request && duplicates && (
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
                  <button
                    type="button"
                    onClick={refreshRequest}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#dce5df] bg-white px-4 py-2 text-sm font-medium text-[#196e58] hover:bg-[#e9f3ee]">
                    <BuildingIcon name="refresh" size={16}/>
                    Refresh
                  </button>
                </div>
              </header>
              {isPending && (
                <section className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-5">
                  <BuildingIcon name="requests" size={24} className="shrink-0 text-amber-700"/>
                  <div>
                    <h2 className="font-semibold text-amber-900">
                      Request Awaiting Review
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-amber-800">
                      Verify the requester information,
                      building details, and potential
                      duplicates before making a decision.
                    </p>
                  </div>
                </section>
              )}
              {isApproved && (
                <section className="rounded-xl border border-[#dce9e1] bg-[#e9f3ee] p-5">
                  <div className="flex items-start gap-3">
                    <BuildingIcon name="check" size={24} className="shrink-0 text-[#196e58]"/>
                    <div>
                      <h2 className="font-semibold text-[#196e58]">
                        Request Already Approved
                      </h2>
                      <p className="mt-2 text-sm leading-relaxed text-[#426c57]">
                        This request has been approved
                        and its building has been created.
                      </p>
                      <p className="mt-3 text-sm font-semibold text-[#196e58]">
                        Building ID: #{request.approved_building_id}
                      </p>
                      <p className="mt-1 text-sm text-[#426c57]">
                        Reviewed by user #{request.reviewed_by}
                      </p>
                    </div>
                  </div>
                </section>
              )}
              {isRejected && (
                <section className="rounded-xl border border-red-200 bg-red-50 p-5">
                  <div className="flex items-start gap-3">
                    <BuildingIcon name="alert" size={24} className="shrink-0 text-red-600"/>
                    <div className="min-w-0">
                      <h2 className="font-semibold text-red-800">
                        Request Already Rejected
                      </h2>
                      <h3 className="mt-4 text-xs font-semibold uppercase tracking-wide text-red-700">
                        Rejection Reason
                      </h3>
                      <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-red-800">
                        {request.rejection_reason || "No rejection reason available."}
                      </p>
                      <p className="mt-4 text-sm text-red-700">
                        Reviewed by user #{request.reviewed_by}
                      </p>
                    </div>
                  </div>
                </section>
              )}
              {request.previous_request_id && (
                <section className="rounded-xl border border-[#dce9e1] bg-white p-5">
                  <h2 className="text-sm font-semibold text-[#196e58]">
                    Resubmitted Request
                  </h2>
                  <p className="mt-2 text-sm text-[#68766e]">
                    This request is linked to a
                    previously submitted request.
                  </p>
                  <Link
                    href={`${BASE_PATH}/${encodeURIComponent(request.previous_request_id)}`}
                    className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-[#196e58] hover:underline">
                    View Previous Request #{request.previous_request_id}
                    <BuildingIcon name="chevron" size={15}/>
                  </Link>
                </section>
              )}
              <div className="grid items-start gap-6 lg:grid-cols-3">
                <div className="space-y-6 lg:col-span-2">
                  <BuildingRequestDetails request={request}/>
                  <RequestTimeline request={request}/>
                </div>
                <RequesterInformation request={request}/>
              </div>
              {isPending && (
                <DuplicateWarning duplicates={duplicates}/>
              )}
              {isPending ? (
                <ReviewActions
                  request={request}
                  duplicates={duplicates}
                  onApproved={handleApprovalSuccess}
                  onRejected={handleRejectionSuccess}
                  onRefresh={refreshRequest}/>
              ) : (
                <section className="rounded-xl border border-[#e8ece9] bg-white p-5">
                  <div className="flex items-start gap-3">
                    <BuildingIcon name="shield" size={22} className="shrink-0 text-[#68766e]"/>
                    <div>
                      <h2 className="text-sm font-semibold">
                        Review Completed
                      </h2>
                      <p className="mt-2 text-sm text-[#68766e]">
                        This request is read-only.
                        Completed review decisions
                        cannot be changed.
                      </p>
                    </div>
                  </div>
                </section>
              )}
            </>
          )}
      </div>
    </main>
  );
}
