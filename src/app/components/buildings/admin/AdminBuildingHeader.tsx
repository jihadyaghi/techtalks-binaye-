
import Link from "next/link";
import BuildingIcon from "../BuildingIcon";
import LogoutButton from "../../LogoutButton";

export default function AdminBuildingHeader() {
  return (
    <header className="border-b border-[#e8ece9] bg-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5 px-5 py-5 sm:px-8 lg:px-12">
        <div className="flex items-center gap-4">
          <Link
            href="/admin/building-requests"
            aria-label="Binaye administration"
            className="flex items-center gap-3">
            <span className="flex h-9 items-end gap-[3px]">
              <i className="mb-1 h-5 w-[7px] skew-y-[-22deg] bg-[#258368]" />
              <i className="mb-1 h-7 w-[7px] skew-y-[-22deg] bg-[#258368]" />
              <i className="mb-1 h-9 w-[7px] skew-y-[-22deg] bg-[#258368]" />
            </span>
            <span className="text-[27px] font-bold tracking-[-1.6px] text-[#173c34]">
              binaye
              <span className="text-[#408970]">.</span>
            </span>
          </Link>
          <span className="hidden h-8 border-l border-[#e8ece9] sm:block" />
          <div className="hidden sm:block">
            <p className="text-sm font-semibold text-[#173b34]">
              Administration
            </p>
            <p className="mt-1 text-xs text-[#68766e]">
              Building Management
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-2 rounded-lg border border-[#dce9e1] bg-[#e9f3ee] px-3 py-2 text-xs font-semibold text-[#196e58]">
            <BuildingIcon name="shield" size={16} />
            Platform Admin
          </span>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 rounded-lg border border-[#dce5df] px-4 py-2 text-xs font-medium text-[#196e58] transition hover:bg-[#e9f3ee]">
            <BuildingIcon name="arrow-left" size={15}/>
            Dashboard
          </Link>
          <LogoutButton />
        </div>
      </div>
    </header>
  );
}
