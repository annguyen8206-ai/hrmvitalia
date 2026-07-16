-- Reset admin passwords, create default admin accounts, and invalidate all active sessions.
-- Run this in phpMyAdmin on the production database if old credentials still work.
-- It preserves employees, departments, attendance, payroll, and other real data.
--
-- Default password for all three accounts:
-- Vitaliahmd.com@2026hrm
--
-- Accounts:
-- admin   = HR Admin
-- hradmin = HR Admin
-- sysadmin = System Admin

UPDATE hrm_state
SET data = JSON_SET(
  data,
  '$.adminAccounts',
  JSON_ARRAY(
    JSON_OBJECT(
      'id', 'ADM001',
      'username', 'admin',
      'fullName', 'Admin HR',
      'systemRole', 'hr_admin',
      'passwordHash', 'pbkdf2$sha256$120000$b739018c4fdee4711f81a1fa748bf918$5fe0b5bbee8b05db5912b64bce563da86f79506218f574488c644151aaea3c52',
      'status', 'ACTIVE'
    ),
    JSON_OBJECT(
      'id', 'ADM002',
      'username', 'hradmin',
      'fullName', 'HR Admin',
      'systemRole', 'hr_admin',
      'passwordHash', 'pbkdf2$sha256$120000$b739018c4fdee4711f81a1fa748bf918$5fe0b5bbee8b05db5912b64bce563da86f79506218f574488c644151aaea3c52',
      'status', 'ACTIVE'
    ),
    JSON_OBJECT(
      'id', 'ADM003',
      'username', 'sysadmin',
      'fullName', 'System Admin',
      'systemRole', 'system_admin',
      'passwordHash', 'pbkdf2$sha256$120000$b739018c4fdee4711f81a1fa748bf918$5fe0b5bbee8b05db5912b64bce563da86f79506218f574488c644151aaea3c52',
      'status', 'ACTIVE'
    )
  ),
  '$.sessions',
  JSON_ARRAY()
)
WHERE id = 'main';
