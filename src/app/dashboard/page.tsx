"use client";

import { useState } from "react";
import LogoutButton from "../components/LogoutButton";

type IconName = "overview" | "apartments" | "expenses" | "dues" | "payments" | "activity" | "menu" | "moon" | "bell" | "building" | "help" | "chevron" | "search";

function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  const props = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true as const };
  const shapes: Record<IconName, React.ReactNode> = {
    overview: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
    apartments: <><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 7h2m2 0h2M9 11h2m2 0h2M10 21v-5h4v5"/></>,
    expenses: <><path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z"/><path d="M9 8h6M9 12h6M9 16h3"/></>,
    dues: <><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/></>,
    payments: <><rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 9h18M16 15h.01M7 5V3h10v2"/></>,
    activity: <><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/></>,
    menu: <><path d="M4 6h16M4 12h16M4 18h16"/></>,
    moon: <path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z"/>,
    bell: <><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></>,
    building: <><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 7h.01M12 7h.01M15 7h.01M9 11h.01M12 11h.01M15 11h.01M10 21v-5h4v5"/></>,
    help: <><circle cx="12" cy="12" r="9"/><path d="M9.6 9a2.5 2.5 0 1 1 4.4 1.6c-1.1 1-2 1.2-2 3M12 17h.01"/></>,
    chevron: <path d="m9 18 6-6-6-6"/>, search: <><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></>,
  };
  return <svg {...props}>{shapes[name]}</svg>;
}

const navigation = [
  { label: "Overview", icon: "overview" as const },
  { label: "Apartments & shares", icon: "apartments" as const },
  { label: "Expenses", icon: "expenses" as const },
  { label: "Monthly dues", icon: "dues" as const },
  { label: "Payments", icon: "payments" as const },
  { label: "Activity log", icon: "activity" as const },
];

function Brand() {
  return <span className="flex items-center gap-3 px-4"><span className="flex h-9 items-end gap-[3px]"><i className="mb-1 h-5 w-[7px] skew-y-[-22deg] bg-[#258368]"/><i className="mb-1 h-7 w-[7px] skew-y-[-22deg] bg-[#258368]"/><i className="mb-1 h-9 w-[7px] skew-y-[-22deg] bg-[#258368]"/></span><span className="text-[27px] font-bold tracking-[-1.6px] text-[#173c34]">binaye<span className="text-[#408970]">.</span></span></span>;
}

export default function Dashboard() {
  const [active, setActive] = useState("Overview");
  const [menuOpen, setMenuOpen] = useState(false);

  return <div className="min-h-screen bg-white text-[#173b34] lg:flex">
    {menuOpen && <button aria-label="Close menu" onClick={()=>setMenuOpen(false)} className="fixed inset-0 z-30 bg-black/30 lg:hidden"/>}
    <aside className={`fixed inset-y-0 left-0 z-40 flex w-[258px] flex-col border-r border-[#e8ece9] bg-white px-3 pb-5 pt-7 transition-transform lg:static lg:z-auto lg:translate-x-0 ${menuOpen?"translate-x-0":"-translate-x-full"}`}>
      <Brand/>
      <div className="mb-3 mt-12 px-4 text-[10px] font-semibold tracking-[1.7px] text-[#9aa49f]">WORKSPACE</div>
      <nav aria-label="Workspace navigation" className="space-y-1">{navigation.map(item=><button key={item.label} onClick={()=>{setActive(item.label);setMenuOpen(false);}} className={`flex h-[47px] w-full items-center gap-3 rounded-xl px-4 text-left text-[13px] ${active===item.label?"bg-[#e9f3ee] font-semibold text-[#196e58]":"text-[#68766e] hover:bg-[#f5f7f5]"}`}><Icon name={item.icon} size={19}/><span>{item.label}</span></button>)}</nav>
      <div className="mt-auto px-2"><div className="rounded-xl border border-[#e6ebe7] bg-[#f8faf8] p-5"><div className="mb-4 text-[#5e9c7e]"><Icon name="building" size={21}/></div><div className="text-[14px] font-semibold leading-[1.55] text-[#263d35]">Shared living.<br/>Simplified finances.</div><p className="mb-0 mt-3 text-[12px] leading-[1.65] text-[#84918a]">A little transparency goes a long way.</p><div className="mt-4 flex h-10 items-end justify-center gap-1 opacity-45"><div className="h-7 w-7 border border-[#a9c9b2] bg-[repeating-linear-gradient(0deg,#cbded0_0_2px,transparent_2px_9px)]"/><div className="h-10 w-7 border border-[#a9c9b2] bg-[repeating-linear-gradient(0deg,#cbded0_0_2px,transparent_2px_9px)]"/><div className="h-6 w-7 border border-[#a9c9b2] bg-[repeating-linear-gradient(0deg,#cbded0_0_2px,transparent_2px_9px)]"/></div></div><button onClick={()=>setActive("Help & getting started")} className="mt-5 flex w-full items-center gap-2 px-2 text-left text-[11px] font-medium text-[#829087]"><Icon name="help" size={17}/> Help & getting started <span className="ml-auto">→</span></button></div>
    </aside>

    <main className="min-h-screen min-w-0 flex-1 bg-white">
      <header className="flex h-[106px] items-center justify-between border-b border-[#e8ece9] bg-white px-5 sm:px-8 lg:px-8">
        <div className="flex min-w-0 items-center gap-4 sm:gap-5"><button onClick={()=>setMenuOpen(true)} aria-label="Open menu" className="rounded-lg p-2 text-[#718078] lg:hidden"><Icon name="menu"/></button><div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-[#e4ebe6] bg-[#f8faf9] text-[#648775]"><Icon name="building" size={21}/></div><div className="min-w-0"><button className="flex items-center gap-2 text-left text-[13px] font-semibold sm:text-[14px]">Maplewood Residences <span className="text-[#49645a]">⌄</span></button><div className="mt-2 truncate text-[11px] text-[#85918b]">14 Maple Avenue, Brooklyn</div></div></div>
        <div className="flex shrink-0 items-center gap-3 sm:gap-4"><button className="hidden h-10 items-center gap-2 rounded-md border border-[#e4e9e6] px-3 text-[11px] sm:flex">Building Admin <span>⌄</span></button><span className="hidden h-7 border-l border-[#e6ebe8] sm:block"/><button aria-label="Appearance" className="hidden p-1.5 text-[#839189] sm:block"><Icon name="moon" size={21}/></button><button aria-label="Notifications" className="relative p-1.5 text-[#839189]"><Icon name="bell" size={20}/><i className="absolute right-[6px] top-[4px] h-1.5 w-1.5 rounded-full bg-[#d39861]"/></button><button aria-label="User profile" className="grid h-10 w-10 place-items-center rounded-full bg-[#f2eee5] text-[11px] font-medium text-[#927e5d]">AM</button><LogoutButton/></div>
      </header>
      <div className="flex h-[52px] items-center gap-3 border-b border-[#edf0ee] bg-white px-5 text-[11px] text-[#84918a] sm:px-8 lg:px-8"><span>Workspace</span><span className="text-[#b2bbb6]">›</span><span>{active}</span></div>
      <section aria-label="Blank dashboard content area" className="min-h-[calc(100vh-158px)] bg-white" />
    </main>
  </div>;
}
