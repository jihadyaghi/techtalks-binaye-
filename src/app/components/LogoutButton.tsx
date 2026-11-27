"use client";

import { useFormStatus } from "react-dom";
import { logout } from "../actions/auth";

function Button() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="h-10 rounded-md border border-[#e4e9e6] px-3 text-[11px] font-medium text-[#49645a] hover:bg-[#f5f7f5] disabled:opacity-60"
    >
      {pending ? "Signing out..." : "Sign out"}
    </button>
  );
}

export default function LogoutButton() {
  return (
    <form action={logout}>
      <Button />
    </form>
  );
}
