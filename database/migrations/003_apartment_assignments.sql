-- Binaye: Apartment owner & tenant assignments (BIN-12)
--
-- Depends on: users (001) and apartments (BIN-10 migration).
-- If your apartments migration has a different number, rename this file so it
-- runs AFTER the apartments table is created.
--
-- Rules (enforced by the API in src/lib/assignments):
--   * An apartment can have several OWNERS at the same time.
--   * An apartment can have only ONE TENANT for any given day (no overlaps).
--   * Assignments are never deleted. Ending an assignment sets end_date,
--     so the full history is kept.
--   * end_date is the LAST day of the assignment (inclusive). NULL = open-ended.

CREATE TABLE IF NOT EXISTS `apartment_assignments` (
  `id`              bigint unsigned NOT NULL AUTO_INCREMENT,
  `apartment_id`    bigint unsigned NOT NULL,
  `user_id`         bigint unsigned NOT NULL,
  `assignment_type` enum('OWNER','TENANT') NOT NULL,
  `start_date`      date NOT NULL,
  `end_date`        date DEFAULT NULL,
  `notes`           varchar(500) DEFAULT NULL,
  `created_by`      bigint unsigned NOT NULL,
  `ended_by`        bigint unsigned DEFAULT NULL,
  `ended_at`        datetime(3) DEFAULT NULL,
  `created_at`      datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`      datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_assignment_apartment_type_dates` (`apartment_id`, `assignment_type`, `start_date`, `end_date`),
  KEY `idx_assignment_user` (`user_id`),
  KEY `fk_assignment_created_by` (`created_by`),
  KEY `fk_assignment_ended_by` (`ended_by`),
  CONSTRAINT `chk_assignment_dates` CHECK (`end_date` IS NULL OR `end_date` >= `start_date`),
  CONSTRAINT `fk_assignment_apartment`  FOREIGN KEY (`apartment_id`) REFERENCES `apartments` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_assignment_user`       FOREIGN KEY (`user_id`)      REFERENCES `users` (`id`)      ON DELETE RESTRICT,
  CONSTRAINT `fk_assignment_created_by` FOREIGN KEY (`created_by`)   REFERENCES `users` (`id`)      ON DELETE RESTRICT,
  CONSTRAINT `fk_assignment_ended_by`   FOREIGN KEY (`ended_by`)     REFERENCES `users` (`id`)      ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
