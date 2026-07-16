-- HRM reset scripts grouped by scope.
-- Run the BACKUP section first, then run only ONE reset section that matches the approved scope.
-- State table default: hrm_state, row id: main.

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS hrm_state_backup (
  backup_id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  reason VARCHAR(255) NOT NULL,
  data LONGTEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- 0) BACKUP current state before any reset
INSERT INTO hrm_state_backup (reason, data)
SELECT 'before_manual_reset', data
FROM hrm_state
WHERE id = 'main';

-- ROLLBACK latest backup if needed
-- UPDATE hrm_state
-- SET data = (SELECT b.data FROM hrm_state_backup b ORDER BY b.backup_id DESC LIMIT 1)
-- WHERE id = 'main';

-- 1) Reset generated business data only
-- UPDATE hrm_state
-- SET data = JSON_SET(
--   data,
--   '$.leaveRequests', JSON_ARRAY(),
--   '$.overtimeRequests', JSON_ARRAY(),
--   '$.payrollRecords', JSON_ARRAY(),
--   '$.attendanceLogs', JSON_ARRAY(),
--   '$.salaryAdjustments', JSON_ARRAY(),
--   '$.urgentAlerts', JSON_ARRAY(),
--   '$.notifications', JSON_ARRAY(),
--   '$.auditLogs', JSON_ARRAY(),
--   '$.deviceRequests', JSON_ARRAY()
-- )
-- WHERE id = 'main';

-- 2) Reset source HR data
-- UPDATE hrm_state
-- SET data = JSON_SET(
--   data,
--   '$.employees', JSON_ARRAY(),
--   '$.employeeContracts', JSON_ARRAY()
-- )
-- WHERE id = 'main';

-- 3) Reset login/session data only
-- UPDATE hrm_state
-- SET data = JSON_SET(data, '$.sessions', JSON_ARRAY())
-- WHERE id = 'main';

-- 4) Reset all local/test data but keep admin account and base configuration
-- UPDATE hrm_state
-- SET data = JSON_SET(
--   data,
--   '$.sessions', JSON_ARRAY(),
--   '$.employees', JSON_ARRAY(),
--   '$.employeeContracts', JSON_ARRAY(),
--   '$.leaveRequests', JSON_ARRAY(),
--   '$.attendanceLogs', JSON_ARRAY(),
--   '$.overtimeRequests', JSON_ARRAY(),
--   '$.payrollRecords', JSON_ARRAY(),
--   '$.salaryAdjustments', JSON_ARRAY(),
--   '$.urgentAlerts', JSON_ARRAY(),
--   '$.candidates', JSON_ARRAY(),
--   '$.trainings', JSON_ARRAY(),
--   '$.notifications', JSON_ARRAY(),
--   '$.auditLogs', JSON_ARRAY(),
--   '$.deviceRequests', JSON_ARRAY(),
--   '$.companyNetworks', JSON_ARRAY()
-- )
-- WHERE id = 'main';

-- 5) Seed clean leave configuration
-- Run this after reset if leaveTypes still contains old test values.
-- UPDATE hrm_state
-- SET data = JSON_SET(data, '$.leaveTypes', JSON_ARRAY(
--   JSON_OBJECT('id','ANNUAL_LEAVE','code','ANNUAL_LEAVE','name','Phép năm','paid',true,'paidRate',100,'deductAnnualLeave',true,'countAsWorkingDay',true,'affectSalary',false,'maxDaysPerYear',12,'requiresDocument',false,'approvalLevel',1,'minAdvanceDays',1,'applicableGender','ALL','color','#2563eb'),
--   JSON_OBJECT('id','UNPAID_LEAVE','code','UNPAID_LEAVE','name','Phép không lương','paid',false,'paidRate',0,'deductAnnualLeave',false,'countAsWorkingDay',false,'affectSalary',true,'maxDaysPerYear',0,'requiresDocument',false,'approvalLevel',2,'minAdvanceDays',2,'applicableGender','ALL','color','#64748b'),
--   JSON_OBJECT('id','SICK_LEAVE_BHXH','code','SICK_LEAVE_BHXH','name','Nghỉ bệnh hưởng chế độ BHXH','paid',false,'paidRate',0,'countAsWorkingDay',false,'deductAnnualLeave',false,'deductAnnualLeaveBalance',false,'affectSalary',true,'salarySource','social_insurance','bhxhBenefitRate',75,'maxDaysPerYear',0,'requireApproval',true,'requireMedicalDocument',true,'requiresDocument',true,'approvalLevel',1,'minAdvanceDays',0,'applicableGender','ALL','color','#dc2626'),
--   JSON_OBJECT('id','SICK_LEAVE_COMPANY_PAID','code','SICK_LEAVE_COMPANY_PAID','name','Nghỉ bệnh hưởng lương công ty','paid',true,'paidRate',100,'countAsWorkingDay',true,'deductAnnualLeave',false,'deductAnnualLeaveBalance',false,'affectSalary',false,'salarySource','company','maxDaysPerYear',0,'requireApproval',true,'requireMedicalDocument',true,'requiresDocument',true,'approvalLevel',1,'minAdvanceDays',0,'applicableGender','ALL','color','#f97316'),
--   JSON_OBJECT('id','WEDDING_LEAVE','code','WEDDING_LEAVE','name','Nghỉ kết hôn','paid',true,'paidRate',100,'deductAnnualLeave',false,'countAsWorkingDay',true,'affectSalary',false,'maxDaysPerYear',3,'requiresDocument',true,'approvalLevel',1,'minAdvanceDays',2,'applicableGender','ALL','color','#a855f7'),
--   JSON_OBJECT('id','CHILD_WEDDING_LEAVE','code','CHILD_WEDDING_LEAVE','name','Nghỉ con kết hôn','paid',true,'paidRate',100,'deductAnnualLeave',false,'countAsWorkingDay',true,'affectSalary',false,'maxDaysPerYear',1,'requiresDocument',true,'approvalLevel',1,'minAdvanceDays',2,'applicableGender','ALL','color','#0ea5e9'),
--   JSON_OBJECT('id','BEREAVEMENT_LEAVE','code','BEREAVEMENT_LEAVE','name','Nghỉ tang chế','paid',true,'paidRate',100,'deductAnnualLeave',false,'countAsWorkingDay',true,'affectSalary',false,'maxDaysPerYear',3,'requiresDocument',true,'approvalLevel',1,'minAdvanceDays',0,'applicableGender','ALL','color','#475569'),
--   JSON_OBJECT('id','PUBLIC_HOLIDAY','code','PUBLIC_HOLIDAY','name','Nghỉ lễ/tết','paid',true,'paidRate',100,'deductAnnualLeave',false,'countAsWorkingDay',true,'affectSalary',false,'maxDaysPerYear',0,'requiresDocument',false,'approvalLevel',0,'minAdvanceDays',0,'applicableGender','ALL','color','#16a34a')
-- ))
-- WHERE id = 'main';
