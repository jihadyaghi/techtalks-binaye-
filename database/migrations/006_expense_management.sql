-- Sprint 04: Shared Expense Management
-- Extends the existing expense categories schema
-- and creates the expense management tables.

-- Ensure compatibility with the expense_categories
-- table created in migration 002.
ALTER TABLE expense_categories
ADD UNIQUE KEY uq_expense_category_building (id, building_id);

CREATE TABLE IF NOT EXISTS expense_categories (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  building_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(100) NOT NULL,
  is_default TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  PRIMARY KEY (id),

  UNIQUE KEY uq_expense_category_name (building_id, name),
  UNIQUE KEY uq_expense_category_building (id, building_id),

  CONSTRAINT fk_expense_category_building
    FOREIGN KEY (building_id)
    REFERENCES buildings(id)
    ON DELETE RESTRICT,

  CONSTRAINT fk_expense_category_creator
    FOREIGN KEY (created_by)
    REFERENCES users(id)
    ON DELETE RESTRICT

) ENGINE=InnoDB
DEFAULT CHARSET=utf8mb4
COLLATE=utf8mb4_0900_ai_ci;


-- ============================================
-- EXPENSES
-- ============================================

CREATE TABLE IF NOT EXISTS expenses (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  building_id BIGINT UNSIGNED NOT NULL,
  category_id BIGINT UNSIGNED NOT NULL,
  title VARCHAR(200) NOT NULL,
  description TEXT NULL,
  amount_cents BIGINT NOT NULL,
  expense_date DATE NOT NULL,
  billing_month DATE NOT NULL,

  entry_type ENUM(
    'EXPENSE',
    'ADJUSTMENT'
  ) NOT NULL DEFAULT 'EXPENSE',

  original_expense_id BIGINT UNSIGNED NULL,
  correction_reason TEXT NULL,

  status ENUM(
    'PENDING',
    'APPROVED',
    'REJECTED'
  ) NOT NULL DEFAULT 'PENDING',

  created_by BIGINT UNSIGNED NOT NULL,
  reviewed_by BIGINT UNSIGNED NULL,
  reviewed_at DATETIME(3) NULL,
  rejection_reason TEXT NULL,

  created_at DATETIME(3) NOT NULL
    DEFAULT CURRENT_TIMESTAMP(3),

  updated_at DATETIME(3) NOT NULL
    DEFAULT CURRENT_TIMESTAMP(3)
    ON UPDATE CURRENT_TIMESTAMP(3),

  PRIMARY KEY (id),

  UNIQUE KEY uq_expense_building_id (id, building_id),

  KEY ix_expense_building_month_status (
    building_id,
    billing_month,
    status
  ),

  KEY ix_expense_building_category (
    building_id,
    category_id
  ),

  KEY ix_expense_building_title (
    building_id,
    title
  ),

  KEY ix_expense_original (
    original_expense_id,
    building_id
  ),

  CONSTRAINT fk_expense_building
    FOREIGN KEY (building_id)
    REFERENCES buildings(id)
    ON DELETE RESTRICT,

  CONSTRAINT fk_expense_category_building
    FOREIGN KEY (category_id, building_id)
    REFERENCES expense_categories(id, building_id)
    ON DELETE RESTRICT,

  CONSTRAINT fk_expense_creator
    FOREIGN KEY (created_by)
    REFERENCES users(id)
    ON DELETE RESTRICT,

  CONSTRAINT fk_expense_reviewer
    FOREIGN KEY (reviewed_by)
    REFERENCES users(id)
    ON DELETE RESTRICT,

  CONSTRAINT fk_expense_original_building
    FOREIGN KEY (original_expense_id, building_id)
    REFERENCES expenses(id, building_id)
    ON DELETE RESTRICT,

  CONSTRAINT chk_expense_entry_amount CHECK (
    (
      entry_type = 'EXPENSE'
      AND amount_cents > 0
      AND original_expense_id IS NULL
      AND correction_reason IS NULL
    )
    OR
    (
      entry_type = 'ADJUSTMENT'
      AND amount_cents <> 0
      AND original_expense_id IS NOT NULL
      AND correction_reason IS NOT NULL
    )
  ),

  CONSTRAINT chk_expense_review_state CHECK (
    (
      status = 'PENDING'
      AND reviewed_by IS NULL
      AND reviewed_at IS NULL
      AND rejection_reason IS NULL
    )
    OR
    (
      status = 'APPROVED'
      AND reviewed_by IS NOT NULL
      AND reviewed_at IS NOT NULL
      AND rejection_reason IS NULL
    )
    OR
    (
      status = 'REJECTED'
      AND reviewed_by IS NOT NULL
      AND reviewed_at IS NOT NULL
      AND rejection_reason IS NOT NULL
    )
  ),

  CONSTRAINT chk_expense_billing_month CHECK (
    DAYOFMONTH(billing_month) = 1
  )

) ENGINE=InnoDB
DEFAULT CHARSET=utf8mb4
COLLATE=utf8mb4_0900_ai_ci;


-- ============================================
-- EXPENSE AUDIT LOG
-- ============================================

CREATE TABLE IF NOT EXISTS audit_log (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  building_id BIGINT UNSIGNED NOT NULL,
  actor_user_id BIGINT UNSIGNED NOT NULL,
  action VARCHAR(80) NOT NULL,
  entity_type VARCHAR(80) NOT NULL,
  entity_id BIGINT UNSIGNED NOT NULL,
  details JSON NOT NULL,

  created_at DATETIME(3) NOT NULL
    DEFAULT CURRENT_TIMESTAMP(3),

  PRIMARY KEY (id),

  KEY ix_audit_entity (
    building_id,
    entity_type,
    entity_id,
    created_at
  ),

  CONSTRAINT fk_audit_log_building
    FOREIGN KEY (building_id)
    REFERENCES buildings(id)
    ON DELETE RESTRICT,

  CONSTRAINT fk_audit_log_actor
    FOREIGN KEY (actor_user_id)
    REFERENCES users(id)
    ON DELETE RESTRICT

) ENGINE=InnoDB
DEFAULT CHARSET=utf8mb4
COLLATE=utf8mb4_0900_ai_ci;