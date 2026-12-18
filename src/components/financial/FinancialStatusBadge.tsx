import type {
  FinancialSettlementStatus,
  ResidentSettlementStatus,
} from "@/lib/financial/types";

import { getSettlementLabel } from "./format";

type DisplayStatus =
  | FinancialSettlementStatus
  | ResidentSettlementStatus;

type Props = {
  status: DisplayStatus;
};

const statusStyles: Record<DisplayStatus, string> = {
  PAID: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",

  PARTIALLY_PAID:
    "bg-amber-50 text-amber-700 ring-amber-600/20",

  UNPAID:
    "bg-red-50 text-red-700 ring-red-600/20",

  CREDIT:
    "bg-blue-50 text-blue-700 ring-blue-600/20",

  NO_DUES:
    "bg-slate-100 text-slate-600 ring-slate-500/20",

  OUTSTANDING:
    "bg-amber-50 text-amber-700 ring-amber-600/20",

  SETTLED:
    "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
};

const dotStyles: Record<DisplayStatus, string> = {
  PAID: "bg-emerald-500",
  PARTIALLY_PAID: "bg-amber-500",
  UNPAID: "bg-red-500",
  CREDIT: "bg-blue-500",
  NO_DUES: "bg-slate-400",
  OUTSTANDING: "bg-amber-500",
  SETTLED: "bg-emerald-500",
};

function getDisplayLabel(status: DisplayStatus): string {
  switch (status) {
    case "OUTSTANDING":
      return "Outstanding";

    case "SETTLED":
      return "Settled";

    default:
      return getSettlementLabel(status);
  }
}

export default function FinancialStatusBadge({
  status,
}: Props) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${statusStyles[status]}`}
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 rounded-full ${dotStyles[status]}`}
      />

      {getDisplayLabel(status)}
    </span>
  );
}