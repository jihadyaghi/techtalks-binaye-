import type {
  StatementEntry,
  StatementTotals,
  StatementPagination as Pagination,
} from "@/lib/statements/types";
import {formatMoney,formatFinancialDate} from "@/components/financial/format";
import {getTransactionLabel,getTransactionStyle} from "./format";
import StatementPagination from "./StatementPagination";

type Props = {
  entries: StatementEntry[];
  totals: StatementTotals;
  pagination: Pagination;
  currencyCode: string;
  onPageChange: (page: number) => void;
  loading?: boolean;
};
export default function StatementTransactionsTable({entries,totals,pagination,currencyCode,onPageChange,loading = false}: Props) {
  return (
    <section className="min-w-0 rounded-2xl border border-[#e4e9e6] bg-white shadow-sm">
      <div className="border-b border-[#e8ece9] p-6">
        <h2 className="font-semibold text-[#173b34]">
          Transaction History
        </h2>
        <p className="mt-1 text-sm text-[#77857d]">
          Confirmed financial transactions in chronological order.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-[#f8faf9] text-xs text-[#77857d]">
            <tr>
              <th scope="col" className="whitespace-nowrap px-5 py-4">
                Posted date
              </th>
              <th scope="col" className="px-5 py-4">
                Transaction
              </th>
              <th scope="col" className="px-5 py-4 text-right">
                Debit
              </th>
              <th scope="col" className="px-5 py-4 text-right">
                Credit
              </th>
              <th scope="col" className="whitespace-nowrap px-5 py-4 text-right">
                Running balance
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e8ece9]">
            {pagination.page === 1 && (
              <tr className="bg-[#f8faf9]">
                <td className="px-5 py-4 text-[#77857d]">
                  —
                </td>
                <td className="px-5 py-4 font-semibold text-[#173b34]">
                  Opening balance
                </td>
                <td className="px-5 py-4 text-right">
                  —
                </td>
                <td className="px-5 py-4 text-right">
                  —
                </td>
                <td className="whitespace-nowrap px-5 py-4 text-right font-semibold tabular-nums text-[#173b34]">
                  {formatMoney(totals.openingBalanceCents,currencyCode)}
                </td>
              </tr>
            )}
            {entries.map((entry) => {
              const debit = BigInt(entry.debitCents);
              const credit = BigInt(entry.creditCents);
              return (
                <tr key={entry.id} className="hover:bg-[#fbfcfb]">
                  <td className="whitespace-nowrap px-5 py-4 text-xs text-[#68766e]">
                    {formatFinancialDate(entry.postedAt)}
                  </td>
                  <td className="min-w-[180px] px-5 py-4">
                    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${getTransactionStyle(entry.type)}`}>
                      {getTransactionLabel(entry.type)}
                    </span>
                    <p className="mt-2 break-words text-xs text-[#68766e]">
                      {entry.description}
                    </p>
                  </td>
                  <td className="whitespace-nowrap px-5 py-4 text-right tabular-nums text-[#173b34]">
                    {debit === BigInt(0) ? "—" : formatMoney(entry.debitCents,currencyCode)}
                  </td>
                  <td className="whitespace-nowrap px-5 py-4 text-right tabular-nums text-emerald-700">
                    {credit === BigInt(0) ? "—" : formatMoney(entry.creditCents,currencyCode)}
                  </td>
                  <td className="whitespace-nowrap px-5 py-4 text-right font-semibold tabular-nums text-[#173b34]">
                    {formatMoney(entry.runningBalanceCents,currencyCode)}
                  </td>
                </tr>
              );
            })}
            {entries.length === 0 && (
              <tr>
                <td colSpan={5} className="p-10 text-center text-sm text-[#77857d]">
                  No confirmed transactions for this period.
                </td>
              </tr>
            )}
          </tbody>
          {(pagination.page === pagination.totalPages || pagination.total === 0) && (
            <tfoot className="border-t border-[#dce6df] bg-[#f3faf5]">
              <tr>
                <td colSpan={4} className="px-5 py-4 font-semibold text-[#173b34]">
                  Closing balance
                </td>
                <td className="whitespace-nowrap px-5 py-4 text-right font-bold tabular-nums text-[#173b34]">
                  {formatMoney(totals.closingBalanceCents,currencyCode)}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      <StatementPagination
        pagination={pagination}
        onPageChange={onPageChange}
        loading={loading}/>
    </section>
  );
}