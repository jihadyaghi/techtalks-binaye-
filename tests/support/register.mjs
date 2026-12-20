// Lets `node --test` import the app's TypeScript modules directly:
//   * "@/x"        -> src/x(.ts|.tsx|/index.ts)   (the tsconfig path alias)
//   * "./x" in .ts -> ./x.ts                      (extensionless relative imports)
// Run with --conditions=react-server so "server-only" resolves to its empty server build.
import { register } from "node:module";

register("./resolve-hooks.mjs", import.meta.url);
