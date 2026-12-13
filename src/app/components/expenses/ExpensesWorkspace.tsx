"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { Expense, ExpenseCategory, ExpenseRole, ExpenseSummary } from "@/lib/expenses/types";
import { apiRequest, currentMonth, formatMoney } from "./format";
import ExpenseReviewActions from "./ExpenseReviewActions";

type Props = { buildingId: string; buildingName: string; currencyCode: string; role: ExpenseRole };
type ListData = { expenses: Expense[]; summary: ExpenseSummary; totalCount: number; page: number; pageSize: number; role: ExpenseRole };

function StatusBadge({ status }: { status: Expense["status"] }) {
  const styles = { PENDING: "bg-[#fff5e8] text-[#9b6e2f]", APPROVED: "bg-[#eaf5ee] text-[#28714f]", REJECTED: "bg-[#fff0ee] text-[#a84b40]" };
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ${styles[status]}`}>{status[0] + status.slice(1).toLowerCase()}</span>;
}

export default function ExpensesWorkspace({ buildingId, buildingName, currencyCode, role }: Props) {
  const [data, setData] = useState<ListData | null>(null);
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [month, setMonth] = useState(currentMonth());
  const [categoryId, setCategoryId] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [showCategories, setShowCategories] = useState(false);
  const [newCategory, setNewCategory] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    const query = new URLSearchParams({ month, status, search, page: String(page) });
    if (categoryId !== "ALL") query.set("categoryId", categoryId);
    try {
      const [list, categoryRows] = await Promise.all([
        apiRequest<ListData>(`/api/buildings/${buildingId}/expenses?${query}`),
        apiRequest<ExpenseCategory[]>(`/api/buildings/${buildingId}/expense-categories`),
      ]);
      setData(list); setCategories(categoryRows);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load expenses."); }
    finally { setLoading(false); }
  }, [buildingId, month, categoryId, status, search, page]);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  async function addCategory(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    try { await apiRequest(`/api/buildings/${buildingId}/expense-categories`, { method: "POST", body: JSON.stringify({ name: newCategory }) }); setNewCategory(""); await load(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not add category."); }
  }

  async function toggleCategory(category: ExpenseCategory) {
    try { await apiRequest(`/api/buildings/${buildingId}/expense-categories/${category.id}`, { method: "PATCH", body: JSON.stringify({ isActive: !category.isActive }) }); await load(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not update category."); }
  }

  const summary = data?.summary;
  return <section className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 lg:px-10">
    <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
      <div><p className="text-xs font-medium uppercase tracking-[.16em] text-[#72907f]">{buildingName} · Shared finances</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Expenses</h1><p className="mt-2 text-sm text-[#7b8981]">Record, review, and track shared building costs.</p></div>
      <div className="flex flex-wrap gap-2">{role === "BUILDING_ADMIN" && <button onClick={() => setShowCategories(value => !value)} className="rounded-lg border border-[#dce5df] bg-white px-4 py-2.5 text-sm font-medium">Manage categories</button>}{role === "TREASURER" && <Link href={`/buildings/${buildingId}/expenses/new`} className="rounded-lg bg-[#17735b] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#105c48]">＋ Add expense</Link>}</div>
    </div>

    <div className="mt-7 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <SummaryCard label="Approved this month" value={formatMoney(summary?.approvedTotalCents ?? "0", currencyCode)} helper={`Billing period · ${month}`}/>
      <SummaryCard label="Pending review" value={String(summary?.pendingCount ?? 0)} helper="Awaiting Building Admin"/>
      <SummaryCard label="Approved entries" value={String(summary?.approvedCount ?? 0)} helper="Includes approved corrections"/>
      <SummaryCard label="Rejected entries" value={String(summary?.rejectedCount ?? 0)} helper="Not included in dues"/>
    </div>

    {showCategories && role === "BUILDING_ADMIN" && <section className="mt-6 rounded-2xl border border-[#e1e9e3] bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Expense categories</h2><p className="mt-1 text-xs text-[#7b8981]">Disable categories to keep their historical expense records intact.</p></div><form onSubmit={addCategory} className="flex gap-2"><input aria-label="New category name" maxLength={100} required value={newCategory} onChange={event => setNewCategory(event.target.value)} placeholder="New category" className="w-44 rounded-lg border border-[#dce5df] px-3 py-2 text-sm"/><button className="rounded-lg border border-[#dce5df] px-3 py-2 text-sm font-medium">Add</button></form></div>
      <div className="mt-4 flex flex-wrap gap-2">{categories.map(category => <button key={category.id} onClick={() => void toggleCategory(category)} className={`rounded-full border px-3 py-1.5 text-xs ${category.isActive ? "border-[#d9e5dd] bg-[#f4f8f5] text-[#38574a]" : "border-[#ece1dd] bg-[#faf7f6] text-[#957d75]"}`}>{category.name}{category.isDefault ? " · default" : ""} · {category.isActive ? "Active" : "Disabled"}</button>)}</div>
    </section>}

    <section className="mt-7 overflow-hidden rounded-2xl border border-[#e1e9e3] bg-white shadow-sm">
      <div className="flex flex-col gap-4 border-b border-[#e8eee9] p-5 lg:flex-row lg:items-center lg:justify-between"><div><h2 className="font-semibold">Expense records</h2><p className="mt-1 text-xs text-[#829087]">{data?.totalCount ?? 0} matching records</p></div>
        <div className="grid gap-2 sm:grid-cols-2 lg:flex">
          <label className="sr-only" htmlFor="expense-search">Search expenses by title</label><input id="expense-search" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} placeholder="Search by title" className="rounded-lg border border-[#dce5df] px-3 py-2 text-sm"/>
          <label className="sr-only" htmlFor="expense-month">Billing month</label><input id="expense-month" type="month" value={month} onChange={event => { setMonth(event.target.value); setPage(1); }} className="rounded-lg border border-[#dce5df] px-3 py-2 text-sm"/>
          <label className="sr-only" htmlFor="expense-category">Category</label><select id="expense-category" value={categoryId} onChange={event => { setCategoryId(event.target.value); setPage(1); }} className="rounded-lg border border-[#dce5df] bg-white px-3 py-2 text-sm"><option value="ALL">All categories</option>{categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select>
          <label className="sr-only" htmlFor="expense-status">Status</label><select id="expense-status" value={status} onChange={event => { setStatus(event.target.value); setPage(1); }} className="rounded-lg border border-[#dce5df] bg-white px-3 py-2 text-sm"><option value="ALL">All statuses</option><option value="PENDING">Pending</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option></select>
        </div>
      </div>
      {error && <p role="alert" className="mx-5 mt-4 rounded-lg bg-[#fff1ef] px-3 py-2.5 text-sm text-[#a8473b]">{error}</p>}
      {loading ? <div className="p-10 text-center text-sm text-[#839087]">Loading expenses…</div> : !data?.expenses.length ? <div className="p-12 text-center"><div className="text-lg font-semibold">No expenses found</div><p className="mt-2 text-sm text-[#819087]">Try changing the filters or add an expense for this building.</p>{role === "TREASURER" && <Link className="mt-4 inline-flex rounded-lg bg-[#17735b] px-4 py-2 text-sm font-semibold text-white" href={`/buildings/${buildingId}/expenses/new`}>Add an expense</Link>}</div> : <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm"><thead className="bg-[#fafcfb] text-[10px] uppercase tracking-[.12em] text-[#87938c]"><tr>{["Title", "Category", "Amount", "Expense date", "Billing month", "Status", "Created by", "Actions"].map(head => <th key={head} className="px-4 py-3 font-medium">{head}</th>)}</tr></thead><tbody className="divide-y divide-[#edf1ee]">{data.expenses.map(expense => <tr key={expense.id} className="align-middle"><td className="max-w-[240px] px-4 py-4"><Link className="font-semibold hover:text-[#17735b]" href={`/buildings/${buildingId}/expenses/${expense.id}`}>{expense.title}</Link>{expense.entryType === "ADJUSTMENT" && <span className="ml-2 text-[10px] text-[#75887c]">Correction</span>}</td><td className="px-4 py-4 text-[#6e7d74]">{expense.categoryName}</td><td className="px-4 py-4 font-medium">{formatMoney(expense.amountCents, currencyCode)}</td><td className="px-4 py-4 text-[#6e7d74]">{expense.expenseDate}</td><td className="px-4 py-4 text-[#6e7d74]">{expense.billingMonth.slice(0, 7)}</td><td className="px-4 py-4"><StatusBadge status={expense.status}/></td><td className="px-4 py-4 text-[#6e7d74]">{expense.createdByName}</td><td className="px-4 py-4"><div className="flex items-center gap-2"><Link className="text-xs font-semibold text-[#17735b]" href={`/buildings/${buildingId}/expenses/${expense.id}`}>View</Link>{role === "BUILDING_ADMIN" && expense.status === "PENDING" && <ExpenseReviewActions buildingId={buildingId} expenseId={expense.id}/>}</div></td></tr>)}</tbody></table></div>}
      {data && data.totalCount > data.pageSize && <div className="flex items-center justify-between border-t border-[#e8eee9] px-5 py-3 text-xs text-[#829087]"><span>Page {data.page} · {data.totalCount} matching records</span><div className="flex gap-2"><button disabled={data.page <= 1} onClick={() => setPage(value => Math.max(1, value - 1))} className="rounded-md border border-[#dce5df] px-3 py-1.5 disabled:opacity-40">Previous</button><button disabled={data.page * data.pageSize >= data.totalCount} onClick={() => setPage(value => value + 1)} className="rounded-md border border-[#dce5df] px-3 py-1.5 disabled:opacity-40">Next</button></div></div>}
    </section>
  </section>;
}

function SummaryCard({ label, value, helper }: { label: string; value: string; helper: string }) {
  return <div className="rounded-xl border border-[#e1e9e3] bg-white p-5 shadow-sm"><div className="text-xs text-[#75847b]">{label}</div><div className="mt-3 text-2xl font-semibold tracking-tight text-[#1c4d3e]">{value}</div><div className="mt-2 text-[11px] text-[#94a098]">{helper}</div></div>;
}
