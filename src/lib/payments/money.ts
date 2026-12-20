// Integer-cent money helpers. Pure and client-safe: used by the forms and by the server.
// BigInt is created through BigInt(...) because the project targets ES2017 (no 0n literals).

export const ZERO = BigInt(0);
const HUNDRED = BigInt(100);

/** Largest single payment accepted: 1,000,000,000.00 */
export const MAX_PAYMENT_CENTS = BigInt("100000000000");

export function toCents(value: string | number | bigint | null | undefined): bigint {
  if (value === null || value === undefined || value === "") return ZERO;
  if (typeof value === "bigint") return value;
  if (typeof value === "number") return BigInt(Math.trunc(value));
  return BigInt(value);
}

/** Plain digits, or digits with commas only as complete thousands groups; at most two decimals. */
const PLAIN_AMOUNT = /^(0|[1-9]\d{0,11})(?:\.(\d{1,2}))?$/;
const GROUPED_AMOUNT = /^([1-9]\d{0,2}(?:,\d{3}){1,3})(?:\.(\d{1,2}))?$/;

/**
 * "120", "120.5", "120.50", "1,234.56" -> integer cents. Returns null for anything else, so an amount is
 * never reinterpreted: "12,50" is refused instead of being read as 1250.00. Commas are accepted only where
 * thousands separators belong ("1,,000" and "1234,567" are refused), as are signs, text, scientific
 * notation and more than two decimals.
 */
export function parseMoneyInput(input: string): bigint | null {
  const value = input.trim();
  const match = PLAIN_AMOUNT.exec(value) ?? GROUPED_AMOUNT.exec(value);
  if (!match) return null;
  return BigInt(match[1].replace(/,/g, "")) * HUNDRED + BigInt(((match[2] ?? "") + "00").slice(0, 2));
}

/** 12050n -> "120.50" (no currency, no grouping) — for input fields. */
export function centsToInput(cents: bigint | string): string {
  const value = toCents(cents);
  const negative = value < ZERO;
  const abs = negative ? -value : value;
  const text = `${abs / HUNDRED}.${String(abs % HUNDRED).padStart(2, "0")}`;
  return negative ? `-${text}` : text;
}

/** 12050n, "USD" -> "$120.50"; negative values get a leading minus. */
export function formatCents(cents: bigint | string, currencyCode = "USD"): string {
  const value = toCents(cents);
  const negative = value < ZERO;
  const abs = negative ? -value : value;
  const whole = (abs / HUNDRED).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const fraction = String(abs % HUNDRED).padStart(2, "0");
  let symbol = `${currencyCode} `;
  try {
    const parts = new Intl.NumberFormat("en-US", { style: "currency", currency: currencyCode }).formatToParts(0);
    const found = parts.find((part) => part.type === "currency")?.value;
    if (found) symbol = found.length > 1 && /^[A-Z]{2,}$/.test(found) ? `${found} ` : found;
  } catch {
    // unknown currency code: keep "XXX " prefix
  }
  return `${negative ? "-" : ""}${symbol}${whole}.${fraction}`;
}

export function sumCents(values: Iterable<bigint>): bigint {
  let total = ZERO;
  for (const value of values) total += value;
  return total;
}

export function minCents(a: bigint, b: bigint): bigint {
  return a < b ? a : b;
}

export function maxCents(a: bigint, b: bigint): bigint {
  return a > b ? a : b;
}
