"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import {
  PageHeader,
  LoadingState,
  ErrorState,
  Notice,
  primaryButton,
  secondaryButton,
} from "@/components/ui/states";

import {
  ApiRequestError,
  errorMessage,
} from "@/lib/api/frontend-client";

import type {
  BuildingMember,
  MembersResult,
  MembershipStatus,
} from "@/lib/memberships/types";

import {
  fetchBuildingMembers,
  updateBuildingMemberStatus,
} from "./api";

import AddMemberForm from "./AddMemberForm";
import EditMemberRoles from "./EditMemberRoles";
import MembersTable from "./MembersTable";

type Props = {
  buildingId: string;
  buildingName: string;
  currentUserId: string;
};

type WorkspaceMode =
  | { type: "LIST" }
  | { type: "ADD" }
  | { type: "EDIT"; member: BuildingMember }
  | { type: "STATUS"; member: BuildingMember };

type MetricProps = {
  label: string;
  value: number;
  description: string;
};

function MemberMetric({
  label,
  value,
  description,
}: MetricProps) {
  return (
    <div className="rounded-2xl border border-[#e4e9e6] bg-white p-5">
      <p className="text-sm font-medium text-[#77857d]">
        {label}
      </p>

      <p className="mt-3 text-3xl font-semibold tracking-tight text-[#173b34]">
        {value}
      </p>

      <p className="mt-2 text-xs leading-5 text-[#77857d]">
        {description}
      </p>
    </div>
  );
}

export default function MembersWorkspace({
  buildingId,
  buildingName,
  currentUserId,
}: Props) {
  const router = useRouter();

  const [data, setData] = useState<MembersResult | null>(
    null
  );

  const [loading, setLoading] = useState(true);

  const [loadError, setLoadError] = useState<
    string | null
  >(null);

  const [mutationError, setMutationError] = useState<
    string | null
  >(null);

  const [successMessage, setSuccessMessage] = useState<
    string | null
  >(null);

  const [refreshKey, setRefreshKey] = useState(0);

  const [mode, setMode] = useState<WorkspaceMode>({
    type: "LIST",
  });

  const [busyMembershipId, setBusyMembershipId] =
    useState<string | null>(null);

  const [accessRevoked, setAccessRevoked] =
    useState(false);

  useEffect(() => {
    const controller = new AbortController();

    async function loadMembers() {
      setLoading(true);
      setLoadError(null);
      setData(null);

      try {
        const result = await fetchBuildingMembers(
          buildingId,
          controller.signal
        );

        if (!controller.signal.aborted) {
          setData(result);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setLoadError(
            errorMessage(
              error,
              "Unable to load building members."
            )
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadMembers();

    return () => controller.abort();
  }, [buildingId, refreshKey]);

  function refresh() {
    setRefreshKey((previous) => previous + 1);
  }

  function clearMessages() {
    setSuccessMessage(null);
    setMutationError(null);
  }

  function closeForm() {
    setMode({ type: "LIST" });
    setMutationError(null);
  }

  function openAddForm() {
    clearMessages();
    setMode({ type: "ADD" });
  }

  function openEditForm(member: BuildingMember) {
    clearMessages();
    setMode({ type: "EDIT", member });
  }

  function openStatusConfirmation(
    member: BuildingMember
  ) {
    clearMessages();
    setMode({ type: "STATUS", member });
  }

  function handleMutationSuccess(
    member: BuildingMember,
    message: string
  ) {
    setMutationError(null);
    setMode({ type: "LIST" });

    const isCurrentUser =
      member.userId === currentUserId;

    const stillHasAdminAccess =
      member.status === "ACTIVE" &&
      member.isUserActive &&
      member.roles.includes("BUILDING_ADMIN");

    if (isCurrentUser && !stillHasAdminAccess) {
      setAccessRevoked(true);
      setData(null);

      router.replace("/dashboard/buildings");
      router.refresh();

      return;
    }

    setSuccessMessage(message);
    setLoading(true);
    refresh();

    if (isCurrentUser) {
      router.refresh();
    }
  }

  function handleMemberAdded(member: BuildingMember) {
    handleMutationSuccess(
      member,
      `${member.name} was added successfully.`
    );
  }

  function handleRolesUpdated(member: BuildingMember) {
    handleMutationSuccess(
      member,
      `Roles updated successfully for ${member.name}.`
    );
  }

  async function confirmStatusChange() {
    if (
      mode.type !== "STATUS" ||
      busyMembershipId !== null
    ) {
      return;
    }

    const member = mode.member;

    const nextStatus: MembershipStatus =
      member.status === "ACTIVE"
        ? "INACTIVE"
        : "ACTIVE";

    setBusyMembershipId(member.membershipId);
    setMutationError(null);

    try {
      const result = await updateBuildingMemberStatus(
        buildingId,
        member.membershipId,
        { status: nextStatus }
      );

      handleMutationSuccess(
        result.member,
        nextStatus === "ACTIVE"
          ? `${member.name}'s membership was activated.`
          : `${member.name}'s membership was deactivated.`
      );
    } catch (error) {
      if (
        error instanceof ApiRequestError &&
        error.status === 403
      ) {
        setAccessRevoked(true);
        setData(null);
        router.replace("/dashboard/buildings");
        router.refresh();
        return;
      }

      setMutationError(
        errorMessage(
          error,
          "Unable to update membership status."
        )
      );
    } finally {
      setBusyMembershipId(null);
    }
  }

  if (accessRevoked) {
    return (
      <LoadingState label="Updating your building access..." />
    );
  }

  const members = data?.members ?? [];

  const totalMembers = members.length;

  const activeMembers = members.filter(
    (member) => member.status === "ACTIVE"
  ).length;

  const inactiveMembers = members.filter(
    (member) => member.status === "INACTIVE"
  ).length;

  const activeAdmins = members.filter(
    (member) =>
      member.status === "ACTIVE" &&
      member.isUserActive &&
      member.roles.includes("BUILDING_ADMIN")
  ).length;

  const isBusy =
    loading || busyMembershipId !== null;

  return (
    <div className="space-y-8">
      <PageHeader
        crumbs={[
          {
            label: "My Buildings",
            href: "/dashboard/buildings",
          },
          {
            label: buildingName,
          },
          {
            label: "Members",
          },
        ]}
        title="Members Management"
        description="Manage building members, assigned roles and membership access."
        action={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={refresh}
              disabled={isBusy || mode.type !== "LIST"}
              className={secondaryButton}
            >
              Refresh
            </button>

            {data?.permissions.canAddMembers && (
              <button
                type="button"
                onClick={openAddForm}
                disabled={isBusy || mode.type !== "LIST"}
                className={primaryButton}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M12 5v14M5 12h14" />
                </svg>

                Add member
              </button>
            )}
          </div>
        }
      />

      {successMessage && (
        <Notice>{successMessage}</Notice>
      )}

      {loading && (
        <LoadingState label="Loading building members..." />
      )}

      {!loading && loadError && (
        <ErrorState
          title="Unable to load members"
          message={loadError}
          onRetry={refresh}
        />
      )}

      {!loading && !loadError && data && (
        <>
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MemberMetric
              label="Total Members"
              value={totalMembers}
              description="All registered building memberships"
            />

            <MemberMetric
              label="Active Memberships"
              value={activeMembers}
              description="Memberships with active status"
            />

            <MemberMetric
              label="Inactive Memberships"
              value={inactiveMembers}
              description="Deactivated building memberships"
            />

            <MemberMetric
              label="Active Administrators"
              value={activeAdmins}
              description="Administrators with active accounts and memberships"
            />
          </section>

          {mode.type === "ADD" &&
            data.permissions.canAddMembers && (
              <AddMemberForm
                buildingId={buildingId}
                onSuccess={handleMemberAdded}
                onCancel={closeForm}
              />
            )}

          {mode.type === "EDIT" &&
            data.permissions.canUpdateRoles && (
              <EditMemberRoles
                key={mode.member.membershipId}
                buildingId={buildingId}
                member={mode.member}
                onSuccess={handleRolesUpdated}
                onCancel={closeForm}
              />
            )}

          {mode.type === "STATUS" &&
            data.permissions.canUpdateStatus && (
              <section
                aria-labelledby="membership-status-title"
                className="rounded-2xl border border-[#e4e9e6] bg-white p-5 sm:p-6"
              >
                <h2
                  id="membership-status-title"
                  className="text-lg font-semibold text-[#173b34]"
                >
                  {mode.member.status === "ACTIVE"
                    ? "Deactivate Membership"
                    : "Activate Membership"}
                </h2>

                <p className="mt-2 text-sm leading-6 text-[#77857d]">
                  {mode.member.status === "ACTIVE"
                    ? "This member will lose access to this building until their membership is activated again."
                    : "This member will regain building access according to their assigned roles."}
                </p>

                <div className="mt-5 rounded-xl border border-[#e4e9e6] bg-[#f8faf9] p-4">
                  <p className="break-words text-sm font-semibold text-[#173b34]">
                    {mode.member.name}
                  </p>

                  <p className="mt-1 break-all text-xs text-[#77857d]">
                    {mode.member.email}
                  </p>
                </div>

                {mode.member.status === "ACTIVE" && (
                  <div className="mt-4 rounded-xl border border-[#eadbbd] bg-[#fffaf0] p-4">
                    <p className="text-sm font-semibold text-[#8b6528]">
                      Before deactivating
                    </p>

                    <ul className="mt-2 list-disc space-y-1 pl-4 text-xs leading-5 text-[#8b6528]">
                      <li>
                        Membership history will be preserved.
                      </li>

                      <li>
                        The last active administrator cannot
                        be deactivated.
                      </li>

                      <li>
                        Current and upcoming apartment
                        assignments must be resolved first.
                      </li>
                    </ul>
                  </div>
                )}

                {mode.member.userId === currentUserId &&
                  mode.member.status === "ACTIVE" && (
                    <div
                      role="alert"
                      className="mt-4 rounded-xl border border-[#edd7d5] bg-[#fff8f7] p-4 text-sm text-[#a2463c]"
                    >
                      You are deactivating your own
                      membership. If successful, you will
                      lose access to this building.
                    </div>
                  )}

                {mutationError && (
                  <div className="mt-4">
                    <ErrorState
                      title="Unable to update membership"
                      message={mutationError}
                    />
                  </div>
                )}

                <div className="mt-6 flex flex-wrap justify-end gap-3 border-t border-[#e4e9e6] pt-5">
                  <button
                    type="button"
                    onClick={closeForm}
                    disabled={busyMembershipId !== null}
                    className={secondaryButton}
                  >
                    Cancel
                  </button>

                  <button
                    type="button"
                    onClick={confirmStatusChange}
                    disabled={busyMembershipId !== null}
                    className={
                      mode.member.status === "ACTIVE"
                        ? "rounded-lg bg-[#a2463c] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#8f3b32] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#a2463c] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                        : primaryButton
                    }
                  >
                    {busyMembershipId !== null
                      ? "Updating..."
                      : mode.member.status === "ACTIVE"
                        ? "Confirm deactivation"
                        : "Confirm activation"}
                  </button>
                </div>
              </section>
            )}

          <MembersTable
            members={members}
            permissions={data.permissions}
            busyMembershipId={busyMembershipId}
            disabled={mode.type !== "LIST" || isBusy}
            onEditRoles={openEditForm}
            onChangeStatus={openStatusConfirmation}
          />
        </>
      )}
    </div>
  );
}