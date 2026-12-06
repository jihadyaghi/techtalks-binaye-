
"use client";
import { useRef, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import BuildingFormField from "./BuildingFormField";
import BuildingIcon from "./BuildingIcon";
import { ApiClientError } from "@/lib/api/client";
import type {BuildingRequestInput,BuildingRequest} from "@/types/buildings";

interface FormValues {
  name: string;
  city: string;
  area: string;
  street: string;
  building_number: string;
  number_of_floors: string;
  description: string;
}
type FormErrors = Partial<Record<keyof FormValues, string>>;
interface BuildingRequestFormProps {
  initialValues?: BuildingRequestInput;
  submitLabel?: string;
  cancelHref?: string;
  onSubmit: (
    input: BuildingRequestInput
  ) => Promise<BuildingRequest>;
  onSuccess: (
    request: BuildingRequest
  ) => void;
}
function validateForm(values: FormValues): FormErrors {
  const errors: FormErrors = {};
  const requiredFields = [
    ["name", "Building name", 200],
    ["city", "City", 100],
    ["area", "Area", 150],
    ["street", "Street", 200],
  ] as const;
  for (const [field, label, max] of requiredFields) {
    if (!values[field].trim()) {
      errors[field] = `${label} is required.`;
    } 
    else if (values[field].trim().length > max) {
      errors[field] = `${label} must not exceed ${max} characters.`;
    }
  }
  if (values.building_number.trim().length > 50) {
    errors.building_number = "Building number must not exceed 50 characters.";
  }
  if (values.description.trim().length > 2000) {
    errors.description = "Description must not exceed 2000 characters.";
  }
  if (values.number_of_floors.trim()) {
    const floors = Number(values.number_of_floors);
    if (!Number.isInteger(floors) || floors < 1 || floors > 65535) {
      errors.number_of_floors = "Number of floors must be a whole number between 1 and 65535.";
    }
  }
  return errors;
}
export default function BuildingRequestForm({
  initialValues,
  submitLabel = "Submit Request",
  cancelHref = "/dashboard/buildings",
  onSubmit,
  onSuccess,
}: BuildingRequestFormProps) {
  const [values, setValues] = useState<FormValues>({
    name: initialValues?.name ?? "",
    city: initialValues?.city ?? "",
    area: initialValues?.area ?? "",
    street: initialValues?.street ?? "",
    building_number: initialValues?.building_number ?? "",
    number_of_floors: initialValues?.number_of_floors?.toString() ?? "",
    description: initialValues?.description ?? "",
  });
  const [errors, setErrors] = useState<FormErrors>({});
  const [generalError, setGeneralError] = useState("");
  const [loading, setLoading] = useState(false);
  const submitting = useRef(false);
  function updateField(field: keyof FormValues, value: string) {
    setValues((previous) => ({
      ...previous,
      [field]: value,
    }));
    setErrors((previous) => ({
      ...previous,
      [field]: undefined,
    }));
    setGeneralError("");
  }
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    setGeneralError("");
    const validationErrors = validateForm(values);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      return;
    }
    const input: BuildingRequestInput = {
      name: values.name.trim(),
      city: values.city.trim(),
      area: values.area.trim(),
      street: values.street.trim(),
      building_number: values.building_number.trim() || null,
      number_of_floors: values.number_of_floors.trim() ? Number(values.number_of_floors) : null,
      description: values.description.trim() || null,
    };
    submitting.current = true;
    setLoading(true);
    try {
      const request = await onSubmit(input);
      onSuccess(request);
    } 
    catch (error) {
      if (error instanceof ApiClientError) {
        setGeneralError(error.message);
        const fieldErrors: FormErrors = {};
        for (const detail of error.details ?? []) {
          if (Object.prototype.hasOwnProperty.call(values, detail.field)) {
            fieldErrors[detail.field as keyof FormValues] = detail.message;
          }
        }
        setErrors(fieldErrors);
      } 
      else {
        setGeneralError("Unable to submit your request. Please try again.");
      }
    } 
    finally {
      submitting.current = false;
      setLoading(false);
    }
  }
  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      aria-busy={loading}
      className="rounded-2xl border border-[#e8ece9] bg-white p-6 shadow-sm sm:p-8">
      <div className="border-b border-[#e8ece9] pb-6">
        <div className="flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-xl bg-[#e9f3ee] text-[#196e58]">
            <BuildingIcon name="building" size={23} />
          </div>
          <h2 className="text-xl font-semibold text-[#173b34]">
            Building Information
          </h2>
        </div>
        <p className="mt-3 text-sm text-[#68766e]">
          Provide accurate information about your building.
          Fields marked with * are required.
        </p>
      </div>
      {generalError && (
        <div
          role="alert"
          className="mt-6 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <BuildingIcon
            name="alert"
            size={19}
            className="shrink-0"/>
          <p>{generalError}</p>
        </div>
      )}
      {!generalError &&
        Object.values(errors).some(Boolean) && (
          <p role="alert" className="mt-6 text-sm text-red-600">
            Please correct the highlighted fields.
          </p>
        )}
      <fieldset disabled={loading} className="mt-7 space-y-6">
        <BuildingFormField
          id="name"
          name="name"
          label="Building Name"
          placeholder="e.g. Al Noor Building"
          value={values.name}
          onChange={(event) => updateField("name", event.target.value)}
          error={errors.name}
          maxLength={200}
          required/>
        <div className="grid gap-6 sm:grid-cols-2">
          <BuildingFormField
            id="city"
            name="city"
            label="City"
            placeholder="e.g. Tripoli"
            value={values.city}
            onChange={(event) => updateField("city", event.target.value)}
            error={errors.city}
            maxLength={100}
            required/>
          <BuildingFormField
            id="area"
            name="area"
            label="Area"
            placeholder="e.g. Al Mina"
            value={values.area}
            onChange={(event) => updateField("area", event.target.value)}
            error={errors.area}
            maxLength={150}
            required/>
        </div>
        <BuildingFormField
          id="street"
          name="street"
          label="Street"
          placeholder="Enter the street name"
          value={values.street}
          onChange={(event) => updateField("street", event.target.value)}
          error={errors.street}
          maxLength={200}
          required/>
        <div className="grid gap-6 sm:grid-cols-2">
          <BuildingFormField
            id="building_number"
            name="building_number"
            label="Building Number"
            placeholder="e.g. 15"
            value={values.building_number}
            onChange={(event) => updateField("building_number", event.target.value)}
            error={errors.building_number}
            maxLength={50}
            hint="Optional"/>
          <BuildingFormField
            id="number_of_floors"
            name="number_of_floors"
            label="Number of Floors"
            type="number"
            min={1}
            max={65535}
            step={1}
            placeholder="e.g. 5"
            value={values.number_of_floors}
            onChange={(event) => updateField("number_of_floors", event.target.value)}
            error={errors.number_of_floors}
            hint="Optional"/>
        </div>
        <div>
          <label
            htmlFor="description"
            className="mb-2 block text-sm font-medium text-[#173b34]">
            Description
          </label>
          <textarea
            id="description"
            name="description"
            rows={5}
            maxLength={2000}
            value={values.description}
            aria-invalid={Boolean(errors.description)}
            aria-describedby={errors.description ? "description-count description-error" : "description-count"}
            onChange={(event) => updateField("description", event.target.value)}
            placeholder="Additional information about your building..."
            className={`w-full resize-y rounded-lg border bg-[#f8faf8] px-4 py-3 text-sm text-[#173b34] outline-none transition placeholder:text-[#89968e] focus:bg-white focus:ring-2 disabled:opacity-60 ${
              errors.description
                ? "border-red-400 focus:ring-red-100"
                : "border-[#dce5df] focus:border-[#1a6b57] focus:ring-[#1a6b57]/15"
            }`}/>
          <div id="description-count" className="mt-2 flex justify-between text-xs text-[#68766e]">
            <span>Optional</span>
            <span>
              {values.description.length}/2000
            </span>
          </div>
          {errors.description && (
            <p
              id="description-error"
              className="mt-2 text-xs text-red-600">
              {errors.description}
            </p>
          )}
        </div>
      </fieldset>
      <div className="mt-8 flex items-start gap-3 rounded-xl border border-[#dce9e1] bg-[#e9f3ee] p-5">
        <BuildingIcon
          name="shield"
          size={22}
          className="shrink-0 text-[#196e58]"/>
        <div>
          <h3 className="text-sm font-semibold text-[#196e58]">
            What happens next?
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-[#426c57]">
            Your request will be reviewed by a platform
            administrator. Once approved, your building
            will be created and you will receive the
            Building Admin role.
          </p>
        </div>
      </div>
      <div className="mt-8 flex flex-col-reverse gap-3 border-t border-[#e8ece9] pt-6 sm:flex-row sm:justify-end">
        {loading ? (
          <span className="inline-flex cursor-not-allowed items-center justify-center rounded-lg border border-[#dce5df] px-6 py-3 text-sm text-[#68766e] opacity-50">
            Cancel
          </span>
        ) : (
          <Link
            href={cancelHref}
            className="inline-flex items-center justify-center rounded-lg border border-[#dce5df] px-6 py-3 text-sm font-medium text-[#68766e] transition hover:bg-[#f8faf8]">
            Cancel
          </Link>
        )}
        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1a6b57] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#155947] disabled:cursor-not-allowed disabled:opacity-60">
          {loading ? (
            <>
              <span
                aria-hidden="true"
                className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent"/>
              Submitting...
            </>
          ) : (
            <>
              {submitLabel}
              
              <BuildingIcon name="chevron" size={16} />
            </>
          )}
        </button>
      </div>
    </form>
  );
}
