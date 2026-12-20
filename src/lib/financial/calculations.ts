import "server-only";

import { financialIntegrityError } from "./errors";

import type {
  FinancialApartmentRow,
  BuildingFinancialPosition,
  SettlementStatistics,
} from "./types";

export function calculateBuildingPosition(
  apartments: FinancialApartmentRow[]
): BuildingFinancialPosition {
  let totalIssued = BigInt(0);
  let totalNetPayments = BigInt(0);
  let totalOutstanding = BigInt(0);
  let totalCredits = BigInt(0);

  const zero = BigInt(0);

  for (const apartment of apartments) {
    const issued = BigInt(
      apartment.totalIssuedCents
    );

    const paid = BigInt(
      apartment.totalConfirmedPaidCents
    );

    const balance = BigInt(
      apartment.balanceCents
    );

    if (issued - paid !== balance) {
      throw financialIntegrityError();
    }

    totalIssued += issued;
    totalNetPayments += paid;

    if (balance > zero) {
      totalOutstanding += balance;
    }

    if (balance < zero) {
      totalCredits += -balance;
    }
  }

  const netReceivable =
    totalOutstanding - totalCredits;

  if (
    totalIssued - totalNetPayments !==
    netReceivable
  ) {
    throw financialIntegrityError();
  }

  return {
    totalIssuedDuesCents: totalIssued.toString(),
    totalNetPaymentsCents: totalNetPayments.toString(),
    totalOutstandingCents: totalOutstanding.toString(),
    totalCreditsCents: totalCredits.toString(),
    netReceivableCents: netReceivable.toString(),
  };
}

export function calculateSettlementStatistics(
  apartments: FinancialApartmentRow[]
): SettlementStatistics {
  const statistics: SettlementStatistics = {
    paid: 0,
    partiallyPaid: 0,
    unpaid: 0,
    credit: 0,
    noDues: 0,
  };

  for (const apartment of apartments) {
    switch (apartment.settlementStatus) {
      case "PAID":
        statistics.paid++;
        break;

      case "PARTIALLY_PAID":
        statistics.partiallyPaid++;
        break;

      case "UNPAID":
        statistics.unpaid++;
        break;

      case "CREDIT":
        statistics.credit++;
        break;

      case "NO_DUES":
        statistics.noDues++;
        break;

      default:
        throw financialIntegrityError();
    }
  }

  return statistics;
}