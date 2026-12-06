
import type { ReactNode } from "react";
import { requireUser } from "@/lib/dal";

export default async function OnboardingLayout({children}: {children: ReactNode;}) {
  await requireUser();
  return children;
}
