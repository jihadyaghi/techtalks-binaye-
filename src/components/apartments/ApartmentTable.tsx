// Apartment list: a table on wide screens, cards on narrow screens.
import Link from "next/link";
import type { Apartment } from "@/types/apartment";
import ApartmentCard from "./ApartmentCard";
import { FinancialBadge, OccupancyBadge, floorLabel } from "./StatusBadge";

export default function ApartmentTable({ apartments, buildingId, canManage }: { apartments: Apartment[]; buildingId: string; canManage: boolean }) {
  return (
    <>
      <div className="hidden overflow-hidden rounded-xl border border-[#e2e8e4] bg-white md:block">
        <table className="w-full table-fixed text-left">
          <caption className="sr-only">Apartments in this building</caption>
          <thead className="bg-[#f7f9f7] text-[10px] font-semibold uppercase tracking-[.12em] text-[#839087]">
            <tr>
              <th scope="col" className="px-5 py-3">Apartment number</th>
              <th scope="col" className="w-[16%] px-5 py-3">Floor</th>
              <th scope="col" className="w-[20%] px-5 py-3">Occupancy status</th>
              <th scope="col" className="w-[18%] px-5 py-3">Financial status</th>
              <th scope="col" className="w-[150px] px-5 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {apartments.map((apartment) => {
              const href = `/buildings/${buildingId}/apartments/${apartment.id}`;
              return (
                <tr key={apartment.id} className="border-t border-[#edf0ee] text-sm">
                  <td className="truncate px-5 py-3.5 font-semibold text-[#253c33]">{apartment.apartmentNumber}</td>
                  <td className="px-5 py-3.5 text-[#506259]">{floorLabel(apartment.floorNumber)}</td>
                  <td className="px-5 py-3.5"><OccupancyBadge status={apartment.occupancyStatus} /></td>
                  <td className="px-5 py-3.5"><FinancialBadge status={apartment.status} /></td>
                  <td className="px-5 py-3.5 text-right">
                    <Link href={href} className="rounded-md px-2 py-1 text-xs font-semibold text-[#1c765a] hover:bg-[#eef6f1]" aria-label={`View apartment ${apartment.apartmentNumber}`}>View</Link>
                    {canManage && (
                      <Link href={`${href}/edit`} className="ml-1 rounded-md px-2 py-1 text-xs font-semibold text-[#1c765a] hover:bg-[#eef6f1]" aria-label={`Edit apartment ${apartment.apartmentNumber}`}>Edit</Link>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 md:hidden" aria-label="Apartments in this building">
        {apartments.map((apartment) => (
          <ApartmentCard key={apartment.id} apartment={apartment} buildingId={buildingId} canManage={canManage} />
        ))}
      </ul>
    </>
  );
}
