import Link from "next/link";
import { primaryButton } from "@/components/ui/states";

export default function ApartmentEmptyState({ buildingId, canManage }: { buildingId: string; canManage: boolean }) {
  return (
    <div className="grid min-h-[260px] place-items-center rounded-xl border border-dashed border-[#dce5df] bg-[#fbfcfb] p-8 text-center">
      <div>
        <div aria-hidden="true" className="mx-auto grid h-12 w-12 place-items-center rounded-xl border border-[#e4ebe6] bg-white text-[#648775]">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 7h2m2 0h2M9 11h2m2 0h2M10 21v-5h4v5" /></svg>
        </div>
        <p className="mt-4 text-sm font-semibold text-[#2b4339]">No apartments added yet.</p>
        <p className="mx-auto mt-2 max-w-sm text-xs leading-5 text-[#7c8981]">
          {canManage ? "Start by registering the first apartment in this building." : "A building administrator hasn't registered any apartments yet."}
        </p>
        {canManage && (
          <Link href={`/buildings/${buildingId}/apartments/new`} className={`${primaryButton} mt-5`}>
            Add apartment
          </Link>
        )}
      </div>
    </div>
  );
}
