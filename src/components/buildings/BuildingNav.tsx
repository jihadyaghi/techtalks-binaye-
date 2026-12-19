"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavItem = {
  href: string;
  label: string;
  icon:
    | "overview"
    | "financial"
    | "apartments"
    | "members"
    | "shares"
    | "expenses"
    | "dues"
    | "payments"
    | "resident";
};
function Icon({name}: {
  name: NavItem["icon"];
}) {
  const common = {
    width: 19,
    height: 19,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };
  if (name === "overview") {
    return (
      <svg {...common}>
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
      </svg>
    );
  }
  if (name === "financial") {
    return (
      <svg {...common}>
        <path d="M3 3v18h18" />
        <rect x="7" y="12" width="3" height="5" rx=".5" />
        <rect x="12" y="8" width="3" height="9" rx=".5" />
        <rect x="17" y="4" width="3" height="13" rx=".5" />
      </svg>
    );
  }
  if (name === "expenses") {
    return (
      <svg {...common}>
        <path d="M5 3h14v18l-3-2-4 2-4-2-3 2V3Z" />
        <path d="M9 8h6M9 12h6M9 16h3" />
      </svg>
    );
  }
  if (name === "dues") {
    return (
      <svg {...common}>
        <rect x="4" y="3" width="16" height="18" rx="2" />
        <path d="M8 8h8M8 12h8M8 16h5" />
      </svg>
    );
  }
  if (name === "members") {
  return (
    <svg {...common}>
      <circle cx="9" cy="7" r="3" />
      <path d="M3 21v-3a6 6 0 0 1 12 0v3" />
      <path d="M16 4a3 3 0 0 1 0 6" />
      <path d="M21 21v-3a6 6 0 0 0-4-5.7" />
    </svg>
  );
}
  if (name === "apartments") {
    return (
      <svg {...common}>
        <rect x="5" y="3" width="14" height="18" rx="2" />
        <path d="M9 7h2m2 0h2M9 11h2m2 0h2M10 21v-5h4v5" />
      </svg>
    );
  }
  if (name === "payments") {
    return (
      <svg {...common}>
        <rect x="2.5" y="6" width="19" height="12" rx="2" />
        <circle cx="12" cy="12" r="2.5" />
        <path d="M6 9.5v.01M18 14.5v.01" />
      </svg>
    );
  }
  if (name === "resident") {
    return (
      <svg {...common}>
        <path d="m3 10 9-7 9 7v11H3V10Z" />
        <path d="M9 21v-7h6v7" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M12 3a9 9 0 1 0 9 9h-9V3Z" />
      <path d="M15 3.5A9 9 0 0 1 20.5 9H15V3.5Z" />
    </svg>
  );
}
export default function BuildingNav({items}: {
  items: NavItem[];
}) {
  const pathname = usePathname();
  return (
    <nav aria-label="Building navigation" className="flex flex-wrap gap-1 lg:flex-col">
      {items.map((item) => {
        const active = item.icon === "overview"
            ? pathname === item.href
            : pathname === item.href ||
              pathname.startsWith(`${item.href}/`);

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`flex h-10 items-center gap-3 rounded-xl px-3 text-[13px] lg:h-[47px] lg:px-4 ${
              active
                ? "bg-[#e9f3ee] font-semibold text-[#196e58]"
                : "text-[#68766e] hover:bg-[#f5f7f5]"
            }`}
          >
            <Icon name={item.icon} />

            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}