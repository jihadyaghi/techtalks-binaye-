"use client";

import {
  MEMBERSHIP_ROLES,
  type MembershipRole,
} from "@/lib/memberships/types";

import {
  MEMBER_ROLE_LABELS,
} from "./MemberRoleBadge";

const ROLE_DESCRIPTIONS: Record<
  MembershipRole,
  string
> = {
  BUILDING_ADMIN:
    "Manage building members, apartments and administrative approvals.",

  TREASURER:
    "Manage financial operations, record expenses and payments.",

  RESIDENT:
    "Access authorized apartment information and financial statements.",
};

type Props = {
  value: MembershipRole[];
  onChange: (roles: MembershipRole[]) => void;
  disabled?: boolean;
};

export default function MemberRoleSelector({
  value,
  onChange,
  disabled = false,
}: Props) {
  function toggleRole(role: MembershipRole) {
    const next = value.includes(role)
      ? value.filter((item) => item !== role)
      : [...value, role];

    onChange(
      MEMBERSHIP_ROLES.filter((item) =>
        next.includes(item)
      )
    );
  }

  return (
    <fieldset
      disabled={disabled}
      className="space-y-3"
    >
      <legend className="mb-2 text-sm font-semibold text-[#173b34]">
        Building roles
      </legend>

      <p className="text-xs leading-5 text-[#77857d]">
        Select at least one role. Members may hold
        multiple roles within the same building.
      </p>

      {MEMBERSHIP_ROLES.map((role) => {
        const selected = value.includes(role);

        return (
          <label
            key={role}
            className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
              selected
                ? "border-[#9cc9b4] bg-[#f1f8f4]"
                : "border-[#e4e9e6] bg-white hover:bg-[#f8faf9]"
            } ${
              disabled
                ? "cursor-not-allowed opacity-60"
                : ""
            }`}
          >
            <input
              type="checkbox"
              checked={selected}
              onChange={() => toggleRole(role)}
              disabled={disabled}
              className="mt-1 h-4 w-4 shrink-0 accent-[#1c765a]"
            />

            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#173b34]">
                {MEMBER_ROLE_LABELS[role]}
              </p>

              <p className="mt-1 text-xs leading-5 text-[#77857d]">
                {ROLE_DESCRIPTIONS[role]}
              </p>
            </div>
          </label>
        );
      })}
    </fieldset>
  );
}