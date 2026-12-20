"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { ExpenseCategory } from "@/lib/expenses/types";
import { amountError, apiRequest, currentMonth, today } from "./format";

type Values = { title: string; categoryId: string; amount: string; expenseDate: string; billingMonth: string; description: string };
type Props = { buildingId: string; currencyCode: string; expenseId?: string; initial?: Partial<Values> & { entryType?: "EXPENSE" | "ADJUSTMENT" }; onSaved?: () => void; onCancel?: () => void };

export default function ExpenseForm({ buildingId, currencyCode, expenseId, initial, onSaved, onCancel }: Props) {
  const router = useRouter();
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [values, setValues] = useState<Values>({ title: initial?.title ?? "", categoryId: initial?.categoryId ?? "", amount: initial?.amount ?? "", expenseDate: initial?.expenseDate ?? today(), billingMonth: initial?.billingMonth ?? currentMonth(), description: initial?.description ?? "" });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const adjustment = initial?.entryType === "ADJUSTMENT";
  const badAmount = values.amount.trim() ? amountError(values.amount, adjustment) : "";

  useEffect(() => { apiRequest<ExpenseCategory[]>(`/api/buildings/${buildingId}/expense-categories`).then(setCategories).catch(reason => setError(reason instanceof Error ? reason.message : "Could not load categories.")); }, [buildingId]);

  function setField<K extends keyof Values>(key: K, value: Values[K]) { setValues(current => ({ ...current, [key]: value })); }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const invalidAmount = amountError(values.amount, adjustment);
    if (invalidAmount) { setError(invalidAmount); return; }
    setSaving(true); setError("");
    try {
      const result = await apiRequest<{ id: string }>(expenseId ? `/api/buildings/${buildingId}/expenses/${expenseId}` : `/api/buildings/${buildingId}/expenses`, {
        method: expenseId ? "PATCH" : "POST", body: JSON.stringify(values),
      });
      if (onSaved) { onSaved(); return; }
      // Keep the button disabled until the details page opens, so a second click can't record a duplicate.
      router.push(`/buildings/${buildingId}/expenses/${expenseId ?? result.id}`);
      router.refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save the expense."); setSaving(false); }
  }

  return <form onSubmit={submit} className="rounded-2xl border border-[#e1e9e3] bg-white p-5 shadow-sm sm:p-7">
    <div className="grid gap-5 sm:grid-cols-2">
      <label className="sm:col-span-2"><span className="mb-2 block text-sm font-medium">Expense title</span><input required maxLength={200} value={values.title} onChange={event => setField("title", event.target.value)} className="w-full rounded-lg border border-[#dce5df] px-3 py-2.5 text-sm outline-none focus:border-[#43886e]" placeholder="e.g. Water pump repair"/></label>
      <label><span className="mb-2 block text-sm font-medium">Category</span><select required disabled={adjustment} value={values.categoryId} onChange={event => setField("categoryId", event.target.value)} className="w-full rounded-lg border border-[#dce5df] bg-white px-3 py-2.5 text-sm disabled:bg-[#f5f7f5]"><option value="">Select a category</option>{categories.filter(category => category.isActive || category.id === initial?.categoryId).map(category => <option key={category.id} value={category.id}>{category.name}{category.isActive ? "" : " (disabled)"}</option>)}</select></label>
      <label><span className="mb-2 block text-sm font-medium">Amount ({currencyCode})</span><input required inputMode={adjustment ? "text" : "decimal"} aria-invalid={Boolean(badAmount)} value={values.amount} onChange={event => setField("amount", event.target.value)} className="w-full rounded-lg border border-[#dce5df] px-3 py-2.5 text-sm outline-none focus:border-[#43886e]" placeholder="0.00"/><span className={`mt-1 block text-xs ${badAmount ? "text-[#a8473b]" : "text-[#849189]"}`}>{badAmount ? badAmount : adjustment ? "Use a positive or negative non-zero amount." : "Enter a positive amount with up to two decimal places."}</span></label>
      <label><span className="mb-2 block text-sm font-medium">Expense date</span><input required type="date" min="2000-01-01" max="2099-12-31" value={values.expenseDate} onChange={event => setField("expenseDate", event.target.value)} className="w-full rounded-lg border border-[#dce5df] px-3 py-2.5 text-sm"/></label>
      <label><span className="mb-2 block text-sm font-medium">Billing month</span><input required type="month" min="2000-01" max="2099-12" readOnly={adjustment} value={values.billingMonth} onChange={event => setField("billingMonth", event.target.value)} className="w-full rounded-lg border border-[#dce5df] px-3 py-2.5 text-sm"/></label>
      <label className="sm:col-span-2"><span className="mb-2 block text-sm font-medium">Description <span className="font-normal text-[#87948c]">(optional)</span></span><textarea rows={4} maxLength={5000} value={values.description} onChange={event => setField("description", event.target.value)} className="w-full resize-y rounded-lg border border-[#dce5df] px-3 py-2.5 text-sm outline-none focus:border-[#43886e]" placeholder="Add any useful context"/></label>
    </div>
    {error && <p role="alert" className="mt-5 rounded-lg bg-[#fff1ef] px-3 py-2.5 text-sm text-[#a8473b]">{error}</p>}
    <div className="mt-7 flex flex-wrap justify-end gap-3">{onCancel ? <button type="button" onClick={onCancel} disabled={saving} className="rounded-lg border border-[#dce5df] px-4 py-2.5 text-sm font-medium text-[#56675e]">Cancel</button> : <Link href={`/buildings/${buildingId}/expenses`} className="rounded-lg border border-[#dce5df] px-4 py-2.5 text-sm font-medium text-[#56675e]">Cancel</Link>}<button disabled={saving} className="rounded-lg bg-[#17735b] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#105c48] disabled:opacity-60">{saving ? "Saving…" : expenseId ? "Save changes" : "Submit for approval"}</button></div>
  </form>;
}
