-- Migrate existing employee codes from VT-XXXX to VITXXXX in the HRM JSON state.
-- Run this once on the hosting database after backing up the database.
--
-- The PHP app stores all HRM data as JSON text in hrm_state.data, row id = 'main'.
-- This keeps a rollback copy before changing the live state.

CREATE TABLE IF NOT EXISTS hrm_state_backup (
  backup_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  reason VARCHAR(255) NOT NULL,
  data LONGTEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO hrm_state_backup (reason, data)
SELECT 'before_migrate_employee_codes_vit', data
FROM hrm_state
WHERE id = 'main';

UPDATE hrm_state
SET data = REPLACE(data, 'VT-', 'VIT')
WHERE id = 'main'
  AND data LIKE '%VT-%';

-- Quick check: should be 0 after migration.
SELECT
  (LENGTH(data) - LENGTH(REPLACE(data, 'VT-', ''))) / LENGTH('VT-') AS remaining_vt_prefix_count
FROM hrm_state
WHERE id = 'main';

-- Rollback, if needed:
-- UPDATE hrm_state
-- SET data = (SELECT b.data FROM hrm_state_backup b WHERE b.reason = 'before_migrate_employee_codes_vit' ORDER BY b.backup_id DESC LIMIT 1)
-- WHERE id = 'main';
