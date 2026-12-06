
"use client";
import { useState } from "react";
import ReviewDialog from "./ReviewDialog";
import BuildingIcon from "../BuildingIcon";
import { approveBuildingRequest } from "@/lib/buildings/client";
import type {AdminBuildingRequest,DuplicateDetectionResult,ApprovalResult,ApproveBuildingRequestInput} from "@/types/buildings";
interface ApprovalDialogProps {
  request: AdminBuildingRequest;
  duplicates: DuplicateDetectionResult;
  onClose: () => void;
  onSuccess: (result: ApprovalResult) => void;
  onRefresh: () => void;
}
export default function ApprovalDialog({
  request,
  duplicates,
  onClose,
  onSuccess,
  onRefresh,
}: ApprovalDialogProps) {
  const [confirmed, setConfirmed] = useState(false);
  const [reviewReason, setReviewReason] = useState("");
  const hasDuplicates = duplicates.hasPotentialDuplicates;
  const validReason = reviewReason.trim().length > 0 && reviewReason.trim().length <= 2000;
  const validReviewToken = typeof duplicates.duplicateReviewToken === "string" && /^[a-f0-9]{64}$/.test(duplicates.duplicateReviewToken);
  const canSubmit = request.status === "PENDING" && confirmed && validReviewToken && (!hasDuplicates || validReason);
  async function handleApprove() {
    if (!canSubmit) return;
    const input: ApproveBuildingRequestInput = hasDuplicates ? {
          confirm_duplicates: true,
          duplicate_review_reason:
            reviewReason.trim(),
          duplicate_review_token:
            duplicates.duplicateReviewToken,
        } : {
          confirm_duplicates: false,
          duplicate_review_token:
            duplicates.duplicateReviewToken,
        };
    const result = await approveBuildingRequest(request.id, input);
    onSuccess(result);
  }
  return (
    <ReviewDialog title="Approve Building Request"
      description="Review the following information before confirming your approval."
      variant="approve"
      submitLabel="Confirm Approval"
      canSubmit={canSubmit}
      onClose={onClose}
      onSubmit={handleApprove}
      onRefresh={onRefresh}>
      <div className="rounded-xl border border-[#e8ece9] bg-[#f8faf8] p-4">
        <p className="text-xs font-medium text-[#68766e]">
          Request #{request.id}
        </p>
        <h3 className="mt-2 break-words text-base font-semibold">
          {request.name}
        </h3>
        <p className="mt-2 text-sm text-[#68766e]">
          {request.area}, {request.city}
        </p>
        <p className="mt-3 text-xs text-[#68766e]">
          Requested by: {request.requester_name}
        </p>
      </div>
      <div>
        <h3 className="text-sm font-semibold">
          Approval will:
        </h3>
        <ul className="mt-3 space-y-3">
          {[
            "Create the building.",
            "Create an active building membership.",
            "Assign the Building Admin role.",
            "Initialize default expense categories.",
            "Record the approval in the audit log.",
          ].map((item) => (
            <li
              key={item}
              className="flex items-start gap-2 text-sm text-[#68766e]">
              <BuildingIcon name="check" size={16} className="mt-0.5 shrink-0 text-[#258368]"/>
              {item}
            </li>
          ))}
        </ul>
      </div>
      {!validReviewToken && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4">
          <h3 className="text-sm font-semibold text-red-800">
            Review Information Unavailable
            </h3>
            <p className="mt-2 text-sm text-red-700">
              The duplicate review information is missing
              or invalid. Close this dialog and refresh
              the request before approving.
              </p>
              </div>
            )}
      {hasDuplicates && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <div className="flex items-start gap-3">
            <BuildingIcon name="alert" size={22} className="shrink-0 text-amber-700"/>
            <div>
              <h3 className="text-sm font-semibold text-amber-900">
                Potential Duplicates Detected
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-amber-800">
                Existing building matches:{" "}
                {duplicates.existingBuildings.length}
              </p>
              <p className="mt-1 text-sm text-amber-800">
                Pending request matches:{" "}
                {duplicates.pendingRequests.length}
              </p>
              <p className="mt-3 text-sm leading-relaxed text-amber-800">
                Only proceed if you have manually
                verified that the matching records
                do not represent the same physical
                building.
              </p>
            </div>
          </div>
        </div>
      )}
      <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-[#dce5df] p-4">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(event) =>
            setConfirmed(event.target.checked)
          }
          className="mt-0.5 h-4 w-4 shrink-0 accent-[#1a6b57]"/>
        <span className="text-sm leading-relaxed">
          {hasDuplicates
            ? "I reviewed the potential duplicate records and verified that this request represents a different physical building."
            : "I confirm that I have reviewed the building and requester information and approve this registration."}
        </span>
      </label>
      {hasDuplicates && (
        <div>
          <label
            htmlFor="duplicate-review-reason"
            className="mb-2 block text-sm font-medium">
            Duplicate Review Reason
            <span className="ml-1 text-red-600">
              *
            </span>
          </label>
          <textarea
            id="duplicate-review-reason"
            rows={4}
            required
            maxLength={2000}
            value={reviewReason}
            aria-describedby="duplicate-reason-hint"
            onChange={(event) =>
              setReviewReason(event.target.value)
            }
            placeholder="Explain why the matching records represent different buildings..."
            className="w-full resize-y rounded-lg border border-[#dce5df] bg-[#f8faf8] px-4 py-3 text-sm outline-none placeholder:text-[#89968e] focus:border-[#1a6b57] focus:ring-2 focus:ring-[#1a6b57]/15"/>
          <div
            id="duplicate-reason-hint"
            className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-[#68766e]">
            <span>
              This reason will be recorded in the audit log.
            </span>
            <span>
              {reviewReason.length}/2000
            </span>
          </div>
        </div>
      )}
    </ReviewDialog>
  );
}
