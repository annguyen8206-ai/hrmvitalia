-- Reset payroll records only.
-- Use this if old payroll drafts were generated with stale/incorrect allowances.
-- It preserves employees, contracts, attendance logs, leave requests, overtime requests,
-- admin accounts, and sessions.
--
-- After running this SQL, open HRM > Lương > Chạy tính lương again for the target month.

UPDATE hrm_state
SET data = JSON_SET(data, '$.payrollRecords', JSON_ARRAY())
WHERE id = 'main';
