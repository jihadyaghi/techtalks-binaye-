-- Migration: 003_apartment_management
-- Project: Binaye
-- Purpose: Support apartment management
-- within approved residential buildings.

-- ============================================
-- 1. Create apartments table
-- ============================================

CREATE TABLE apartments (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,

    building_id BIGINT UNSIGNED NOT NULL,

    apartment_number VARCHAR(50) NOT NULL,

    floor_number SMALLINT NOT NULL,

    created_at DATETIME(3) NOT NULL
        DEFAULT CURRENT_TIMESTAMP(3),

    updated_at DATETIME(3) NOT NULL
        DEFAULT CURRENT_TIMESTAMP(3)
        ON UPDATE CURRENT_TIMESTAMP(3),

    PRIMARY KEY (id),

    UNIQUE KEY uq_building_apartment_number (
        building_id,
        apartment_number
    ),

    INDEX idx_apartments_building_floor (
        building_id,
        floor_number
    ),

    CONSTRAINT fk_apartment_building
        FOREIGN KEY (building_id)
        REFERENCES buildings(id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_apartment_number
        CHECK (
            CHAR_LENGTH(TRIM(apartment_number)) > 0
            AND CHAR_LENGTH(apartment_number) =
                CHAR_LENGTH(TRIM(apartment_number))
        )

) ENGINE=InnoDB
DEFAULT CHARSET=utf8mb4
COLLATE=utf8mb4_0900_ai_ci;