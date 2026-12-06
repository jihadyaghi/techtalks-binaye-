import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/dal";

// A signed-in user is redirected to the building workspace.
export default async function GuestLayout({
  children,
}: LayoutProps<"/login">) {
  if (await getCurrentUser()) {
    redirect("/onboarding");
  }

  return children;
}