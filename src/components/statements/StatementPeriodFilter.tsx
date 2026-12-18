"use client";
import { useState } from "react";
import {primaryButton,secondaryButton} from "@/components/ui/states";
import {
  getDefaultStatementRange,
  validateStatementRange,
  type StatementDateRange,
} from "./format";

type Props = {
  value: StatementDateRange;
  onApply: (range: StatementDateRange) => void;
  loading?: boolean;
};

const inputClass = "w-full rounded-lg border border-[#dce6df] bg-white px-3 py-2.5 text-sm text-[#173b34] outline-none focus:ring-2 focus:ring-[#1c765a]/20";
export default function StatementPeriodFilter({value,onApply,loading = false}: Props) {
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState<string | null>(null);
  function apply() {
    const validationError = validateStatementRange(draft);
    setError(validationError);
    if (validationError) {
      return;
    }
    onApply(draft);
  }
  function reset() {
    const range = getDefaultStatementRange();
    setDraft(range);
    setError(null);
    onApply(range);
  }
  return (
    <section className="rounded-2xl border border-[#e4e9e6] bg-white p-5 shadow-sm">
      <h2 className="font-semibold text-[#173b34]">
        Statement Period
      </h2>
      <p className="mt-1 text-sm text-[#77857d]">
        Select the date range for the apartment statement.
      </p>
      <form
        className="mt-5 space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          apply();
        }}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="statement-date-from" className="mb-2 block text-xs font-semibold text-[#49645a]">
              From date
            </label>
            <input
              id="statement-date-from"
              type="date"
              required
              value={draft.dateFrom}
              disabled={loading}
              onChange={(event) => {
                setDraft((previous) => ({
                  ...previous,
                  dateFrom: event.target.value,
                }));
                setError(null);
              }}
              className={inputClass}/>
          </div>
          <div>
            <label htmlFor="statement-date-to" className="mb-2 block text-xs font-semibold text-[#49645a]">
              To date
            </label>
            <input
              id="statement-date-to"
              type="date"
              required
              value={draft.dateTo}
              disabled={loading}
              onChange={(event) => {
                setDraft((previous) => ({
                  ...previous,
                  dateTo: event.target.value,
                }));
                setError(null);
              }}
              className={inputClass}/>
          </div>
        </div>
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <button type="submit" disabled={loading} className={primaryButton}>
            {loading ? "Loading..." : "Apply filters"}
          </button>
          <button type="button" onClick={reset} disabled={loading} className={secondaryButton}>
            Current month
          </button>
        </div>
      </form>
    </section>
  );
}