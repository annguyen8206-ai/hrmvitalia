-- Run only after a real production MySQL backup and a restore test succeeded.
-- Replace the timestamps/location/retention values before executing.
SET NAMES utf8mb4;

UPDATE hrm_state
SET data = JSON_SET(
  data,
  '$.systemJobs.backupPolicy',
  JSON_OBJECT(
    'confirmed', true,
    'lastRunAt', '2026-06-16T00:00:00+07:00',
    'lastRestoreTestAt', '2026-06-16T00:00:00+07:00',
    'location', 'external-secure-storage',
    'retentionDays', 30
  )
)
WHERE id = 'main';
