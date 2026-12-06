
import type { BuildingRequest } from "@/types/buildings";
import BuildingIcon from "./BuildingIcon";

interface RequestTimelineProps {
  request: BuildingRequest;
}
function formatDateTime(value: string | null): string {
  if (!value) return "Not available";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "Not available";
  }
  return date.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
export default function RequestTimeline({request}: RequestTimelineProps) {
  const isApproved = request.status === "APPROVED";
  const isRejected = request.status === "REJECTED";
  const isPending = request.status === "PENDING";
  return (
    <section className="rounded-2xl border border-[#e8ece9] bg-white p-6 shadow-sm sm:p-8">
      <h2 className="text-lg font-semibold text-[#173b34]">
        Request Timeline
      </h2>
      <p className="mt-2 text-sm text-[#68766e]">
        Track the progress of your request.
      </p>
      <ol className="mt-7 space-y-6">
        <li className="relative flex gap-4">
          <span
            aria-hidden="true"
            className="absolute bottom-[-24px] left-[19px] top-10 w-px bg-[#dce9e1]"/>
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#e9f3ee] text-[#196e58]">
            <BuildingIcon name="check" size={20} />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[#173b34]">
              {request.previous_request_id ? "Request resubmitted" : "Request submitted"}
            </h3>
            <p className="mt-1 text-xs text-[#68766e]">
              {formatDateTime(request.created_at)}
            </p>
            <p className="mt-2 text-sm text-[#68766e]">
              Your request was received successfully.
            </p>
          </div>
        </li>
        {isPending && (
          <li className="flex gap-4">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-amber-100 text-amber-700">
              <BuildingIcon name="requests" size={19} />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-amber-800">
                Pending review
              </h3>
              <p className="mt-2 text-sm text-[#68766e]">
                Waiting for a platform administrator
                to review your request.
              </p>
            </div>
          </li>
        )}
        {isApproved && (
          <li className="flex gap-4">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#e9f3ee] text-[#196e58]">
              <BuildingIcon name="check" size={20} />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#196e58]">
                Request approved
              </h3>
              <p className="mt-1 text-xs text-[#68766e]">
                {formatDateTime(request.reviewed_at)}
              </p>
              <p className="mt-2 text-sm text-[#68766e]">
                Your building was created successfully.
              </p>
            </div>
          </li>
        )}
        {isRejected && (
          <li className="flex gap-4">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-red-100 text-red-600">
              <BuildingIcon name="alert" size={20} />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-red-700">
                Request rejected
              </h3>
              <p className="mt-1 text-xs text-[#68766e]">
                {formatDateTime(request.reviewed_at)}
              </p>
              <p className="mt-2 text-sm text-[#68766e]">
                Review the rejection reason before
                submitting a corrected request.
              </p>
            </div>
          </li>
        )}
      </ol>
    </section>
  );
}
