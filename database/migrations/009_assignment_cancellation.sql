-- Binaye: Apartment assignment cancellation
--
-- Depends on:
-- 004_apartment_assignments.sql
--
-- Business rules:
-- 1. Only upcoming assignments may be cancelled.
-- 2. Cancelled assignments are never deleted.
-- 3. Cancellation requires an actor and a reason.
-- 4. Cancelled assignments do not grant resident access.
-- 5. Cancelled assignments do not participate in overlap checks.
-- 6. Original assignment dates remain unchanged.

ALTER TABLE `apartment_assignments`

  ADD COLUMN `cancelled_at`
    datetime(3) DEFAULT NULL
    AFTER `ended_at`,

  ADD COLUMN `cancelled_by`
    bigint unsigned DEFAULT NULL
    AFTER `cancelled_at`,

  ADD COLUMN `cancellation_reason`
    varchar(500) DEFAULT NULL
    AFTER `cancelled_by`,

  ADD KEY `idx_assignment_cancelled_by`
    (`cancelled_by`),

  ADD KEY `idx_assignment_user_cancelled_dates`
    (`user_id`, `cancelled_at`, `start_date`, `end_date`),

  ADD KEY `idx_assignment_apartment_cancelled_dates`
    (
      `apartment_id`,
      `assignment_type`,
      `cancelled_at`,
      `start_date`,
      `end_date`
    ),

  ADD CONSTRAINT `fk_assignment_cancelled_by`
    FOREIGN KEY (`cancelled_by`)
    REFERENCES `users` (`id`)
    ON DELETE RESTRICT,

  ADD CONSTRAINT `chk_assignment_cancellation`
    CHECK (
      (
        `cancelled_at` IS NULL
        AND `cancelled_by` IS NULL
        AND `cancellation_reason` IS NULL
      )
      OR
      (
        `cancelled_at` IS NOT NULL
        AND `cancelled_by` IS NOT NULL
        AND `cancellation_reason` IS NOT NULL
        AND CHAR_LENGTH(TRIM(`cancellation_reason`)) > 0
        AND DATE(`cancelled_at`) < `start_date`
      )
    );