SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS hrm_state (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  data LONGTEXT NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO hrm_state (id, data) VALUES ('main', '{
  "adminAccounts": [
    {
      "id": "ADM001",
      "username": "admin",
      "fullName": "Admin HR",
      "systemRole": "hr_admin",
      "passwordHash": "pbkdf2$sha256$120000$b739018c4fdee4711f81a1fa748bf918$5fe0b5bbee8b05db5912b64bce563da86f79506218f574488c644151aaea3c52",
      "status": "ACTIVE"
    },
    {
      "id": "ADM002",
      "username": "hradmin",
      "fullName": "HR Admin",
      "systemRole": "hr_admin",
      "passwordHash": "pbkdf2$sha256$120000$b739018c4fdee4711f81a1fa748bf918$5fe0b5bbee8b05db5912b64bce563da86f79506218f574488c644151aaea3c52",
      "status": "ACTIVE"
    },
    {
      "id": "ADM003",
      "username": "sysadmin",
      "fullName": "System Admin",
      "systemRole": "system_admin",
      "passwordHash": "pbkdf2$sha256$120000$b739018c4fdee4711f81a1fa748bf918$5fe0b5bbee8b05db5912b64bce563da86f79506218f574488c644151aaea3c52",
      "status": "ACTIVE"
    }
  ],
  "sessions": [],
  "departments": [
    {
      "id": "D001",
      "name": "Ban giám đốc",
      "parentId": "",
      "type": "board",
      "manager": ""
    },
    {
      "id": "D003",
      "name": "Khoa Lâm sàng",
      "parentId": "D001",
      "type": "department",
      "manager": ""
    },
    {
      "id": "D004",
      "name": "Khoa Cận lâm sàng",
      "parentId": "D001",
      "type": "department",
      "manager": ""
    },
    {
      "id": "D005",
      "name": "Phòng Điều dưỡng",
      "parentId": "D001",
      "type": "department",
      "manager": ""
    },
    {
      "id": "D007",
      "name": "Phòng Tài chính kế toán",
      "parentId": "D001",
      "type": "department",
      "manager": ""
    },
    {
      "id": "D008",
      "name": "Phòng Tổng hợp",
      "parentId": "D001",
      "type": "department",
      "manager": ""
    }
  ],
  "employees": [],
  "leaveTypes": [
    {
      "id": "ANNUAL_LEAVE",
      "code": "ANNUAL_LEAVE",
      "name": "Phép năm",
      "paid": true,
      "paidRate": 100,
      "deductAnnualLeave": true,
      "countAsWorkingDay": true,
      "affectSalary": false,
      "maxDaysPerYear": 12,
      "requiresDocument": false,
      "approvalLevel": 1,
      "minAdvanceDays": 1,
      "applicableGender": "ALL",
      "color": "#2563eb"
    },
    {
      "id": "SICK_LEAVE_BHXH",
      "code": "SICK_LEAVE_BHXH",
      "name": "Nghỉ bệnh hưởng chế độ BHXH",
      "paid": false,
      "paidRate": 0,
      "countAsWorkingDay": false,
      "deductAnnualLeave": false,
      "deductAnnualLeaveBalance": false,
      "affectSalary": true,
      "salarySource": "social_insurance",
      "bhxhBenefitRate": 75,
      "maxDaysPerYear": 0,
      "requiresDocument": true,
      "requireMedicalDocument": true,
      "approvalLevel": 1,
      "minAdvanceDays": 0,
      "applicableGender": "ALL",
      "color": "#dc2626"
    },
    {
      "id": "SICK_LEAVE_COMPANY_PAID",
      "code": "SICK_LEAVE_COMPANY_PAID",
      "name": "Nghỉ bệnh hưởng lương công ty",
      "paid": true,
      "paidRate": 100,
      "countAsWorkingDay": true,
      "deductAnnualLeave": false,
      "deductAnnualLeaveBalance": false,
      "affectSalary": false,
      "salarySource": "company",
      "maxDaysPerYear": 0,
      "requiresDocument": true,
      "requireMedicalDocument": true,
      "approvalLevel": 1,
      "minAdvanceDays": 0,
      "applicableGender": "ALL",
      "color": "#f97316"
    },
    {
      "id": "UNPAID_LEAVE",
      "code": "UNPAID_LEAVE",
      "name": "Phép không lương",
      "paid": false,
      "paidRate": 0,
      "deductAnnualLeave": false,
      "countAsWorkingDay": false,
      "affectSalary": true,
      "maxDaysPerYear": 0,
      "requiresDocument": false,
      "approvalLevel": 2,
      "minAdvanceDays": 2,
      "applicableGender": "ALL",
      "color": "#64748b"
    }
  ],
  "leaveRequests": [],
  "attendanceLogs": [],
  "urgentAlerts": [],
  "overtimeRequests": [],
  "salaryAdjustments": [],
  "payrollRecords": [],
  "employeeContracts": [],
  "candidates": [],
  "trainings": [],
  "notifications": [],
  "auditLogs": [],
  "deviceRequests": [],
  "companyNetworks": []
}')
ON DUPLICATE KEY UPDATE data = VALUES(data);
