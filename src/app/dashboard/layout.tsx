import { requireUser } from "@/lib/dal";

// The dashboard (and every page under it) is private.
// requireUser() checks the session in MySQL and redirects to /login if it's invalid.
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return children;
}
