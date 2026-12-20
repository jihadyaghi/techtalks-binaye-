import "server-only";
import {financialIntegrityError} from "@/lib/financial/errors";
import type {
  StatementTransaction,
  StatementTransactionType,
  StatementEntry,
  CalculateLedgerInput,
  CalculateLedgerResult,
} from "./types";

const ZERO = BigInt(0);
const TRANSACTION_ORDER: Record<StatementTransactionType,number> = {
  DUE: 1,
  ADJUSTMENT: 2,
  PAYMENT: 3,
  REVERSAL: 4,
};
function parseCents(value: string): bigint {
  if (!/^-?\d+$/.test(value)) {
    throw financialIntegrityError();
  }
  return BigInt(value);
}
function validateTransaction(transaction: StatementTransaction,amount: bigint): void {
  switch (transaction.type) {
    case "DUE":
      if (amount < ZERO) {
        throw financialIntegrityError();
      }
      break;
    case "ADJUSTMENT":
      break;
    case "PAYMENT":
      if (amount >= ZERO) {
        throw financialIntegrityError();
      }
      break;
    case "REVERSAL":
      if (amount <= ZERO) {
        throw financialIntegrityError();
      }
      break;
    default: throw financialIntegrityError();
  }
}
function compareSourceIds(first: string, second: string): number {
  if (/^\d+$/.test(first) && /^\d+$/.test(second)) {
    const a = BigInt(first);
    const b = BigInt(second);
    if (a < b) return -1;
    if (a > b) return 1;
    return 0;
  }
  return first.localeCompare(second);
}
export function sortStatementTransactions(transactions: StatementTransaction[]): StatementTransaction[] {
  return [...transactions].sort((a, b) => {
    const dateComparison = a.postedAt.localeCompare(b.postedAt);
    if (dateComparison !== 0) {
      return dateComparison;
    }
    const typeComparison = TRANSACTION_ORDER[a.type] - TRANSACTION_ORDER[b.type];
    if (typeComparison !== 0) {
      return typeComparison;
    }
    return compareSourceIds(
      a.sourceId,
      b.sourceId
    );
  });
}
export function calculateStatementLedger(input: CalculateLedgerInput): CalculateLedgerResult {
  const openingBalance = parseCents(input.openingBalanceCents);
  let runningBalance = openingBalance;
  let issuedDues = ZERO;
  let signedAdjustments = ZERO;
  let approvedPayments = ZERO;
  let approvedReversals = ZERO;
  let totalDebits = ZERO;
  let totalCredits = ZERO;
  const entries: StatementEntry[] = [];
  const processedIds = new Set<string>();
  const transactions = sortStatementTransactions(input.transactions);
  for (const transaction of transactions) {
    if (processedIds.has(transaction.id)) {
      throw financialIntegrityError();
    }
    processedIds.add(transaction.id);
    const amount = parseCents(transaction.signedAmountCents);
    validateTransaction(transaction,amount);
    const debit = amount > ZERO ? amount : ZERO;
    const credit = amount < ZERO ? -amount : ZERO;
    totalDebits += debit;
    totalCredits += credit;
    runningBalance += amount;
    switch (transaction.type) {
      case "DUE":
        issuedDues += amount;
        break;
      case "ADJUSTMENT":
        signedAdjustments += amount;
        break;
      case "PAYMENT":
        approvedPayments += -amount;
        break;
      case "REVERSAL":
        approvedReversals += amount;
        break;
    }
    entries.push({
      id: transaction.id,
      sourceId: transaction.sourceId,
      type: transaction.type,
      description: transaction.description,
      postedAt: transaction.postedAt,
      transactionDate: transaction.transactionDate,
      billingMonth: transaction.billingMonth,
      debitCents: debit.toString(),
      creditCents: credit.toString(),
      signedAmountCents: amount.toString(),
      runningBalanceCents: runningBalance.toString(),
      relatedRecordId: transaction.relatedRecordId,
    });
  }
  const netApprovedPayments = approvedPayments - approvedReversals;
  const closingBalance = openingBalance + totalDebits - totalCredits;
  const expectedClosingBalance = openingBalance + issuedDues + signedAdjustments - netApprovedPayments;
  if (closingBalance !== runningBalance || closingBalance !== expectedClosingBalance) {
    throw financialIntegrityError();
  }
  return {
    entries,
    totals: {
      openingBalanceCents: openingBalance.toString(),
      issuedDuesCents: issuedDues.toString(),
      signedAdjustmentsCents: signedAdjustments.toString(),
      approvedPaymentsCents: approvedPayments.toString(),
      approvedReversalsCents: approvedReversals.toString(),
      netApprovedPaymentsCents: netApprovedPayments.toString(),
      totalDebitsCents: totalDebits.toString(),
      totalCreditsCents: totalCredits.toString(),
      closingBalanceCents: closingBalance.toString(),
    },
  };
}