"use client";

import { useState } from "react";
import { apiRequest } from "./format";

export default function ExpenseReviewActions({ buildingId, expenseId }: { buildingId: string; expenseId: string }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function approve() {
    if (!window.confirm("Approve this expense? It will be included in approved building expense totals.")) return;
    setBusy(true); setError("");
    try { await apiRequest(`/api/buildings/${buildingId}/expenses/${expenseId}/approve`, { method: "POST", body: "{}" }); window.location.reload(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not approve expense."); }
    finally { setBusy(false); }
  }
  async function reject() {
    const reason = window.prompt("Enter a reason for rejecting this expense:");
    if (!reason?.trim()) { if (reason !== null) setError("A rejection reason is required."); return; }
    setBusy(true); setError("");
    try { await apiRequest(`/api/buildings/${buildingId}/expenses/${expenseId}/reject`, { method: "POST", body: JSON.stringify({ reason }) }); window.location.reload(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Could not reject expense."); }
    finally { setBusy(false); }
  }

  return <div className="flex flex-wrap items-center gap-2">{error && <span role="alert" className="mr-2 text-xs text-[#a8473b]">{error}</span>}<button disabled={busy} onClick={approve} className="rounded-lg bg-[#18745b] px-3.5 py-2 text-sm font-medium text-white disabled:opacity-50">Approve</button><button disabled={busy} onClick={reject} className="rounded-lg border border-[#efcbc7] px-3.5 py-2 text-sm font-medium text-[#a8473b] disabled:opacity-50">Reject</button></div>;
}
