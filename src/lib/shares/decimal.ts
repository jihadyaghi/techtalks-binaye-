// Exact percentage arithmetic with integers (BigInt) — never floating point (BR-15).
// "30.25" with 4 decimal places is stored as 302500 units.

/** Parses a non-negative percentage like "30", "30.5" or "30.2500". Returns null when the format is invalid. */
export function parsePercentage(value: string, decimalPlaces: number): bigint | null {
  const match = new RegExp(`^(\\d{1,3})(?:\\.(\\d{1,${decimalPlaces}}))?$`).exec(value.trim());
  if (!match) return null;
  const fraction = ((match[2] ?? "") + "0".repeat(decimalPlaces)).slice(0, decimalPlaces);
  return BigInt(match[1]) * BigInt(10) ** BigInt(decimalPlaces) + BigInt(fraction || "0");
}

/** Formats integer units back to a fixed decimal string, e.g. BigInt(1000000) -> "100.0000". */
export function formatPercentage(units: bigint, decimalPlaces: number): string {
  const scale = BigInt(10) ** BigInt(decimalPlaces);
  const negative = units < BigInt(0);
  const abs = negative ? -units : units;
  const whole = abs / scale;
  const fraction = (abs % scale).toString().padStart(decimalPlaces, "0");
  return `${negative ? "-" : ""}${whole}${decimalPlaces > 0 ? `.${fraction}` : ""}`;
}

export function hundredPercent(decimalPlaces: number): bigint {
  return BigInt(100) * BigInt(10) ** BigInt(decimalPlaces);
}
