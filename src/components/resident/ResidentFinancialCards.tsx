import type {ResidentFinancialSummary} from "@/lib/financial/types";
import FinancialMetricCard from "@/components/financial/FinancialMetricCard";
import {formatMoney} from "@/components/financial/format";

type Props = {
  summary: ResidentFinancialSummary;
};
export default function ResidentFinancialCards({summary}: Props) {
  const currencyCode = summary.building.currencyCode;
  const balance = BigInt(summary.balanceCents);
  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-[#173b34]">
          My Financial Overview
        </h2>
        <p className="mt-1 text-sm text-[#77857d]">
          Your apartment current confirmed financial position.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <FinancialMetricCard
          label="Current Balance"
          value={formatMoney(summary.balanceCents,currencyCode)}
          description="Current net apartment balance"
          tone={balance > BigInt(0) ? "warning" : balance < BigInt(0) ? "info" : "success"}/>
        <FinancialMetricCard
          label="Outstanding Balance"
          value={formatMoney(summary.outstandingCents,currencyCode)}
          description="Remaining amount owed"
          tone={BigInt(summary.outstandingCents) > BigInt(0) ? "warning" : "success"}/>
        <FinancialMetricCard
          label="Available Credit"
          value={formatMoney(summary.creditCents,currencyCode)}
          description="Current apartment credit"
          tone="info"/>
      </div>
    </section>
  );
}