"use client";
import type {StatementPagination as Pagination} from "@/lib/statements/types";
import {secondaryButton} from "@/components/ui/states";

type Props = {
  pagination: Pagination;
  onPageChange: (page: number) => void;
  loading?: boolean;
};
export default function StatementPagination({pagination,onPageChange,loading = false}: Props) {
  const {page, pageSize, total, totalPages} = pagination;
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);
  return (
    <nav aria-label="Statement pagination" className="flex flex-wrap items-center justify-between gap-4 border-t border-[#e8ece9] px-5 py-4">
      <p className="text-xs text-[#77857d]">
        Showing {first}–{last} of {total} transactions
      </p>
      <div className="flex items-center gap-3">
        <button
          type="button"
          disabled={loading || page <= 1}
          onClick={() => onPageChange(page - 1)}
          className={secondaryButton}>
          Previous
        </button>
        <span className="text-xs font-medium text-[#49645a]">
          Page {totalPages === 0 ? 0 : page} of {totalPages}
        </span>
        <button
          type="button"
          disabled={loading || totalPages === 0 || page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className={secondaryButton}>
          Next
        </button>
      </div>
    </nav>
  );
}