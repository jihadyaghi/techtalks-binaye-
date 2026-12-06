
"use client";
import { useState } from "react";
import ReviewDialog from "./ReviewDialog";
import BuildingIcon from "../BuildingIcon";
import { rejectBuildingRequest } from "@/lib/buildings/client";
import type {AdminBuildingRequest,BuildingRequest} from "@/types/buildings";
interface RejectionDialogProps {
  request: AdminBuildingRequest;
  onClose: () => void;
  onSuccess: (request: BuildingRequest) => void;
  onRefresh: () => void;
}
export default function RejectionDialog({
  request,
  onClose,
  onSuccess,
  onRefresh,
}: RejectionDialogProps) {
  const [reason, setReason] = useState("");
  const normalizedReason = reason.trim();
  const canSubmit = request.status === "PENDING" && normalizedReason.length > 0 && normalizedReason.length <= 2000;
  async function handleReject() {
    if (!canSubmit) return;
    const result = await rejectBuildingRequest(
      request.id,
      {
        rejection_reason: normalizedReason,
      }
    );
    onSuccess(result);
  }
  return (
    <ReviewDialog
      title="Reject Building Request"
      description="Provide a clear explanation for rejecting this building registration request."
      variant="reject"
      submitLabel="Confirm Rejection"
      canSubmit={canSubmit}
      onClose={onClose}
      onSubmit={handleReject}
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
        <label
          htmlFor="rejection-reason"
          className="mb-2 block text-sm font-medium">
          Rejection Reason
          <span className="ml-1 text-red-600">
            *
          </span>
        </label>
        <textarea
          id="rejection-reason"
          rows={5}
          required
          maxLength={2000}
          value={reason}
          aria-describedby="rejection-reason-hint"
          onChange={(event) => setReason(event.target.value)}
          placeholder="Explain why the request is being rejected and what the requester should correct..."
          className="w-full resize-y rounded-lg border border-[#dce5df] bg-[#f8faf8] px-4 py-3 text-sm outline-none placeholder:text-[#89968e] focus:border-red-400 focus:ring-2 focus:ring-red-100"/>
        <div
          id="rejection-reason-hint"
          className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-[#68766e]">
          <span>
            A rejection reason is required.
          </span>
          <span>
            {reason.length}/2000
          </span>
        </div>
      </div>
      <div className="rounded-xl border border-red-200 bg-red-50 p-4">
        <div className="flex items-start gap-3">
          <BuildingIcon name="alert" size={21} className="shrink-0 text-red-600"/>
          <div>
            <h3 className="text-sm font-semibold text-red-800">
              Important
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-red-700">
              This rejection reason will be visible
              to the requester.
            </p>
            <p className="mt-2 text-sm leading-relaxed text-red-700">
              No building or membership will be
              created. The requester may correct
              the information and submit a new
              request.
            </p>
          </div>
        </div>
      </div>
    </ReviewDialog>
  );
}
