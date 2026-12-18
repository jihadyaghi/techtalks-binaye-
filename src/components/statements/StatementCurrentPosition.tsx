import type {StatementFinancialPosition,ResidentStatementFinancialPosition} from "@/lib/statements/types";
import FinancialMetricCard from "@/components/financial/FinancialMetricCard";
import FinancialStatusBadge from "@/components/financial/FinancialStatusBadge";
import {formatMoney} from "@/components/financial/format";

type Props = {
  position: | StatementFinancialPosition | ResidentStatementFinancialPosition;
  currencyCode: string;
};
export default function StatementCurrentPosition({position,currencyCode}: Props) {
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#173b34]">
            Current Financial Position
          </h2>
          <p className="mt-1 text-sm text-[#77857d]">
            Latest confirmed balances, independent of the statement period.
          </p>
        </div>
        <FinancialStatusBadge status={position.settlementStatus}/>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {position.totalIssuedDuesCents !== null && (
          <FinancialMetricCard
            label="Total Issued Dues"
            value={formatMoney(position.totalIssuedDuesCents,currencyCode)}
            description="All-time issued dues"/>
        )}
        {position.totalNetPaymentsCents !== null && (
          <FinancialMetricCard
            label="Total Net Payments"
            value={formatMoney(position.totalNetPaymentsCents,currencyCode)}
            description="All-time approved net payments"
            tone="success"/>
        )}
        <FinancialMetricCard
          label="Current Balance"
          value={formatMoney(position.balanceCents,currencyCode)}
          description="Latest confirmed financial balance"/>
        <FinancialMetricCard
          label="Outstanding Balance"
          value={formatMoney(position.outstandingCents,currencyCode)}
          description="Remaining amount owed"
          tone="warning"/>
        <FinancialMetricCard
          label="Available Credit"
          value={formatMoney(position.availableCreditCents,currencyCode)}
          description="Current apartment credit"
          tone="info"/>
      </div>
    </section>
  );
}