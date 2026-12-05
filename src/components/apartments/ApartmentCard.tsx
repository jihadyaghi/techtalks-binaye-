// Compact apartment card for phones and small tablets.
import Link from "next/link";
import type { Apartment } from "@/types/apartment";
import { FinancialBadge, OccupancyBadge, floorSentence } from "./StatusBadge";

export default function ApartmentCard({ apartment, buildingId, canManage }: { apartment: Apartment; buildingId: string; canManage: boolean }) {
  const href = `/buildings/${buildingId}/apartments/${apartment.id}`;
  return (
    <li className="rounded-xl border border-[#e7ece8] bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="break-words text-sm font-semibold text-[#253c33]">Apartment {apartment.apartmentNumber}</p>
          <p className="mt-1 text-xs text-[#7e8b83]">{floorSentence(apartment.floorNumber)}</p>
        </div>
      </div>
      <dl className="mt-3 flex flex-wrap gap-2">
        <div><dt className="sr-only">Occupancy status</dt><dd><OccupancyBadge status={apartment.occupancyStatus} /></dd></div>
        <div><dt className="sr-only">Financial status</dt><dd><FinancialBadge status={apartment.status} /></dd></div>
      </dl>
      <div className="mt-4 flex gap-2">
        <Link href={href} className="flex-1 rounded-lg border border-[#dce6df] px-3 py-2 text-center text-xs font-semibold text-[#456952] hover:bg-[#f7faf7]" aria-label={`View apartment ${apartment.apartmentNumber}`}>View</Link>
        {canManage && (
          <Link href={`${href}/edit`} className="flex-1 rounded-lg border border-[#dce6df] px-3 py-2 text-center text-xs font-semibold text-[#456952] hover:bg-[#f7faf7]" aria-label={`Edit apartment ${apartment.apartmentNumber}`}>Edit</Link>
        )}
      </div>
    </li>
  );
}
