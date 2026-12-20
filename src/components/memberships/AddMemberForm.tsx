"use client";

import { useState, type FormEvent } from "react";

import {
  ApiRequestError,
  errorMessage,
} from "@/lib/api/frontend-client";

import {
  ErrorState,
  primaryButton,
  secondaryButton,
} from "@/components/ui/states";

import type {
  BuildingMember,
  MembershipRole,
} from "@/lib/memberships/types";

import { addBuildingMember } from "./api";
import MemberRoleSelector from "./MemberRoleSelector";

type Props = {
  buildingId: string;
  onSuccess: (member: BuildingMember) => void;
  onCancel: () => void;
};

export default function AddMemberForm({
  buildingId,
  onSuccess,
  onCancel,
}: Props) {
  const [email, setEmail] = useState("");
  const [roles, setRoles] = useState<MembershipRole[]>([
    "RESIDENT",
  ]);

  const [submitting, setSubmitting] = useState(false);

  const [error, setError] = useState<string | null>(null);

  const [fieldErrors, setFieldErrors] = useState<
    Record<string, string>
  >({});

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (submitting) return;

    setError(null);
    setFieldErrors({});

    const normalizedEmail = email.trim().toLowerCase();

    const errors: Record<string, string> = {};

    if (
      !normalizedEmail ||
      normalizedEmail.length > 255 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
    ) {
      errors.email = "Enter a valid email address.";
    }

    if (roles.length === 0) {
      errors.roles = "Select at least one building role.";
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setSubmitting(true);

    try {
      const result = await addBuildingMember(
        buildingId,
        {
          email: normalizedEmail,
          roles,
        }
      );

      onSuccess(result.member);
    } catch (error) {
      if (error instanceof ApiRequestError) {
        setFieldErrors(error.fieldErrors ?? {});
      }

      setError(
        errorMessage(error, "Unable to add building member.")
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="rounded-2xl border border-[#e4e9e6] bg-white p-5 sm:p-6">
      <div className="mb-6">
        <h2 className="text-lg font-semibold text-[#173b34]">
          Add Building Member
        </h2>

        <p className="mt-1 text-sm leading-6 text-[#77857d]">
          Add an existing Binaye user to this building
          and assign their roles.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="space-y-6"
      >
        {error && (
          <ErrorState
            title="Unable to add member"
            message={error}
          />
        )}

        <div>
          <label
            htmlFor="member-email"
            className="mb-2 block text-sm font-semibold text-[#173b34]"
          >
            Email address
          </label>

          <input
            id="member-email"
            type="email"
            autoComplete="email"
            maxLength={255}
            value={email}
            disabled={submitting}
            required
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby="member-email-help"
            placeholder="member@example.com"
            onChange={(event) => {
              setEmail(event.target.value);
              setFieldErrors((previous) => ({
                ...previous,
                email: "",
              }));
            }}
            className={`w-full rounded-xl border bg-white px-4 py-3 text-sm text-[#173b34] outline-none focus:ring-2 focus:ring-[#1c765a]/20 disabled:opacity-60 ${
              fieldErrors.email
                ? "border-[#dca29c]"
                : "border-[#dce6df]"
            }`}
          />

          <p
            id="member-email-help"
            className="mt-2 text-xs leading-5 text-[#77857d]"
          >
            The user must already have an active Binaye
            account.
          </p>

          {fieldErrors.email && (
            <p role="alert" className="mt-2 text-xs text-[#a2463c]">
              {fieldErrors.email}
            </p>
          )}
        </div>

        <div>
          <MemberRoleSelector
            value={roles}
            disabled={submitting}
            onChange={(nextRoles) => {
              setRoles(nextRoles);
              setFieldErrors((previous) => ({
                ...previous,
                roles: "",
              }));
            }}
          />

          {fieldErrors.roles && (
            <p role="alert" className="mt-2 text-xs text-[#a2463c]">
              {fieldErrors.roles}
            </p>
          )}
        </div>

        <div className="rounded-xl border border-[#d5e8dc] bg-[#f3faf5] p-4">
          <p className="text-sm font-semibold text-[#2f6b47]">
            Important
          </p>

          <p className="mt-1 text-xs leading-5 text-[#456952]">
            Adding a resident does not automatically
            assign them to an apartment. Apartment
            assignments are managed separately.
          </p>
        </div>

        <div className="flex flex-wrap justify-end gap-3 border-t border-[#e4e9e6] pt-5">
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className={secondaryButton}
          >
            Cancel
          </button>

          <button
            type="submit"
            disabled={submitting || roles.length === 0}
            className={primaryButton}
          >
            {submitting ? "Adding member..." : "Add member"}
          </button>
        </div>
      </form>
    </section>
  );
}