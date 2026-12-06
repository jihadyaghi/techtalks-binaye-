
import Link from "next/link";
import BuildingIcon from "./BuildingIcon";
import RequestStatusBadge from "./RequestStatusBadge";
import type {BuildingRequest} from "@/types/buildings";

interface BuildingRequestTableProps {
  requests: BuildingRequest[];
  basePath?: string;
}
function formatDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
export default function BuildingRequestTable({requests, basePath = "/dashboard/building-requests",}: BuildingRequestTableProps) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] text-left">
        <thead className="border-y border-[#e8ece9] bg-[#f8faf8]">
          <tr>
            <th scope="col" className="px-5 py-4 text-xs font-semibold text-[#68766e]">
              Building
            </th>
            <th scope="col" className="px-5 py-4 text-xs font-semibold text-[#68766e]">
              Location
            </th>
            <th scope="col" className="px-5 py-4 text-xs font-semibold text-[#68766e]">
              Status
            </th>
            <th scope="col" className="px-5 py-4 text-xs font-semibold text-[#68766e]">
              Submitted
            </th>
            <th scope="col" className="px-5 py-4 text-xs font-semibold text-[#68766e]">
              Reviewed
            </th>
            <th scope="col" className="px-5 py-4 text-right text-xs font-semibold text-[#68766e]">
              Action
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#edf0ee]">
          {requests.map((request) => (
            <tr key={request.id} className="transition hover:bg-[#f8faf8]">
              <td className="px-5 py-5">
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#e9f3ee] text-[#196e58]">
                    <BuildingIcon name="building" size={20}/>
                  </div>
                  <div className="min-w-0">
                    <p className="max-w-56 break-words text-sm font-semibold text-[#173b34]">
                      {request.name}
                    </p>
                    <p className="mt-1 text-xs text-[#68766e]">
                      Request #{request.id}
                    </p>
                    {request.previous_request_id && (
                      <p className="mt-1 text-xs text-[#196e58]">
                        Resubmitted
                      </p>
                    )}
                  </div>
                </div>
              </td>
              <td className="px-5 py-5">
                <p className="text-sm text-[#173b34]">
                  {request.city}
                </p>
                <p className="mt-1 text-xs text-[#68766e]">
                  {request.area}
                </p>
              </td>
              <td className="px-5 py-5">
                <RequestStatusBadge status={request.status}/>
              </td>
              <td className="whitespace-nowrap px-5 py-5 text-sm text-[#68766e]">
                {formatDate(request.created_at)}
              </td>
              <td className="whitespace-nowrap px-5 py-5 text-sm text-[#68766e]">
                {formatDate(request.reviewed_at)}
              </td>
              <td className="px-5 py-5 text-right">
                <Link
                  href={`${basePath}/${encodeURIComponent(request.id)}`}
                  className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-[#dce5df] px-3 py-2 text-xs font-semibold text-[#196e58] transition hover:bg-[#e9f3ee]">
                  View Details
                  <BuildingIcon name="chevron" size={14}/>
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
