import "server-only";

import type {
  PoolConnection,
  RowDataPacket,
} from "mysql2/promise";

import {
  getApartmentFinancialSummary,
} from "@/lib/payments/balance-service";

import {
  financialIntegrityError,
} from "@/lib/financial/errors";

import type {
  StatementApartment,
  StatementTransaction,
  StatementTransactionType,
  StatementFinancialPosition,
} from "./types";

// --------------------------------------------------
// Types
// --------------------------------------------------

type TransactionRow = RowDataPacket & {
  source_id: string;
  transaction_type: StatementTransactionType;
  description: string;
  posted_at: string;
  transaction_date: string | null;
  billing_month: string | null;
  origin_date: string | null;
  signed_amount_cents: string;
  related_record_id: string | null;
};

// --------------------------------------------------
// Apartment Information
// --------------------------------------------------

export async function getStatementApartment(
  connection: PoolConnection,
  buildingId: string,
  apartmentId: string
): Promise<StatementApartment | null> {
  const [rows] = await connection.execute<
    (RowDataPacket & {
      id: string;
      building_id: string;
      apartment_number: string;
      floor: string | null;
    })[]
  >(
    `
      SELECT
        CAST(id AS CHAR) AS id,
        CAST(building_id AS CHAR) AS building_id,
        apartment_number,
        CAST(floor_number AS CHAR) AS floor
      FROM apartments
      WHERE id = ?
        AND building_id = ?
      LIMIT 1
    `,
    [apartmentId, buildingId]
  );

  const row = rows[0];

  if (!row) {
    return null;
  }

  return {
    id: row.id,
    buildingId: row.building_id,
    apartmentNumber: row.apartment_number,
    floor: row.floor,
  };
}

// --------------------------------------------------
// Confirmed Financial Transactions
// --------------------------------------------------

// A negative issued due is a credit (docs/BIN-17 and docs/BIN-18, decision 2). It normally comes from a
// supplemental run, but the first run of a month is negative too when corrections approved before it
// exceed that month's expenses. Both are reported as ADJUSTMENT, so DUE entries are never negative.
const CONFIRMED_TRANSACTIONS_SQL = `
  SELECT
    CAST(d.id AS CHAR) AS source_id,

    CASE
      WHEN b.batch_type = 'SUPPLEMENTAL'
        OR d.amount_cents < 0
        THEN 'ADJUSTMENT'
      ELSE 'DUE'
    END AS transaction_type,

    CASE
      WHEN d.amount_cents < 0
        THEN 'Credit from expense corrections'
      WHEN b.batch_type = 'SUPPLEMENTAL'
        THEN 'Supplemental issued dues'
      ELSE 'Monthly issued dues'
    END AS description,

    b.issued_at AS posted_at,

    DATE(b.issued_at) AS transaction_date,

    b.billing_month AS billing_month,

    LEAST(
    DATE(b.issued_at),
    DATE(b.billing_month)
    ) AS origin_date,

    CAST(
      d.amount_cents AS DECIMAL(65, 0)
    ) AS signed_amount_cents,

    CAST(b.id AS CHAR) AS related_record_id

  FROM apartment_dues d

  INNER JOIN dues_batches b
    ON b.id = d.batch_id
    AND b.building_id = d.building_id

  WHERE d.building_id = ?
    AND d.apartment_id = ?
    AND b.status = 'ISSUED'

  UNION ALL

  SELECT
    CAST(p.id AS CHAR) AS source_id,

    p.entry_type AS transaction_type,

    CASE
      WHEN p.entry_type = 'REVERSAL'
        THEN 'Approved payment reversal'
      ELSE 'Approved cash payment'
    END AS description,

    p.reviewed_at AS posted_at,

    p.payment_date AS transaction_date,

    NULL AS billing_month,

    CASE
      WHEN p.entry_type = 'REVERSAL'
        THEN LEAST(
          p.payment_date,
          DATE(p.created_at),
          COALESCE(
            original.payment_date,
            '1000-01-01'
          ),
          COALESCE(
            DATE(original.created_at),
            '1000-01-01'
          )
        )
      ELSE LEAST(
        p.payment_date,
        DATE(p.created_at)
      )
    END AS origin_date,

    CASE
      WHEN p.entry_type = 'REVERSAL'
        THEN CAST(
          SUM(pa.amount_cents)
          AS DECIMAL(65, 0)
        )
      ELSE -CAST(
        SUM(pa.amount_cents)
        AS DECIMAL(65, 0)
      )
    END AS signed_amount_cents,

    CAST(
      p.original_payment_id AS CHAR
    ) AS related_record_id

  FROM payments p

  LEFT JOIN payments original
    ON original.id = p.original_payment_id
    AND original.building_id = p.building_id
    AND original.apartment_id = p.apartment_id

  INNER JOIN payment_allocations pa
    ON pa.payment_id = p.id
    AND pa.building_id = p.building_id
    AND pa.apartment_id = p.apartment_id

  WHERE p.building_id = ?
    AND p.apartment_id = ?
    AND p.status = 'APPROVED'

  GROUP BY
    p.id,
    p.entry_type,
    p.reviewed_at,
    p.payment_date,
    p.original_payment_id,
    p.created_at,
    original.payment_date,
    original.created_at
`;

// --------------------------------------------------
// Shared Query Parameters
// --------------------------------------------------

function transactionParams(
  buildingId: string,
  apartmentId: string
): string[] {
  return [
    buildingId,
    apartmentId,
    buildingId,
    apartmentId,
  ];
}

// --------------------------------------------------
// Opening Balance
// --------------------------------------------------

export async function getOpeningBalance(
  connection: PoolConnection,
  buildingId: string,
  apartmentId: string,
  dateFrom: string
): Promise<string> {
  const [rows] = await connection.execute<
    (RowDataPacket & {
      opening_balance_cents: string;
    })[]
  >(
    `
      SELECT
        CAST(
          COALESCE(
            SUM(t.signed_amount_cents),
            0
          ) AS CHAR
        ) AS opening_balance_cents

      FROM (
        ${CONFIRMED_TRANSACTIONS_SQL}
      ) t

      WHERE t.posted_at < ?
    `,
    [
      ...transactionParams(
        buildingId,
        apartmentId
      ),
      dateFrom,
    ]
  );

  return rows[0]?.opening_balance_cents ?? "0";
}

// --------------------------------------------------
// Statement Transactions
// --------------------------------------------------

export async function listStatementTransactions(
  connection: PoolConnection,
  buildingId: string,
  apartmentId: string,
  dateFrom: string,
  dateToExclusive: string
): Promise<StatementTransaction[]> {
  const [rows] = await connection.execute<
    TransactionRow[]
  >(
    `
      SELECT
        t.source_id,
        t.transaction_type,
        t.description,

        DATE_FORMAT(
          t.posted_at,
          '%Y-%m-%d %H:%i:%s.%f'
        ) AS posted_at,

        DATE_FORMAT(
          t.transaction_date,
          '%Y-%m-%d'
        ) AS transaction_date,

        DATE_FORMAT(
          t.billing_month,
          '%Y-%m-%d'
        ) AS billing_month,

        DATE_FORMAT(
          t.origin_date,
          '%Y-%m-%d'
        ) AS origin_date,

        CAST(
          t.signed_amount_cents AS CHAR
        ) AS signed_amount_cents,

        t.related_record_id

      FROM (
        ${CONFIRMED_TRANSACTIONS_SQL}
      ) t

      WHERE t.posted_at >= ?
        AND t.posted_at < ?

      ORDER BY
        t.posted_at ASC,

        CASE t.transaction_type
          WHEN 'DUE' THEN 1
          WHEN 'ADJUSTMENT' THEN 2
          WHEN 'PAYMENT' THEN 3
          WHEN 'REVERSAL' THEN 4
          ELSE 5
        END ASC,

        CAST(t.source_id AS UNSIGNED) ASC
    `,
    [
      ...transactionParams(
        buildingId,
        apartmentId
      ),
      dateFrom,
      dateToExclusive,
    ]
  );

  return rows.map((row) => ({
    id: `${row.transaction_type}:${row.source_id}`,

    sourceId: row.source_id,

    type: row.transaction_type,

    description: row.description,

    postedAt: row.posted_at,

    transactionDate: row.transaction_date,

    billingMonth: row.billing_month,

    originDate: row.origin_date ?? undefined,

    signedAmountCents: row.signed_amount_cents,

    relatedRecordId: row.related_record_id,
  }));
}

// --------------------------------------------------
// Current Apartment Financial Position
// --------------------------------------------------

export async function getCurrentStatementPosition(
  connection: PoolConnection,
  buildingId: string,
  apartmentId: string
): Promise<StatementFinancialPosition | null> {
  const summary =
    await getApartmentFinancialSummary(
      connection,
      buildingId,
      apartmentId
    );

  if (!summary) {
    return null;
  }

  const zero = BigInt(0);

  const totalIssued = BigInt(
    summary.totalIssuedCents
  );

  const totalNetPayments = BigInt(
    summary.totalConfirmedPaidCents
  );

  const balance = BigInt(
    summary.balanceCents
  );

  // Verify financial consistency.

  if (totalIssued - totalNetPayments !== balance) {
    throw financialIntegrityError();
  }

  const outstanding =
    balance > zero ? balance : zero;

  const availableCredit =
    balance < zero ? -balance : zero;

  return {
    totalIssuedDuesCents:
      totalIssued.toString(),

    totalNetPaymentsCents:
      totalNetPayments.toString(),

    balanceCents:
      balance.toString(),

    outstandingCents:
      outstanding.toString(),

    availableCreditCents:
      availableCredit.toString(),

    settlementStatus:
      summary.dues.length === 0 &&
      balance === zero
        ? "NO_DUES"
        : summary.settlementStatus,
  };
}