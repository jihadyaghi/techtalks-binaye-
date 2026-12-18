import Link from "next/link";
import {primaryButton} from "@/components/ui/states";

type Props = {
  buildingId: string;
  apartmentId: string;
};
export default function ResidentStatementCard({buildingId,apartmentId}: Props) {
  const statementHref = `/buildings/${encodeURIComponent(buildingId)}/apartments/${encodeURIComponent(apartmentId)}/statement`;
  return (
    <section className="rounded-2xl border border-[#e4e9e6] bg-white p-6 shadow-sm">
      <div className="flex flex-col items-start gap-4 sm:flex-row">
        <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-[#e9f3ee] text-[#1c765a]">
          <svg
            width="27"
            height="27"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true">
            <rect
              x="5"
              y="3"
              width="14"
              height="18"
              rx="2"/>
            <path d="M9 8h6M9 12h6M9 16h4" />
          </svg>
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold text-[#173b34]">
            Apartment Statement
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-6 text-[#77857d]">
            Review your apartment issued dues,
            confirmed payments, financial adjustments
            and running balances within your
            authorized access period.
          </p>
          <Link href={statementHref} className={`${primaryButton} mt-5`}>
            View Apartment Statement
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </Link>
        </div>
      </div>
    </section>
  );
}