// `npm start`: runs the production build.
//
// Outside Vercel, Auth.js refuses every request in production until it is told that the Host header can be
// trusted, and signing in then returns to the login page without a message. When nothing is configured, this
// starts the app for this computer only: it listens on localhost, so no other machine can send a Host header.
// On a real server set AUTH_TRUST_HOST=true (behind a proxy that sets Host) or AUTH_URL; this script then
// adds nothing.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import nextEnv from "@next/env";

const args = process.argv.slice(2);
nextEnv.loadEnvConfig(process.cwd(), false);

const env = { ...process.env, NODE_ENV: "production" };
const hostConfigured = ["AUTH_TRUST_HOST", "AUTH_URL", "NEXTAUTH_URL", "VERCEL"].some((name) => env[name]);
const hostGiven = args.some((arg) => arg === "-H" || arg.startsWith("--hostname"));

if (!hostConfigured) {
  if (hostGiven) {
    console.error("Set AUTH_TRUST_HOST=true or AUTH_URL to run on another address; sign-in fails without it.");
    process.exit(1);
  }
  env.AUTH_TRUST_HOST = "true";
  args.push("-H", "localhost");
  console.log("AUTH_TRUST_HOST is not set: available on this computer only (http://localhost).");
}

const child = spawn(process.execPath, [createRequire(import.meta.url).resolve("next/dist/bin/next"), "start", ...args], { env, stdio: "inherit" });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("exit", (code) => process.exit(code ?? 0));
