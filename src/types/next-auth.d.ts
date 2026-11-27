import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      isPlatformAdmin: boolean;
    } & DefaultSession["user"];
  }

  interface User {
    isPlatformAdmin?: boolean;
  }
}

// next-auth/jwt re-exports this module, so augment it here.
declare module "@auth/core/jwt" {
  interface JWT {
    /** Opaque token of the row in `auth_sessions` (stored hashed in MySQL). */
    sessionToken?: string;
    isPlatformAdmin?: boolean;
  }
}
