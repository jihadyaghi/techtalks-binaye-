
import type {BuildingRequestStatus} from "@/types/buildings";

interface RequestStatusBadgeProps {
  status: BuildingRequestStatus;
}
const statusConfig = {
  PENDING: {
    label: "Pending Review",
    className: "bg-amber-50 text-amber-800 border-amber-200",
    dot: "bg-amber-500",
  },
  APPROVED: {
    label: "Approved",
    className: "bg-[#e9f3ee] text-[#196e58] border-[#dce9e1]",
    dot: "bg-[#258368]",
  },
  REJECTED: {
    label: "Rejected",
    className: "bg-red-50 text-red-700 border-red-200",
    dot: "bg-red-500",
  },
} satisfies Record<BuildingRequestStatus,
  {
    label: string;
    className: string;
    dot: string;
  }>;
export default function RequestStatusBadge({status,}: RequestStatusBadgeProps) {
  const config = statusConfig[status];
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-medium ${config.className}`}>
      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${config.dot}`}/>
      {config.label}
    </span>
  );
}
