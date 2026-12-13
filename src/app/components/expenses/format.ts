export function formatMoney(centsValue: string, currencyCode: string) {
  const cents = BigInt(centsValue);
  const negative = cents < BigInt(0);
  const absolute = negative ? -cents : cents;
  const whole = absolute / BigInt(100);
  const fraction = String(absolute % BigInt(100)).padStart(2, "0");
  const grouped = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  try { return `${negative ? "−" : ""}${new Intl.NumberFormat(undefined, { style: "currency", currency: currencyCode, minimumFractionDigits: 2, maximumFractionDigits: 2 }).formatToParts(0).find(part => part.type === "currency")?.value ?? currencyCode} ${grouped}.${fraction}`; }
  catch { return `${negative ? "−" : ""}${currencyCode} ${grouped}.${fraction}`; }
}

export function currentMonth() { return new Date().toISOString().slice(0, 7); }
export function today() { return new Date().toISOString().slice(0, 10); }

export async function apiRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, cache: "no-store", headers: { "content-type": "application/json", ...init?.headers } });
  const result = await response.json() as { success?: boolean; data?: T; error?: { message?: string } };
  if (!response.ok || !result.success) throw new Error(result.error?.message ?? "The request could not be completed.");
  return result.data as T;
}
