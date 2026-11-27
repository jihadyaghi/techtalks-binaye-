import "server-only";

/**
 * Simple in-memory limit on failed logins per email: after MAX_FAILURES
 * failures within WINDOW_MS, further attempts are refused until the window ends.
 *
 * It lives in server memory, so it resets on restart and isn't shared between
 * server instances. Good enough for Sprint 1; move it to MySQL/Redis if the app
 * runs on more than one instance.
 */
const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60 * 1000;

type Entry = { failures: number; firstFailureAt: number };
const failedLogins = new Map<string, Entry>();

function current(key: string) {
  const entry = failedLogins.get(key);
  if (entry && Date.now() - entry.firstFailureAt > WINDOW_MS) {
    failedLogins.delete(key);
    return undefined;
  }
  return entry;
}

export function isLoginBlocked(email: string) {
  return (current(email)?.failures ?? 0) >= MAX_FAILURES;
}

export function recordFailedLogin(email: string) {
  const entry = current(email);
  if (entry) entry.failures += 1;
  else failedLogins.set(email, { failures: 1, firstFailureAt: Date.now() });
}

export function clearFailedLogins(email: string) {
  failedLogins.delete(email);
}
