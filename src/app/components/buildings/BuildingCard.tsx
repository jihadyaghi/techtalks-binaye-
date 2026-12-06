
import type { MyBuilding } from "@/types/buildings";
import BuildingIcon from "./BuildingIcon";
import Link from "next/link";

interface BuildingCardProps {
  building: MyBuilding;
}
function formatRole(code: string, name: string): string {
  const labels: Record<string, string> = {
    BUILDING_ADMIN: "Building Admin",
    TREASURER: "Treasurer",
    RESIDENT: "Resident",
  };
  return labels[code] ?? name;
}
export default function BuildingCard({building}: BuildingCardProps) {
  return (
    <article className="flex h-full flex-col rounded-2xl border border-[#e8ece9] bg-white p-6 shadow-sm transition hover:border-[#b7d0c0]">
      <div className="flex items-start gap-4">
        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#e9f3ee] text-[#196e58]">
          <BuildingIcon name="building" size={25} />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="break-words text-lg font-semibold text-[#173b34]">
            {building.name}
          </h2>
          <p className="mt-1 break-words text-sm text-[#68766e]">
            {building.area}, {building.city}
          </p>
        </div>
        <span className="flex shrink-0 items-center gap-1.5 text-xs font-medium text-[#196e58]">
          <span className="h-2 w-2 rounded-full bg-[#258368]" />
          Active
        </span>
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        {building.membership.roles.length > 0 ? (
          building.membership.roles.map((role) => (
            <span
              key={role.id}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#e9f3ee] px-3 py-1.5 text-xs font-medium text-[#196e58]">
              <BuildingIcon name="shield" size={14} />
              {formatRole(role.code, role.name)}
            </span>
          ))
        ) : (
          <span className="text-xs text-[#68766e]">
            No role assigned
          </span>
        )}
      </div>
      <dl className="mt-6 grid grid-cols-3 gap-4 border-y border-[#e8ece9] py-5">
        <div>
          <dt className="text-xs text-[#68766e]">
            Building No.
          </dt>
          <dd className="mt-2 break-words text-sm font-semibold text-[#173b34]">
            {building.building_number ?? "—"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-[#68766e]">
            Floors
          </dt>
          <dd className="mt-2 text-sm font-semibold text-[#173b34]">
            {building.number_of_floors ?? "—"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-[#68766e]">
            Currency
          </dt>
          <dd className="mt-2 text-sm font-semibold text-[#173b34]">
            {building.currency_code}
          </dd>
        </div>
      </dl>
      <div className="mt-5 flex items-start gap-3 rounded-lg bg-[#f8faf8] p-3">
        <BuildingIcon
          name="location"
          size={18}
          className="mt-0.5 shrink-0 text-[#648775]"/>
        <p className="break-words text-sm leading-relaxed text-[#68766e]">
          {building.address}
        </p>
      </div>
      {building.description && (
        <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#68766e]">
          {building.description}
        </p>
      )}
      <div className="mt-auto pt-5">
        <div className="flex items-center gap-2 text-xs text-[#68766e]">
          <BuildingIcon
            name="check"
            size={15}
            className="text-[#258368]"/>
          Active membership
        </div>
        <p className="mt-2 text-xs text-[#68766e]">
          Member since{" "}
          {new Date(
            building.membership.joined_at
          ).toLocaleDateString("en-GB", {
            day: "numeric",
            month: "short",
            year: "numeric",
          })}
        </p>
      </div>
      <Link
  href={`/buildings/${building.id}`}
  className="mt-5 inline-flex w-full items-center justify-center rounded-lg bg-[#1a6b57] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#155947]"
>
  Open Building
</Link>
    </article>
  );
}
