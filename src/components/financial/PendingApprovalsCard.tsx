import Link from "next/link";
import type {PendingApprovals} from "@/lib/financial/types";

type Props = {
  buildingId: string;
  pendingApprovals: PendingApprovals;
};
export default function PendingApprovalsCard({buildingId,pendingApprovals}: Props) {
  const base = `/buildings/${encodeURIComponent(buildingId)}`;
  const items = [
    {
      label: "Expenses",
      description: "Awaiting expense review",
      count: pendingApprovals.expenses,
      href: `${base}/expenses`,
    },
    {
      label: "Monthly dues drafts",
      description: "Awaiting review or issuance",
      count: pendingApprovals.dues,
      href: `${base}/dues`,
    },
    {
      label: "Payments",
      description: "Awaiting payment review",
      count: pendingApprovals.payments,
      href: `${base}/payments`,
    },
  ];
  return (
    <section className="rounded-2xl border border-[#e4e9e6] bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold text-[#173b34]">
          Pending Approvals
        </h2>
        <span
          className={`rounded-full px-3 py-1 text-xs font-semibold ${pendingApprovals.total > 0 ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"}`}>
          {pendingApprovals.total} pending
        </span>
      </div>
      <p className="mt-1 text-sm text-[#77857d]">
        All records awaiting review or issuance, in any month
      </p>
      <div className="mt-5 divide-y divide-[#e8ece9]">
        {items.map((item) => (
          <Link key={item.label} href={item.href} className="group flex items-center justify-between gap-3 py-4 transition-colors hover:bg-[#f8faf9]">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#173b34]">
                {item.label}
              </p>
              <p className="mt-1 text-xs text-[#77857d]">
                {item.description}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className={`text-sm font-semibold tabular-nums ${item.count > 0 ? "text-amber-700" : "text-[#77857d]"}`}>
                {item.count}
              </span>
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                aria-hidden="true"
                className="text-[#87938d] group-hover:text-[#1c765a]">
                <path d="m9 18 6-6-6-6" />
              </svg>
            </div>
          </Link>
        ))}
      </div>
      {pendingApprovals.total === 0 && (
        <div className="mt-3 rounded-lg bg-[#f3faf5] p-3 text-sm text-[#2f6b47]">
          No pending financial approvals.
        </div>
      )}
    </section>
  );
}