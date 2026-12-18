import "server-only";

import type {
  StatementEntry,
  StatementTransaction,
  StatementFinancialPosition,
  ResidentStatementFinancialPosition,
} from "./types";

import type {
  ResidentSettlementStatus,
} from "@/lib/financial/types";

export function getResidentSettlementStatus(
  balanceCents: string
): ResidentSettlementStatus {
  const balance = BigInt(balanceCents);

  if (balance > BigInt(0)) {
    return "OUTSTANDING";
  }

  if (balance < BigInt(0)) {
    return "CREDIT";
  }

  return "SETTLED";
}

export function protectResidentFinancialPosition(
  position: StatementFinancialPosition
): ResidentStatementFinancialPosition {
  return {
    ...position,

    totalIssuedDuesCents: null,

    totalNetPaymentsCents: null,

    settlementStatus:
      getResidentSettlementStatus(
        position.balanceCents
      ),
  };
}

export function protectResidentStatementTransactions(
  transactions: StatementTransaction[],
  authorizedFrom: string
): StatementTransaction[] {
  const visible: StatementTransaction[] = [];

  const historicalAdjustments =
    new Map<string, bigint>();

  for (const transaction of transactions) {
    const isHistorical =
      !transaction.originDate ||
      transaction.originDate < authorizedFrom;

    if (!isHistorical) {
      visible.push(transaction);
      continue;
    }

    const day = transaction.postedAt.slice(0, 10);

    const previous =
      historicalAdjustments.get(day) ?? BigInt(0);

    historicalAdjustments.set(
      day,
      previous + BigInt(
        transaction.signedAmountCents
      )
    );
  }

  for (const [day, amount] of historicalAdjustments) {
    if (amount === BigInt(0)) {
      continue;
    }

    visible.push({
      id: `historical-adjustment:${day}`,
      sourceId: `historical-adjustment:${day}`,
      type: "ADJUSTMENT",
      description: "Previous balance adjustment",
      postedAt: `${day} 23:59:59.999999`,
      transactionDate: null,
      billingMonth: null,
      signedAmountCents: amount.toString(),
      relatedRecordId: null,
    });
  }

  return visible;
}

export function protectResidentStatementEntries(
  entries: StatementEntry[]
): StatementEntry[] {
  return entries.map((entry, index) => ({
    ...entry,
    id: `statement-entry:${index + 1}`,
    sourceId: `statement-entry:${index + 1}`,
    relatedRecordId: null,
    transactionDate: null,
    billingMonth: null,
  }));
}