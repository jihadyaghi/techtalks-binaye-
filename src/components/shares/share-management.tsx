"use client";

import { useEffect, useMemo, useState } from "react";
import { formatPercentage } from "@/lib/shares/decimal";
import { validateShareItems } from "@/lib/shares/validation";
import type { ApartmentForShares } from "@/lib/shares/types";
import { listApartments } from "@/lib/api/apartments";

type Role = "BUILDING_ADMIN" | "TREASURER";
type Apartment = ApartmentForShares & { apartmentNumber: string; status: string };
type VersionSummary = { id: string; buildingId: string; versionNumber: number; status: "DRAFT" | "APPROVED"; effectiveFrom: string; createdAt: string; approvedAt: string | null; itemCount: number; totalPercentage: string };
type VersionDetail = VersionSummary & { items: { id: string; apartmentId: string; apartmentNumber: string; percentage: string }[] };
type ApiResult<T> = { success: boolean; data?: T; error?: { message?: string; details?: { issues?: { message: string }[] } }; message?: string };

const PRECISION = 4;

function monthString(date: Date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function nextMonth() {
  const now = new Date();
  return monthString(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)));
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, cache: "no-store", headers: { "content-type": "application/json", ...init?.headers } });
  if (response.status === 401) {
    // Session ended (Sprint 1 auth): send the user back to sign in.
    // Full page load on purpose: the session is gone, so client state must be dropped.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = `/login?callbackUrl=${encodeURIComponent(window.location.pathname)}`;
    throw new Error("Your session has ended. Please sign in again.");
  }
  const result = await response.json().catch(() => ({ success: false })) as ApiResult<T>;
  if (!response.ok || !result.success) {
    const detail = result.error?.details?.issues?.map(issue=>issue.message).join(" ");
    throw new Error(detail || result.error?.message || "The request could not be completed.");
  }
  return result.data as T;
}

export default function ShareManagement({ buildingId, buildingName, role }: { buildingId: string; buildingName: string; role: Role }) {
  const [versions, setVersions] = useState<VersionSummary[]>([]);
  const [apartments, setApartments] = useState<Apartment[]>([]);
  const [selected, setSelected] = useState<VersionDetail | null>(null);
  const [percentages, setPercentages] = useState<Record<string, string>>({});
  const [effectiveMonth, setEffectiveMonth] = useState(nextMonth);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const isAdmin = role === "BUILDING_ADMIN";
  const activeApartments = useMemo(() => apartments.filter(apartment => apartment.eligible), [apartments]);
  const itemInput = useMemo(() => activeApartments.filter(apartment => percentages[apartment.id]?.trim()).map(apartment => ({ apartmentId: apartment.id, percentage: percentages[apartment.id].trim() })), [activeApartments, percentages]);
  const validation = useMemo(() => validateShareItems(buildingId, apartments, itemInput, { decimalPlaces: PRECISION, allowZeroShares: false, requireAllEligibleApartments: true, requireTotalToEqual100: true }), [buildingId, apartments, itemInput]);
  const partialTotal = useMemo(() => {
    try {
      let units = BigInt(0);
      for (const item of itemInput) {
        const match = /^(\d+)(?:\.(\d{1,4}))?$/.exec(item.percentage);
        if (!match) return null;
        units += BigInt(match[1]) * BigInt(10000) + BigInt(((match[2] ?? "") + "0000").slice(0, 4));
      }
      return formatPercentage(units, PRECISION);
    } catch { return null; }
  }, [itemInput]);

  async function refresh(selectId?: string) {
    setLoading(true);
    try {
      const [nextVersions, nextApartments] = await Promise.all([
        request<VersionSummary[]>(`/api/buildings/${buildingId}/share-versions`),
        isAdmin
  ? listApartments(buildingId)
  : Promise.resolve([] as Apartment[]),
      ]);
      setVersions(nextVersions);
      setApartments(nextApartments);
      const targetId = selectId ?? selected?.id;
      if (targetId && nextVersions.some(item=>item.id===targetId)) await openVersion(targetId);
      else if (nextVersions[0]) await openVersion(nextVersions[0].id);
      else { setSelected(null); setPercentages({}); setDirty(false); }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to load share versions.");
    } finally {
      setLoading(false);
    }
  }

  async function openVersion(id: string) {
    const detail = await request<VersionDetail>(`/api/buildings/${buildingId}/share-versions/${id}`);
    setSelected(detail);
    setEffectiveMonth(detail.effectiveFrom.slice(0, 7));
    setDirty(false);
    const initial: Record<string, string> = {};
    detail.items.forEach(item=>{ initial[item.apartmentId] = item.percentage; });
    setPercentages(initial);
    setCreating(false);
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data load (same pattern as ResidentsManager)
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload only when the building changes
  }, [buildingId]);

  async function createDraft() {
    setError(""); setNotice(""); setBusy(true);
    try {
      const draft = await request<{ id: string }>(`/api/buildings/${buildingId}/share-versions`, { method: "POST", body: JSON.stringify({ effectiveMonth }) });
      await refresh(draft.id);
      setNotice("Draft created. Enter a share for every active apartment, then save.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to create draft."); }
    finally { setBusy(false); }
  }

  async function saveDraft() {
    if (!selected) return;
    setError(""); setNotice(""); setBusy(true);
    try {
      await request(`/api/buildings/${buildingId}/share-versions/${selected.id}/items`, { method: "PUT", body: JSON.stringify({ items: itemInput }) });
      if (effectiveMonth !== selected.effectiveFrom.slice(0, 7)) {
        await request(`/api/buildings/${buildingId}/share-versions/${selected.id}`, { method: "PATCH", body: JSON.stringify({ effectiveMonth }) });
      }
      await refresh(selected.id);
      setNotice("Draft saved.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to save draft."); }
    finally { setBusy(false); }
  }

  async function approve() {
    if (!selected || !isAdmin || !validation.valid || dirty) return;
    const confirmed = window.confirm("Are you sure you want to approve this share version? Approved share percentages cannot be edited. Future changes require a new version.");
    if (!confirmed) return;
    setError(""); setNotice(""); setBusy(true);
    try {
      await request(`/api/buildings/${buildingId}/share-versions/${selected.id}/approve`, { method: "POST", body: "{}" });
      await refresh(selected.id);
      setNotice(`Version ${selected.versionNumber} approved. It applies from ${selected.effectiveFrom.slice(0, 7)}.`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to approve version."); }
    finally { setBusy(false); }
  }

  const editable = isAdmin && selected?.status === "DRAFT";
  const displayedRows = selected ? (editable
    ? activeApartments.map(apartment => ({ apartmentId: apartment.id, apartmentNumber: apartment.apartmentNumber, percentage: percentages[apartment.id] ?? "" }))
    : selected.items.map(item => ({ apartmentId: item.apartmentId, apartmentNumber: item.apartmentNumber, percentage: item.percentage }))) : [];
  return <div className="w-full">
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><div className="text-[11px] text-[#87938d]">Workspace <span className="mx-2">›</span>{buildingName}<span className="mx-2">›</span> Apartment shares</div><h1 className="mt-4 text-3xl font-semibold tracking-tight">Apartment shares</h1><p className="mt-2 max-w-xl text-sm leading-6 text-[#77857d]">Create dated contribution distributions for eligible apartments. Approved versions are preserved as history.</p></div>{isAdmin&&<button onClick={()=>{if(dirty&&!window.confirm("Discard your unsaved draft changes?"))return;setCreating(true);setSelected(null);setPercentages({});setEffectiveMonth(nextMonth());setDirty(false);setError("");setNotice("");}} className="rounded-lg bg-[#1c765a] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#17684f]">Create new version</button>}</div>
    <div className="mt-7 rounded-xl border border-[#e2e9e4] bg-[#f6faf7] px-4 py-3 text-xs leading-5 text-[#5e7669]">Shares apply from the first day of their billing month. This feature manages percentages only; it does not record expenses, generate dues, or process payments.</div>
    {error&&<div role="alert" className="mt-5 rounded-lg border border-[#edd7d5] bg-[#fff8f7] px-4 py-3 text-sm text-[#a2463c]">{error}</div>}
    {notice&&!error&&<div role="status" className="mt-5 rounded-lg border border-[#d5e8dc] bg-[#f3faf5] px-4 py-3 text-sm text-[#2f6b47]">{notice}</div>}
    {loading?<div className="mt-8 rounded-xl border border-[#e4e9e6] bg-white p-8 text-sm text-[#7c8981]">Loading share versions…</div>:<div className="mt-6 grid items-start gap-5 lg:grid-cols-[330px_minmax(0,1fr)]">
      <aside className="rounded-xl border border-[#e2e8e4] bg-white p-4"><div className="flex items-center justify-between px-1 pb-3"><h2 className="text-sm font-semibold">Version history</h2><span className="text-[10px] text-[#87938c]">{versions.length} total</span></div>{!versions.length?<p className="rounded-lg bg-[#f7f9f7] p-4 text-xs leading-5 text-[#7d8a82]">No share versions yet. Create a draft to begin.</p>:<div className="space-y-2">{versions.map(version=><button key={version.id} onClick={()=>{if(dirty&&!window.confirm("Discard your unsaved draft changes?"))return;setError("");setNotice("");void openVersion(version.id).catch(reason=>setError(reason.message));}} className={`w-full rounded-lg border p-3 text-left ${selected?.id===version.id?"border-[#9bc6aa] bg-[#f3f8f4]":"border-[#edf0ed] hover:bg-[#fafcfa]"}`}><div className="flex items-center justify-between"><span className="text-xs font-semibold">Version {version.versionNumber}</span><span className={`rounded-full px-2 py-1 text-[9px] font-semibold ${version.status==="APPROVED"?"bg-[#e8f3eb] text-[#467854]":"bg-[#f7f1e2] text-[#927c49]"}`}>{version.status}</span></div><div className="mt-2 flex justify-between text-[10px] text-[#7e8b83]"><span>Effective {version.effectiveFrom.slice(0,7)}</span><span>{version.totalPercentage}%</span></div><div className="mt-1 flex justify-between text-[9px] text-[#9ba49f]"><span>Created {new Date(version.createdAt).toLocaleDateString()}{version.approvedAt?` · Approved ${new Date(version.approvedAt).toLocaleDateString()}`:""}</span><span className="font-semibold text-[#5d8a70]">{version.status==="DRAFT"&&isAdmin?"Edit":"View"}</span></div></button>)}</div>}</aside>
      <section className="min-w-0 rounded-xl border border-[#e2e8e4] bg-white p-5 sm:p-7">
        {creating?<><div className="text-[10px] font-semibold uppercase tracking-[.15em] text-[#73907f]">New distribution</div><h2 className="mt-2 text-lg font-semibold">Create a share draft</h2><p className="mt-1 text-xs leading-5 text-[#7c8981]">Choose the first billing month for this version. Drafts can be saved before all shares are complete.</p><label className="mt-5 block max-w-xs text-xs font-medium text-[#536259]">Effective billing month<input type="month" min={monthString(new Date())} value={effectiveMonth} onChange={event=>setEffectiveMonth(event.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-[#dfe6e1] px-3 text-sm outline-none focus:border-[#60a07b]"/></label><div className="mt-6 flex gap-2"><button disabled={busy||!effectiveMonth} onClick={()=>void createDraft()} className="rounded-lg bg-[#1c765a] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50">{busy?"Creating…":"Create draft"}</button><button onClick={()=>{setCreating(false);setDirty(false);}} className="rounded-lg border border-[#e1e7e3] px-4 py-2.5 text-xs text-[#5d6c63]">Cancel</button></div></>:selected?<>
          <div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex items-center gap-2"><h2 className="text-lg font-semibold">Version {selected.versionNumber}</h2><span className={`rounded-full px-2.5 py-1 text-[9px] font-semibold ${selected.status==="APPROVED"?"bg-[#e8f3eb] text-[#467854]":"bg-[#f7f1e2] text-[#927c49]"}`}>{selected.status}</span></div><p className="mt-1 text-[11px] text-[#7e8b83]">Created {new Date(selected.createdAt).toLocaleString()}{selected.approvedAt?` · Approved ${new Date(selected.approvedAt).toLocaleString()}`:""}</p></div>{selected.status==="DRAFT"&&!isAdmin&&<span className="rounded-md bg-[#f5f6f5] px-2.5 py-1.5 text-[10px] text-[#7b8780]">Draft view only</span>}</div>
          <div className="mt-6 flex flex-wrap items-end justify-between gap-4"><label className="block text-xs font-medium text-[#536259]">Effective billing month<input type="month" min={monthString(new Date())} disabled={!editable} value={effectiveMonth} onChange={event=>{setEffectiveMonth(event.target.value);setDirty(true);}} className="mt-1.5 block h-10 rounded-lg border border-[#dfe6e1] px-3 text-sm outline-none focus:border-[#60a07b] disabled:bg-[#f7f8f7] disabled:text-[#79867e]"/></label><div className="text-right"><div className="text-[10px] uppercase tracking-[.12em] text-[#89958e]">Contribution total</div><div className={`mt-1 text-xl font-semibold ${editable&&validation.valid?"text-[#257453]":"text-[#253c33]"}`}>{editable?`${partialTotal??"—"}%`:`${selected.totalPercentage}%`}</div></div></div>
          <div className="mt-5 overflow-hidden rounded-lg border border-[#e7ece8]"><div className="grid grid-cols-[minmax(0,1fr)_150px] bg-[#f7f9f7] px-4 py-3 text-[9px] font-semibold uppercase tracking-[.12em] text-[#839087]"><span>Apartment</span><span className="text-right">Share percentage</span></div>{displayedRows.map(item=><div key={item.apartmentId} className="grid grid-cols-[minmax(0,1fr)_150px] items-center border-t border-[#edf0ee] px-4 py-3"><div className="text-xs font-medium text-[#34483d]">{item.apartmentNumber}</div>{editable?<div className="flex items-center justify-end gap-2"><input aria-label={`${item.apartmentNumber} contribution percentage`} inputMode="decimal" placeholder="0.0000" value={item.percentage} onChange={event=>{setPercentages(previous=>({...previous,[item.apartmentId]:event.target.value}));setDirty(true);setNotice("");}} className="h-9 w-24 rounded-md border border-[#dfe6e1] px-2 text-right text-xs outline-none focus:border-[#60a07b]"/><span className="text-xs text-[#839087]">%</span></div>:<div className="text-right text-xs text-[#506259]">{item.percentage}%</div>}</div>)}{editable&&<div className="border-t border-[#edf0ee] bg-[#fbfcfb] px-4 py-3 text-[10px] text-[#7c8981]">Only active apartments are required. Inactive or archived apartments are excluded from new versions.</div>}</div>
          {editable&&<div className={`mt-4 rounded-lg px-4 py-3 text-xs leading-5 ${validation.valid?"bg-[#eef7f0] text-[#3f7550]":"bg-[#fff8eb] text-[#896b33]"}`}>{validation.valid?"Total contribution: 100%. The distribution is ready for approval.":<>{`Total contribution: ${partialTotal??"—"}%. The shares must equal 100% before approval.`}{validation.issues[0]?.message?<span className="block">{validation.issues[0].message}</span>:null}</>}</div>}
          {editable&&<div className="mt-5 flex flex-wrap gap-2"><button disabled={busy} onClick={()=>void saveDraft()} className="rounded-lg border border-[#dce6df] bg-white px-4 py-2.5 text-xs font-semibold text-[#456952] hover:bg-[#f7faf7] disabled:opacity-50">{busy?"Saving…":"Save draft"}</button><button disabled={busy||!validation.valid||dirty} onClick={()=>void approve()} className="rounded-lg bg-[#1c765a] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#17684f] disabled:cursor-not-allowed disabled:opacity-40">Approve version</button></div>}
          {editable&&dirty&&<p className="mt-2 text-[10px] text-[#89958e]">Save your changes before approving this version.</p>}
          {selected.status==="APPROVED"&&<div className="mt-4 rounded-lg bg-[#f4f8f5] px-4 py-3 text-xs leading-5 text-[#668070]">Approved shares are read-only. Create a new version to make a future change.</div>}
        </>:<div className="grid min-h-[260px] place-items-center rounded-lg border border-dashed border-[#dce5df] bg-[#fbfcfb] p-8 text-center"><div><div className="text-sm font-semibold text-[#52645a]">Select a version to review</div><p className="mt-2 max-w-sm text-xs leading-5 text-[#88948d]">Choose a version from the history or create a new draft to manage this building’s apartment shares.</p></div></div>}
      </section>
    </div>}
    <footer className="mt-8 border-t border-[#e5eae6] pt-4 text-[10px] text-[#95a098]">Binaye · {buildingName} · Apartment contribution shares</footer>
  </div>;
}
