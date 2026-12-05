-- Binaye: local demo data for testing Sprint 2 (NOT for production).
--
-- 1. Run the migrations 001, 002, 003, 005 and the roles seed first.
-- 2. Start the app and create these accounts at /signup (any password, 8+ characters):
--      admin@binaye.test      -> Building Admin
--      treasurer@binaye.test  -> Treasurer
--      resident@binaye.test   -> Resident
-- 3. Run this file. It creates "Maplewood Residences", adds the three users with their roles,
--    and registers four apartments. Safe to run more than once.

INSERT INTO buildings (name, address)
SELECT 'Maplewood Residences', '14 Maple Avenue, Beirut'
WHERE NOT EXISTS (SELECT 1 FROM buildings WHERE name = 'Maplewood Residences');

SET @building_id = (SELECT id FROM buildings WHERE name = 'Maplewood Residences' ORDER BY id LIMIT 1);

INSERT IGNORE INTO building_memberships (building_id, user_id)
SELECT @building_id, id FROM users
WHERE email IN ('admin@binaye.test', 'treasurer@binaye.test', 'resident@binaye.test');

INSERT IGNORE INTO membership_roles (membership_id, role_id)
SELECT m.id, r.id
  FROM building_memberships m
  JOIN users u ON u.id = m.user_id
  JOIN roles r ON r.code = CASE u.email
                             WHEN 'admin@binaye.test'     THEN 'BUILDING_ADMIN'
                             WHEN 'treasurer@binaye.test' THEN 'TREASURER'
                             ELSE 'RESIDENT'
                           END
 WHERE m.building_id = @building_id;

INSERT IGNORE INTO apartments (building_id, apartment_number, floor_number, occupancy_status, status)
VALUES
  (@building_id, 'A101', 1, 'OWNER_OCCUPIED',  'ACTIVE'),
  (@building_id, 'A102', 1, 'TENANT_OCCUPIED', 'ACTIVE'),
  (@building_id, 'A201', 2, 'OWNER_OCCUPIED',  'ACTIVE'),
  (@building_id, 'A202', 2, 'VACANT',          'ACTIVE');
