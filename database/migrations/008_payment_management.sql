-- Migration: 008_payment_management
-- Project: Binaye — Sprint 4, Task 03 (BIN-18): Payment Management
--
-- Depends on:
--   001 users, buildings          003/005 apartments (UNIQUE (id, building_id))
--   007 dues_batches, apartment_dues (UNIQUE (id, building_id))  -- Task 02, Monthly Dues
--
-- How it fits together
--   payments             one CASH payment, or one linked full REVERSAL of an approved payment.
--                        PENDING -> APPROVED | REJECTED. The stored amount is always positive; the
--                        financial direction comes from entry_type (PAYMENT lowers the balance,
--                        REVERSAL raises it back).
--   payment_allocations  how a payment's amount is spread over the apartment's ISSUED dues.
--                        A reversal copies the original payment's allocations exactly.
--
-- Confirmed apartment balance (never stored, always derived):
--   SUM(issued apartment_dues.amount_cents)
--     - SUM(allocations of APPROVED payments) + SUM(allocations of APPROVED reversals)
--   Positive = outstanding, zero = settled, negative = credit.
--
-- Rules enforced here (the backend enforces them too)
--   * amounts are positive integer cents
--   * every payment and allocation stays inside one building and one apartment (composite foreign keys)
--   * normal payments never reference an original payment; reversals always do, with a correction reason,
--     and only for a payment of the same apartment and building
--   * an original payment can have at most one open (PENDING or APPROVED) reversal, and so at most one
--     APPROVED reversal (uq_payment_open_reversal, uq_payment_approved_reversal)
--   * one allocation per payment and due (uq_payment_allocation_due)
--   * cash is never allocated directly to a zero or negative due, or to a due whose run is not ISSUED (trigger)
--   * reviewed payments (APPROVED or REJECTED) can't be updated; no payment or allocation can be deleted;
--     allocations can't be changed or added once the payment has been reviewed (triggers)
--   * one payment per building and idempotency key, so a repeated submission can't create a duplicate
--
-- Run with the mysql command-line client (or MySQL Workbench): the trigger bodies use DELIMITER.

-- ============================================
-- Parent key required by the allocation foreign key below
-- ============================================

-- payment_allocations references (apartment_due_id, apartment_id, building_id), so a due can only be
-- paid from a payment of the same apartment. 007 has no such key yet; add it without changing 007.
ALTER TABLE apartment_dues
  ADD UNIQUE KEY uq_apartment_dues_apartment_building (id, apartment_id, building_id);

-- ============================================
-- payments
-- ============================================

CREATE TABLE IF NOT EXISTS payments (
  id                    BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  building_id           BIGINT UNSIGNED NOT NULL,
  apartment_id          BIGINT UNSIGNED NOT NULL,
  amount_cents          BIGINT UNSIGNED NOT NULL,
  payment_date          DATE NOT NULL,
  payment_method        ENUM('CASH') NOT NULL DEFAULT 'CASH',
  entry_type            ENUM('PAYMENT','REVERSAL') NOT NULL DEFAULT 'PAYMENT',
  original_payment_id   BIGINT UNSIGNED NULL,
  correction_reason     TEXT NULL,
  notes                 TEXT NULL,
  status                ENUM('PENDING','APPROVED','REJECTED') NOT NULL DEFAULT 'PENDING',
  idempotency_key       CHAR(36) NULL,
  request_hash          CHAR(64) NULL,
  created_by            BIGINT UNSIGNED NOT NULL,
  reviewed_by           BIGINT UNSIGNED NULL,
  reviewed_at           DATETIME(3) NULL,
  approval_reason       TEXT NULL,
  rejection_reason      TEXT NULL,
  created_at            DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  -- = original_payment_id while a reversal is PENDING or APPROVED, so only one can be open at a time.
  open_reversal_of      BIGINT UNSIGNED GENERATED ALWAYS AS (
                          CASE WHEN entry_type = 'REVERSAL' AND status IN ('PENDING','APPROVED') THEN original_payment_id ELSE NULL END
                        ) STORED,
  -- = original_payment_id only once a reversal is APPROVED: at most one approved reversal per payment.
  approved_reversal_of  BIGINT UNSIGNED GENERATED ALWAYS AS (
                          CASE WHEN entry_type = 'REVERSAL' AND status = 'APPROVED' THEN original_payment_id ELSE NULL END
                        ) STORED,

  PRIMARY KEY (id),
  UNIQUE KEY uq_payment_building (id, building_id),
  UNIQUE KEY uq_payment_apartment_building (id, apartment_id, building_id),
  UNIQUE KEY uq_payment_open_reversal (open_reversal_of),
  UNIQUE KEY uq_payment_approved_reversal (approved_reversal_of),
  UNIQUE KEY uq_payment_idempotency (building_id, idempotency_key),
  KEY ix_payment_building_status_date (building_id, status, payment_date),
  KEY ix_payment_building_date (building_id, payment_date),
  KEY ix_payment_apartment (building_id, apartment_id, status),
  KEY ix_payment_original (original_payment_id),
  KEY fk_payment_apartment (apartment_id, building_id),
  KEY fk_payment_original (original_payment_id, apartment_id, building_id),
  KEY fk_payment_created_by (created_by),
  KEY fk_payment_reviewed_by (reviewed_by),

  CONSTRAINT fk_payment_building    FOREIGN KEY (building_id)                                    REFERENCES buildings (id)                                ON DELETE RESTRICT,
  CONSTRAINT fk_payment_apartment   FOREIGN KEY (apartment_id, building_id)                      REFERENCES apartments (id, building_id)                  ON DELETE RESTRICT,
  CONSTRAINT fk_payment_original    FOREIGN KEY (original_payment_id, apartment_id, building_id) REFERENCES payments (id, apartment_id, building_id)     ON DELETE RESTRICT,
  CONSTRAINT fk_payment_created_by  FOREIGN KEY (created_by)                                     REFERENCES users (id)                                    ON DELETE RESTRICT,
  CONSTRAINT fk_payment_reviewed_by FOREIGN KEY (reviewed_by)                                    REFERENCES users (id)                                    ON DELETE RESTRICT,

  CONSTRAINT chk_payment_amount CHECK (amount_cents > 0),
  CONSTRAINT chk_payment_entry_type CHECK (
    (entry_type = 'PAYMENT'  AND original_payment_id IS NULL     AND correction_reason IS NULL) OR
    (entry_type = 'REVERSAL' AND original_payment_id IS NOT NULL AND correction_reason IS NOT NULL AND CHAR_LENGTH(TRIM(correction_reason)) > 0)
  ),
  CONSTRAINT chk_payment_review_state CHECK (
    (status = 'PENDING'  AND reviewed_by IS NULL     AND reviewed_at IS NULL     AND approval_reason IS NULL AND rejection_reason IS NULL) OR
    (status = 'APPROVED' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL AND rejection_reason IS NULL) OR
    (status = 'REJECTED' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL AND approval_reason IS NULL AND rejection_reason IS NOT NULL AND CHAR_LENGTH(TRIM(rejection_reason)) > 0)
  ),
  CONSTRAINT chk_payment_idempotency CHECK ((idempotency_key IS NULL) = (request_hash IS NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ============================================
-- payment_allocations
-- ============================================

CREATE TABLE IF NOT EXISTS payment_allocations (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  building_id       BIGINT UNSIGNED NOT NULL,
  apartment_id      BIGINT UNSIGNED NOT NULL,
  payment_id        BIGINT UNSIGNED NOT NULL,
  apartment_due_id  BIGINT UNSIGNED NOT NULL,
  amount_cents      BIGINT UNSIGNED NOT NULL,
  created_at        DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  PRIMARY KEY (id),
  UNIQUE KEY uq_payment_allocation_due (payment_id, apartment_due_id),
  KEY ix_payment_allocation_due (apartment_due_id, building_id),
  KEY ix_payment_allocation_apartment (building_id, apartment_id),
  KEY fk_payment_allocation_payment (payment_id, apartment_id, building_id),
  KEY fk_payment_allocation_due (apartment_due_id, apartment_id, building_id),

  CONSTRAINT fk_payment_allocation_payment FOREIGN KEY (payment_id, apartment_id, building_id)       REFERENCES payments (id, apartment_id, building_id)       ON DELETE RESTRICT,
  CONSTRAINT fk_payment_allocation_due     FOREIGN KEY (apartment_due_id, apartment_id, building_id) REFERENCES apartment_dues (id, apartment_id, building_id) ON DELETE RESTRICT,

  CONSTRAINT chk_payment_allocation_amount CHECK (amount_cents > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ============================================
-- Immutability and eligibility triggers
-- ============================================

DROP TRIGGER IF EXISTS trg_payments_before_insert;
DROP TRIGGER IF EXISTS trg_payments_before_update;
DROP TRIGGER IF EXISTS trg_payments_before_delete;
DROP TRIGGER IF EXISTS trg_payment_allocations_before_insert;
DROP TRIGGER IF EXISTS trg_payment_allocations_before_update;
DROP TRIGGER IF EXISTS trg_payment_allocations_before_delete;

DELIMITER $$

-- New rows always start PENDING; a reversal must point at an APPROVED normal payment.
CREATE TRIGGER trg_payments_before_insert
BEFORE INSERT ON payments
FOR EACH ROW
BEGIN
  DECLARE original_status VARCHAR(10);
  DECLARE original_type VARCHAR(10);

  IF NEW.status <> 'PENDING' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'PAYMENT_MUST_START_PENDING';
  END IF;

  IF NEW.entry_type = 'REVERSAL' THEN
    SELECT status, entry_type INTO original_status, original_type
      FROM payments
     WHERE id = NEW.original_payment_id AND building_id = NEW.building_id AND apartment_id = NEW.apartment_id;

    IF original_status IS NULL OR original_status <> 'APPROVED' OR original_type <> 'PAYMENT' THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'REVERSAL_ORIGINAL_NOT_APPROVED_PAYMENT';
    END IF;
  END IF;
END$$

-- Only PENDING rows may change, and then only their review fields. Reviewed rows are immutable.
CREATE TRIGGER trg_payments_before_update
BEFORE UPDATE ON payments
FOR EACH ROW
BEGIN
  IF OLD.status <> 'PENDING' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'PAYMENT_IMMUTABLE';
  END IF;

  IF NOT (NEW.building_id <=> OLD.building_id
      AND NEW.apartment_id <=> OLD.apartment_id
      AND NEW.amount_cents <=> OLD.amount_cents
      AND NEW.payment_date <=> OLD.payment_date
      AND NEW.payment_method <=> OLD.payment_method
      AND NEW.entry_type <=> OLD.entry_type
      AND NEW.original_payment_id <=> OLD.original_payment_id
      AND NEW.correction_reason <=> OLD.correction_reason
      AND NEW.notes <=> OLD.notes
      AND NEW.idempotency_key <=> OLD.idempotency_key
      AND NEW.request_hash <=> OLD.request_hash
      AND NEW.created_by <=> OLD.created_by
      AND NEW.created_at <=> OLD.created_at) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'PAYMENT_CORE_FIELDS_IMMUTABLE';
  END IF;
END$$

-- Financial history is never deleted.
CREATE TRIGGER trg_payments_before_delete
BEFORE DELETE ON payments
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'PAYMENT_DELETE_FORBIDDEN';
END$$

-- Allocations are added only while the payment is PENDING. Normal payments may only allocate to
-- positive dues of an ISSUED run.
CREATE TRIGGER trg_payment_allocations_before_insert
BEFORE INSERT ON payment_allocations
FOR EACH ROW
BEGIN
  DECLARE payment_status VARCHAR(10);
  DECLARE payment_type VARCHAR(10);
  DECLARE due_amount BIGINT;
  DECLARE batch_status VARCHAR(10);

  SELECT status, entry_type INTO payment_status, payment_type
    FROM payments
   WHERE id = NEW.payment_id;

  IF payment_status IS NULL OR payment_status <> 'PENDING' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ALLOCATION_PAYMENT_NOT_PENDING';
  END IF;

  SELECT d.amount_cents, b.status INTO due_amount, batch_status
    FROM apartment_dues d
    JOIN dues_batches b ON b.id = d.batch_id AND b.building_id = d.building_id
   WHERE d.id = NEW.apartment_due_id;

  IF batch_status IS NULL OR batch_status <> 'ISSUED' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ALLOCATION_DUE_NOT_ISSUED';
  END IF;

  IF payment_type = 'PAYMENT' AND due_amount <= 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ALLOCATION_DUE_NOT_POSITIVE';
  END IF;
END$$

CREATE TRIGGER trg_payment_allocations_before_update
BEFORE UPDATE ON payment_allocations
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ALLOCATION_IMMUTABLE';
END$$

CREATE TRIGGER trg_payment_allocations_before_delete
BEFORE DELETE ON payment_allocations
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ALLOCATION_DELETE_FORBIDDEN';
END$$

DELIMITER ;
