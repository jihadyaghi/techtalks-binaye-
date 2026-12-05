// Status badges: always text + icon shape, so status never depends on color alone.
import {
  FINANCIAL_DESCRIPTIONS,
  FINANCIAL_LABELS,
  OCCUPANCY_LABELS,
  type FinancialStatus,
  type OccupancyStatus,
} from "@/lib/apartments/constants";

const OCCUPANCY_STYLE: Record<OccupancyStatus, string> = {
  VACANT: "border-[#e6e2d6] bg-[#faf8f2] text-[#7d6d45]",
  OWNER_OCCUPIED: "border-[#d5e6dc] bg-[#f1f8f3] text-[#2f6b47]",
  TENANT_OCCUPIED: "border-[#d8e1ee] bg-[#f3f6fb] text-[#3d5a80]",
};

const FINANCIAL_STYLE: Record<FinancialStatus, string> = {
  ACTIVE: "border-[#d5e6dc] bg-[#eef7f0] text-[#2f6b47]",
  INACTIVE: "border-[#ece3cf] bg-[#fbf7ee] text-[#896b33]",
  ARCHIVED: "border-[#e3e6e4] bg-[#f5f6f5] text-[#6f7b74]",
};

const FINANCIAL_ICON: Record<FinancialStatus, string> = { ACTIVE: "●", INACTIVE: "◐", ARCHIVED: "○" };
const OCCUPANCY_ICON: Record<OccupancyStatus, string> = { VACANT: "○", OWNER_OCCUPIED: "■", TENANT_OCCUPIED: "▲" };

export function OccupancyBadge({ status }: { status: OccupancyStatus }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-medium ${OCCUPANCY_STYLE[status]}`}>
      <span aria-hidden="true" className="text-[9px]">{OCCUPANCY_ICON[status]}</span>
      {OCCUPANCY_LABELS[status]}
    </span>
  );
}

export function FinancialBadge({ status }: { status: FinancialStatus }) {
  return (
    <span title={FINANCIAL_DESCRIPTIONS[status]} className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-medium ${FINANCIAL_STYLE[status]}`}>
      <span aria-hidden="true" className="text-[9px]">{FINANCIAL_ICON[status]}</span>
      {FINANCIAL_LABELS[status]}
    </span>
  );
}

export function floorLabel(floor: number | null): string {
  if (floor === null) return "—";
  if (floor === 0) return "Ground (0)";
  if (floor < 0) return `Basement ${floor}`;
  return String(floor);
}

/** Floor as a short sentence for cards, e.g. "Floor 2", "Ground floor", "Basement level 1". */
export function floorSentence(floor: number | null): string {
  if (floor === null) return "Floor not set";
  if (floor === 0) return "Ground floor";
  if (floor < 0) return `Basement level ${Math.abs(floor)}`;
  return `Floor ${floor}`;
}
