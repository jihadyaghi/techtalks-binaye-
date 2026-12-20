-- Binaye: default expense categories for buildings that have none
--
-- Depends on:
-- 002_building_creation_approval.sql (expense_categories)
--
-- Default categories are created when a building request is approved. Listing categories used to create
-- them as well; it no longer writes anything, so a building that was never given default categories
-- (for example one inserted before the approval workflow existed) needs them added here.
--
-- Rules:
-- 1. Only buildings without any default category are touched.
-- 2. An existing category with the same name is kept as it is, custom or not.
-- 3. Nothing is updated, merged or deleted. Safe to run any number of times.
--
-- Keep this list identical to DEFAULT_EXPENSE_CATEGORIES in src/lib/buildings/categories.ts
-- (tests/expenses/categories.test.ts compares them).

INSERT INTO `expense_categories` (`building_id`, `name`, `is_default`, `is_active`)
SELECT b.`id`, d.`name`, 1, 1
FROM `buildings` b
CROSS JOIN (
  SELECT 'Electricity' AS `name`
  UNION ALL SELECT 'Water'
  UNION ALL SELECT 'Generator'
  UNION ALL SELECT 'Elevator'
  UNION ALL SELECT 'Cleaning'
  UNION ALL SELECT 'Maintenance'
  UNION ALL SELECT 'Security'
  UNION ALL SELECT 'Common Area Expenses'
  UNION ALL SELECT 'Other'
) d
LEFT JOIN (
  SELECT DISTINCT `building_id` FROM `expense_categories` WHERE `is_default` = 1
) seeded ON seeded.`building_id` = b.`id`
LEFT JOIN `expense_categories` existing
  ON existing.`building_id` = b.`id`
  AND existing.`name` = CONVERT(d.`name` USING utf8mb4) COLLATE utf8mb4_0900_ai_ci
WHERE seeded.`building_id` IS NULL
  AND existing.`id` IS NULL;
