
"use client";
import { useState } from "react";
import Link from "next/link";
import BuildingIcon from "@/app/components/buildings/BuildingIcon";
import BuildingRequestForm from "@/app/components/buildings/BuildingRequestForm";
import RequestSuccess from "@/app/components/buildings/RequestSuccess";
import { submitBuildingRequest } from "@/lib/buildings/client";
import type { BuildingRequest } from "@/types/buildings";

export default function CreateBuildingRequestPage() {
  const [submittedRequest, setSubmittedRequest] = useState<BuildingRequest | null>(null);
  return (
    <main className="min-h-screen bg-[#f8faf8] px-5 py-8 text-[#173b34] sm:px-8 lg:px-12">
      <div className="mx-auto max-w-4xl space-y-8">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-sm text-[#68766e]">
          <Link
            href="/dashboard"
            className="hover:text-[#196e58]">
            Dashboard
          </Link>
          <BuildingIcon name="chevron" size={14} />
          <Link
            href="/dashboard/buildings"
            className="hover:text-[#196e58]">
            My Buildings
          </Link>
          <BuildingIcon name="chevron" size={14} />
          <span
            aria-current="page"
            className="font-medium text-[#173b34]">
            New Request
          </span>
        </nav>
        <header>
          <Link
            href="/dashboard/buildings"
            className="inline-flex items-center gap-2 text-sm font-medium text-[#196e58] hover:underline">
            <BuildingIcon name="arrow-left" size={17} />
            Back to My Buildings
          </Link>
          <p className="mt-6 text-xs font-semibold uppercase tracking-[0.15em] text-[#5c8a6a]">
            Building Management
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            New Building Request
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#68766e]">
            Submit your building information for
            review and approval.
          </p>
        </header>
        {submittedRequest ? (
          <RequestSuccess request={submittedRequest} />
        ) : (
          <BuildingRequestForm onSubmit={submitBuildingRequest} onSuccess={setSubmittedRequest}/>
        )}
      </div>
    </main>
  );
}
