"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

type Assignment = {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  type: "OWNER" | "TENANT";
  startDate: string;
  endDate: string | null;
  notes: string | null;
  status: "CURRENT" | "UPCOMING" | "PAST";
  createdByName: string;
  endedByName: string | null;
};

type Data = {
  apartment: { id: string; buildingId: string; unitLabel: string };
  canManage: boolean;
  currentOwners: Assignment[];
  currentTenant: Assignment | null;
  upcoming: Assignment[];
  history: Assignment[];
};

type Member = { id: string; name: string; email: string };

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function period(a: Assignment) {
  return a.endDate ? `${a.startDate} → ${a.endDate}` : `Since ${a.startDate}`;
}

const STATUS_STYLE: Record<Assignment["status"], string> = {
  CURRENT: "bg-[#E3F0E8] text-[#1A6B57]",
  UPCOMING: "bg-amber-50 text-amber-700",
  PAST: "bg-gray-100 text-gray-500",
};

export default function ResidentsManager({ apartmentId }: { apartmentId: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [loadError, setLoadError] = useState("");
  const [members, setMembers] = useState<Member[]>([]);

  const load = useCallback(async () => {
    setLoadError("");
    const res = await fetch(`/api/apartments/${apartmentId}/assignments`, { cache: "no-store" });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setLoadError(body.message ?? "Couldn't load this apartment.");
      return;
    }
    setData(body);
    if (body.canManage) {
      const m = await fetch(`/api/apartments/${apartmentId}/assignable-users`, { cache: "no-store" });
      if (m.ok) setMembers((await m.json()).users);
    }
  }, [apartmentId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data load
    load();
  }, [load]);

  if (loadError) {
    return (
      <Shell>
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {loadError}
        </div>
      </Shell>
    );
  }

  if (!data) {
    return (
      <Shell>
        <p className="text-sm text-[#6B7F73]">Loading…</p>
      </Shell>
    );
  }

  return (
    <Shell title={`Apartment ${data.apartment.unitLabel}`}>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Owners" subtitle="An apartment can have more than one owner.">
          {data.currentOwners.length === 0 ? (
            <Empty>No current owners.</Empty>
          ) : (
            <ul className="divide-y divide-[#E2E8E4]">
              {data.currentOwners.map((a) => (
                <PersonRow key={a.id} a={a} apartmentId={apartmentId} canManage={data.canManage} onChanged={load} />
              ))}
            </ul>
          )}
        </Card>

        <Card title="Tenant" subtitle="Only one tenant at a time.">
          {data.currentTenant ? (
            <ul>
              <PersonRow a={data.currentTenant} apartmentId={apartmentId} canManage={data.canManage} onChanged={load} />
            </ul>
          ) : (
            <Empty>No current tenant.</Empty>
          )}
        </Card>
      </div>

      {data.upcoming.length > 0 && (
        <Card title="Upcoming" subtitle="Assignments that start in the future." className="mt-6">
          <ul className="divide-y divide-[#E2E8E4]">
            {data.upcoming.map((a) => (
              <PersonRow key={a.id} a={a} apartmentId={apartmentId} canManage={data.canManage} onChanged={load} showType />
            ))}
          </ul>
        </Card>
      )}

      {data.canManage && <AddAssignmentForm apartmentId={apartmentId} members={members} onAdded={load} />}

      <Card title="History" subtitle="Every owner and tenant this apartment has had. Nothing is ever deleted." className="mt-6">
        {data.history.length === 0 ? (
          <Empty>No assignments yet.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-[#6B7F73]">
                <tr>
                  <th className="py-2 pr-4 font-medium">Person</th>
                  <th className="py-2 pr-4 font-medium">Role</th>
                  <th className="py-2 pr-4 font-medium">Period</th>
                  <th className="py-2 pr-4 font-medium">Status</th>
                  <th className="py-2 font-medium">Changed by</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8E4] text-[#1F3D2E]">
                {data.history.map((a) => (
                  <tr key={a.id}>
                    <td className="py-3 pr-4">
                      <div className="font-medium">{a.userName}</div>
                      <div className="text-xs text-[#6B7F73]">{a.userEmail}</div>
                    </td>
                    <td className="py-3 pr-4">{a.type === "OWNER" ? "Owner" : "Tenant"}</td>
                    <td className="py-3 pr-4 whitespace-nowrap">{period(a)}</td>
                    <td className="py-3 pr-4">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_STYLE[a.status]}`}>
                        {a.status.charAt(0) + a.status.slice(1).toLowerCase()}
                      </span>
                    </td>
                    <td className="py-3 text-xs text-[#6B7F73]">
                      Added by {a.createdByName}
                      {a.endedByName && <><br />Ended by {a.endedByName}</>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </Shell>
  );
}

/* ---------- One person (owner or tenant) with an "End" action ---------- */
function PersonRow({
  a,
  apartmentId,
  canManage,
  onChanged,
  showType,
}: {
  a: Assignment;
  apartmentId: string;
  canManage: boolean;
  onChanged: () => void;
  showType?: boolean;
}) {
  const [ending, setEnding] = useState(false);
  const [endDate, setEndDate] = useState(a.startDate > today() ? a.startDate : today());
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submitEnd(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    const res = await fetch(`/api/apartments/${apartmentId}/assignments/${a.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endDate }),
    });
    const body = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) {
      setError(body.errors?.endDate ?? body.message ?? "Couldn't end this assignment.");
      return;
    }
    setEnding(false);
    onChanged();
  }

  return (
    <li className="py-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="font-medium text-[#1F3D2E]">
            {a.userName}
            {showType && <span className="ml-2 text-xs font-normal text-[#6B7F73]">({a.type === "OWNER" ? "Owner" : "Tenant"})</span>}
          </p>
          <p className="text-xs text-[#6B7F73]">{period(a)}</p>
        </div>
        {canManage && !a.endDate && !ending && (
          <button
            onClick={() => setEnding(true)}
            className="rounded-md border border-[#E2E8E4] px-3 py-1.5 text-xs font-medium text-[#1F3D2E] hover:bg-[#F5F7F6]"
          >
            End
          </button>
        )}
      </div>

      {ending && (
        <form onSubmit={submitEnd} className="mt-3 flex flex-wrap items-end gap-2">
          <label className="text-xs text-[#1F3D2E]">
            Last day
            <input
              type="date"
              value={endDate}
              min={a.startDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="mt-1 block rounded-md border border-[#E2E8E4] bg-[#F7F9F8] px-3 py-2 text-sm"
            />
          </label>
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-[#1A6B57] px-3 py-2 text-xs font-semibold text-white disabled:opacity-60"
          >
            {saving ? "Saving…" : "Confirm"}
          </button>
          <button type="button" onClick={() => setEnding(false)} className="px-2 py-2 text-xs text-[#6B7F73]">
            Cancel
          </button>
          {error && <p className="w-full text-xs text-red-600">{error}</p>}
        </form>
      )}
    </li>
  );
}

/* ---------- Add owner / tenant ---------- */
function AddAssignmentForm({
  apartmentId,
  members,
  onAdded,
}: {
  apartmentId: string;
  members: Member[];
  onAdded: () => void;
}) {
  const [type, setType] = useState<"OWNER" | "TENANT">("OWNER");
  const [userId, setUserId] = useState("");
  const [startDate, setStartDate] = useState(today());
  const [endDate, setEndDate] = useState("");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [success, setSuccess] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError("");
    setSuccess("");

    const local: Record<string, string> = {};
    if (!userId) local.userId = "Choose a person.";
    if (!startDate) local.startDate = "Start date is required.";
    if (endDate && startDate && endDate < startDate) local.endDate = "End date can't be before the start date.";
    setErrors(local);
    if (Object.keys(local).length > 0) return;

    setSaving(true);
    const res = await fetch(`/api/apartments/${apartmentId}/assignments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, type, startDate, endDate: endDate || null, notes: notes || null }),
    });
    const body = await res.json().catch(() => ({}));
    setSaving(false);

    if (!res.ok) {
      setErrors(body.errors ?? {});
      setFormError(body.message ?? "Couldn't save. Please try again.");
      return;
    }
    setSuccess(`${body.assignment.userName} added as ${type === "OWNER" ? "an owner" : "the tenant"}.`);
    setUserId("");
    setEndDate("");
    setNotes("");
    onAdded();
  }

  const input = (bad?: string) =>
    `mt-1.5 w-full rounded-md border bg-[#F7F9F8] px-3 py-2.5 text-sm text-[#1F3D2E] outline-none focus:bg-white focus:ring-2 ${
      bad ? "border-red-400 focus:ring-red-100" : "border-[#E2E8E4] focus:border-[#1A6B57] focus:ring-[#1A6B57]/15"
    }`;

  return (
    <Card title="Add owner or tenant" className="mt-6">
      <form onSubmit={handleSubmit} noValidate>
        {formError && (
          <div role="alert" className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {formError}
          </div>
        )}
        {success && (
          <div role="status" className="mb-4 rounded-md border border-[#CFE3D7] bg-[#EEF6F1] px-4 py-3 text-sm text-[#1A6B57]">
            {success}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <span className="text-[13px] font-medium text-[#1F3D2E]">Role</span>
            <div className="mt-1.5 flex gap-2">
              {(["OWNER", "TENANT"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setType(t)}
                  className={`flex-1 rounded-md border px-3 py-2.5 text-sm font-medium ${
                    type === t ? "border-[#1A6B57] bg-[#1A6B57] text-white" : "border-[#E2E8E4] bg-white text-[#1F3D2E]"
                  }`}
                >
                  {t === "OWNER" ? "Owner" : "Tenant"}
                </button>
              ))}
            </div>
          </div>

          <label className="text-[13px] font-medium text-[#1F3D2E]">
            Person
            <select value={userId} onChange={(e) => setUserId(e.target.value)} className={input(errors.userId)}>
              <option value="">Choose a building member…</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.email})
                </option>
              ))}
            </select>
            {errors.userId && <span className="mt-1 block text-xs text-red-600">{errors.userId}</span>}
          </label>

          <label className="text-[13px] font-medium text-[#1F3D2E]">
            Start date
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={input(errors.startDate)} />
            {errors.startDate && <span className="mt-1 block text-xs text-red-600">{errors.startDate}</span>}
          </label>

          <label className="text-[13px] font-medium text-[#1F3D2E]">
            End date <span className="font-normal text-[#6B7F73]">(optional)</span>
            <input
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(e) => setEndDate(e.target.value)}
              className={input(errors.endDate)}
            />
            {errors.endDate && <span className="mt-1 block text-xs text-red-600">{errors.endDate}</span>}
          </label>

          <label className="text-[13px] font-medium text-[#1F3D2E] sm:col-span-2">
            Notes <span className="font-normal text-[#6B7F73]">(optional)</span>
            <input
              type="text"
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Lease #12, 1-year contract"
              className={input(errors.notes)}
            />
          </label>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="mt-5 flex items-center gap-2 rounded-md bg-[#1A6B57] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#155947] disabled:opacity-70"
        >
          {saving && <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />}
          {saving ? "Saving…" : `Add ${type === "OWNER" ? "owner" : "tenant"}`}
        </button>
      </form>
    </Card>
  );
}

/* ---------- Layout pieces ---------- */
function Shell({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-[#F5F7F6] px-4 py-10 sm:px-8">
      <div className="mx-auto max-w-5xl">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#5C8A6A]">Owners & tenants</p>
        {title && <h1 className="mt-3 text-3xl font-medium tracking-[-0.02em] text-[#1F3D2E]">{title}</h1>}
        <div className="mt-8">{children}</div>
      </div>
    </main>
  );
}

function Card({
  title,
  subtitle,
  className = "",
  children,
}: {
  title: string;
  subtitle?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`rounded-xl border border-[#E2E8E4] bg-white p-6 ${className}`}>
      <h2 className="text-lg font-semibold text-[#1F3D2E]">{title}</h2>
      {subtitle && <p className="mt-1 text-sm text-[#6B7F73]">{subtitle}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-md bg-[#F7F9F8] px-4 py-3 text-sm text-[#6B7F73]">{children}</p>;
}
