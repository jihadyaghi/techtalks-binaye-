"use client";

// /buildings/:buildingId/dues — Monthly Dues (BIN-17).
// Treasurer: preview a billing month and create a draft. Building Admin: review drafts (on the run page).
// Every rule is enforced again by the API; this page only reflects what the API allows.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ApiRequestError, apiRequest, errorMessage } from "@/lib/api/frontend-client";
import type { DuesBatchSummary, DuesPermissions, DuesPreview } from "@/lib/dues/types";
import { ErrorState, LoadingState, PageHeader, primaryButton, secondaryButton } from "@/components/ui/states";
import { STATUS_LABELS, STATUS_STYLES, currentMonth, dateLabel, defaultDueDate, formatMoney, monthLabel, runLabel } from "./format";

type ListData = { permissions: DuesPermissions; currencyCode: string; batches: DuesBatchSummary[] };

export default function DuesWorkspace({ buildingId, buildingName }: { buildingId: string; buildingName: string }) {
  const [data, setData] = useState<ListData | null>(null);
  const [loadError, setLoadError] = useState("");

  const load = useCallback(async () => {
    setLoadError("");
    try {
      setData(await apiRequest<ListData>(`/api/buildings/${buildingId}/dues`));
    } catch (error) {
      setLoadError(errorMessage(error, "Couldn't load monthly dues."));
    }
  }, [buildingId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data load
    void load();
  }, [load]);

  const draft = data?.batches.find((batch) => batch.status === "DRAFT") ?? null;

  return (
    <div>
      <PageHeader
        crumbs={[{ label: "Workspace" }, { label: buildingName }, { label: "Monthly dues" }]}
        title="Monthly dues"
        description="Split approved building expenses between apartments using the approved share percentages. Amounts are calculated in whole cents and always add up exactly."
      />

      <div className="mt-7 rounded-xl border border-[#e2e9e4] bg-[#f6faf7] px-4 py-3 text-xs leading-5 text-[#5e7669]">
        The treasurer generates a draft from approved, unbilled expenses. The building administrator issues or rejects it. Issued dues are final;
        later expenses or corrections for the same month are billed in a supplemental run.
      </div>

      {loadError && (
        <div className="mt-6">
          <ErrorState message={loadError} onRetry={() => void load()} />
        </div>
      )}
      {!data && !loadError && (
        <div className="mt-6">
          <LoadingState label="Loading monthly dues…" />
        </div>
      )}

      {data && (
        <>
          {draft && (
            <div className="mt-6 flex flex-col gap-3 rounded-xl border border-[#eadfbf] bg-[#fffaf0] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-[#6f5a26]">
                  {monthLabel(draft.billingMonth)} draft · {formatMoney(draft.totalCents, data.currencyCode)}
                </p>
                <p className="mt-1 text-xs text-[#8a7340]">
                  {data.permissions.canReview
                    ? "This draft is waiting for your review. Issue it or reject it."
                    : "Waiting for the building administrator to issue or reject it."}
                </p>
              </div>
              <Link href={`/buildings/${buildingId}/dues/${draft.id}`} className={primaryButton}>
                {data.permissions.canReview ? "Review draft" : "View draft"}
              </Link>
            </div>
          )}

          {data.permissions.canGenerate && (
            <GeneratePanel buildingId={buildingId} currencyCode={data.currencyCode} hasDraft={Boolean(draft)} />
          )}

          <section className="mt-6 rounded-xl border border-[#e2e8e4] bg-white p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#173b34]">Dues runs</h2>
              <span className="text-[11px] text-[#87938c]">{data.batches.length} total</span>
            </div>
            {data.batches.length === 0 ? (
              <p className="mt-4 rounded-lg bg-[#f7f9f7] p-4 text-sm text-[#7d8a82]">
                No dues have been generated yet.{data.permissions.canGenerate ? " Choose a billing month above to start." : ""}
              </p>
            ) : (
              // relative: keeps the visually hidden column title inside the scroll area on phones
              <div className="relative mt-4 overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead className="text-[10px] uppercase tracking-[.12em] text-[#839087]">
                    <tr>
                      <th className="py-2 pr-4 font-semibold">Billing month</th>
                      <th className="py-2 pr-4 font-semibold">Run</th>
                      <th className="py-2 pr-4 font-semibold">Status</th>
                      <th className="py-2 pr-4 text-right font-semibold">Total</th>
                      <th className="py-2 pr-4 font-semibold">Due</th>
                      <th className="py-2 pr-4 font-semibold">Created</th>
                      <th className="py-2 font-semibold"><span className="sr-only">Open</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#edf0ee] text-[#34483d]">
                    {data.batches.map((batch) => (
                      <tr key={batch.id}>
                        <td className="py-3 pr-4 font-medium">{monthLabel(batch.billingMonth)}</td>
                        <td className="py-3 pr-4 text-xs text-[#68766e]">{runLabel(batch.batchType, batch.sequenceNumber)}</td>
                        <td className="py-3 pr-4">
                          <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${STATUS_STYLES[batch.status]}`}>{STATUS_LABELS[batch.status]}</span>
                        </td>
                        <td className="py-3 pr-4 text-right font-medium tabular-nums">{formatMoney(batch.totalCents, data.currencyCode)}</td>
                        <td className="py-3 pr-4 text-xs">{dateLabel(batch.dueDate)}</td>
                        <td className="py-3 pr-4 text-xs text-[#68766e]">
                          {dateLabel(batch.createdAt)} · {batch.createdByName}
                        </td>
                        <td className="py-3 text-right">
                          <Link href={`/buildings/${buildingId}/dues/${batch.id}`} className="text-xs font-semibold text-[#1c765a] hover:underline">
                            View
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

/* ---------- Treasurer: preview + create draft ---------- */
function GeneratePanel({ buildingId, currencyCode, hasDraft }: { buildingId: string; currencyCode: string; hasDraft: boolean }) {
  const router = useRouter();
  const [month, setMonth] = useState(currentMonth);
  const [preview, setPreview] = useState<DuesPreview | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [dueDate, setDueDate] = useState(() => defaultDueDate(currentMonth()));
  const [notes, setNotes] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  async function runPreview(event?: FormEvent) {
    event?.preventDefault();
    if (!month) return;
    setPreviewing(true);
    setError("");
    setFieldErrors({});
    try {
      setPreview(await apiRequest<DuesPreview>(`/api/buildings/${buildingId}/dues/preview?month=${encodeURIComponent(month)}`));
    } catch (reason) {
      setPreview(null);
      setError(errorMessage(reason, "Couldn't preview dues."));
    } finally {
      setPreviewing(false);
    }
  }

  async function createDraft() {
    if (!preview) return;
    setCreating(true);
    setError("");
    setFieldErrors({});
    try {
      const batch = await apiRequest<{ id: string }>(`/api/buildings/${buildingId}/dues`, {
        method: "POST",
        body: JSON.stringify({
          month: preview.billingMonth.slice(0, 7),
          dueDate,
          notes: notes.trim() || null,
          expectedExpenseIds: preview.expenses.map((expense) => expense.expenseId),
        }),
      });
      router.push(`/buildings/${buildingId}/dues/${batch.id}`);
    } catch (reason) {
      if (reason instanceof ApiRequestError && reason.fieldErrors) setFieldErrors(reason.fieldErrors);
      setError(errorMessage(reason, "Couldn't create the draft."));
      if (reason instanceof ApiRequestError && reason.code === "PREVIEW_OUTDATED") void runPreview();
      setCreating(false);
    }
  }

  const canCreate = Boolean(preview && preview.blockers.length === 0 && preview.reconciles && !hasDraft);

  return (
    <section className="mt-6 rounded-xl border border-[#e2e8e4] bg-white p-5 sm:p-6">
      <div className="text-[10px] font-semibold uppercase tracking-[.15em] text-[#73907f]">Treasurer</div>
      <h2 className="mt-1 text-base font-semibold text-[#173b34]">Generate dues</h2>

      <form onSubmit={(event) => void runPreview(event)} className="mt-4 flex flex-wrap items-end gap-3">
        <label className="text-xs font-medium text-[#536259]">
          Billing month
          <input
            type="month"
            required
            value={month}
            onChange={(event) => {
              setMonth(event.target.value);
              setDueDate(defaultDueDate(event.target.value));
              setPreview(null);
            }}
            className="mt-1.5 block h-10 rounded-lg border border-[#dfe6e1] px-3 text-sm outline-none focus:border-[#60a07b]"
          />
        </label>
        <button type="submit" disabled={previewing || !month} className={secondaryButton}>
          {previewing ? "Calculating…" : "Preview dues"}
        </button>
      </form>

      {error && (
        <div role="alert" className="mt-4 rounded-lg border border-[#edd7d5] bg-[#fff8f7] px-4 py-3 text-sm text-[#a2463c]">
          {error}
        </div>
      )}

      {preview && (
        <div className="mt-6">
          <div className="grid gap-3 sm:grid-cols-4">
            <Stat label="Run" value={preview.batchType === "REGULAR" ? "Regular" : "Supplemental"} />
            <Stat label="Expenses" value={`${preview.expenses.length} · ${formatMoney(preview.expenseTotalCents, currencyCode)}`} />
            <Stat
              label="Share version"
              value={preview.shareVersion ? `Version ${preview.shareVersion.versionNumber} (from ${monthLabel(preview.shareVersion.effectiveFrom)})` : "None approved"}
            />
            <Stat
              label="Reconciles"
              value={preview.reconciles ? `Yes · ${formatMoney(preview.allocatedTotalCents, currencyCode)}` : "—"}
              good={preview.reconciles}
            />
          </div>

          {preview.blockers.length > 0 && (
            <ul className="mt-4 space-y-2 rounded-lg border border-[#efe3c4] bg-[#fffaf0] px-4 py-3 text-xs leading-5 text-[#7a6531]">
              {preview.blockers.map((blocker) => (
                <li key={blocker}>• {blocker}</li>
              ))}
            </ul>
          )}

          {preview.expenses.length > 0 && <ExpenseTable expenses={preview.expenses} currencyCode={currencyCode} />}
          {preview.allocations.length > 0 && preview.expenses.length > 0 && (
            <AllocationTable rows={preview.allocations} currencyCode={currencyCode} totalCents={preview.allocatedTotalCents} />
          )}

          {canCreate && (
            <div className="mt-6 grid gap-4 border-t border-[#edf0ee] pt-5 sm:grid-cols-[200px_minmax(0,1fr)]">
              <label className="text-xs font-medium text-[#536259]">
                Due date
                <input
                  type="date"
                  required
                  value={dueDate}
                  min={preview.billingMonth}
                  onChange={(event) => setDueDate(event.target.value)}
                  className={`mt-1.5 block h-10 w-full rounded-lg border px-3 text-sm outline-none focus:border-[#60a07b] ${fieldErrors.dueDate ? "border-[#e0a59d]" : "border-[#dfe6e1]"}`}
                />
                {fieldErrors.dueDate && <span className="mt-1 block text-[11px] text-[#a2463c]">{fieldErrors.dueDate}</span>}
              </label>
              <label className="text-xs font-medium text-[#536259]">
                Notes for the administrator <span className="font-normal text-[#8b978f]">(optional)</span>
                <input
                  type="text"
                  maxLength={1000}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="e.g. Includes the generator repair from week 3"
                  className="mt-1.5 block h-10 w-full rounded-lg border border-[#dfe6e1] px-3 text-sm outline-none focus:border-[#60a07b]"
                />
              </label>
              <div className="sm:col-span-2">
                <button type="button" disabled={creating || !dueDate} onClick={() => void createDraft()} className={primaryButton}>
                  {creating && <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />}
                  {creating ? "Creating draft…" : "Create draft for review"}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function Stat({ label, value, good }: { label: string; value: string; good?: boolean }) {
  return (
    <div className="rounded-lg border border-[#e7ece8] bg-[#fbfcfb] px-4 py-3">
      <div className="text-[10px] uppercase tracking-[.12em] text-[#89958e]">{label}</div>
      <div className={`mt-1 text-sm font-semibold ${good ? "text-[#257453]" : "text-[#253c33]"}`}>{value}</div>
    </div>
  );
}

export function ExpenseTable({ expenses, currencyCode }: { expenses: DuesPreview["expenses"]; currencyCode: string }) {
  return (
    <div className="mt-5 overflow-x-auto rounded-lg border border-[#e7ece8]">
      <table className="w-full text-left text-xs">
        <caption className="bg-[#f7f9f7] px-4 py-2.5 text-left text-[10px] font-semibold uppercase tracking-[.12em] text-[#839087]">
          Expenses billed ({expenses.length})
        </caption>
        <tbody className="divide-y divide-[#edf0ee] text-[#34483d]">
          {expenses.map((expense) => (
            <tr key={expense.expenseId}>
              <td className="px-4 py-2.5">
                <span className="font-medium">{expense.title}</span>
                {expense.entryType === "ADJUSTMENT" && (
                  <span className="ml-2 rounded bg-[#eef3fb] px-1.5 py-0.5 text-[9px] font-semibold text-[#4a6a93]">
                    Adjustment of #{expense.originalExpenseId}
                  </span>
                )}
              </td>
              <td className="hidden px-4 py-2.5 text-[#68766e] sm:table-cell">{expense.categoryName}</td>
              <td className="hidden px-4 py-2.5 text-[#68766e] sm:table-cell">{dateLabel(expense.expenseDate)}</td>
              <td className="px-4 py-2.5 text-right font-medium tabular-nums">{formatMoney(expense.amountCents, currencyCode)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function AllocationTable({
  rows,
  currencyCode,
  totalCents,
}: {
  rows: DuesPreview["allocations"];
  currencyCode: string;
  totalCents: string;
}) {
  return (
    <div className="mt-5 overflow-x-auto rounded-lg border border-[#e7ece8]">
      <table className="w-full text-left text-xs">
        <thead className="bg-[#f7f9f7] text-[10px] uppercase tracking-[.12em] text-[#839087]">
          <tr>
            <th className="px-4 py-2.5 font-semibold">Apartment</th>
            <th className="px-4 py-2.5 text-right font-semibold">Share</th>
            <th className="px-4 py-2.5 text-right font-semibold">Amount due</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#edf0ee] text-[#34483d]">
          {rows.map((row) => (
            <tr key={row.apartmentId}>
              <td className="px-4 py-2.5 font-medium">{row.apartmentNumber}</td>
              <td className="px-4 py-2.5 text-right tabular-nums text-[#68766e]">{row.sharePercentage}%</td>
              <td className="px-4 py-2.5 text-right font-medium tabular-nums">{formatMoney(row.amountCents, currencyCode)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t border-[#e2e8e4] bg-[#fbfcfb] text-[#173b34]">
          <tr>
            <td className="px-4 py-2.5 font-semibold">Total</td>
            <td className="px-4 py-2.5 text-right tabular-nums">100.0000%</td>
            <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{formatMoney(totalCents, currencyCode)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
