
import Link from "next/link";
import BuildingIcon from "../BuildingIcon";
import type {DuplicateCandidate,DuplicateDetectionResult} from "@/types/buildings";
interface DuplicateWarningProps {
  duplicates: DuplicateDetectionResult;
}
interface DuplicateCardProps {
  candidate: DuplicateCandidate;
  type: "BUILDING" | "REQUEST";
}
function DuplicateCard({candidate, type}: DuplicateCardProps) {
  return (
    <article className="rounded-xl border border-amber-200 bg-white p-5">
      <div className="flex items-start gap-3">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-amber-50 text-amber-700">
          <BuildingIcon
            name={type === "BUILDING" ? "building" : "requests"}
            size={21}/>
        </div>
        <div className="min-w-0 flex-1">
          <h4 className="break-words text-sm font-semibold text-[#173b34]">
            {candidate.name}
          </h4>
          <p className="mt-1 text-xs text-[#68766e]">
            {type === "BUILDING" ? "Existing Building" : "Pending Request"}{" "}
            #{candidate.id}
          </p>
        </div>
        <span className="shrink-0 rounded-md bg-amber-100 px-2 py-1 text-[11px] font-medium text-amber-800">
          Potential Match
        </span>
      </div>
      <dl className="mt-5 grid gap-4 border-t border-[#e8ece9] pt-4 sm:grid-cols-2">
        <div>
          <dt className="text-xs text-[#68766e]">
            City
          </dt>
          <dd className="mt-1 break-words text-sm font-medium text-[#173b34]">
            {candidate.city}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-[#68766e]">
            Area
          </dt>
          <dd className="mt-1 break-words text-sm font-medium text-[#173b34]">
            {candidate.area}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-[#68766e]">
            Street
          </dt>
          <dd className="mt-1 break-words text-sm font-medium text-[#173b34]">
            {candidate.street}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-[#68766e]">
            Building Number
          </dt>
          <dd className="mt-1 break-words text-sm font-medium text-[#173b34]">
            {candidate.building_number ?? "Not provided"}
          </dd>
        </div>
      </dl>
      {type === "REQUEST" && (
        <Link
          href={`/admin/building-requests/${encodeURIComponent(candidate.id)}`}
          className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#196e58] hover:underline">
          View Matching Request
          <BuildingIcon name="chevron" size={15}/>
        </Link>
      )}
    </article>
  );
}
export default function DuplicateWarning({duplicates}: DuplicateWarningProps) {
  const existingCount = duplicates.existingBuildings.length;
  const pendingCount = duplicates.pendingRequests.length;
  const totalMatches = existingCount + pendingCount;
  if (!duplicates.hasPotentialDuplicates) {
    return (
      <section className="rounded-2xl border border-[#dce9e1] bg-[#e9f3ee] p-6">
        <div className="flex items-start gap-4">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white text-[#196e58]">
            <BuildingIcon name="check" size={24}/>
          </div>
          <div>
            <h2 className="font-semibold text-[#196e58]">
              No Potential Duplicates Found
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#426c57]">
              No matching buildings or pending
              requests were found by the current
              duplicate detection rules.
            </p>
            <p className="mt-3 text-xs text-[#426c57]">
              Manual verification is still recommended
              before approval.
            </p>
          </div>
        </div>
      </section>
    );
  }
  return (
    <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6 sm:p-8">
      <div className="flex items-start gap-4">
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-700">
          <BuildingIcon name="alert" size={24}/>
        </div>
        <div>
          <h2 className="text-lg font-semibold text-amber-900">
            Potential Duplicates Detected
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-amber-800">
            {totalMatches} potential{" "}
            {totalMatches === 1 ? "match was" : "matches were"}{" "}
            found. Review the following records
            carefully before approving this request.
          </p>
        </div>
      </div>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-amber-200 bg-white p-5">
          <p className="text-xs font-medium text-amber-800">
            Existing Buildings
          </p>
          <p className="mt-3 text-2xl font-semibold text-amber-900">
            {existingCount}
          </p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-white p-5">
          <p className="text-xs font-medium text-amber-800">
            Pending Requests
          </p>
          <p className="mt-3 text-2xl font-semibold text-amber-900">
            {pendingCount}
          </p>
        </div>
      </div>
      {existingCount > 0 && (
        <div className="mt-8">
          <h3 className="text-sm font-semibold text-amber-900">
            Matching Existing Buildings
          </h3>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            {duplicates.existingBuildings.map(
              (building) => (
                <DuplicateCard key={building.id} candidate={building} type="BUILDING"/>
              )
            )}
          </div>
        </div>
      )}
      {pendingCount > 0 && (
        <div className="mt-8">
          <h3 className="text-sm font-semibold text-amber-900">
            Matching Pending Requests
          </h3>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            {duplicates.pendingRequests.map(
              (request) => (
                <DuplicateCard key={request.id} candidate={request} type="REQUEST"/>
              )
            )}
          </div>
        </div>
      )}
      <div className="mt-6 rounded-lg border border-amber-200 bg-white p-4">
        <h3 className="text-sm font-semibold text-amber-900">
          Manual Verification Required
        </h3>
        <p className="mt-2 text-sm leading-relaxed text-amber-800">
          A potential match does not necessarily mean
          that this request is a duplicate. Verify
          whether the records represent the same
          physical building before making a decision.
        </p>
        <p className="mt-3 text-sm font-medium text-amber-900">
          Approval despite potential duplicates
          requires explicit confirmation and a
          review reason.
        </p>
      </div>
    </section>
  );
}
