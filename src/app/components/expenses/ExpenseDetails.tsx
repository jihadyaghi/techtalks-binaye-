"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { correctionExceedsExpense } from "@/lib/expenses/policy";
import type { Expense, ExpensePermissions, ReviewableExpense } from "@/lib/expenses/types";
import ExpenseForm from "./ExpenseForm";
import ExpenseReviewActions from "./ExpenseReviewActions";
import { amountError, apiRequest, formatMoney, today } from "./format";
import { parseAmountCents } from "@/lib/expenses/validation";

type Details = { expense: ReviewableExpense; netAmountCents: string; original: Expense | null; corrections: Expense[]; permissions: ExpensePermissions };
type Props = { buildingId: string; expenseId: string; currencyCode: string; permissions: ExpensePermissions };

function Status({ status }: { status: Expense["status"] }) {
  const classes = { PENDING: "bg-[#fff5e8] text-[#9b6e2f]", APPROVED: "bg-[#eaf5ee] text-[#28714f]", REJECTED: "bg-[#fff0ee] text-[#a84b40]" };
  return <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${classes[status]}`}>{status[0] + status.slice(1).toLowerCase()}</span>;
}

export default function ExpenseDetails({ buildingId, expenseId, currencyCode, permissions }: Props) {
  const router = useRouter();
  const [details, setDetails] = useState<Details | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [correcting, setCorrecting] = useState(false);
  const [correction, setCorrection] = useState({ title: "", amount: "", expenseDate: today(), description: "", reason: "" });
  const [savingCorrection, setSavingCorrection] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    apiRequest<Details>(`/api/buildings/${buildingId}/expenses/${expenseId}`).then(data => { if (active) { setDetails(data); setError(""); } }).catch(reason => { if (active) setError(reason instanceof Error ? reason.message : "Could not load expense."); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [buildingId, expenseId, reloadKey]);

  async function submitCorrection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingCorrection) return;
    const invalidAmount = amountError(correction.amount, true);
    if (invalidAmount) { setError(invalidAmount); return; }
    if (details && correctionExceedsExpense(BigInt(details.netAmountCents), BigInt(parseAmountCents(correction.amount, true)))) {
      setError(`This correction would bring the expense below zero. Its amount after approved corrections is ${formatMoney(details.netAmountCents, currencyCode)}.`);
      return;
    }
    setSavingCorrection(true); setError("");
    try {
      const result = await apiRequest<{ id: string }>(`/api/buildings/${buildingId}/expenses/${expenseId}/adjustments`, { method: "POST", body: JSON.stringify(correction) });
      router.push(`/buildings/${buildingId}/expenses/${result.id}`); router.refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not submit correction."); setSavingCorrection(false); }
  }

  if (loading) return <div className="mt-7 rounded-2xl border border-[#e1e9e3] bg-white p-8 text-sm text-[#829087]">Loading expense…</div>;
  if (!details) return <div role="alert" className="mt-7 rounded-xl bg-[#fff1ef] p-5 text-sm text-[#a8473b]"><p>{error || "Expense not found or you do not have access."}</p><Link href={`/buildings/${buildingId}/expenses`} className="mt-3 inline-block font-semibold underline">Back to expenses</Link></div>;
  const { expense } = details;
  const dollars = (cents: string) => { const value = BigInt(cents); const sign = value < BigInt(0) ? "-" : ""; const absolute = value < BigInt(0) ? -value : value; return `${sign}${absolute / BigInt(100)}.${String(absolute % BigInt(100)).padStart(2, "0")}`; };

  if (editing) return <div className="mt-7"><div className="mb-4 flex items-center justify-between"><h2 className="font-semibold">Edit pending expense</h2></div><ExpenseForm onCancel={() => setEditing(false)} onSaved={() => { setEditing(false); setReloadKey(value => value + 1); }} buildingId={buildingId} currencyCode={currencyCode} expenseId={expense.id} initial={{ title: expense.title, categoryId: expense.categoryId, amount: dollars(expense.amountCents), expenseDate: expense.expenseDate, billingMonth: expense.billingMonth.slice(0, 7), description: expense.description ?? "", entryType: expense.entryType }}/></div>;

  return <div className="mt-7 grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(280px,.8fr)]">
    <div className="space-y-5">
      <section className="rounded-2xl border border-[#e1e9e3] bg-white p-5 shadow-sm sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs uppercase tracking-[.14em] text-[#839187]">{expense.entryType === "ADJUSTMENT" ? "Linked correction" : expense.categoryName}</p><h2 className="mt-2 text-2xl font-semibold">{expense.title}</h2><p className="mt-2 text-sm text-[#849189]">{expense.entryType === "ADJUSTMENT" ? "Adjustment to an approved expense" : "Shared building expense"}</p></div><Status status={expense.status}/></div>
        <div className="mt-7 grid gap-5 border-t border-[#edf1ee] pt-6 sm:grid-cols-2">
          <Info label="Amount" value={formatMoney(expense.amountCents, currencyCode)} strong/>
          {details.corrections.some(item => item.status === "APPROVED") && <Info label="After approved corrections" value={formatMoney(details.netAmountCents, currencyCode)} strong/>}
          <Info label="Billing month" value={expense.billingMonth.slice(0, 7)}/>
          <Info label="Expense date" value={expense.expenseDate}/>
          <Info label="Category" value={expense.categoryName}/>
          <Info label="Created by" value={expense.createdByName}/>
          <Info label="Created on" value={new Date(expense.createdAt).toLocaleString()}/>
          {expense.reviewedByName && <Info label={expense.status === "APPROVED" ? "Approved by" : "Reviewed by"} value={expense.reviewedByName}/>}
          {expense.reviewedAt && <Info label="Reviewed on" value={new Date(expense.reviewedAt).toLocaleString()}/>}
        </div>
        {expense.description && <div className="mt-6 border-t border-[#edf1ee] pt-5"><div className="text-xs font-semibold uppercase tracking-[.12em] text-[#839187]">Description</div><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#53645a]">{expense.description}</p></div>}
        {expense.correctionReason && <div className="mt-5 rounded-xl bg-[#f7f9f7] p-4"><div className="text-xs font-semibold uppercase tracking-[.12em] text-[#839187]">Correction reason</div><p className="mt-2 whitespace-pre-wrap text-sm text-[#53645a]">{expense.correctionReason}</p></div>}
        {expense.rejectionReason && <div className="mt-5 rounded-xl bg-[#fff5f3] p-4"><div className="text-xs font-semibold uppercase tracking-[.12em] text-[#a8473b]">Rejection reason</div><p className="mt-2 whitespace-pre-wrap text-sm text-[#714b47]">{expense.rejectionReason}</p></div>}
        {details.original && <div className="mt-5 rounded-xl border border-[#e5ece6] p-4"><div className="text-xs font-semibold uppercase tracking-[.12em] text-[#839187]">Original expense</div><Link href={`/buildings/${buildingId}/expenses/${details.original.id}`} className="mt-2 inline-block font-semibold text-[#17735b] hover:underline">{details.original.title} · {formatMoney(details.original.amountCents, currencyCode)}</Link><p className="mt-1 text-xs text-[#839087]">Billing month {details.original.billingMonth.slice(0, 7)}</p></div>}
      </section>
      {details.corrections.length > 0 && <section className="rounded-2xl border border-[#e1e9e3] bg-white p-5 shadow-sm"><h2 className="font-semibold">Linked corrections</h2><div className="mt-3 divide-y divide-[#edf1ee]">{details.corrections.map(item => <Link key={item.id} href={`/buildings/${buildingId}/expenses/${item.id}`} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"><span><span className="font-medium">{item.title}</span><span className="ml-2 text-xs text-[#849189]">{item.status.toLowerCase()}</span></span><span className="font-semibold">{formatMoney(item.amountCents, currencyCode)}</span></Link>)}</div></section>}
    </div>

    <aside className="space-y-4">
      <section className="rounded-2xl border border-[#e1e9e3] bg-white p-5 shadow-sm"><h2 className="font-semibold">Available actions</h2><div className="mt-4 flex flex-col items-start gap-3">
        {permissions.canRecord && expense.status === "PENDING" && <button onClick={() => setEditing(true)} className="rounded-lg border border-[#dce5df] px-4 py-2.5 text-sm font-medium">Edit pending expense</button>}
        {permissions.canReview && expense.status === "PENDING" && <ExpenseReviewActions buildingId={buildingId} expenseId={expense.id} approvalRule={expense.approvalRule} onReviewed={() => setReloadKey(value => value + 1)}/>}
        {permissions.canRecord && expense.status === "APPROVED" && expense.entryType === "EXPENSE" && <button onClick={() => setCorrecting(value => !value)} className="rounded-lg bg-[#17735b] px-4 py-2.5 text-sm font-semibold text-white">{correcting ? "Cancel correction" : "Create correction"}</button>}
        {expense.status !== "PENDING" && !(permissions.canRecord && expense.status === "APPROVED" && expense.entryType === "EXPENSE") && <p className="text-sm text-[#829087]">This financial record is preserved and cannot be edited.</p>}
        <Link href={`/buildings/${buildingId}/expenses`} className="text-sm font-medium text-[#17735b]">← Back to expenses</Link>
      </div></section>
      {correcting && <section className="rounded-2xl border border-[#e1e9e3] bg-white p-5 shadow-sm"><h2 className="font-semibold">Submit correction</h2><p className="mt-2 text-xs leading-5 text-[#819087]">This creates a new pending adjustment. The original expense remains unchanged. Billing month: {expense.billingMonth.slice(0, 7)}.</p><p className="mt-2 text-xs leading-5 text-[#53645a]">Amount after approved corrections: <strong>{formatMoney(details.netAmountCents, currencyCode)}</strong>. A correction can&apos;t bring it below zero.</p>
        <form onSubmit={submitCorrection} className="mt-4 space-y-3"><label className="block text-xs font-medium">Title<input value={correction.title} onChange={event => setCorrection(value => ({ ...value, title: event.target.value }))} maxLength={200} placeholder={`Correction: ${expense.title}`} className="mt-1 w-full rounded-lg border border-[#dce5df] px-3 py-2.5 text-sm"/></label><label className="block text-xs font-medium">Signed adjustment ({currencyCode})<input required inputMode="text" value={correction.amount} onChange={event => setCorrection(value => ({ ...value, amount: event.target.value }))} placeholder="-25.00" className="mt-1 w-full rounded-lg border border-[#dce5df] px-3 py-2.5 text-sm"/></label><label className="block text-xs font-medium">Expense date<input required type="date" value={correction.expenseDate} onChange={event => setCorrection(value => ({ ...value, expenseDate: event.target.value }))} className="mt-1 w-full rounded-lg border border-[#dce5df] px-3 py-2.5 text-sm"/></label><label className="block text-xs font-medium">Reason<textarea required maxLength={2000} rows={3} value={correction.reason} onChange={event => setCorrection(value => ({ ...value, reason: event.target.value }))} className="mt-1 w-full rounded-lg border border-[#dce5df] px-3 py-2.5 text-sm"/></label><label className="block text-xs font-medium">Description (optional)<textarea maxLength={5000} rows={2} value={correction.description} onChange={event => setCorrection(value => ({ ...value, description: event.target.value }))} className="mt-1 w-full rounded-lg border border-[#dce5df] px-3 py-2.5 text-sm"/></label>{error && <p role="alert" className="rounded-lg bg-[#fff1ef] p-2.5 text-xs text-[#a8473b]">{error}</p>}<button disabled={savingCorrection} className="w-full rounded-lg bg-[#17735b] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{savingCorrection ? "Submitting…" : "Submit for approval"}</button></form>
      </section>}
    </aside>
  </div>;
}

function Info({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return <div><div className="text-xs text-[#849189]">{label}</div><div className={`mt-1 text-sm ${strong ? "text-lg font-semibold text-[#1c4d3e]" : "font-medium text-[#364a40]"}`}>{value}</div></div>;
}
