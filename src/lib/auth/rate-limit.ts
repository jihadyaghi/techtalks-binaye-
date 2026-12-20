import "server-only";

/**
 * Small in-memory limits: failed logins per email, and new accounts per client address.
 *
 * They live in server memory, so they reset on restart and aren't shared between server instances.
 * Move them to MySQL/Redis if the app runs on more than one instance.
 */
const MAX_ENTRIES = 10_000;

type Entry = { count: number; startedAt: number };

class WindowCounter {
  private entries = new Map<string, Entry>();
  constructor(private readonly limit: number, private readonly windowMs: number) {}

  private current(key: string) {
    const entry = this.entries.get(key);
    if (entry && Date.now() - entry.startedAt > this.windowMs) {
      this.entries.delete(key);
      return undefined;
    }
    return entry;
  }

  isBlocked(key: string) {
    return (this.current(key)?.count ?? 0) >= this.limit;
  }

  add(key: string) {
    const entry = this.current(key);
    if (entry) {
      entry.count += 1;
      return;
    }
    if (this.entries.size >= MAX_ENTRIES) this.prune();
    this.entries.set(key, { count: 1, startedAt: Date.now() });
  }

  clear(key: string) {
    this.entries.delete(key);
  }

  /** Keeps memory bounded when someone tries very many keys: drop ended windows, then the oldest. */
  private prune() {
    const now = Date.now();
    for (const [key, entry] of this.entries) if (now - entry.startedAt > this.windowMs) this.entries.delete(key);
    for (const key of this.entries.keys()) {
      if (this.entries.size < MAX_ENTRIES) break;
      this.entries.delete(key);
    }
  }
}

const failedLogins = new WindowCounter(5, 15 * 60 * 1000);
const signups = new WindowCounter(20, 60 * 60 * 1000);

export const isLoginBlocked = (email: string) => failedLogins.isBlocked(email);
export const recordFailedLogin = (email: string) => failedLogins.add(email);
export const clearFailedLogins = (email: string) => failedLogins.clear(email);

/** Counts every signup attempt, so the "email already registered" answer can't be used to test long lists. */
export const isSignupBlocked = (address: string) => signups.isBlocked(address);
export const recordSignupAttempt = (address: string) => signups.add(address);
