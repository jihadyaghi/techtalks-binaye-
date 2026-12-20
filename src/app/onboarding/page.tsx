
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/dal";
import { authorizeBuildingUser } from "@/lib/buildings/authorization";
import BuildingOnboarding from "@/app/components/buildings/BuildingOnboarding";
export default async function OnboardingPage() {
  const user = await requireUser();
  const authorization = await authorizeBuildingUser();
  if (!authorization.authorized) {
    redirect("/login");
  }
  return (
    <BuildingOnboarding userName={user.name || "User"} userEmail={user.email ?? ""} isPlatformAdmin={authorization.isPlatformAdmin}/>
  );
}
