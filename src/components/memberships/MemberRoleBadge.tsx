import type {
  MembershipRole,
} from "@/lib/memberships/types";

export const MEMBER_ROLE_LABELS: Record<
  MembershipRole,
  string
> = {
  BUILDING_ADMIN: "Building Admin",
  TREASURER: "Treasurer",
  RESIDENT: "Resident",
};

const ROLE_STYLES: Record<
  MembershipRole,
  string
> = {
  BUILDING_ADMIN:
    "border-[#d7e7df] bg-[#eaf5ef] text-[#236348]",

  TREASURER:
    "border-[#dbe5f4] bg-[#eff5fc] text-[#365d91]",

  RESIDENT:
    "border-[#e3e7eb] bg-[#f5f7f9] text-[#5d6874]",
};

type Props = {
  role: MembershipRole;
};

export default function MemberRoleBadge({
  role,
}: Props) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold ${ROLE_STYLES[role]}`}
    >
      {MEMBER_ROLE_LABELS[role]}
    </span>
  );
}