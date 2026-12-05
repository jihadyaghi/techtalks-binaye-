// Creates or completes .env.local so Auth.js and MySQL have their settings.
// Runs automatically before `npm run dev` / `npm run build` / `npm start` (see package.json),
// and can be run by hand with `npm run setup`.
//
// - No .env.local yet: copies .env.example and fills in a random AUTH_SECRET.
// - .env.local exists but AUTH_SECRET is empty or missing: adds a random one.
// - AUTH_TRUST_HOST missing: adds AUTH_TRUST_HOST=true (needed outside Vercel). An existing value is kept.
// - Never overwrites values you already set, and never prints secrets.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const ENV_FILE = ".env.local";
const EXAMPLE_FILE = ".env.example";
const newSecret = () => randomBytes(32).toString("base64");

let content;
let created = false;
if (existsSync(ENV_FILE)) {
  content = readFileSync(ENV_FILE, "utf8");
} else {
  content = existsSync(EXAMPLE_FILE) ? readFileSync(EXAMPLE_FILE, "utf8") : "";
  created = true;
}

const eol = content.includes("\r\n") ? "\r\n" : "\n";
let secretAdded = false;
if (/^AUTH_SECRET=\s*$/m.test(content)) {
  content = content.replace(/^AUTH_SECRET=\s*$/m, `AUTH_SECRET=${newSecret()}`);
  secretAdded = true;
} else if (!/^AUTH_SECRET=/m.test(content)) {
  content = `${content.trimEnd()}${eol}AUTH_SECRET=${newSecret()}${eol}`;
  secretAdded = true;
}

// Auth.js refuses every request outside Vercel unless the host is trusted ("UntrustedHost").
let trustAdded = false;
if (!/^AUTH_TRUST_HOST=/m.test(content)) {
  content = `${content.trimEnd()}${eol}AUTH_TRUST_HOST=true${eol}`;
  trustAdded = true;
}

if (created || secretAdded || trustAdded) {
  writeFileSync(ENV_FILE, content);
  if (created) console.log(`[setup] Created ${ENV_FILE} with a new AUTH_SECRET.`);
  else {
    if (secretAdded) console.log(`[setup] Added a new AUTH_SECRET to ${ENV_FILE}.`);
    if (trustAdded) console.log(`[setup] Added AUTH_TRUST_HOST=true to ${ENV_FILE}.`);
  }
}

const get = (key) => content.match(new RegExp(`^${key}=(.*)$`, "m"))?.[1]?.trim() ?? "";
const missingDb = ["DB_HOST", "DB_USER", "DB_NAME"].filter((key) => !get(key));
if (missingDb.length > 0) {
  console.warn(`[setup] ${ENV_FILE} is missing ${missingDb.join(", ")}. Set your MySQL connection there.`);
} else if (created && !get("DB_PASSWORD")) {
  console.warn(`[setup] Check DB_USER / DB_PASSWORD / DB_NAME in ${ENV_FILE} match your MySQL database (DB_PASSWORD is empty).`);
}
