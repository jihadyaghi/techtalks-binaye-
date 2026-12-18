import Link from "next/link";
import type {FinancialApartmentRow} from "@/lib/financial/types";
import FinancialStatusBadge from "./FinancialStatusBadge";
import { formatMoney } from "./format";

type Props = {
  buildingId: string;
  apartments: FinancialApartmentRow[];
  currencyCode: string;
  canViewStatements: boolean;
};
export default function ApartmentBalancesTable({buildingId,apartments,currencyCode,canViewStatements,}: Props) {
  return (
    <section className="min-w-0 rounded-2xl border border-[#e4e9e6] bg-white shadow-sm">
      <div className="border-b border-[#e8ece9] p-6">
        <h2 className="font-semibold text-[#173b34]">
          Apartment Financial Overview
        </h2>
        <p className="mt-1 text-sm text-[#77857d]">
          Current balances and settlement status
        </p>
      </div>
      {apartments.length === 0 ? (
        <div className="p-10 text-center">
          <p className="font-medium text-[#173b34]">
            No apartments available
          </p>
          <p className="mt-2 text-sm text-[#77857d]">
            Apartment financial balances will appear here.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full whitespace-nowrap text-left text-sm">
            <thead className="bg-[#f8faf9] text-xs text-[#77857d]">
              <tr>
                <th scope="col" className="px-5 py-4">
                  Apartment
                </th>
                <th scope="col" className="px-5 py-4 text-right">
                  Issued dues
                </th>
                <th scope="col" className="px-5 py-4 text-right">
                  Net payments
                </th>
                <th scope="col" className="px-5 py-4 text-right">
                  Outstanding
                </th>
                <th scope="col" className="px-5 py-4 text-right">
                  Credit
                </th>
                <th scope="col" className="px-5 py-4">
                  Status
                </th>
                {canViewStatements && (
                  <th scope="col" className="px-5 py-4">
                    Action
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e8ece9]">
              {apartments.map((apartment) => (
                <tr key={apartment.apartmentId} className="transition-colors hover:bg-[#fbfcfb]">
                  <th scope="row" className="px-5 py-4 font-semibold text-[#173b34]">
                    {apartment.apartmentNumber}
                  </th>
                  <td className="px-5 py-4 text-right tabular-nums text-[#49645a]">
                    {formatMoney(apartment.totalIssuedCents, currencyCode)}
                  </td>
                  <td className="px-5 py-4 text-right tabular-nums text-[#258368]">
                    {formatMoney(apartment.totalConfirmedPaidCents,currencyCode)}
                  </td>
                  <td className="px-5 py-4 text-right font-medium tabular-nums text-amber-700">
                    {formatMoney(apartment.outstandingCents, currencyCode)}
                  </td>
                  <td className="px-5 py-4 text-right tabular-nums text-blue-700">
                    {formatMoney(apartment.creditCents, currencyCode)}
                  </td>
                  <td className="px-5 py-4">
                    <FinancialStatusBadge status={apartment.settlementStatus}/>
                  </td>
                  {canViewStatements && (
                    <td className="px-5 py-4">
                      <Link href={`/buildings/${encodeURIComponent(buildingId)}/apartments/${encodeURIComponent(apartment.apartmentId)}/statement`} className="inline-flex rounded-lg border border-[#dce6df] px-3 py-2 text-xs font-semibold text-[#1c765a] hover:bg-[#e9f3ee]">
                        View statement
                      </Link>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="border-t border-[#e8ece9] px-6 py-4 text-xs text-[#77857d]">
        {apartments.length} apartments
      </div>
    </section>
  );
}