-- Binaye: Apartment Share Management (Sprint 2)
--
-- Uses the team's existing tables from 001_initial_auth_schema.sql:
--   buildings, users, building_memberships, membership_roles, roles
-- and the apartments table from the Apartment Management task (BIN-10).
--
-- Run this AFTER the apartments migration. The apartments table must have:
--   id BIGINT UNSIGNED, building_id BIGINT UNSIGNED,
--   apartment_number VARCHAR, status ENUM('ACTIVE','INACTIVE','ARCHIVED'),
--   and UNIQUE KEY (id, building_id)  -- needed by fk_share_item_apartment_building
-- If BIN-10 uses other names, change them here and in src/lib/shares/service.ts.
--
-- Rules enforced here (the backend enforces them too):
--   * version numbers are unique per building
--   * an apartment appears at most once per version
--   * every item's apartment belongs to the version's building
--   * percentages are exact decimals between 0 and 100
--   * effective_from is always the first day of a month
--   * a building can't have two APPROVED versions for the same month

CREATE TABLE IF NOT EXISTS `share_versions` (
  `id`                      bigint unsigned NOT NULL AUTO_INCREMENT,
  `building_id`             bigint unsigned NOT NULL,
  `version_number`          int unsigned NOT NULL,
  `status`                  enum('DRAFT','APPROVED') NOT NULL DEFAULT 'DRAFT',
  `effective_from`          date NOT NULL,
  `approved_effective_from` date GENERATED ALWAYS AS (CASE WHEN `status` = 'APPROVED' THEN `effective_from` ELSE NULL END) STORED,
  `created_by`              bigint unsigned NOT NULL,
  `approved_by`             bigint unsigned DEFAULT NULL,
  `approved_at`             datetime(3) DEFAULT NULL,
  `created_at`              datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`              datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_share_version_number` (`building_id`, `version_number`),
  UNIQUE KEY `uq_share_approved_month` (`building_id`, `approved_effective_from`),
  UNIQUE KEY `uq_share_version_building` (`id`, `building_id`),
  KEY `ix_share_applicable` (`building_id`, `status`, `effective_from`),
  KEY `fk_share_created_by` (`created_by`),
  KEY `fk_share_approved_by` (`approved_by`),
  CONSTRAINT `fk_share_building`    FOREIGN KEY (`building_id`) REFERENCES `buildings` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_share_created_by`  FOREIGN KEY (`created_by`)  REFERENCES `users` (`id`)     ON DELETE RESTRICT,
  CONSTRAINT `fk_share_approved_by` FOREIGN KEY (`approved_by`) REFERENCES `users` (`id`)     ON DELETE RESTRICT,
  CONSTRAINT `chk_share_effective_first_day` CHECK (DAYOFMONTH(`effective_from`) = 1),
  CONSTRAINT `chk_share_approval_state` CHECK (
    (`status` = 'DRAFT'    AND `approved_by` IS NULL     AND `approved_at` IS NULL) OR
    (`status` = 'APPROVED' AND `approved_by` IS NOT NULL AND `approved_at` IS NOT NULL)
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `share_version_items` (
  `id`               bigint unsigned NOT NULL AUTO_INCREMENT,
  `share_version_id` bigint unsigned NOT NULL,
  `building_id`      bigint unsigned NOT NULL,
  `apartment_id`     bigint unsigned NOT NULL,
  `share_percentage` decimal(7,4) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_share_apartment` (`share_version_id`, `apartment_id`),
  KEY `fk_share_item_version_building` (`share_version_id`, `building_id`),
  KEY `fk_share_item_apartment_building` (`apartment_id`, `building_id`),
  CONSTRAINT `chk_share_percentage` CHECK (`share_percentage` >= 0 AND `share_percentage` <= 100),
  CONSTRAINT `fk_share_item_version_building`   FOREIGN KEY (`share_version_id`, `building_id`) REFERENCES `share_versions` (`id`, `building_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_share_item_apartment_building` FOREIGN KEY (`apartment_id`, `building_id`)     REFERENCES `apartments` (`id`, `building_id`)     ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Shared audit trail. Other features can write to it too.
CREATE TABLE IF NOT EXISTS `audit_log` (
  `id`            bigint unsigned NOT NULL AUTO_INCREMENT,
  `building_id`   bigint unsigned NOT NULL,
  `actor_user_id` bigint unsigned NOT NULL,
  `action`        varchar(80) NOT NULL,
  `entity_type`   varchar(80) NOT NULL,
  `entity_id`     bigint unsigned NOT NULL,
  `details`       json NOT NULL,
  `created_at`    datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `ix_audit_entity` (`building_id`, `entity_type`, `entity_id`, `created_at`),
  KEY `fk_audit_actor` (`actor_user_id`),
  CONSTRAINT `fk_audit_building` FOREIGN KEY (`building_id`)   REFERENCES `buildings` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_audit_actor`    FOREIGN KEY (`actor_user_id`) REFERENCES `users` (`id`)     ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
