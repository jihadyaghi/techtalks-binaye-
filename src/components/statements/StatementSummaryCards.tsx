import type {StatementTotals} from "@/lib/statements/types";
import FinancialMetricCard from "@/components/financial/FinancialMetricCard";
import {formatMoney} from "@/components/financial/format";

type Props = {
  totals: StatementTotals;
  currencyCode: string;
};
export default function StatementSummaryCards({totals, currencyCode}: Props) {
  const closingBalance = BigInt(totals.closingBalanceCents);
  const closingTone = closingBalance > BigInt(0) ? "warning" : closingBalance < BigInt(0) ? "info" : "success";
  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-[#173b34]">
          Period Summary
        </h2>
        <p className="mt-1 text-sm text-[#77857d]">
          Financial movements within the statement period.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <FinancialMetricCard
          label="Opening Balance"
          value={formatMoney(totals.openingBalanceCents,currencyCode)}
          description="Balance before the selected period"/>
        <FinancialMetricCard
          label="Issued Dues"
          value={formatMoney(totals.issuedDuesCents,currencyCode)}
          description="Dues posted during the period"
          tone="info"/>
        <FinancialMetricCard
          label="Adjustments"
          value={formatMoney(totals.signedAdjustmentsCents,currencyCode)}
          description="Net financial adjustments"/>
        <FinancialMetricCard
          label="Approved Payments"
          value={formatMoney(totals.approvedPaymentsCents,currencyCode)}
          description="Confirmed payments during the period"
          tone="success"/>
        <FinancialMetricCard
          label="Approved Reversals"
          value={formatMoney(totals.approvedReversalsCents,currencyCode)}
          description="Confirmed payment reversals"
          tone="warning"/>

        <FinancialMetricCard
          label="Net Payments"
          value={formatMoney(totals.netApprovedPaymentsCents,currencyCode)}
          description="Payments minus reversals"
          tone="success"/>
        <FinancialMetricCard
          label="Total Debits"
          value={formatMoney(totals.totalDebitsCents,currencyCode)}
          description="Total balance increases"/>
        <FinancialMetricCard
          label="Total Credits"
          value={formatMoney(totals.totalCreditsCents,currencyCode)}
          description="Total balance decreases"
          tone="success"/>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#dce6df] bg-[#f8faf9] p-6">
        <div>
          <h3 className="font-semibold text-[#173b34]">
            Closing Balance
          </h3>
          <p className="mt-1 text-sm text-[#77857d]">
            Opening balance + debits − credits
          </p>
        </div>
        <p className={`text-3xl font-bold tabular-nums ${closingTone === "warning" ? "text-amber-700" : closingTone === "info" ? "text-blue-700" : "text-[#1c765a]"}`}>
          {formatMoney(totals.closingBalanceCents,currencyCode)}
        </p>
      </div>
    </section>
  );
}