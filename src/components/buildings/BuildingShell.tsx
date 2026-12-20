// Dashboard frame for building pages: same look as the Sprint 1 dashboard (sidebar, header, sign out).
import Link from "next/link";
import type { ReactNode } from "react";
import LogoutButton from "@/app/components/LogoutButton";
import { ROLE_LABELS, type BuildingRole } from "@/lib/buildings/access";
import BuildingNav, { type NavItem } from "./BuildingNav";

function Brand() {
  return (
    <Link href="/dashboard" className="flex items-center gap-3 px-1 lg:px-4" aria-label="Binaye dashboard">
      <span className="flex h-8 items-end gap-[3px]" aria-hidden="true">
        <i className="mb-1 h-4 w-[6px] skew-y-[-22deg] bg-[#258368]" />
        <i className="mb-1 h-6 w-[6px] skew-y-[-22deg] bg-[#258368]" />
        <i className="mb-1 h-8 w-[6px] skew-y-[-22deg] bg-[#258368]" />
      </span>
      <span className="text-[24px] font-bold tracking-[-1.4px] text-[#173c34]">binaye<span className="text-[#408970]">.</span></span>
    </Link>
  );
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "?";
}

export function navItemsFor(
  buildingId: string,
  roles: readonly BuildingRole[]
): NavItem[] {
  const base = `/buildings/${buildingId}`;

  const items: NavItem[] = [
    {
      href: "/dashboard/buildings",
      label: "My Buildings",
      icon: "overview",
    },
  ];

  const isManagement =
    roles.includes("BUILDING_ADMIN") ||
    roles.includes("TREASURER");

  // Residents always reach their own portal, also when they help manage the building.
  if (roles.includes("RESIDENT")) {
    items.push({
      href: `${base}/resident`,
      label: "My Apartment",
      icon: "resident",
    });
  }

  if (!isManagement) {
    return items;
  }

  items.push({
    href: `${base}/financial`,
    label: "Financial Overview",
    icon: "financial",
  });

  if (roles.includes("BUILDING_ADMIN")) {
    items.push(
      {
        href: `${base}/apartments`,
        label: "Apartments",
        icon: "apartments",
      },
      {
        href: `${base}/members`,
        label: "Members",
        icon: "members",
      }
    );
  }

  items.push(
    {
      href: `${base}/shares`,
      label: "Apartment shares",
      icon: "shares",
    },
    {
      href: `${base}/expenses`,
      label: "Expenses",
      icon: "expenses",
    },
    {
      href: `${base}/dues`,
      label: "Monthly dues",
      icon: "dues",
    },
    {
      href: `${base}/payments`,
      label: "Payments",
      icon: "payments",
    }
  );

  return items;
}
export default function BuildingShell({
  building,
  roles,
  userName,
  children,
}: {
  building: { id: string; name: string; address: string | null };
  roles: readonly BuildingRole[];
  userName: string;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen w-full bg-white text-[#173b34] lg:flex">
      <aside className="border-b border-[#e8ece9] bg-white px-4 py-4 lg:sticky lg:top-0 lg:h-screen lg:w-[258px] lg:shrink-0 lg:border-b-0 lg:border-r lg:px-3 lg:pb-5 lg:pt-7">
        <div className="flex items-center justify-between lg:block">
          <Brand />
          <div className="lg:hidden"><LogoutButton /></div>
        </div>
        <div className="mb-2 mt-4 hidden px-4 text-[10px] font-semibold tracking-[1.7px] text-[#9aa49f] lg:mt-12 lg:block">WORKSPACE</div>
        <div className="mt-3 lg:mt-0">
          <BuildingNav items={navItemsFor(building.id, roles)} />
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="flex min-h-[84px] flex-wrap items-center justify-between gap-3 border-b border-[#e8ece9] px-5 py-4 sm:px-8 lg:min-h-[106px]">
          <div className="flex min-w-0 items-center gap-4">
            <div aria-hidden="true" className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-[#e4ebe6] bg-[#f8faf9] text-[#648775]">
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 7h.01M12 7h.01M15 7h.01M9 11h.01M12 11h.01M15 11h.01M10 21v-5h4v5" /></svg>
            </div>
            <div className="min-w-0">
              <p className="truncate text-[14px] font-semibold">{building.name}</p>
              {building.address && <p className="mt-1 truncate text-[11px] text-[#85918b]">{building.address}</p>}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="rounded-md border border-[#e4e9e6] px-3 py-2 text-[11px] text-[#49645a]">{roles.map((role) => ROLE_LABELS[role]).join(" · ")}</span>
            <span title={userName} className="grid h-10 w-10 place-items-center rounded-full bg-[#f2eee5] text-[11px] font-medium text-[#927e5d]">
              {initials(userName)}
              <span className="sr-only">Signed in as {userName}</span>
            </span>
            <div className="hidden lg:block"><LogoutButton /></div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl px-5 pb-12 pt-8 sm:px-8">{children}</main>
      </div>
    </div>
  );
}
