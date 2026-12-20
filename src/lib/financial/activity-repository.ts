import "server-only";
import type {PoolConnection,RowDataPacket} from "mysql2/promise";
import type {
  FinancialActivity,
  FinancialActivityFilters,
  FinancialActivityResult,
  FinancialActivityStatus,
  FinancialActivityType,
} from "./types";

type ActivityRow = RowDataPacket & {
  record_id: string;
  building_id: string;
  apartment_id: string | null;
  activity_type: FinancialActivityType;
  status: FinancialActivityStatus;
  title: string;
  description: string | null;
  amount_cents: string | null;
  occurred_at: string;
};
const ACTIVITY_QUERY = `
  SELECT
    e.id AS record_id,
    e.building_id,
    NULL AS apartment_id,
    'EXPENSE_CREATED' AS activity_type,
    'PENDING' AS status,
    e.title,
    e.description,
    e.amount_cents,
    e.created_at AS occurred_at
  FROM expenses e
  WHERE e.building_id = ?
  UNION ALL
  SELECT
    e.id,
    e.building_id,
    NULL,
    CASE
      WHEN e.status = 'REJECTED'
        THEN 'EXPENSE_REJECTED'
      WHEN e.entry_type = 'ADJUSTMENT'
        THEN 'EXPENSE_ADJUSTMENT'
      ELSE 'EXPENSE_APPROVED'
    END,
    e.status,
    e.title,
    CASE
      WHEN e.status = 'REJECTED'
        THEN e.rejection_reason
      WHEN e.entry_type = 'ADJUSTMENT'
        THEN e.correction_reason
      ELSE e.description
    END,
    e.amount_cents,
    e.reviewed_at
  FROM expenses e
  WHERE e.building_id = ?
    AND e.status IN ('APPROVED', 'REJECTED')
    AND e.reviewed_at IS NOT NULL
  UNION ALL
  SELECT
    b.id,
    b.building_id,
    NULL,
    'DUES_DRAFT_CREATED',
    'DRAFT',
    CASE
      WHEN b.batch_type = 'SUPPLEMENTAL'
        THEN 'Supplemental dues draft created'
      ELSE 'Monthly dues draft created'
    END,
    CONCAT(
      'Billing month: ',
      DATE_FORMAT(b.billing_month, '%Y-%m')
    ),
    b.total_cents,
    b.created_at
  FROM dues_batches b
  WHERE b.building_id = ?
  UNION ALL
  SELECT
    b.id,
    b.building_id,
    NULL,
    'DUES_ISSUED',
    'ISSUED',
    CASE
      WHEN b.batch_type = 'SUPPLEMENTAL'
        THEN 'Supplemental dues issued'
      ELSE 'Monthly dues issued'
    END,
    CONCAT(
      'Billing month: ',
      DATE_FORMAT(b.billing_month, '%Y-%m')
    ),
    b.total_cents,
    b.issued_at
  FROM dues_batches b
  WHERE b.building_id = ?
    AND b.status = 'ISSUED'
    AND b.issued_at IS NOT NULL
  UNION ALL
  SELECT
    b.id,
    b.building_id,
    NULL,
    'DUES_REJECTED',
    'REJECTED',
    'Dues draft rejected',
    b.rejection_reason,
    b.total_cents,
    b.rejected_at
  FROM dues_batches b
  WHERE b.building_id = ?
    AND b.status = 'REJECTED'
    AND b.rejected_at IS NOT NULL
  UNION ALL
  SELECT
    p.id,
    p.building_id,
    p.apartment_id,
    'PAYMENT_RECORDED',
    'PENDING',
    CASE
      WHEN p.entry_type = 'REVERSAL'
        THEN 'Payment reversal recorded'
      ELSE 'Cash payment recorded'
    END,
    p.notes,
    p.amount_cents,
    p.created_at
  FROM payments p
  WHERE p.building_id = ?
  UNION ALL
  SELECT
    p.id,
    p.building_id,
    p.apartment_id,
    CASE
      WHEN p.status = 'REJECTED'
        THEN 'PAYMENT_REJECTED'
      WHEN p.entry_type = 'REVERSAL'
        THEN 'PAYMENT_REVERSAL'
      ELSE 'PAYMENT_APPROVED'
    END,
    p.status,
    CASE
      WHEN p.status = 'REJECTED'
        AND p.entry_type = 'REVERSAL'
        THEN 'Payment reversal rejected'
      WHEN p.status = 'REJECTED'
        THEN 'Payment rejected'
      WHEN p.entry_type = 'REVERSAL'
        THEN 'Payment reversal approved'
      ELSE 'Cash payment approved'
    END,
    CASE
      WHEN p.status = 'REJECTED'
        THEN p.rejection_reason
      WHEN p.entry_type = 'REVERSAL'
        THEN p.correction_reason
      ELSE p.approval_reason
    END,
    p.amount_cents,
    p.reviewed_at
  FROM payments p
  WHERE p.building_id = ?
    AND p.status IN ('APPROVED', 'REJECTED')
    AND p.reviewed_at IS NOT NULL
`;
function buildActivityFilters(filters: FinancialActivityFilters): {
  whereClause: string;
  parameters: string[];
} {
  const conditions: string[] = ["activity.occurred_at IS NOT NULL"];
  const parameters: string[] = [];
  if (filters.dateFrom) {
    conditions.push("activity.occurred_at >= ?");
    parameters.push(filters.dateFrom);
  }
  if (filters.dateToExclusive) {
    conditions.push("activity.occurred_at < ?");
    parameters.push(filters.dateToExclusive);
  }
  if (filters.type) {
    conditions.push("activity.activity_type = ?");
    parameters.push(filters.type);
  }
  return {
    whereClause: `WHERE ${conditions.join(" AND ")}`,
    parameters,
  };
}
function mapActivityRow(row: ActivityRow): FinancialActivity {
  return {
    id: `${row.activity_type}:${row.record_id}`,
    recordId: row.record_id,
    buildingId: row.building_id,
    apartmentId: row.apartment_id,
    type: row.activity_type,
    status: row.status,
    title: row.title,
    description: row.description,
    amountCents: row.amount_cents,
    occurredAt: row.occurred_at,
    href: null,
  };
}
export async function listFinancialActivity(connection: PoolConnection,buildingId: string,filters: FinancialActivityFilters): Promise<FinancialActivityResult> {
  const { page, pageSize } = filters;
  if (!Number.isSafeInteger(page) || page < 1 || page > 10000 || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 100) {
    throw new RangeError("Invalid activity pagination");
  }
  const offset = (page - 1) * pageSize;
  const { whereClause, parameters } = buildActivityFilters(filters);
  const buildingParameters = Array<string>(7).fill(buildingId);
  const queryParameters = [
    ...buildingParameters,
    ...parameters,
  ];
  const [countRows] = await connection.execute<
    (RowDataPacket & {
      total: number;
    })[]>(
    `
      SELECT COUNT(*) AS total
      FROM (
        ${ACTIVITY_QUERY}
      ) AS activity
      ${whereClause}
    `,
    queryParameters
  );
  const [rows] = await connection.execute<ActivityRow[]>(
    `
      SELECT
        CAST(activity.record_id AS CHAR)
          AS record_id,
        CAST(activity.building_id AS CHAR)
          AS building_id,
        CAST(activity.apartment_id AS CHAR)
          AS apartment_id,
        activity.activity_type,
        activity.status,
        activity.title,
        activity.description,
        CAST(activity.amount_cents AS CHAR)
          AS amount_cents,
        DATE_FORMAT(
          activity.occurred_at,
          '%Y-%m-%d %H:%i:%s.%f'
        ) AS occurred_at
      FROM (
        ${ACTIVITY_QUERY}
      ) AS activity
      ${whereClause}
      ORDER BY
        activity.occurred_at DESC,
        activity.activity_type ASC,
        activity.record_id DESC
      LIMIT ? OFFSET ?
    `,
    [
      ...queryParameters,
      pageSize,
      offset,
    ]
  );
  return {
    items: rows.map(mapActivityRow),
    page,
    pageSize,
    total: Number(countRows[0]?.total ?? 0),
  };
}