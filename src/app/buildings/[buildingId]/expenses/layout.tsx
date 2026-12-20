import { requireUser } from "@/lib/dal";

// The header, navigation and sign-out come from BuildingShell (../layout.tsx), like every other building page.
export default async function ExpenseLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return children;
}
