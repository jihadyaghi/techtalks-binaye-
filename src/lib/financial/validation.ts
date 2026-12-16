import "server-only";
import { invalid } from "./errors";
import type {FinancialPeriod,FinancialActivityType,FinancialActivityFilters,} from "./types";
import {isValidCalendarDate} from "@/lib/payments/validation";

const ACTIVITY_TYPES: readonly FinancialActivityType[] = [
  "EXPENSE_CREATED",
  "EXPENSE_APPROVED",
  "EXPENSE_REJECTED",
  "EXPENSE_ADJUSTMENT",
  "DUES_DRAFT_CREATED",
  "DUES_ISSUED",
  "DUES_REJECTED",
  "PAYMENT_RECORDED",
  "PAYMENT_APPROVED",
  "PAYMENT_REJECTED",
  "PAYMENT_REVERSAL",
];
const MIN_YEAR = 2000;
const MAX_YEAR = 2099;
const MAX_PAGE = 10000;
const MAX_PAGE_SIZE = 100;
function readParam(params: URLSearchParams,key: string): string | undefined {
  const values = params.getAll(key);
  if (values.length > 1) {
    throw invalid(`Duplicate query parameter: ${key}.`, "VALIDATION_ERROR",
      {
        [key]: "Provide only one value.",
      }
    );
  }
  return values[0]?.trim() || undefined;
}
function parseInteger(value: string | undefined,field: string,defaultValue: number,min: number,max: number): number {
  if (value === undefined) {
    return defaultValue;
  }
  if (!/^\d+$/.test(value)) {
    throw invalid(`${field} must be a valid integer.`, "VALIDATION_ERROR",
      {
        [field]: "Enter a valid integer.",
      }
    );
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    throw invalid(`${field} must be between ${min} and ${max}.`, "VALIDATION_ERROR",
      {
        [field]: `Choose a value between ${min} and ${max}.`,
      }
    );
  }
  return parsed;
}
function formatMonth(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}-01`;
}
export function parseFinancialPeriod(params: URLSearchParams,now = new Date()): FinancialPeriod {
  const year = parseInteger(
    readParam(params, "year"),
    "year",
    now.getUTCFullYear(),
    MIN_YEAR,
    MAX_YEAR
  );
  const month = parseInteger(
    readParam(params, "month"),
    "month",
    now.getUTCMonth() + 1,
    1,
    12
  );
  const billingMonth = formatMonth(year, month);
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  return {
    year,
    month,
    billingMonth,
    dateFrom: billingMonth,
    dateToExclusive: formatMonth(
      nextYear,
      nextMonth
    ),
  };
}
function parseOptionalDate(value: string | undefined,field: string): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (!isValidCalendarDate(value)) {
    throw invalid(`${field} must be a valid calendar date.`, "VALIDATION_ERROR",
      {
        [field]: "Use YYYY-MM-DD format.",
      }
    );
  }
  return value;
}
export function parseFinancialDateRange(params: URLSearchParams): {
  dateFrom?: string;
  dateToExclusive?: string;
} {
  const dateFrom = parseOptionalDate(readParam(params, "dateFrom"), "dateFrom");
  const dateToExclusive = parseOptionalDate(readParam(params, "dateToExclusive"), "dateToExclusive");
  if (dateFrom && dateToExclusive && dateFrom >= dateToExclusive) {
    throw invalid("The end date must be after the start date.", "INVALID_DATE_RANGE",
      {
        dateToExclusive:
          "Choose a date after the start date.",
      }
    );
  }
  return {
    dateFrom,
    dateToExclusive,
  };
}
export function parseFinancialPagination(params: URLSearchParams): {
  page: number;
  pageSize: number;
} {
  return {
    page: parseInteger(
      readParam(params, "page"),
      "page",
      1,
      1,
      MAX_PAGE
    ),
    pageSize: parseInteger(
      readParam(params, "pageSize"),
      "pageSize",
      20,
      1,
      MAX_PAGE_SIZE
    ),
  };
}
export function parseFinancialActivityFilters(params: URLSearchParams): FinancialActivityFilters {
  const dateRange = parseFinancialDateRange(params);
  const pagination = parseFinancialPagination(params);
  const rawType = readParam(params, "type");
  let type: FinancialActivityType | undefined;

  if (rawType) {
    const normalized = rawType.toUpperCase();
    if (!(ACTIVITY_TYPES as readonly string[]).includes(normalized)) {
      throw invalid("Invalid financial activity type.", "VALIDATION_ERROR",
        {
          type: "Choose a valid activity type.",
        }
      );
    }
    type = normalized as FinancialActivityType;
  }
  return {
    ...dateRange,
    ...pagination,
    type,
  };
}
export function parseOptionalApartmentId(params: URLSearchParams): string | undefined {
  const apartmentId = readParam(params, "apartmentId");
  if (apartmentId === undefined) {
    return undefined;
  }
  if (!/^[1-9]\d{0,19}$/.test(apartmentId) || BigInt(apartmentId) > BigInt("18446744073709551615")) {
    throw invalid("Invalid apartment ID.", "INVALID_APARTMENT_ID",
      {
        apartmentId: "Choose a valid apartment.",
      }
    );
  }
  return apartmentId;
}