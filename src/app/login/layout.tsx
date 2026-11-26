import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/dal";

// A user who is already signed in (valid session in MySQL) goes to the dashboard.
export default async function GuestLayout({ children }: LayoutProps<"/login">) {
  if (await getCurrentUser()) redirect("/dashboard");
  return children;
}
