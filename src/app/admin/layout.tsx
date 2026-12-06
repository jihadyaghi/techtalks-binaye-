
import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { authorizeBuildingUser } from "@/lib/buildings/authorization";
import AdminBuildingHeader from "@/app/components/buildings/admin/AdminBuildingHeader";

export default async function AdminLayout({children,}: {children: ReactNode;}) {
  const authorization = await authorizeBuildingUser(true);
  if (!authorization.authorized) {
    if (authorization.status === 401) {
      redirect("/login");
    }
    redirect("/dashboard");
  }
  return (
    <div className="min-h-screen bg-[#f8faf8] text-[#173b34]">
      <AdminBuildingHeader />
      {children}
    </div>
  );
}
