
import type { ReactNode } from "react";
type BuildingIconName =
  | "building"
  | "plus"
  | "location"
  | "floors"
  | "shield"
  | "requests"
  | "check"
  | "alert"
  | "refresh"
  | "arrow-left"
  | "chevron";
interface BuildingIconProps {
  name: BuildingIconName;
  size?: number;
  className?: string;
}
function BuildingIcon({name, size = 20, className}: BuildingIconProps) {
  const icons: Record<BuildingIconName, ReactNode> = {
    building: (
      <>
        <rect x="5" y="3" width="14" height="18" rx="2" />
        <path d="M9 7h2M13 7h2M9 11h2M13 11h2M10 21v-5h4v5" />
      </>
    ),
    plus: (
      <path d="M12 5v14M5 12h14" />
    ),
    location: (
      <>
        <path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z" />
        <circle cx="12" cy="10" r="2.5" />
      </>
    ),
    floors: (
      <>
        <path d="m12 3 9 5-9 5-9-5 9-5Z" />
        <path d="m3 12 9 5 9-5M3 16l9 5 9-5" />
      </>
    ),
    shield: (
      <>
        <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" />
        <path d="m9 12 2 2 4-4" />
      </>
    ),
    requests: (
      <>
        <rect x="5" y="4" width="14" height="17" rx="2" />
        <path d="M9 4V2h6v2M8 10h8M8 14h8M8 18h5" />
      </>
    ),
    check: <path d="m5 12 4 4L19 6" />,
    alert: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 8v5M12 16h.01" />
      </>
    ),
    refresh: (
      <>
        <path d="M20 11a8 8 0 1 0-2 6M20 4v7h-7" />
      </>
    ),
    "arrow-left": (
      <path d="M19 12H5m7-7-7 7 7 7" />
    ),
    chevron: <path d="m9 18 6-6-6-6" />,
  };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true">
      {icons[name]}
    </svg>
  );
}
export default BuildingIcon;
