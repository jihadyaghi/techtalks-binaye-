
import type {AdminBuildingRequest} from "@/types/buildings";

interface RequesterInformationProps {
  request: AdminBuildingRequest;
}
export default function RequesterInformation({
  request,
}: RequesterInformationProps) {
  const displayName = request.requester_name?.trim() || request.requester_email || "User";
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
  return (
    <section className="rounded-2xl border border-[#e8ece9] bg-white p-6 shadow-sm">
      <h2 className="text-lg font-semibold text-[#173b34]">
        Requester Information
      </h2>
      <p className="mt-2 text-sm text-[#68766e]">
        Information about the user who submitted
        this request.
      </p>
      <div className="mt-6 flex items-center gap-4">
        <div className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-[#e9f3ee] text-lg font-semibold text-[#196e58]">
          {initials}
        </div>
        <div className="min-w-0">
          <h3 className="break-words text-base font-semibold text-[#173b34]">
            {displayName}
          </h3>
          <p className="mt-1 break-all text-sm text-[#68766e]">
            {request.requester_email}
          </p>
        </div>
      </div>
      <dl className="mt-6 space-y-5 border-t border-[#e8ece9] pt-5">
        <div>
          <dt className="text-xs font-medium text-[#68766e]">
            User ID
          </dt>
          <dd className="mt-2 text-sm font-semibold text-[#173b34]">
            #{request.requested_by}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-[#68766e]">
            Full Name
          </dt>
          <dd className="mt-2 break-words text-sm font-semibold text-[#173b34]">
            {request.requester_name}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-[#68766e]">
            Email Address
          </dt>
          <dd className="mt-2 break-all text-sm font-semibold text-[#173b34]">
            {request.requester_email}
          </dd>
        </div>
      </dl>
    </section>
  );
}
