import type { ReactNode } from "react";

type MetricTone =
  | "default"
  | "success"
  | "warning"
  | "danger"
  | "info";
type Props = {
  label: string;
  value: string;
  description?: string;
  icon?: ReactNode;
  tone?: MetricTone;
};
const toneStyles: Record<MetricTone, string> = {
  default: "text-slate-900",
  success: "text-emerald-700",
  warning: "text-amber-700",
  danger: "text-red-700",
  info: "text-blue-700",
};
const iconStyles: Record<MetricTone, string> = {
  default: "bg-slate-100 text-slate-600",
  success: "bg-emerald-50 text-emerald-600",
  warning: "bg-amber-50 text-amber-600",
  danger: "bg-red-50 text-red-600",
  info: "bg-blue-50 text-blue-600",
};
export default function FinancialMetricCard({label,value,description,icon,tone = "default"}: Props) {
  return (
    <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-slate-500">
          {label}
        </p>
        {icon && (
          <div aria-hidden="true" className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconStyles[tone]}`}>
            {icon}
          </div>
        )}
      </div>
      <p className={`mt-4 break-words text-2xl font-bold tracking-tight tabular-nums ${toneStyles[tone]}`}>
        {value}
      </p>
      {description && (
        <p className="mt-2 text-xs leading-relaxed text-slate-500">
          {description}
        </p>
      )}
    </article>
  );
}