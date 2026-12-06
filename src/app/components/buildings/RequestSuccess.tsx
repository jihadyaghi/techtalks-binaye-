
import Link from "next/link";
import BuildingIcon from "./BuildingIcon";
import type { BuildingRequest } from "@/types/buildings";

interface RequestSuccessProps {
  request: BuildingRequest;
}
export default function RequestSuccess({request,}: RequestSuccessProps) {
  return (
    <section role="status" className="rounded-2xl border border-[#e8ece9] bg-white px-6 py-12 text-center shadow-sm sm:px-10">
      <div className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-[#e9f3ee] text-[#196e58]">
        <BuildingIcon name="check" size={42} />
      </div>
      <h2 className="mt-6 text-2xl font-semibold text-[#173b34]">
        Request Submitted!
      </h2>
      <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[#68766e]">
        Your building request has been submitted
        successfully and will be reviewed by a
        platform administrator.
      </p>
      <dl className="mx-auto mt-8 max-w-md space-y-4 rounded-xl bg-[#f8faf8] p-5 text-left">
        <div className="flex items-center justify-between gap-4">
          <dt className="text-sm text-[#68766e]">
            Request ID
          </dt>
          <dd className="text-sm font-semibold text-[#173b34]">
            #{request.id}
          </dd>
        </div>
        <div className="flex items-start justify-between gap-4">
          <dt className="text-sm text-[#68766e]">
            Building
          </dt>
          <dd className="min-w-0 break-words text-right text-sm font-semibold text-[#173b34]">
            {request.name}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="text-sm text-[#68766e]">
            Status
          </dt>
          <dd className="rounded-md bg-amber-100 px-3 py-1.5 text-xs font-medium text-amber-800">
            Pending Review
          </dd>
        </div>
      </dl>
      <div className="mx-auto mt-8 flex max-w-md flex-col gap-3">
        <Link
          href="/dashboard/building-requests"
          className="rounded-lg bg-[#1a6b57] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#155947]">
          View My Requests
        </Link>
        <Link
          href="/dashboard/buildings"
          className="rounded-lg border border-[#dce5df] px-6 py-3 text-sm font-medium text-[#196e58] transition hover:bg-[#e9f3ee]">
          Back to My Buildings
        </Link>
      </div>
    </section>
  );
}
