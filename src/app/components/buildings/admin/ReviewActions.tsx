
"use client";
import { useState } from "react";
import BuildingIcon from "../BuildingIcon";
import ApprovalDialog from "./ApprovalDialog";
import RejectionDialog from "./RejectionDialog";
import type {AdminBuildingRequest,DuplicateDetectionResult,ApprovalResult,BuildingRequest} from "@/types/buildings";
type ReviewAction = | "APPROVE" | "REJECT" | null;
interface ReviewActionsProps {
  request: AdminBuildingRequest;
  duplicates: DuplicateDetectionResult;
  onApproved: (result: ApprovalResult) => void;
  onRejected: (request: BuildingRequest) => void;
  onRefresh: () => void;
}
export default function ReviewActions({
  request,
  duplicates,
  onApproved,
  onRejected,
  onRefresh,
}: ReviewActionsProps) {
  const [action, setAction] = useState<ReviewAction>(null);
  if (request.status !== "PENDING") {
    return null;
  }
  function handleApprovalSuccess(result: ApprovalResult) {
    setAction(null);
    onApproved(result);
  }
  function handleRejectionSuccess(result: BuildingRequest) {
    setAction(null);
    onRejected(result);
  }
  function handleRefresh() {
    setAction(null);
    onRefresh();
  }
  return (
    <>
      <section className="rounded-2xl border border-[#e8ece9] bg-white p-6 shadow-sm sm:p-8">
        <div className="flex items-start gap-4">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#e9f3ee] text-[#196e58]">
            <BuildingIcon name="shield" size={24}/>
          </div>
          <div>
            <h2 className="text-lg font-semibold text-[#173b34]">
              Review Actions
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#68766e]">
              Approve or reject this building
              registration request after reviewing
              all submitted information.
            </p>
          </div>
        </div>
        {duplicates.hasPotentialDuplicates && (
          <div className="mt-6 flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4">
            <BuildingIcon name="alert" size={19} className="shrink-0 text-amber-700"/>
            <p className="text-sm leading-relaxed text-amber-800">
              Potential duplicates were detected.
              Approval requires manual verification,
              explicit confirmation, and a review
              reason.
            </p>
          </div>
        )}
        <div className="mt-7 flex flex-col-reverse gap-3 border-t border-[#e8ece9] pt-6 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => setAction("REJECT")}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-red-200 bg-white px-5 py-3 text-sm font-semibold text-red-700 transition hover:bg-red-50">
            <BuildingIcon name="alert" size={18}/>
            Reject Request
          </button>
          <button
            type="button"
            onClick={() => setAction("APPROVE")}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1a6b57] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#155947]">
            <BuildingIcon name="check" size={19}/>
            Approve Request
          </button>
        </div>
      </section>
      {action === "APPROVE" && (
        <ApprovalDialog
          request={request}
          duplicates={duplicates}
          onClose={() => setAction(null)}
          onSuccess={handleApprovalSuccess}
          onRefresh={handleRefresh}/>
      )}
      {action === "REJECT" && (
        <RejectionDialog
          request={request}
          onClose={() => setAction(null)}
          onSuccess={handleRejectionSuccess}
          onRefresh={handleRefresh}/>
      )}
    </>
  );
}
