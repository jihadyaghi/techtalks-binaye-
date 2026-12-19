import type {
  MembershipStatus,
} from "@/lib/memberships/types";

type Props = {
  status: MembershipStatus;
  isUserActive: boolean;
};

export default function MembershipStatusBadge({
  status,
  isUserActive,
}: Props) {
  const active = status === "ACTIVE";

  const style = active
    ? "border-[#d5e8dc] bg-[#edf8f0] text-[#2f6b47]"
    : "border-[#e2e6e9] bg-[#f4f5f6] text-[#68747e]";

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span
        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold ${style}`}
      >
        <span
          aria-hidden="true"
          className={`h-1.5 w-1.5 rounded-full ${
            active
              ? "bg-[#32935c]"
              : "bg-[#89939c]"
          }`}
        />

        {active ? "Active" : "Inactive"}
      </span>

      {!isUserActive && (
        <span className="inline-flex rounded-full border border-[#edd7d5] bg-[#fff8f7] px-2.5 py-1 text-xs font-semibold text-[#a2463c]">
          Account disabled
        </span>
      )}
    </div>
  );
}