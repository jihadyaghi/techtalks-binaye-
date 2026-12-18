import type {CollectionRate} from "@/lib/financial/types";
import {formatMoney,formatPercentage} from "./format";

type Props = {
  collectionRate: CollectionRate;
  currencyCode: string;
};
export default function CollectionRateCard({collectionRate,currencyCode}: Props) {
  const percentage = collectionRate.percentage;
  const progress = percentage === null ? 0 : Math.max(0, Math.min(100, percentage));
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold text-slate-900">
            Collection Rate
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Current cash collection for selected month dues
          </p>
        </div>
        <span className="text-3xl font-bold text-emerald-700">
          {formatPercentage(percentage)}
        </span>
      </div>
      {percentage !== null ? (
        <div role="progressbar" aria-label="Collection rate" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} className="mt-6 h-3 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-emerald-500 transition-all duration-500" style={{width: `${progress}%`}}/>
        </div>
      ) : (
        <p className="mt-5 rounded-xl bg-slate-50 p-3 text-sm text-slate-500">
          No eligible issued dues for this month.
        </p>
      )}
      <div className="mt-5 grid grid-cols-2 gap-4">
        <div>
          <p className="text-xs text-slate-500">
            Net collected
          </p>
          <p className="mt-1 font-semibold text-emerald-700">
            {formatMoney(collectionRate.effectiveAllocatedCents, currencyCode)}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs text-slate-500">
            Eligible issued dues
          </p>
          <p className="mt-1 font-semibold text-slate-900">
            {formatMoney(collectionRate.eligibleDuesCents, currencyCode)}
          </p>
        </div>
      </div>
    </section>
  );
}