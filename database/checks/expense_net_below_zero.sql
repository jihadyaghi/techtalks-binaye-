-- Binaye: expenses whose approved corrections exceed the original amount (READ ONLY)
--
-- New corrections can no longer bring an expense below zero. This lists approved expenses from before
-- that rule. Nothing is changed. An empty result means there are none.
--
--   mysql -u <user> -p <database> < database/checks/expense_net_below_zero.sql

SELECT e.id AS expense_id,
       e.building_id,
       e.title,
       DATE_FORMAT(e.billing_month, '%Y-%m') AS billing_month,
       e.amount_cents AS original_cents,
       SUM(a.amount_cents) AS approved_corrections_cents,
       e.amount_cents + SUM(a.amount_cents) AS net_cents,
       GROUP_CONCAT(a.id ORDER BY a.id) AS correction_ids
  FROM expenses e
  JOIN expenses a
    ON a.original_expense_id = e.id
   AND a.building_id = e.building_id
   AND a.entry_type = 'ADJUSTMENT'
   AND a.status = 'APPROVED'
 WHERE e.entry_type = 'EXPENSE'
 GROUP BY e.id, e.building_id, e.title, e.billing_month, e.amount_cents
HAVING net_cents < 0
 ORDER BY e.building_id, e.id;
