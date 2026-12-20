"use client";

import { useState } from "react";
import type { ExpenseApprovalRule } from "@/lib/expenses/policy";
import { SELF_APPROVAL_REASON_MIN } from "@/lib/expenses/validation";
import { apiRequest } from "./format";

type Props = { buildingId: string; expenseId: string; approvalRule: ExpenseApprovalRule | null; onReviewed: () => void };

export default function ExpenseReviewActions({ buildingId, expenseId, approvalRule, onReviewed }: Props) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function approve() {
    let selfApprovalReason: string | null = null;
    if (approvalRule === "REASON_REQUIRED") {
      const answer = window.prompt("You recorded or edited this entry, and no other building administrator can approve it. Enter a reason to approve it yourself. The reason is kept in the audit history:");
      if (answer === null) return;
      selfApprovalReason = answer.trim();
      if (selfApprovalReason.length < SELF_APPROVAL_REASON_MIN) { setError(`Enter a reason of at least ${SELF_APPROVAL_REASON_MIN} characters.`); return; }
    } else if (!window.confirm("Approve this expense? It will be included in approved building expense totals.")) return;
    setBusy(true); setError("");
    try { await apiRequest(`/api/buildings/${buildingId}/expenses/${expenseId}/approve`, { method: "POST", body: JSON.stringify({ selfApprovalReason }) }); onReviewed(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not approve expense."); }
    finally { setBusy(false); }
  }
  async function reject() {
    const reason = window.prompt("Enter a reason for rejecting this expense:");
    if (!reason?.trim()) { if (reason !== null) setError("A rejection reason is required."); return; }
    setBusy(true); setError("");
    try { await apiRequest(`/api/buildings/${buildingId}/expenses/${expenseId}/reject`, { method: "POST", body: JSON.stringify({ reason }) }); onReviewed(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Could not reject expense."); }
    finally { setBusy(false); }
  }

  return <div className="flex flex-wrap items-center gap-2">{error && <span role="alert" className="mr-2 text-xs text-[#a8473b]">{error}</span>}{approvalRule === "OTHER_ADMIN_REQUIRED" ? <span className="text-xs text-[#896b33]">You recorded or edited this. Another building administrator must approve it.</span> : <button disabled={busy} onClick={approve} className="rounded-lg bg-[#18745b] px-3.5 py-2 text-sm font-medium text-white disabled:opacity-50">Approve</button>}<button disabled={busy} onClick={reject} className="rounded-lg border border-[#efcbc7] px-3.5 py-2 text-sm font-medium text-[#a8473b] disabled:opacity-50">Reject</button></div>;
}
