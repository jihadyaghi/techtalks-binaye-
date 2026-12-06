
import type { InputHTMLAttributes } from "react";

interface BuildingFormFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  id: string;
  error?: string;
  hint?: string;
}
export default function BuildingFormField({
  label,
  id,
  error,
  hint,
  required,
  className,
  ...props
}: BuildingFormFieldProps) {
  const describedBy =
    [
      hint ? `${id}-hint` : null,
      error ? `${id}-error` : null,
    ]
      .filter(Boolean)
      .join(" ") || undefined;
  return (
    <div>
      <label
        htmlFor={id}
        className="mb-2 block text-sm font-medium text-[#173b34]">
        {label}
        {required && (
          <span className="ml-1 text-red-600">
            *
          </span>
        )}
      </label>
      <input
        {...props}
        id={id}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        className={`w-full rounded-lg border bg-[#f8faf8] px-4 py-3 text-sm text-[#173b34] outline-none transition placeholder:text-[#89968e] focus:bg-white focus:ring-2 disabled:cursor-not-allowed disabled:opacity-60 ${
          error
            ? "border-red-400 focus:border-red-400 focus:ring-red-100"
            : "border-[#dce5df] focus:border-[#1a6b57] focus:ring-[#1a6b57]/15"
        } ${className ?? ""}`}/>
      {hint && (
        <p
          id={`${id}-hint`}
          className="mt-2 text-xs text-[#68766e]">
          {hint}
        </p>
      )}
      {error && (
        <p
          id={`${id}-error`}
          className="mt-2 text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
