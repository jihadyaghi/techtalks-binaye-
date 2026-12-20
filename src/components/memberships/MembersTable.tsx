"use client";

import { useState } from "react";

import type {
  BuildingMember,
  MembershipPermissions,
  MembershipRole,
  MembershipStatus,
} from "@/lib/memberships/types";

import MemberRoleBadge from "./MemberRoleBadge";
import MembershipStatusBadge from "./MembershipStatusBadge";

type Props = {
  members: BuildingMember[];
  permissions: MembershipPermissions;
  busyMembershipId?: string | null;
  disabled?: boolean;
  onEditRoles: (member: BuildingMember) => void;
  onChangeStatus: (member: BuildingMember) => void;
};

type StatusFilter = "ALL" | MembershipStatus;
type RoleFilter = "ALL" | MembershipRole;

const inputClass =
  "w-full rounded-xl border border-[#dce6df] bg-white px-4 py-2.5 text-sm text-[#173b34] outline-none focus:ring-2 focus:ring-[#1c765a]/20";

const actionClass =
  "rounded-lg border px-3 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50";

function formatDate(value: string | null): string {
  if (!value) return "—";

  const date = new Date(value.replace(" ", "T") + "Z");

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function MemberAvatar({ name }: { name: string }) {
  const initials = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");

  return (
    <div
      aria-hidden="true"
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#eaf5ef] text-xs font-semibold text-[#236348]"
    >
      {initials || "?"}
    </div>
  );
}

export default function MembersTable({
  members,
  permissions,
  busyMembershipId = null,
  disabled = false,
  onEditRoles,
  onChangeStatus,
}: Props) {
  const [search, setSearch] = useState("");

  const [statusFilter, setStatusFilter] =
    useState<StatusFilter>("ALL");

  const [roleFilter, setRoleFilter] =
    useState<RoleFilter>("ALL");

  const query = search.trim().toLowerCase();

  const filteredMembers = members.filter((member) => {
    const matchesSearch =
      !query ||
      member.name.toLowerCase().includes(query) ||
      member.email.toLowerCase().includes(query);

    const matchesStatus =
      statusFilter === "ALL" ||
      member.status === statusFilter;

    const matchesRole =
      roleFilter === "ALL" ||
      member.roles.includes(roleFilter);

    return matchesSearch && matchesStatus && matchesRole;
  });

  const hasFilters =
    query !== "" ||
    statusFilter !== "ALL" ||
    roleFilter !== "ALL";

  const showActions =
    permissions.canUpdateRoles ||
    permissions.canUpdateStatus;

  function clearFilters() {
    setSearch("");
    setStatusFilter("ALL");
    setRoleFilter("ALL");
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-[#e4e9e6] bg-white">
      <div className="space-y-5 border-b border-[#e4e9e6] p-5 sm:p-6">
        <div>
          <h2 className="text-lg font-semibold text-[#173b34]">
            Building Members
          </h2>

          <p className="mt-1 text-sm text-[#77857d]">
            View and manage members and their building roles.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div>
            <label
              htmlFor="members-search"
              className="mb-2 block text-xs font-semibold text-[#456952]"
            >
              Search members
            </label>

            <input
              id="members-search"
              type="search"
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
              placeholder="Search by name or email..."
              className={inputClass}
            />
          </div>

          <div>
            <label
              htmlFor="members-status-filter"
              className="mb-2 block text-xs font-semibold text-[#456952]"
            >
              Membership status
            </label>

            <select
              id="members-status-filter"
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(
                  event.target.value as StatusFilter
                )
              }
              className={inputClass}
            >
              <option value="ALL">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="members-role-filter"
              className="mb-2 block text-xs font-semibold text-[#456952]"
            >
              Building role
            </label>

            <select
              id="members-role-filter"
              value={roleFilter}
              onChange={(event) =>
                setRoleFilter(
                  event.target.value as RoleFilter
                )
              }
              className={inputClass}
            >
              <option value="ALL">All roles</option>
              <option value="BUILDING_ADMIN">
                Building Admin
              </option>
              <option value="TREASURER">
                Treasurer
              </option>
              <option value="RESIDENT">
                Resident
              </option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p
            aria-live="polite"
            className="text-xs text-[#77857d]"
          >
            Showing {filteredMembers.length} of{" "}
            {members.length} members
          </p>

          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-semibold text-[#1c765a] hover:underline"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {filteredMembers.length === 0 ? (
        <div className="px-6 py-14 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#edf5f0] text-[#456952]">
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="10" cy="8" r="3" />
              <path d="M4 20v-2a6 6 0 0 1 12 0v2" />
              <path d="M19 8v6M16 11h6" />
            </svg>
          </div>

          <p className="text-sm font-semibold text-[#173b34]">
            {hasFilters
              ? "No matching members"
              : "No building members"}
          </p>

          <p className="mx-auto mt-2 max-w-sm text-xs leading-5 text-[#77857d]">
            {hasFilters
              ? "Try changing your search or filters."
              : "Building members will appear here once they are added."}
          </p>

          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="mt-4 text-xs font-semibold text-[#1c765a] hover:underline"
            >
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[850px] text-left">
            <caption className="sr-only">
              Building members and their assigned roles
            </caption>

            <thead className="border-b border-[#e4e9e6] bg-[#f8faf9]">
              <tr className="text-xs font-semibold text-[#77857d]">
                <th scope="col" className="px-5 py-4">
                  Member
                </th>

                <th scope="col" className="px-5 py-4">
                  Roles
                </th>

                <th scope="col" className="px-5 py-4">
                  Status
                </th>

                <th scope="col" className="px-5 py-4">
                  Joined
                </th>

                {showActions && (
                  <th
                    scope="col"
                    className="px-5 py-4 text-right"
                  >
                    Actions
                  </th>
                )}
              </tr>
            </thead>

            <tbody className="divide-y divide-[#edf0ee]">
              {filteredMembers.map((member) => {
                const busy =
                  busyMembershipId === member.membershipId;

                const actionsDisabled =
                  disabled || busyMembershipId !== null;

                const isActive =
                  member.status === "ACTIVE";

                return (
                  <tr
                    key={member.membershipId}
                    className="transition-colors hover:bg-[#fbfcfb]"
                  >
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <MemberAvatar name={member.name} />

                        <div className="min-w-0">
                          <p className="break-words text-sm font-semibold text-[#173b34]">
                            {member.name}
                          </p>

                          <p className="mt-1 break-all text-xs text-[#77857d]">
                            {member.email}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="px-5 py-4">
                      <div className="flex max-w-[260px] flex-wrap gap-1.5">
                        {member.roles.map((role) => (
                          <MemberRoleBadge
                            key={role}
                            role={role}
                          />
                        ))}

                        {member.roles.length === 0 && (
                          <span className="text-xs text-[#77857d]">
                            No roles assigned
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-5 py-4">
                      <MembershipStatusBadge
                        status={member.status}
                        isUserActive={member.isUserActive}
                      />

                      {!isActive && member.deactivatedAt && (
                        <p className="mt-2 text-xs text-[#77857d]">
                          Since {formatDate(member.deactivatedAt)}
                        </p>
                      )}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-xs text-[#77857d]">
                      {formatDate(member.joinedAt)}
                    </td>

                    {showActions && (
                      <td className="px-5 py-4">
                        <div className="flex flex-wrap justify-end gap-2">
                          {permissions.canUpdateRoles && (
                            <button
                              type="button"
                              disabled={actionsDisabled}
                              onClick={() => onEditRoles(member)}
                              aria-label={`Edit roles for ${member.name}`}
                              className={`${actionClass} border-[#dce6df] bg-white text-[#456952] hover:bg-[#f3faf5]`}
                            >
                              Edit roles
                            </button>
                          )}

                          {permissions.canUpdateStatus && (
                            <button
                              type="button"
                              disabled={
                                actionsDisabled ||
                                (!isActive && !member.isUserActive)
                              }
                              onClick={() =>
                                onChangeStatus(member)
                              }
                              aria-label={`${
                                isActive
                                  ? "Deactivate"
                                  : "Activate"
                              } membership for ${member.name}`}
                              className={`${actionClass} ${
                                isActive
                                  ? "border-[#edd7d5] bg-[#fff8f7] text-[#a2463c] hover:bg-[#fdf1ef]"
                                  : "border-[#d5e8dc] bg-[#f3faf5] text-[#2f6b47] hover:bg-[#eaf5ef]"
                              }`}
                            >
                              {busy
                                ? "Updating..."
                                : isActive
                                  ? "Deactivate"
                                  : "Activate"}
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}