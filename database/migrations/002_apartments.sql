-- Binaye: Apartments (Sprint 2 — Apartment Management)
--
-- Depends on: buildings and users (001_initial_auth_schema.sql).
-- Must run BEFORE 003_apartment_assignments.sql and 005_share_management.sql,
-- which reference this table.
--
-- Status values (the API and the frontend use exactly these, from src/lib/apartments/constants.ts):
--   occupancy_status: VACANT | OWNER_OCCUPIED | TENANT_OCCUPIED   (who lives there)
--   status:           ACTIVE | INACTIVE | ARCHIVED                (financial status:
--                     only ACTIVE apartments are included in new share versions and dues)
--
-- Contribution percentages are NOT stored here. They live in share_version_items (Share Management).

CREATE TABLE IF NOT EXISTS `apartments` (
  `id`               bigint unsigned NOT NULL AUTO_INCREMENT,
  `building_id`      bigint unsigned NOT NULL,
  `apartment_number` varchar(20) NOT NULL,
  `floor_number`     smallint DEFAULT NULL,
  `occupancy_status` enum('VACANT','OWNER_OCCUPIED','TENANT_OCCUPIED') NOT NULL DEFAULT 'VACANT',
  `status`           enum('ACTIVE','INACTIVE','ARCHIVED') NOT NULL DEFAULT 'ACTIVE',
  `created_by`       bigint unsigned DEFAULT NULL,
  `created_at`       datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`       datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  -- One apartment number per building (case-insensitive with this collation: "a101" = "A101").
  UNIQUE KEY `uq_apartment_number_per_building` (`building_id`, `apartment_number`),
  -- Lets other tables check "this apartment belongs to this building" with a foreign key.
  UNIQUE KEY `uq_apartment_id_building` (`id`, `building_id`),
  KEY `fk_apartment_created_by` (`created_by`),
  CONSTRAINT `chk_apartment_number_not_blank` CHECK (CHAR_LENGTH(TRIM(`apartment_number`)) > 0),
  -- Ground floor = 0, basements are negative.
  CONSTRAINT `chk_apartment_floor_range` CHECK (`floor_number` IS NULL OR `floor_number` BETWEEN -10 AND 200),
  CONSTRAINT `fk_apartment_building`   FOREIGN KEY (`building_id`) REFERENCES `buildings` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_apartment_created_by` FOREIGN KEY (`created_by`)  REFERENCES `users` (`id`)     ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
