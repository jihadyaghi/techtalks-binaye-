-- Binaye: Default Building Roles
INSERT INTO roles (code, name)
VALUES
    ('BUILDING_ADMIN', 'Building Administrator'),
    ('TREASURER', 'Treasurer'),
    ('RESIDENT', 'Resident')
ON DUPLICATE KEY UPDATE
    name = VALUES(name);