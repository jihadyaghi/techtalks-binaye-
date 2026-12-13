-- Migration: 007_monthly_dues
-- Project: Binaye — Sprint 4, Task 02 (BIN-17): Monthly Dues Calculation & Issuance
--
-- Depends on:
--   001 users, buildings          003 apartments
--   005 share_versions (UNIQUE (id, building_id)), apartments UNIQUE (id, building_id)
--   006 expenses (UNIQUE (id, building_id))  -- Task 01, Shared Expense Management
--
-- How it fits together
--   dues_batches         one dues run for a building and billing month. DRAFT -> ISSUED | REJECTED.
--                        The first run issued for a month is REGULAR; any later run for the same month
--                        is SUPPLEMENTAL (late expenses or signed adjustments). sequence_number counts
--                        every run for the month, rejected ones included.
--   dues_batch_expenses  the exact approved expense entries billed by a run, with their amounts frozen.
--   apartment_dues       one row per apartment per run: the frozen share percentage and the amount in cents.
--                        Payment Management (BIN-18) references apartment_dues(id, building_id).
--
-- Rules enforced here (the backend enforces them too)
--   * money is stored as signed integer cents (BIGINT), never floating point
--   * one open DRAFT per building at a time (uq_dues_one_draft_per_building)
--   * an expense entry can be billed by only one DRAFT/ISSUED run (uq_dues_expense_billed_once);
--     rejecting a draft sets billed_expense_id to NULL so the expense can be billed again
--   * every expense and apartment in a run belongs to the run's building (composite foreign keys)
--   * the share version used by a run belongs to the same building
--   * issued runs are never updated or deleted by the application

CREATE TABLE IF NOT EXISTS dues_batches (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  building_id       BIGINT UNSIGNED NOT NULL,
  billing_month     DATE NOT NULL,
  sequence_number   INT UNSIGNED NOT NULL,
  batch_type        ENUM('REGULAR','SUPPLEMENTAL') NOT NULL,
  status            ENUM('DRAFT','ISSUED','REJECTED') NOT NULL DEFAULT 'DRAFT',
  share_version_id  BIGINT UNSIGNED NOT NULL,
  total_cents       BIGINT NOT NULL,
  expense_count     INT UNSIGNED NOT NULL,
  apartment_count   INT UNSIGNED NOT NULL,
  due_date          DATE NOT NULL,
  notes             VARCHAR(1000) NULL,
  created_by        BIGINT UNSIGNED NOT NULL,
  created_at        DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  issued_by         BIGINT UNSIGNED NULL,
  issued_at         DATETIME(3) NULL,
  rejected_by       BIGINT UNSIGNED NULL,
  rejected_at       DATETIME(3) NULL,
  rejection_reason  VARCHAR(2000) NULL,
  updated_at        DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  -- Equals building_id only while the run is a DRAFT, so a building can hold one draft at a time.
  draft_building_id BIGINT UNSIGNED GENERATED ALWAYS AS (CASE WHEN status = 'DRAFT' THEN building_id ELSE NULL END) STORED,

  PRIMARY KEY (id),
  UNIQUE KEY uq_dues_batch_sequence (building_id, billing_month, sequence_number),
  UNIQUE KEY uq_dues_one_draft_per_building (draft_building_id),
  UNIQUE KEY uq_dues_batch_building (id, building_id),
  KEY ix_dues_batch_building_status (building_id, status, billing_month),
  KEY fk_dues_batch_share_version (share_version_id, building_id),
  KEY fk_dues_batch_created_by (created_by),
  KEY fk_dues_batch_issued_by (issued_by),
  KEY fk_dues_batch_rejected_by (rejected_by),

  CONSTRAINT fk_dues_batch_building      FOREIGN KEY (building_id)                   REFERENCES buildings (id)                       ON DELETE RESTRICT,
  CONSTRAINT fk_dues_batch_share_version FOREIGN KEY (share_version_id, building_id) REFERENCES share_versions (id, building_id)      ON DELETE RESTRICT,
  CONSTRAINT fk_dues_batch_created_by    FOREIGN KEY (created_by)                    REFERENCES users (id)                           ON DELETE RESTRICT,
  CONSTRAINT fk_dues_batch_issued_by     FOREIGN KEY (issued_by)                     REFERENCES users (id)                           ON DELETE RESTRICT,
  CONSTRAINT fk_dues_batch_rejected_by   FOREIGN KEY (rejected_by)                   REFERENCES users (id)                           ON DELETE RESTRICT,

  CONSTRAINT chk_dues_batch_month_first_day CHECK (DAYOFMONTH(billing_month) = 1),
  CONSTRAINT chk_dues_batch_sequence        CHECK (sequence_number >= 1),
  CONSTRAINT chk_dues_batch_counts          CHECK (expense_count >= 1 AND apartment_count >= 1),
  CONSTRAINT chk_dues_batch_due_date        CHECK (due_date >= billing_month),
  CONSTRAINT chk_dues_batch_state CHECK (
    (status = 'DRAFT'    AND issued_by IS NULL     AND issued_at IS NULL     AND rejected_by IS NULL     AND rejected_at IS NULL     AND rejection_reason IS NULL) OR
    (status = 'ISSUED'   AND issued_by IS NOT NULL AND issued_at IS NOT NULL AND rejected_by IS NULL     AND rejected_at IS NULL     AND rejection_reason IS NULL) OR
    (status = 'REJECTED' AND issued_by IS NULL     AND issued_at IS NULL     AND rejected_by IS NOT NULL AND rejected_at IS NOT NULL AND rejection_reason IS NOT NULL)
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS dues_batch_expenses (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  batch_id          BIGINT UNSIGNED NOT NULL,
  building_id       BIGINT UNSIGNED NOT NULL,
  expense_id        BIGINT UNSIGNED NOT NULL,
  -- Signed: ADJUSTMENT entries may be negative (credits).
  amount_cents      BIGINT NOT NULL,
  -- = expense_id while the run is DRAFT or ISSUED; NULL once the draft is rejected.
  billed_expense_id BIGINT UNSIGNED NULL,

  PRIMARY KEY (id),
  UNIQUE KEY uq_dues_batch_expense (batch_id, expense_id),
  UNIQUE KEY uq_dues_expense_billed_once (billed_expense_id),
  KEY fk_dues_expense_batch (batch_id, building_id),
  KEY fk_dues_expense_expense (expense_id, building_id),

  CONSTRAINT fk_dues_expense_batch   FOREIGN KEY (batch_id, building_id)   REFERENCES dues_batches (id, building_id) ON DELETE RESTRICT,
  CONSTRAINT fk_dues_expense_expense FOREIGN KEY (expense_id, building_id) REFERENCES expenses (id, building_id)     ON DELETE RESTRICT,
  CONSTRAINT chk_dues_expense_billed CHECK (billed_expense_id IS NULL OR billed_expense_id = expense_id),
  CONSTRAINT chk_dues_expense_amount CHECK (amount_cents <> 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS apartment_dues (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  batch_id         BIGINT UNSIGNED NOT NULL,
  building_id      BIGINT UNSIGNED NOT NULL,
  apartment_id     BIGINT UNSIGNED NOT NULL,
  -- Frozen copies, so history never changes when apartments or shares change later.
  apartment_number VARCHAR(50) NOT NULL,
  share_percentage DECIMAL(7,4) NOT NULL,
  -- Signed: a supplemental run with a net credit gives negative amounts.
  amount_cents     BIGINT NOT NULL,

  PRIMARY KEY (id),
  UNIQUE KEY uq_apartment_dues_batch_apartment (batch_id, apartment_id),
  UNIQUE KEY uq_apartment_dues_building (id, building_id),
  KEY ix_apartment_dues_apartment (building_id, apartment_id),
  KEY fk_apartment_dues_batch (batch_id, building_id),
  KEY fk_apartment_dues_apartment (apartment_id, building_id),

  CONSTRAINT fk_apartment_dues_batch     FOREIGN KEY (batch_id, building_id)     REFERENCES dues_batches (id, building_id) ON DELETE RESTRICT,
  CONSTRAINT fk_apartment_dues_apartment FOREIGN KEY (apartment_id, building_id) REFERENCES apartments (id, building_id)   ON DELETE RESTRICT,
  CONSTRAINT chk_apartment_dues_share    CHECK (share_percentage >= 0 AND share_percentage <= 100)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
