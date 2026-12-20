import type {MoneyCents,FinancialSettlementStatus} from "@/lib/financial/types";

export function formatMoney(cents: MoneyCents | null,currencyCode = "USD"): string {
  if (cents === null) {
    return "—";
  }
  if (!/^-?\d+$/.test(cents)) {
    return "—";
  }
  const amount = BigInt(cents);
  const negative = amount < BigInt(0);
  const absolute = negative ? -amount : amount;
  const whole = absolute / BigInt(100);
  const fraction = (absolute % BigInt(100)).toString().padStart(2, "0");
  const formatter = new Intl.NumberFormat("en-US",
    {
      style: "currency",
      currency: currencyCode,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }
  );
  const parts = formatter.formatToParts(negative ? -whole : whole);
  const formatted = parts
    .map((part) => part.type === "fraction" ? fraction : part.value).join("");
  if (negative && whole === BigInt(0)) {
    return `-${formatted}`;
  }
  return formatted;
}
export function formatPercentage(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return "N/A";
  }
  return `${value.toFixed(2)}%`;
}
export function formatFinancialDate(value: string | null): string {
  if (!value) {
    return "—";
  }
  const normalized = value.replace(" ", "T").replace(/(\.\d{3})\d+/, "$1");
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(normalized)
      ? `${normalized}T00:00:00Z`
      : normalized.endsWith("Z")
      ? normalized
      : `${normalized}Z`
  );
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  return new Intl.DateTimeFormat("en-GB",
    {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }).format(date);
}
export function formatBillingMonth(year: number,month: number): string {
  return new Intl.DateTimeFormat("en-US",
    {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }
  ).format(new Date(Date.UTC(year, month - 1, 1)));
}
export function getSettlementLabel(status: FinancialSettlementStatus): string {
  switch (status) {
    case "PAID":
      return "Paid";
    case "PARTIALLY_PAID":
      return "Partially paid";
    case "UNPAID":
      return "Unpaid";
    case "CREDIT":
      return "Credit";
    case "NO_DUES":
      return "No dues";
    default:
      return "Unknown";
  }
}