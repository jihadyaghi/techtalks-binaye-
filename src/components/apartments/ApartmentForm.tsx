"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  APARTMENT_NUMBER_MAX_LENGTH,
  FINANCIAL_DESCRIPTIONS,
  FINANCIAL_LABELS,
  FINANCIAL_STATUSES,
  FLOOR_MAX,
  FLOOR_MIN,
  OCCUPANCY_LABELS,
  OCCUPANCY_STATUSES,
  type FinancialStatus,
  type OccupancyStatus,
} from "@/lib/apartments/constants";
import { validateApartment, type FieldErrors } from "@/lib/apartments/validation";
import { createApartment, updateApartment } from "@/lib/api/apartments";
import { ApiRequestError, errorMessage } from "@/lib/api/client";
import type { Apartment } from "@/types/apartment";
import { primaryButton, secondaryButton } from "@/components/ui/states";

type Values = { apartmentNumber: string; floorNumber: string; occupancyStatus: OccupancyStatus; status: FinancialStatus };

const inputClass =
  "mt-1.5 block h-11 w-full rounded-lg border bg-white px-3 text-sm text-[#253c33] outline-none focus:border-[#60a07b] focus:ring-2 focus:ring-[#60a07b]/20 disabled:bg-[#f7f8f7]";

function fieldClass(error?: string) {
  return `${inputClass} ${error ? "border-[#d9a19a]" : "border-[#dfe6e1]"}`;
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return <p id={id} className="mt-1.5 text-xs text-[#a2463c]">{message}</p>;
}

/**
 * Add/Edit apartment form. The building comes from the URL (buildingId prop), never from a form field.
 * Input is kept when the server rejects it (validation errors, duplicate number, network failure).
 */
export default function ApartmentForm({
  buildingId,
  apartment,
  cancelHref,
}: {
  buildingId: string;
  /** Present when editing. */
  apartment?: Apartment;
  cancelHref: string;
}) {
  const router = useRouter();
  const editing = Boolean(apartment);
  const [values, setValues] = useState<Values>({
    apartmentNumber: apartment?.apartmentNumber ?? "",
    floorNumber: apartment?.floorNumber === null || apartment?.floorNumber === undefined ? "" : String(apartment.floorNumber),
    occupancyStatus: apartment?.occupancyStatus ?? "VACANT",
    status: apartment?.status ?? "ACTIVE",
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function set<K extends keyof Values>(key: K, value: Values[K]) {
    setValues((previous) => ({ ...previous, [key]: value }));
    if (errors[key]) setErrors((previous) => ({ ...previous, [key]: undefined }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (submitting) return;
    setFormError("");

    const parsed = validateApartment({ ...values, floorNumber: values.floorNumber.trim() });
    if (!parsed.ok) {
      setErrors(parsed.errors);
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      if (apartment) {
        const saved = await updateApartment(buildingId, apartment.id, parsed.value);
        router.push(`/buildings/${buildingId}/apartments/${saved.id}?updated=1`);
      } else {
        const saved = await createApartment(buildingId, parsed.value);
        router.push(`/buildings/${buildingId}/apartments?created=${encodeURIComponent(saved.apartmentNumber)}`);
      }
      router.refresh();
    } catch (error) {
      if (error instanceof ApiRequestError && error.fieldErrors) setErrors(error.fieldErrors as FieldErrors);
      setFormError(
        error instanceof ApiRequestError && error.status === 409
          ? "An apartment with this number already exists in this building."
          : errorMessage(error),
      );
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="rounded-xl border border-[#e2e8e4] bg-white p-5 sm:p-7" aria-describedby={formError ? "form-error" : undefined}>
      {formError && (
        <div id="form-error" role="alert" className="mb-6 rounded-lg border border-[#edd7d5] bg-[#fff8f7] px-4 py-3 text-sm text-[#a2463c]">
          {formError}
        </div>
      )}

      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <label htmlFor="apartmentNumber" className="block text-xs font-medium text-[#536259]">
            Apartment number <span aria-hidden="true" className="text-[#a2463c]">*</span>
          </label>
          <input
            id="apartmentNumber"
            name="apartmentNumber"
            value={values.apartmentNumber}
            onChange={(event) => set("apartmentNumber", event.target.value)}
            maxLength={APARTMENT_NUMBER_MAX_LENGTH + 10}
            required
            autoComplete="off"
            placeholder="e.g. A101"
            disabled={submitting}
            aria-invalid={Boolean(errors.apartmentNumber)}
            aria-describedby={`apartmentNumber-hint${errors.apartmentNumber ? " apartmentNumber-error" : ""}`}
            className={fieldClass(errors.apartmentNumber)}
          />
          <p id="apartmentNumber-hint" className="mt-1.5 text-[11px] text-[#89958e]">Unique in this building, up to {APARTMENT_NUMBER_MAX_LENGTH} characters.</p>
          <FieldError id="apartmentNumber-error" message={errors.apartmentNumber} />
        </div>

        <div>
          <label htmlFor="floorNumber" className="block text-xs font-medium text-[#536259]">Floor number</label>
          <input
            id="floorNumber"
            name="floorNumber"
            type="number"
            inputMode="numeric"
            step={1}
            min={FLOOR_MIN}
            max={FLOOR_MAX}
            value={values.floorNumber}
            onChange={(event) => set("floorNumber", event.target.value)}
            placeholder="e.g. 1"
            disabled={submitting}
            aria-invalid={Boolean(errors.floorNumber)}
            aria-describedby={`floorNumber-hint${errors.floorNumber ? " floorNumber-error" : ""}`}
            className={fieldClass(errors.floorNumber)}
          />
          <p id="floorNumber-hint" className="mt-1.5 text-[11px] text-[#89958e]">Optional. 0 = ground floor, negative = basement.</p>
          <FieldError id="floorNumber-error" message={errors.floorNumber} />
        </div>

        <div>
          <label htmlFor="occupancyStatus" className="block text-xs font-medium text-[#536259]">Occupancy status</label>
          <select
            id="occupancyStatus"
            name="occupancyStatus"
            value={values.occupancyStatus}
            onChange={(event) => set("occupancyStatus", event.target.value as OccupancyStatus)}
            disabled={submitting}
            aria-invalid={Boolean(errors.occupancyStatus)}
            aria-describedby={errors.occupancyStatus ? "occupancyStatus-error" : undefined}
            className={fieldClass(errors.occupancyStatus)}
          >
            {OCCUPANCY_STATUSES.map((status) => (
              <option key={status} value={status}>{OCCUPANCY_LABELS[status]}</option>
            ))}
          </select>
          <FieldError id="occupancyStatus-error" message={errors.occupancyStatus} />
        </div>

        <div>
          <label htmlFor="status" className="block text-xs font-medium text-[#536259]">Financial status</label>
          <select
            id="status"
            name="status"
            value={values.status}
            onChange={(event) => set("status", event.target.value as FinancialStatus)}
            disabled={submitting}
            aria-invalid={Boolean(errors.status)}
            aria-describedby={`status-hint${errors.status ? " status-error" : ""}`}
            className={fieldClass(errors.status)}
          >
            {FINANCIAL_STATUSES.map((status) => (
              <option key={status} value={status}>{FINANCIAL_LABELS[status]}</option>
            ))}
          </select>
          <p id="status-hint" className="mt-1.5 text-[11px] text-[#89958e]">{FINANCIAL_DESCRIPTIONS[values.status]}.</p>
          <FieldError id="status-error" message={errors.status} />
        </div>
      </div>

      {editing && (
        <p className="mt-6 rounded-lg bg-[#f6faf7] px-4 py-3 text-xs leading-5 text-[#5e7669]">
          Contribution percentages are managed in Apartment shares, and owners and tenants in Owners &amp; tenants. They can&apos;t be changed here.
        </p>
      )}

      <div className="mt-7 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" onClick={() => router.push(cancelHref)} disabled={submitting} className={secondaryButton}>
          Cancel
        </button>
        <button type="submit" disabled={submitting} className={primaryButton}>
          {submitting && <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
          {submitting ? (editing ? "Saving…" : "Adding…") : editing ? "Save changes" : "Add apartment"}
        </button>
      </div>
    </form>
  );
}
