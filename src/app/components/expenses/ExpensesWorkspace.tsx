"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Expense, ExpenseCategory, ExpensePermissions, ExpenseSummary, ReviewableExpense } from "@/lib/expenses/types";
import { apiRequest, currentMonth, formatMoney } from "./format";
import { PageHeader } from "@/components/ui/states";
import ExpenseReviewActions from "./ExpenseReviewActions";

type Props = { buildingId: string; buildingName: string; currencyCode: string; permissions: ExpensePermissions };
type ListData = { expenses: ReviewableExpense[]; summary: ExpenseSummary; totalCount: number; page: number; pageSize: number; permissions: ExpensePermissions };

function StatusBadge({ status }: { status: Expense["status"] }) {
  const styles = { PENDING: "bg-[#fff5e8] text-[#9b6e2f]", APPROVED: "bg-[#eaf5ee] text-[#28714f]", REJECTED: "bg-[#fff0ee] text-[#a84b40]" };
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ${styles[status]}`}>{status[0] + status.slice(1).toLowerCase()}</span>;
}

export default function ExpensesWorkspace({ buildingId, buildingName, currencyCode, permissions }: Props) {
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
  const [categoryError, setCategoryError] = useState("");
  const [savingCategory, setSavingCategory] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    // Only the latest request may update the page: typing in the search box starts several in a row.
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true); setError("");
      const query = new URLSearchParams({ month, status, search, page: String(page) });
      if (categoryId !== "ALL") query.set("categoryId", categoryId);
      try {
        const [list, categoryRows] = await Promise.all([
          apiRequest<ListData>(`/api/buildings/${buildingId}/expenses?${query}`, { signal: controller.signal }),
          apiRequest<ExpenseCategory[]>(`/api/buildings/${buildingId}/expense-categories`, { signal: controller.signal }),
        ]);
        if (controller.signal.aborted) return;
        setData(list); setCategories(categoryRows);
      } catch (reason) { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Could not load expenses."); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }, 200);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [buildingId, month, categoryId, status, search, page, reloadKey]);

  function reload() { setReloadKey(value => value + 1); }

  async function addCategory(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingCategory) return;
    setSavingCategory(true); setCategoryError("");
    try { await apiRequest(`/api/buildings/${buildingId}/expense-categories`, { method: "POST", body: JSON.stringify({ name: newCategory }) }); setNewCategory(""); reload(); }
    catch (reason) { setCategoryError(reason instanceof Error ? reason.message : "Could not add category."); }
    finally { setSavingCategory(false); }
  }

  async function toggleCategory(category: ExpenseCategory) {
    if (savingCategory) return;
    setSavingCategory(true); setCategoryError("");
    try { await apiRequest(`/api/buildings/${buildingId}/expense-categories/${category.id}`, { method: "PATCH", body: JSON.stringify({ isActive: !category.isActive }) }); reload(); }
    catch (reason) { setCategoryError(reason instanceof Error ? reason.message : "Could not update category."); }
    finally { setSavingCategory(false); }
  }

  const summary = data?.summary;
  return <section>
    <PageHeader
      crumbs={[{ label: "My Buildings", href: "/dashboard/buildings" }, { label: buildingName }, { label: "Expenses" }]}
      title="Expenses"
      description="Record, review, and track shared building costs."
      action={<div className="flex flex-wrap gap-2">{permissions.canManageCategories && <button onClick={() => setShowCategories(value => !value)} className="rounded-lg border border-[#dce5df] bg-white px-4 py-2.5 text-sm font-medium">Manage categories</button>}{permissions.canRecord && <Link href={`/buildings/${buildingId}/expenses/new`} className="rounded-lg bg-[#17735b] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#105c48]">＋ Add expense</Link>}</div>}
    />

    <div className="mt-7 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <SummaryCard label="Approved total" value={summary ? formatMoney(summary.approvedTotalCents, currencyCode) : "—"} helper={month ? `Billing month ${month}, corrections included` : "All billing months, corrections included"}/>
      <SummaryCard label="Pending review" value={summary ? String(summary.pendingCount) : "—"} helper="Awaiting Building Admin"/>
      <SummaryCard label="Approved entries" value={summary ? String(summary.approvedCount) : "—"} helper="Includes approved corrections"/>
      <SummaryCard label="Rejected entries" value={summary ? String(summary.rejectedCount) : "—"} helper="Not included in dues"/>
    </div>
    <p className="mt-2 text-xs text-[#829087]">These totals follow the month, category and search filters. The status filter only changes the list below.</p>

    {showCategories && permissions.canManageCategories && <section className="mt-6 rounded-2xl border border-[#e1e9e3] bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Expense categories</h2><p className="mt-1 text-xs text-[#7b8981]">Disable categories to keep their historical expense records intact.</p></div><form onSubmit={addCategory} className="flex gap-2"><input aria-label="New category name" maxLength={100} required value={newCategory} onChange={event => setNewCategory(event.target.value)} placeholder="New category" className="w-44 rounded-lg border border-[#dce5df] px-3 py-2 text-sm"/><button disabled={savingCategory} className="disabled:opacity-50 rounded-lg border border-[#dce5df] px-3 py-2 text-sm font-medium">Add</button></form></div>
      {categoryError && <p role="alert" className="mt-3 rounded-lg bg-[#fff1ef] px-3 py-2.5 text-sm text-[#a8473b]">{categoryError}</p>}
      <div className="mt-4 flex flex-wrap gap-2">{categories.map(category => <button key={category.id} type="button" disabled={savingCategory} title={category.isActive ? "Click to disable" : "Click to enable"} onClick={() => void toggleCategory(category)} className={`rounded-full border px-3 py-1.5 text-xs ${category.isActive ? "border-[#d9e5dd] bg-[#f4f8f5] text-[#38574a]" : "border-[#ece1dd] bg-[#faf7f6] text-[#957d75]"}`}>{category.name}{category.isDefault ? " · default" : ""} · {category.isActive ? "Active" : "Disabled"}</button>)}</div>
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
      {loading && !data ? <div className="p-10 text-center text-sm text-[#839087]">Loading expenses…</div> : !data?.expenses.length ? <div className="p-12 text-center"><div className="text-lg font-semibold">No expenses found</div><p className="mt-2 text-sm text-[#819087]">{permissions.canRecord ? "Try changing the filters, or add an expense for this building." : "Try changing the filters. Expenses recorded by the treasurer appear here."}</p>{permissions.canRecord && <Link className="mt-4 inline-flex rounded-lg bg-[#17735b] px-4 py-2 text-sm font-semibold text-white" href={`/buildings/${buildingId}/expenses/new`}>Add an expense</Link>}</div> : <div aria-busy={loading} className={`overflow-x-auto ${loading ? "opacity-60" : ""}`}><table className="w-full min-w-[900px] text-left text-sm"><thead className="bg-[#fafcfb] text-[10px] uppercase tracking-[.12em] text-[#87938c]"><tr>{["Title", "Category", "Amount", "Expense date", "Billing month", "Status", "Created by", "Actions"].map(head => <th key={head} className="px-4 py-3 font-medium">{head}</th>)}</tr></thead><tbody className="divide-y divide-[#edf1ee]">{data.expenses.map(expense => <tr key={expense.id} className="align-middle"><td className="max-w-[240px] px-4 py-4"><Link className="font-semibold hover:text-[#17735b]" href={`/buildings/${buildingId}/expenses/${expense.id}`}>{expense.title}</Link>{expense.entryType === "ADJUSTMENT" && <span className="ml-2 text-[10px] text-[#75887c]">Correction</span>}</td><td className="px-4 py-4 text-[#6e7d74]">{expense.categoryName}</td><td className="whitespace-nowrap px-4 py-4 font-medium">{formatMoney(expense.amountCents, currencyCode)}</td><td className="px-4 py-4 text-[#6e7d74]">{expense.expenseDate}</td><td className="px-4 py-4 text-[#6e7d74]">{expense.billingMonth.slice(0, 7)}</td><td className="px-4 py-4"><StatusBadge status={expense.status}/></td><td className="px-4 py-4 text-[#6e7d74]">{expense.createdByName}</td><td className="px-4 py-4"><div className="flex items-center gap-2"><Link className="text-xs font-semibold text-[#17735b]" href={`/buildings/${buildingId}/expenses/${expense.id}`}>View</Link>{permissions.canReview && expense.status === "PENDING" && <ExpenseReviewActions buildingId={buildingId} expenseId={expense.id} approvalRule={expense.approvalRule} onReviewed={reload}/>}</div></td></tr>)}</tbody></table></div>}
      {data && data.totalCount > data.pageSize && <div className="flex items-center justify-between border-t border-[#e8eee9] px-5 py-3 text-xs text-[#829087]"><span>Page {data.page} · {data.totalCount} matching records</span><div className="flex gap-2"><button disabled={data.page <= 1} onClick={() => setPage(value => Math.max(1, value - 1))} className="rounded-md border border-[#dce5df] px-3 py-1.5 disabled:opacity-40">Previous</button><button disabled={data.page * data.pageSize >= data.totalCount} onClick={() => setPage(value => value + 1)} className="rounded-md border border-[#dce5df] px-3 py-1.5 disabled:opacity-40">Next</button></div></div>}
    </section>
  </section>;
}

function SummaryCard({ label, value, helper }: { label: string; value: string; helper: string }) {
  return <div className="rounded-xl border border-[#e1e9e3] bg-white p-5 shadow-sm"><div className="text-xs text-[#75847b]">{label}</div><div className="mt-3 text-2xl font-semibold tracking-tight text-[#1c4d3e]">{value}</div><div className="mt-2 text-[11px] text-[#94a098]">{helper}</div></div>;
}
