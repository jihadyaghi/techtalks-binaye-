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

import { updateBuildingMemberRoles } from "./api";
import MemberRoleSelector from "./MemberRoleSelector";
import MemberRoleBadge from "./MemberRoleBadge";
import MembershipStatusBadge from "./MembershipStatusBadge";

type Props = {
  buildingId: string;
  member: BuildingMember;
  onSuccess: (member: BuildingMember) => void;
  onCancel: () => void;
};

export default function EditMemberRoles({
  buildingId,
  member,
  onSuccess,
  onCancel,
}: Props) {
  const [roles, setRoles] = useState<MembershipRole[]>(
    [...member.roles]
  );

  const [submitting, setSubmitting] = useState(false);

  const [error, setError] = useState<string | null>(null);

  const [fieldErrors, setFieldErrors] = useState<
    Record<string, string>
  >({});

  const hasChanges =
    roles.length !== member.roles.length ||
    roles.some((role) => !member.roles.includes(role));

  const removingAdminRole =
    member.roles.includes("BUILDING_ADMIN") &&
    !roles.includes("BUILDING_ADMIN");

  const removingResidentRole =
    member.roles.includes("RESIDENT") &&
    !roles.includes("RESIDENT");

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (submitting || !hasChanges) return;

    setError(null);
    setFieldErrors({});

    if (roles.length === 0) {
      setFieldErrors({
        roles: "Select at least one building role.",
      });

      return;
    }

    setSubmitting(true);

    try {
      const result = await updateBuildingMemberRoles(
        buildingId,
        member.membershipId,
        { roles }
      );

      onSuccess(result.member);
    } catch (error) {
      if (error instanceof ApiRequestError) {
        setFieldErrors(error.fieldErrors ?? {});
      }

      setError(
        errorMessage(error, "Unable to update member roles.")
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="rounded-2xl border border-[#e4e9e6] bg-white p-5 sm:p-6">
      <div className="mb-6">
        <h2 className="text-lg font-semibold text-[#173b34]">
          Edit Member Roles
        </h2>

        <p className="mt-1 text-sm leading-6 text-[#77857d]">
          Update the permissions assigned to this
          building member.
        </p>
      </div>

      <div className="mb-6 rounded-xl border border-[#e4e9e6] bg-[#f8faf9] p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="break-words text-sm font-semibold text-[#173b34]">
              {member.name}
            </p>

            <p className="mt-1 break-all text-xs text-[#77857d]">
              {member.email}
            </p>
          </div>

          <MembershipStatusBadge
            status={member.status}
            isUserActive={member.isUserActive}
          />
        </div>

        <div className="mt-4">
          <p className="mb-2 text-xs font-medium text-[#77857d]">
            Current roles
          </p>

          <div className="flex flex-wrap gap-2">
            {member.roles.map((role) => (
              <MemberRoleBadge key={role} role={role} />
            ))}
          </div>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-6"
      >
        {error && (
          <ErrorState
            title="Unable to update roles"
            message={error}
          />
        )}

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

        {removingAdminRole && (
          <div
            role="status"
            className="rounded-xl border border-[#eadbbd] bg-[#fffaf0] p-4"
          >
            <p className="text-sm font-semibold text-[#8b6528]">
              Administrator role removal
            </p>

            <p className="mt-1 text-xs leading-5 text-[#8b6528]">
              Removing this role will revoke administrative
              permissions. The last active building
              administrator cannot be removed.
            </p>
          </div>
        )}

        {removingResidentRole && (
          <div
            role="status"
            className="rounded-xl border border-[#eadbbd] bg-[#fffaf0] p-4"
          >
            <p className="text-sm font-semibold text-[#8b6528]">
              Resident role removal
            </p>

            <p className="mt-1 text-xs leading-5 text-[#8b6528]">
              Current or upcoming apartment assignments
              must be resolved before removing the
              resident role.
            </p>
          </div>
        )}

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
            disabled={
              submitting ||
              !hasChanges ||
              roles.length === 0
            }
            className={primaryButton}
          >
            {submitting ? "Saving changes..." : "Save changes"}
          </button>
        </div>
      </form>
    </section>
  );
}