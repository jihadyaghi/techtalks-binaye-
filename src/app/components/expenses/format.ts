import { parseAmountCents } from "@/lib/expenses/validation";

export function formatMoney(centsValue: string, currencyCode: string) {
  const cents = BigInt(centsValue);
  const negative = cents < BigInt(0);
  const absolute = negative ? -cents : cents;
  const whole = absolute / BigInt(100);
  const fraction = String(absolute % BigInt(100)).padStart(2, "0");
  const grouped = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  let symbol = currencyCode;
  try { symbol = new Intl.NumberFormat("en-US", { style: "currency", currency: currencyCode }).formatToParts(0).find(part => part.type === "currency")?.value ?? currencyCode; }
  catch { /* unknown currency code: show the code itself */ }
  return `${negative ? "−" : ""}${symbol}${/[A-Za-z]$/.test(symbol) ? " " : ""}${grouped}.${fraction}`;
}

// Business dates come from the user's calendar, not UTC: just after midnight in Beirut it is already the new day.
export function today() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}
export function currentMonth() { return today().slice(0, 7); }

// Shared browser client: handles network failures, ended sessions and non-JSON answers.
export { apiRequest } from "@/lib/api/frontend-client";

/** The API's own amount rules, so the form and the server can't disagree. Empty when the amount is valid. */
export function amountError(value: string, adjustment = false): string {
  try { parseAmountCents(value, adjustment); return ""; }
  catch (error) { return error instanceof Error ? error.message : "Enter a valid amount."; }
}
