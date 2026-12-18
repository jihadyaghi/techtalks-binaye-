import type {FinancialSettlementStatus} from "@/lib/financial/types";
import { getSettlementLabel } from "./format";

type Props = {status: FinancialSettlementStatus;};
const statusStyles: Record<FinancialSettlementStatus,string> = {
  PAID: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  PARTIALLY_PAID: "bg-amber-50 text-amber-700 ring-amber-600/20",
  UNPAID: "bg-red-50 text-red-700 ring-red-600/20",
  CREDIT: "bg-blue-50 text-blue-700 ring-blue-600/20",
  NO_DUES: "bg-slate-100 text-slate-600 ring-slate-500/20",
};
const dotStyles: Record<FinancialSettlementStatus,string> = {
  PAID: "bg-emerald-500",
  PARTIALLY_PAID: "bg-amber-500",
  UNPAID: "bg-red-500",
  CREDIT: "bg-blue-500",
  NO_DUES: "bg-slate-400",
};
export default function FinancialStatusBadge({status}: Props) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${statusStyles[status]}`}>
      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${dotStyles[status]}`}/>
      {getSettlementLabel(status)}
    </span>
  );
}