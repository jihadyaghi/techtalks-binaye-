-- Migration: 002_building_creation_approval
-- Project: Binaye
-- Purpose: Support building creation and approval workflow.

-- ============================================
-- 1. Extend buildings table
-- ============================================

ALTER TABLE buildings
    ADD COLUMN city VARCHAR(100) NOT NULL AFTER name,
    ADD COLUMN area VARCHAR(150) NOT NULL AFTER city,
    ADD COLUMN street VARCHAR(200) NOT NULL AFTER area,
    ADD COLUMN building_number VARCHAR(50) NULL AFTER street,
    ADD COLUMN number_of_floors SMALLINT UNSIGNED NULL,
    ADD COLUMN description TEXT NULL,

    ADD CONSTRAINT chk_building_floors
        CHECK (number_of_floors > 0),

    ADD INDEX idx_buildings_location (city, area, street);

-- ============================================
-- 2. Create building requests table
-- ============================================

CREATE TABLE building_requests (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,

    requested_by BIGINT UNSIGNED NOT NULL,

    name VARCHAR(200) NOT NULL,
    city VARCHAR(100) NOT NULL,
    area VARCHAR(150) NOT NULL,
    street VARCHAR(200) NOT NULL,
    building_number VARCHAR(50) NULL,
    number_of_floors SMALLINT UNSIGNED NULL,
    description TEXT NULL,

    status ENUM(
        'PENDING',
        'APPROVED',
        'REJECTED'
    ) NOT NULL DEFAULT 'PENDING',

    reviewed_by BIGINT UNSIGNED NULL,
    reviewed_at DATETIME(3) NULL,
    rejection_reason TEXT NULL,

    approved_building_id BIGINT UNSIGNED NULL,
    previous_request_id BIGINT UNSIGNED NULL,

    created_at DATETIME(3) NOT NULL
        DEFAULT CURRENT_TIMESTAMP(3),

    updated_at DATETIME(3) NOT NULL
        DEFAULT CURRENT_TIMESTAMP(3)
        ON UPDATE CURRENT_TIMESTAMP(3),

    PRIMARY KEY (id),

    UNIQUE KEY uq_request_approved_building (
        approved_building_id
    ),

    INDEX idx_requests_user (
        requested_by
    ),

    INDEX idx_requests_status (
        status,
        created_at
    ),

    INDEX idx_requests_location (
        city,
        area,
        street
    ),

    CONSTRAINT fk_request_user
        FOREIGN KEY (requested_by)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_request_reviewer
    FOREIGN KEY (reviewed_by)
    REFERENCES users(id),

    CONSTRAINT fk_request_building
    FOREIGN KEY (approved_building_id)
    REFERENCES buildings(id),

    CONSTRAINT fk_previous_request
        FOREIGN KEY (previous_request_id)
        REFERENCES building_requests(id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_request_floors
        CHECK (number_of_floors > 0),

    CONSTRAINT chk_request_status
        CHECK (
            (
                status = 'PENDING'
                AND reviewed_by IS NULL
                AND reviewed_at IS NULL
                AND rejection_reason IS NULL
                AND approved_building_id IS NULL
            )
            OR
            (
                status = 'APPROVED'
                AND reviewed_by IS NOT NULL
                AND reviewed_at IS NOT NULL
                AND rejection_reason IS NULL
                AND approved_building_id IS NOT NULL
            )
            OR
            (
                status = 'REJECTED'
                AND reviewed_by IS NOT NULL
                AND reviewed_at IS NOT NULL
                AND rejection_reason IS NOT NULL
                AND CHAR_LENGTH(TRIM(rejection_reason)) > 0
                AND approved_building_id IS NULL
            )
        )

) ENGINE=InnoDB
DEFAULT CHARSET=utf8mb4
COLLATE=utf8mb4_0900_ai_ci;


-- ============================================
-- 3. Create expense categories table
-- ============================================

CREATE TABLE expense_categories (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,

    building_id BIGINT UNSIGNED NOT NULL,

    name VARCHAR(150) NOT NULL,

    is_default TINYINT(1) NOT NULL DEFAULT 0,

    is_active TINYINT(1) NOT NULL DEFAULT 1,

    created_at DATETIME(3) NOT NULL
        DEFAULT CURRENT_TIMESTAMP(3),

    updated_at DATETIME(3) NOT NULL
        DEFAULT CURRENT_TIMESTAMP(3)
        ON UPDATE CURRENT_TIMESTAMP(3),

    PRIMARY KEY (id),

    UNIQUE KEY uq_building_category (
        building_id,
        name
    ),

    INDEX idx_categories_building_active (
        building_id,
        is_active
    ),

    CONSTRAINT fk_category_building
        FOREIGN KEY (building_id)
        REFERENCES buildings(id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_category_name
        CHECK (CHAR_LENGTH(TRIM(name)) > 0),

    CONSTRAINT chk_category_is_default
        CHECK (is_default IN (0, 1)),

    CONSTRAINT chk_category_is_active
        CHECK (is_active IN (0, 1))

) ENGINE=InnoDB
DEFAULT CHARSET=utf8mb4
COLLATE=utf8mb4_0900_ai_ci;

-- ============================================
-- 4. Create audit logs table
-- ============================================

CREATE TABLE audit_logs (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,

    actor_user_id BIGINT UNSIGNED NOT NULL,

    building_id BIGINT UNSIGNED NULL,

    action VARCHAR(100) NOT NULL,

    entity_type VARCHAR(100) NOT NULL,

    entity_id BIGINT UNSIGNED NOT NULL,

    metadata JSON NULL,

    created_at DATETIME(3) NOT NULL
        DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (id),

    INDEX idx_audit_actor (
        actor_user_id,
        created_at
    ),

    INDEX idx_audit_building (
        building_id,
        created_at
    ),

    INDEX idx_audit_entity (
        entity_type,
        entity_id
    ),

    INDEX idx_audit_action (
        action,
        created_at
    ),

    CONSTRAINT fk_audit_actor
        FOREIGN KEY (actor_user_id)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_audit_building
        FOREIGN KEY (building_id)
        REFERENCES buildings(id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_audit_action
        CHECK (CHAR_LENGTH(TRIM(action)) > 0),

    CONSTRAINT chk_audit_entity_type
        CHECK (CHAR_LENGTH(TRIM(entity_type)) > 0)

) ENGINE=InnoDB
DEFAULT CHARSET=utf8mb4
COLLATE=utf8mb4_0900_ai_ci;