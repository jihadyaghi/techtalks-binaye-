
import Link from "next/link";
import BuildingIcon from "../BuildingIcon";
import RequestStatusBadge from "../RequestStatusBadge";
import type {AdminBuildingRequest} from "@/types/buildings";

interface AdminBuildingRequestTableProps {
  requests: AdminBuildingRequest[];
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
export default function AdminBuildingRequestTable({requests}: AdminBuildingRequestTableProps) {
  const columns = [
    "Building",
    "Requested By",
    "Location",
    "Status",
    "Submitted",
    "Reviewed",
    "Action",
  ];
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[1000px] text-left">
        <thead className="border-y border-[#e8ece9] bg-[#f8faf8]">
          <tr>
            {columns.map((column) => (
              <th
                key={column}
                scope="col"
                className={`px-5 py-4 text-xs font-semibold text-[#68766e] ${
                  column === "Action" ? "text-right" : ""
                }`}>
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#edf0ee]">
          {requests.map((request) => (
            <tr
              key={request.id}
              className="transition hover:bg-[#f8faf8]">
              <td className="px-5 py-5">
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#e9f3ee] text-[#196e58]">
                    <BuildingIcon name="building" size={20}/>
                  </div>
                  <div>
                    <p className="max-w-48 break-words text-sm font-semibold text-[#173b34]">
                      {request.name}
                    </p>
                    <p className="mt-1 text-xs text-[#68766e]">
                      Request #{request.id}
                    </p>
                    {request.previous_request_id && (
                      <span className="mt-2 inline-block rounded-md bg-[#e9f3ee] px-2 py-1 text-[11px] font-medium text-[#196e58]">
                        Resubmitted
                      </span>
                    )}
                  </div>
                </div>
              </td>
              <td className="px-5 py-5">
                <p className="max-w-48 break-words text-sm font-medium text-[#173b34]">
                  {request.requester_name}
                </p>
                <p className="mt-1 max-w-52 break-all text-xs text-[#68766e]">
                  {request.requester_email}
                </p>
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
                  href={`/admin/building-requests/${encodeURIComponent(
                    request.id
                  )}`}
                  className={`inline-flex items-center gap-2 whitespace-nowrap rounded-lg border px-3 py-2.5 text-xs font-semibold transition ${
                    request.status === "PENDING"
                      ? "border-[#1a6b57] bg-[#1a6b57] text-white hover:bg-[#155947]"
                      : "border-[#dce5df] bg-white text-[#196e58] hover:bg-[#e9f3ee]"
                  }`}>
                  {request.status === "PENDING" ? "Review Request" : "View Details"}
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
