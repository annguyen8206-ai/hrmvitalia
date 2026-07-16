UPDATE hrm_state SET data = '{
  "adminAccounts": [
    {
      "id": "ADM001",
      "username": "admin",
      "fullName": "Admin HR",
      "systemRole": "hr_admin",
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
      "id": "D002",
      "name": "Phòng Tổng hợp",
      "parentId": "D001",
      "type": "department",
      "manager": ""
    },
    {
      "id": "D003",
      "name": "Phòng Kế toán",
      "parentId": "D001",
      "type": "department",
      "manager": ""
    },
    {
      "id": "D004",
      "name": "Lab Sinh học Phân tử",
      "parentId": "D001",
      "type": "department",
      "manager": ""
    },
    {
      "id": "D005",
      "name": "Lab Duy Khang - BP Sinh hóa Huyết Học",
      "parentId": "D001",
      "type": "department",
      "manager": ""
    },
    {
      "id": "D006",
      "name": "Ngân hàng Mô",
      "parentId": "D001",
      "type": "department",
      "manager": ""
    },
    {
      "id": "D007",
      "name": "PKĐK Duy Khang - Q7",
      "parentId": "D001",
      "type": "department",
      "manager": ""
    },
    {
      "id": "D008",
      "name": "PKĐK Duy Khang - CN Long Thành",
      "parentId": "D001",
      "type": "department",
      "manager": ""
    },
    {
      "id": "D009",
      "name": "Xây dựng DK",
      "parentId": "D001",
      "type": "department",
      "manager": ""
    },
    {
      "id": "D010",
      "name": "PKĐK Duy Khang - CN Chợ Gạo",
      "parentId": "D001",
      "type": "department",
      "manager": ""
    },
    {
      "id": "D011",
      "name": "Lab Duy Khang - BP Tế Bào",
      "parentId": "D001",
      "type": "department",
      "manager": ""
    },
    {
      "id": "D012",
      "name": "Lab Duy Khang - BP Tiền sản Miễn dịch",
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
      "requireApproval": true,
      "requireMedicalDocument": true,
      "requiresDocument": true,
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
      "requireApproval": true,
      "requireMedicalDocument": true,
      "requiresDocument": true,
      "approvalLevel": 1,
      "minAdvanceDays": 0,
      "applicableGender": "ALL",
      "color": "#f97316"
    },
    {
      "id": "WEDDING_LEAVE",
      "code": "WEDDING_LEAVE",
      "name": "Nghỉ kết hôn",
      "paid": true,
      "paidRate": 100,
      "deductAnnualLeave": false,
      "countAsWorkingDay": true,
      "affectSalary": false,
      "maxDaysPerYear": 3,
      "requiresDocument": true,
      "approvalLevel": 1,
      "minAdvanceDays": 2,
      "applicableGender": "ALL",
      "color": "#a855f7"
    },
    {
      "id": "CHILD_WEDDING_LEAVE",
      "code": "CHILD_WEDDING_LEAVE",
      "name": "Nghỉ con kết hôn",
      "paid": true,
      "paidRate": 100,
      "deductAnnualLeave": false,
      "countAsWorkingDay": true,
      "affectSalary": false,
      "maxDaysPerYear": 1,
      "requiresDocument": true,
      "approvalLevel": 1,
      "minAdvanceDays": 2,
      "applicableGender": "ALL",
      "color": "#0ea5e9"
    },
    {
      "id": "BEREAVEMENT_LEAVE",
      "code": "BEREAVEMENT_LEAVE",
      "name": "Nghỉ tang chế",
      "paid": true,
      "paidRate": 100,
      "deductAnnualLeave": false,
      "countAsWorkingDay": true,
      "affectSalary": false,
      "maxDaysPerYear": 3,
      "requiresDocument": true,
      "approvalLevel": 1,
      "minAdvanceDays": 0,
      "applicableGender": "ALL",
      "color": "#475569"
    },
    {
      "id": "PUBLIC_HOLIDAY",
      "code": "PUBLIC_HOLIDAY",
      "name": "Nghỉ lễ/tết",
      "paid": true,
      "paidRate": 100,
      "deductAnnualLeave": false,
      "countAsWorkingDay": true,
      "affectSalary": false,
      "maxDaysPerYear": 0,
      "requiresDocument": false,
      "approvalLevel": 0,
      "minAdvanceDays": 0,
      "applicableGender": "ALL",
      "color": "#16a34a"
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
  "companyNetworks": [],
  "allowanceTypes": []
}' WHERE id = 'main';