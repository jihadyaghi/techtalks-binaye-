import type {SettlementStatistics} from "@/lib/financial/types";

type Props = {
  settlement: SettlementStatistics;
};
export default function SettlementOverview({settlement}: Props) {
  const items = [
    {
      label: "Paid",
      count: settlement.paid,
      color: "#258368",
    },
    {
      label: "Partially paid",
      count: settlement.partiallyPaid,
      color: "#dba43c",
    },
    {
      label: "Unpaid",
      count: settlement.unpaid,
      color: "#dc6262",
    },
    {
      label: "Credit",
      count: settlement.credit,
      color: "#568bd1",
    },
    {
      label: "No dues",
      count: settlement.noDues,
      color: "#cbd5e1",
    },
  ];
  const total = items.reduce((sum, item) => sum + item.count, 0);
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  const segments = items.map((item) => {
    const length = total > 0 ? (item.count / total) * circumference : 0;
    const segment = {
      ...item,
      length,
      offset,
    };
    offset += length;
    return segment;
  });
  return (
    <section className="rounded-2xl border border-[#e4e9e6] bg-white p-6 shadow-sm">
      <h2 className="font-semibold text-[#173b34]">
        Apartment Settlement Overview
      </h2>
      <p className="mt-1 text-sm text-[#77857d]">
        Current financial status of building apartments
      </p>
      <div className="mt-6 flex flex-col items-center gap-6 sm:flex-row">
        <div className="relative h-40 w-40 shrink-0">
          <svg viewBox="0 0 150 150" className="h-full w-full" aria-hidden="true">
            <circle
              cx="75"
              cy="75"
              r={radius}
              fill="none"
              stroke="#eef2ef"
              strokeWidth="18"/>
            {segments.map((segment) =>
              segment.length > 0 ? (
                <circle
                  key={segment.label}
                  cx="75"
                  cy="75"
                  r={radius}
                  fill="none"
                  stroke={segment.color}
                  strokeWidth="18"
                  strokeDasharray={`${segment.length} ${circumference}`}
                  strokeDashoffset={-segment.offset}
                  transform="rotate(-90 75 75)"/>
              ) : null
            )}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-3xl font-bold text-[#173b34]">
              {total}
            </span>
            <span className="text-xs text-[#77857d]">
              Apartments
            </span>
          </div>
        </div>
        <div className="w-full flex-1 space-y-3">
          {items.map((item) => (
            <div key={item.label} className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{backgroundColor: item.color,}}/>
                <span className="text-sm text-[#68766e]">
                  {item.label}
                </span>
              </div>
              <span className="text-sm font-semibold tabular-nums text-[#173b34]">
                {item.count}
              </span>
            </div>
          ))}
        </div>
      </div>
      {total === 0 && (
        <p className="mt-4 text-sm text-[#77857d]">
          No apartment financial data available.
        </p>
      )}
    </section>
  );
}