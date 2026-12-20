// Monthly dues allocation (BIN-17) — pure functions, no database, safe to unit test.
//
// Money is integer cents (bigint). Share percentages are integer "units" of 0.0001%
// (DECIMAL(7,4) from share_version_items), so 100.0000% = 1,000,000 units.
// Nothing here uses floating point.
//
// Largest Remainder Method (Hamilton):
//   1. exact share_i = |total| × units_i / 1,000,000
//   2. every apartment first gets floor(exact share_i)
//   3. the cents still missing (always fewer than the number of apartments) go one each
//      to the apartments with the largest remainders
//   4. ties: larger share first, then apartment number (natural order), then apartment id,
//      so the same input always gives the same result
//   5. a negative total (net credit) is allocated on its absolute value, then negated
// The amounts always add up exactly to the total.

export const SHARE_DECIMAL_PLACES = 4;
export const FULL_SHARE_UNITS = BigInt(1000000); // 100.0000%

const ZERO = BigInt(0);
const ONE = BigInt(1);

export type ShareInput = {
  apartmentId: string;
  apartmentNumber: string;
  /** Share in units of 0.0001% (e.g. 25.5000% -> 255000). */
  shareUnits: bigint;
};

export type Allocation = ShareInput & { amountCents: bigint };

export class AllocationError extends Error {
  code: string;

  constructor(message: string, code: string) {
    super(message);
    this.name = "AllocationError";
    this.code = code;
  }
}

/** "25.5" / "25.5000" / "100" -> units of 0.0001%. Null when the text isn't a valid 0–100 percentage. */
export function parseShareUnits(value: string): bigint | null {
  const match = /^(\d{1,3})(?:\.(\d{1,4}))?$/.exec(value.trim());
  if (!match) return null;
  const units = BigInt(match[1]) * BigInt(10000) + BigInt(((match[2] ?? "") + "0000").slice(0, 4));
  return units > FULL_SHARE_UNITS ? null : units;
}

/** units -> "25.5000" */
export function formatShareUnits(units: bigint): string {
  const scale = BigInt(10000);
  return `${units / scale}.${(units % scale).toString().padStart(4, "0")}`;
}

/** Signed integer cents from text such as "-1250" (database CAST AS CHAR). */
export function parseCents(value: string | number | bigint): bigint {
  const text = String(value).trim();
  if (!/^-?\d{1,19}$/.test(text)) throw new AllocationError(`Invalid amount in cents: ${text}`, "INVALID_AMOUNT");
  return BigInt(text);
}

/** Sum of signed cents. */
export function sumCents(values: readonly bigint[]): bigint {
  return values.reduce((sum, value) => sum + value, ZERO);
}

function compareApartmentNumbers(a: string, b: string): number {
  return a.localeCompare(b, "en", { numeric: true, sensitivity: "base" });
}

/** Checks a share distribution can be billed: no duplicates, no negatives, exactly 100.0000%. */
export function validateShares(shares: readonly ShareInput[]): void {
  if (shares.length === 0) {
    throw new AllocationError("The approved share version has no apartments.", "SHARES_EMPTY");
  }
  const seen = new Set<string>();
  let total = ZERO;
  for (const share of shares) {
    if (seen.has(share.apartmentId)) {
      throw new AllocationError(`Apartment ${share.apartmentNumber} appears twice in the share version.`, "SHARES_DUPLICATE_APARTMENT");
    }
    seen.add(share.apartmentId);
    if (share.shareUnits < ZERO) {
      throw new AllocationError(`Apartment ${share.apartmentNumber} has a negative share.`, "SHARES_NEGATIVE");
    }
    total += share.shareUnits;
  }
  if (total !== FULL_SHARE_UNITS) {
    throw new AllocationError(
      `Apartment shares total ${formatShareUnits(total)}%, not exactly 100.0000%. Fix the share version before generating dues.`,
      "SHARES_NOT_100",
    );
  }
}

/** Splits totalCents among apartments by share using the Largest Remainder Method. */
export function allocateByLargestRemainder(totalCents: bigint, shares: readonly ShareInput[]): Allocation[] {
  validateShares(shares);

  const negative = totalCents < ZERO;
  const absolute = negative ? -totalCents : totalCents;

  const rows = shares.map((share, index) => {
    const exact = absolute * share.shareUnits;
    return { share, index, base: exact / FULL_SHARE_UNITS, remainder: exact % FULL_SHARE_UNITS };
  });

  let leftover = absolute - sumCents(rows.map((row) => row.base));

  const order = [...rows].sort((a, b) => {
    if (a.remainder !== b.remainder) return a.remainder > b.remainder ? -1 : 1;
    if (a.share.shareUnits !== b.share.shareUnits) return a.share.shareUnits > b.share.shareUnits ? -1 : 1;
    const byNumber = compareApartmentNumbers(a.share.apartmentNumber, b.share.apartmentNumber);
    if (byNumber !== 0) return byNumber;
    return a.share.apartmentId.localeCompare(b.share.apartmentId, "en", { numeric: true });
  });

  const extra = new Map<number, bigint>();
  for (const row of order) {
    if (leftover <= ZERO) break;
    extra.set(row.index, ONE);
    leftover -= ONE;
  }

  const result = rows.map((row) => {
    const amount = row.base + (extra.get(row.index) ?? ZERO);
    return { ...row.share, amountCents: negative ? -amount : amount };
  });

  // Defensive: the method guarantees this, but money code should prove it.
  if (sumCents(result.map((row) => row.amountCents)) !== totalCents) {
    throw new AllocationError("Allocation does not reconcile with the total.", "ALLOCATION_MISMATCH");
  }
  return result;
}

/** Money for display: "-1234567" + "USD" -> "−$12,345.67" (falls back to the code). Works on client and server. */
export function formatMoney(cents: string | bigint, currencyCode = "USD"): string {
  const value = typeof cents === "bigint" ? cents : BigInt(cents);
  const negative = value < ZERO;
  const absolute = negative ? -value : value;
  const whole = (absolute / BigInt(100)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const fraction = (absolute % BigInt(100)).toString().padStart(2, "0");
  let symbol = currencyCode;
  try {
    symbol =
      new Intl.NumberFormat("en-US", { style: "currency", currency: currencyCode })
        .formatToParts(0)
        .find((part) => part.type === "currency")?.value ?? currencyCode;
  } catch {
    // unknown currency code: show the code itself
  }
  return `${negative ? "−" : ""}${symbol}${whole}.${fraction}`;
}
