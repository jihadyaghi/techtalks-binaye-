import type {FinancialActivity,FinancialActivityType} from "@/lib/financial/types";
import {formatMoney,formatFinancialDate} from "./format";

type Props = {
  items: FinancialActivity[];
  currencyCode: string;
};
const activityLabels: Record<FinancialActivityType,string> = {
  EXPENSE_CREATED: "Expense recorded",
  EXPENSE_APPROVED: "Expense approved",
  EXPENSE_REJECTED: "Expense rejected",
  EXPENSE_ADJUSTMENT: "Expense adjusted",
  DUES_DRAFT_CREATED: "Dues draft created",
  DUES_ISSUED: "Dues issued",
  DUES_REJECTED: "Dues rejected",
  PAYMENT_RECORDED: "Payment recorded",
  PAYMENT_APPROVED: "Payment approved",
  PAYMENT_REJECTED: "Payment rejected",
  PAYMENT_REVERSAL: "Payment reversed",
};
function getActivityStyle(type: FinancialActivityType): string {
  if (type.endsWith("REJECTED")) {
    return "bg-red-50 text-red-600";
  }
  if (type.endsWith("APPROVED") || type === "DUES_ISSUED") {
    return "bg-emerald-50 text-emerald-600";
  }
  if (type === "PAYMENT_REVERSAL" || type === "EXPENSE_ADJUSTMENT") {
    return "bg-blue-50 text-blue-600";
  }
  return "bg-amber-50 text-amber-600";
}
export default function FinancialActivityList({items,currencyCode}: Props) {
  return (
    <section className="rounded-2xl border border-[#e4e9e6] bg-white shadow-sm">
      <div className="border-b border-[#e8ece9] p-6">
        <h2 className="font-semibold text-[#173b34]">
          Recent Financial Activity
        </h2>
        <p className="mt-1 text-sm text-[#77857d]">
          Latest events in the whole building, not limited to the selected month
        </p>
      </div>
      {items.length === 0 ? (
        <div className="p-8 text-center text-sm text-[#77857d]">
          No financial activity yet.
        </div>
      ) : (
        <div className="divide-y divide-[#e8ece9] px-6">
          {items.map((item) => (
            <article key={item.id} className="flex items-start gap-3 py-4">
              <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${getActivityStyle(item.type)}`}>
                <svg
                  width="19"
                  height="19"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true">
                  {item.type.startsWith("PAYMENT") ? (
                    <>
                      <rect
                        x="3"
                        y="6"
                        width="18"
                        height="12"
                        rx="2"/>
                      <circle cx="12" cy="12" r="2.5" />
                    </>
                  ) : (
                    <>
                      <rect
                        x="5"
                        y="3"
                        width="14"
                        height="18"
                        rx="2"/>
                      <path d="M9 8h6M9 12h6M9 16h4" />
                    </>
                  )}
                </svg>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[#173b34]">
                  {activityLabels[item.type]}
                </p>
                <p className="mt-1 break-words text-xs text-[#68766e]">
                  {item.title}
                </p>
                {item.description && (
                  <p className="mt-1 break-words text-xs text-[#77857d]">
                    {item.description}
                  </p>
                )}
                <p className="mt-2 text-[11px] text-[#87938d]">
                  {formatFinancialDate(item.occurredAt)}
                </p>
              </div>
              {item.amountCents !== null && (
                <span className="shrink-0 text-sm font-semibold tabular-nums text-[#173b34]">
                  {formatMoney(item.amountCents, currencyCode)}
                </span>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}