const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const mysql = require("mysql2/promise");

function loadEnvFile(filePath = path.join(__dirname, ".env")) {
  if (!fs.existsSync(filePath)) return;
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  lines.forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) return;
    const separator = trimmed.indexOf("=");
    if (separator === -1) return;
    const key = trimmed.slice(0, separator).trim();
    let value = trimmed.slice(separator + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (key && process.env[key] === undefined) process.env[key] = value;
  });
}

loadEnvFile();

const PORT = Number(process.env.PORT || 3100);
const NODE_ENV = process.env.NODE_ENV || "development";
const TRUST_PROXY = process.env.TRUST_PROXY === "true";
const ALLOW_LOCAL_IPS = process.env.ALLOW_LOCAL_IPS !== undefined ? process.env.ALLOW_LOCAL_IPS === "true" : NODE_ENV !== "production";
const AUTO_REGISTER_DEVICES = process.env.AUTO_REGISTER_DEVICES !== undefined ? process.env.AUTO_REGISTER_DEVICES === "true" : NODE_ENV !== "production";
const SESSION_TTL_HOURS = Number(process.env.SESSION_TTL_HOURS || 24 * 30);
const OFFICE_IPS = String(process.env.OFFICE_IPS || "")
  .split(",")
  .map((item) => item.trim())
  .filter(Boolean);
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, "public");
const DB_FILE = path.join(ROOT, "data", "hrm-db.json");
const UPLOAD_DIR = path.join(ROOT, "uploads", "contracts");
const ATTENDANCE_UPLOAD_DIR = path.join(ROOT, "uploads", "attendance");
const MYSQL_ENABLED = process.env.DB_CLIENT === "mysql" || String(process.env.DATABASE_URL || "").startsWith("mysql://");
const MYSQL_STATE_TABLE = process.env.DB_STATE_TABLE || "hrm_state";
let mysqlPool = null;
let mysqlReady = false;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".pdf": "application/pdf",
  ".svg": "image/svg+xml",
};

const defaultDb = {
  adminAccounts: [
    { id: "ADM001", username: "admin", fullName: "Admin HR", systemRole: "hr_admin", passwordHash: "pbkdf2$sha256$120000$b739018c4fdee4711f81a1fa748bf918$5fe0b5bbee8b05db5912b64bce563da86f79506218f574488c644151aaea3c52", status: "ACTIVE" },
  ],
  sessions: [],
  departments: [
    { id: "D001", name: "Ban giám đốc", parentId: "", type: "board", manager: "" },
    { id: "D002", name: "Phòng Tổng hợp", parentId: "D001", type: "department", manager: "" },
    { id: "D003", name: "Phòng Kế toán", parentId: "D001", type: "department", manager: "" },
    { id: "D004", name: "Lab Sinh học Phân tử", parentId: "D001", type: "department", manager: "" },
    { id: "D005", name: "Lab Duy Khang - BP Sinh hóa Huyết Học", parentId: "D001", type: "department", manager: "" },
    { id: "D006", name: "Ngân hàng Mô", parentId: "D001", type: "department", manager: "" },
    { id: "D007", name: "PKĐK Duy Khang - Q7", parentId: "D001", type: "department", manager: "" },
    { id: "D008", name: "PKĐK Duy Khang - CN Long Thành", parentId: "D001", type: "department", manager: "" },
    { id: "D009", name: "Xây dựng DK", parentId: "D001", type: "department", manager: "" },
    { id: "D010", name: "PKĐK Duy Khang - CN Chợ Gạo", parentId: "D001", type: "department", manager: "" },
    { id: "D011", name: "Lab Duy Khang - BP Tế Bào", parentId: "D001", type: "department", manager: "" },
    { id: "D012", name: "Lab Duy Khang - BP Tiền sản Miễn dịch", parentId: "D001", type: "department", manager: "" },
    { id: "D013", name: "Phòng Kinh doanh", parentId: "D001", type: "department", manager: "" },
    { id: "D014", name: "Phòng IT - Kỹ thuật", parentId: "D001", type: "department", manager: "" },
  ],
  messages: [],
  employees: [],
  leaveTypes: [
    { id: "ANNUAL_LEAVE", code: "ANNUAL_LEAVE", name: "Phép năm", paid: true, paidRate: 100, deductAnnualLeave: true, countAsWorkingDay: true, affectSalary: false, maxDaysPerYear: 12, requiresDocument: false, approvalLevel: 1, minAdvanceDays: 1, applicableGender: "ALL", color: "#2563eb" },
    { id: "UNPAID_LEAVE", code: "UNPAID_LEAVE", name: "Phép không lương", paid: false, paidRate: 0, deductAnnualLeave: false, countAsWorkingDay: false, affectSalary: true, maxDaysPerYear: 0, requiresDocument: false, approvalLevel: 1, minAdvanceDays: 2, applicableGender: "ALL", color: "#64748b" },
    { id: "SICK_LEAVE_BHXH", code: "SICK_LEAVE_BHXH", name: "Nghỉ bệnh hưởng chế độ BHXH", paid: false, paidRate: 0, countAsWorkingDay: false, deductAnnualLeave: false, deductAnnualLeaveBalance: false, affectSalary: true, salarySource: "social_insurance", bhxhBenefitRate: 75, maxDaysPerYear: 0, requireApproval: true, requireMedicalDocument: true, requiresDocument: true, approvalLevel: 1, minAdvanceDays: 0, applicableGender: "ALL", color: "#dc2626" },
    { id: "SICK_LEAVE_COMPANY_PAID", code: "SICK_LEAVE_COMPANY_PAID", name: "Nghỉ bệnh hưởng lương công ty", paid: true, paidRate: 100, countAsWorkingDay: true, deductAnnualLeave: false, deductAnnualLeaveBalance: false, affectSalary: false, salarySource: "company", maxDaysPerYear: 0, requireApproval: true, requireMedicalDocument: true, requiresDocument: true, approvalLevel: 1, minAdvanceDays: 0, applicableGender: "ALL", color: "#f97316" },
    { id: "WEDDING_LEAVE", code: "WEDDING_LEAVE", name: "Nghỉ kết hôn", paid: true, paidRate: 100, deductAnnualLeave: false, countAsWorkingDay: true, affectSalary: false, maxDaysPerYear: 3, requiresDocument: true, approvalLevel: 1, minAdvanceDays: 2, applicableGender: "ALL", color: "#a855f7" },
    { id: "CHILD_WEDDING_LEAVE", code: "CHILD_WEDDING_LEAVE", name: "Nghỉ con kết hôn", paid: true, paidRate: 100, deductAnnualLeave: false, countAsWorkingDay: true, affectSalary: false, maxDaysPerYear: 1, requiresDocument: true, approvalLevel: 1, minAdvanceDays: 2, applicableGender: "ALL", color: "#0ea5e9" },
    { id: "BEREAVEMENT_LEAVE", code: "BEREAVEMENT_LEAVE", name: "Nghỉ tang chế", paid: true, paidRate: 100, deductAnnualLeave: false, countAsWorkingDay: true, affectSalary: false, maxDaysPerYear: 3, requiresDocument: true, approvalLevel: 1, minAdvanceDays: 0, applicableGender: "ALL", color: "#475569" },
    { id: "PUBLIC_HOLIDAY", code: "PUBLIC_HOLIDAY", name: "Nghỉ lễ/tết", paid: true, paidRate: 100, deductAnnualLeave: false, countAsWorkingDay: true, affectSalary: false, maxDaysPerYear: 0, requiresDocument: false, approvalLevel: 0, minAdvanceDays: 0, applicableGender: "ALL", color: "#16a34a" },
  ],
  leaveRequests: [],
  attendanceLogs: [],
  urgentAlerts: [],
  overtimeRequests: [],
  nightShiftRequests: [],
  salaryAdjustments: [],
  payrollRecords: [],
  employeeContracts: [],
  candidates: [],
  trainings: [],
  notifications: [],
  auditLogs: [],
  deviceRequests: [],
  companyNetworks: [],
  allowanceTypes: [],
  evaluationCycles: [],
  performanceEvaluations: [],
};

const ALLOWANCE_TYPES = [
  { code: "MEAL_ALLOWANCE", name: "Phụ cấp ăn trưa/ăn giữa ca", defaultTaxable: false, taxFreeLimitType: "monthly_limit", needPolicyConfig: true },
  { code: "PHONE_ALLOWANCE", name: "Phụ cấp điện thoại", defaultTaxable: false, taxFreeLimitType: "company_policy_limit", needPolicyConfig: true },
  { code: "UNIFORM_ALLOWANCE", name: "Phụ cấp trang phục", defaultTaxable: false, taxFreeLimitType: "yearly_limit", needPolicyConfig: true },
  { code: "GASOLINE_ALLOWANCE", name: "Phụ cấp xăng xe/đi lại cố định", defaultTaxable: true },
  { code: "ATTENDANCE_ALLOWANCE", name: "Phụ cấp chuyên cần", defaultTaxable: true },
  { code: "POSITION_ALLOWANCE", name: "Phụ cấp chức vụ/trách nhiệm", defaultTaxable: true },
  { code: "OTHER_ALLOWANCE", name: "Phụ cấp khác", defaultTaxable: true },
];

const OVERTIME_PAYROLL_STATUSES = new Set(["HR_CONFIRMED", "PAYROLL_READY", "PAYROLL_LOCKED"]);
const OVERTIME_DAY_RATES = {
  weekday: 1.5,
  weekly_day_off: 2,
  public_holiday: 3,
  paid_leave_day: 3,
};

const TAX_POLICIES = [
  {
    code: "PIT_2026",
    effectiveFrom: "2026-01",
    personalDeduction: 15500000,
    dependentDeduction: 6200000,
    progressiveBrackets: [
      { from: 0, to: 10000000, rate: 0.05 },
      { from: 10000000, to: 30000000, rate: 0.10 },
      { from: 30000000, to: 60000000, rate: 0.20 },
      { from: 60000000, to: 100000000, rate: 0.30 },
      { from: 100000000, to: null, rate: 0.35 },
    ],
  },
];

const INSURANCE_POLICIES = [
  {
    code: "BH_2026",
    effectiveFrom: "2026-01",
    employeeRates: { bhxh: 0.08, bhyt: 0.015, bhtn: 0.01 },
    employerRates: { bhxh: 0.175, bhyt: 0.03, bhtn: 0.01 },
    needMinMaxBaseByRegion: true,
  },
];

const CONTRACT_EXPIRY_POLICY = {
  enabled: true,
  reminderDaysBeforeExpiry: [60, 30, 15, 7, 3, 1],
  notifyOnExpiryDate: true,
  notifyAfterExpiryDays: [1, 7, 15, 30],
  criticalAfterExpiryDays: 30,
};

function defaultEmployeeConfig(employee = {}) {
  const salary = Number(employee.salaryGross || employee.baseSalary || employee.base_salary || 12000000);
  const standardWorkDays = Number(employee.standardWorkDays || employee.payrollWorkDays || employee.monthlyWorkDays || employee.standard_work_days || 26);
  const baseSalary = Number(employee.baseSalary || employee.base_salary || salary);
  const insuranceSalary = Number(employee.insuranceSalary || employee.insurance_salary || baseSalary);
  const insuranceFlag = employee.insuranceApplicable ?? employee.insurance_applicable;
  const contractType = employee.contractType || employee.contract_type || (employee.status === "Thử việc" ? "probation_contract" : "labor_contract");
  return {
    workDays: Array.isArray(employee.workDays) ? employee.workDays : parseWorkDays(employee.workDays || employee.work_days || "1,2,3,4,5"),
    shiftStart: employee.shiftStart || employee.shift_start || "08:00",
    shiftEnd: employee.shiftEnd || employee.shift_end || "17:00",
    checkinWindow: Number(employee.checkinWindow || employee.checkin_window || 30),
    checkoutWindow: Number(employee.checkoutWindow || employee.checkout_window || 30),
    salaryType: employee.salaryType || employee.salary_type || "monthly",
    standardWorkDays,
    baseSalary,
    contractType,
    employmentStatus: employee.employmentStatus || employee.employment_status || employee.status || "",
    kpiAmount: Number(employee.kpiAmount || employee.kpi_amount || 0),
    allowanceTransport: Number(employee.allowanceTransport || employee.allowance_transport || 0),
    allowanceMeal: Number(employee.allowanceMeal || employee.allowance_meal || 0),
    allowancePhone: Number(employee.allowancePhone || employee.allowance_phone || 0),
    allowanceUniform: Number(employee.allowanceUniform || employee.allowance_uniform || 0),
    allowanceHazard: Number(employee.allowanceHazard || employee.allowance_hazard || 0),
    allowanceResponsibility: Number(employee.allowanceResponsibility || employee.allowance_responsibility || 0),
    allowanceOther: Number(employee.allowanceOther || employee.allowance_other || 0),
    allowanceTaxable: Number(employee.allowanceTaxable || employee.allowance_taxable || 0),
    allowanceNonTaxable: Number(employee.allowanceNonTaxable || employee.allowance_non_taxable || 0),
    bonusAmount: Number(employee.bonusAmount || employee.bonus_amount || 0),
    commissionAmount: Number(employee.commissionAmount || employee.commission_amount || 0),
    probationStartDate: employee.probationStartDate || employee.probation_start_date || "",
    probationEndDate: employee.probationEndDate || employee.probation_end_date || "",
    probationSalaryPercent: Number(employee.probationSalaryPercent || employee.probation_salary_percent || 85),
    insuranceApplicable: isProbationContract({ contractType }) ? false : !(insuranceFlag === false || insuranceFlag === "false"),
    disableInsuranceCheckbox: isProbationContract({ contractType }),
    insuranceSalary,
    socialInsurancePercent: Number(employee.socialInsurancePercent || employee.social_insurance_percent || 8),
    healthInsurancePercent: Number(employee.healthInsurancePercent || employee.health_insurance_percent || 1.5),
    unemploymentInsurancePercent: Number(employee.unemploymentInsurancePercent || employee.unemployment_insurance_percent || 1),
    employerSocialInsurancePercent: Number(employee.employerSocialInsurancePercent || employee.employer_social_insurance_percent || 17.5),
    employerHealthInsurancePercent: Number(employee.employerHealthInsurancePercent || employee.employer_health_insurance_percent || 3),
    employerUnemploymentInsurancePercent: Number(employee.employerUnemploymentInsurancePercent || employee.employer_unemployment_insurance_percent || 1),
    personalIncomeTax: Number(employee.personalIncomeTax || employee.personal_income_tax || 0),
    numberOfDependents: Number(employee.numberOfDependents || employee.number_of_dependents || 0),
    pitCommitmentAvailable: employee.pitCommitmentAvailable === true || employee.pitCommitmentAvailable === "true" || employee.pit_commitment_available === "yes",
    minimumWageRegion: employee.minimumWageRegion || employee.minimum_wage_region || "I",
    advancePayment: Number(employee.advancePayment || employee.advance_payment || 0),
    otherDeduction: Number(employee.otherDeduction || employee.other_deduction || 0),
    nightShiftRate: Number(employee.nightShiftRate || employee.night_shift_rate || 0),
    overtimeRateWeekday: Number(employee.overtimeRateWeekday || employee.overtime_rate_weekday || OVERTIME_DAY_RATES.weekday),
    overtimeRateWeeklyDayOff: Number(employee.overtimeRateWeeklyDayOff || employee.overtime_rate_weekly_day_off || OVERTIME_DAY_RATES.weekly_day_off),
    overtimeRatePublicHoliday: Number(employee.overtimeRatePublicHoliday || employee.overtime_rate_public_holiday || OVERTIME_DAY_RATES.public_holiday),
    overtimeRatePaidLeaveDay: Number(employee.overtimeRatePaidLeaveDay || employee.overtime_rate_paid_leave_day || OVERTIME_DAY_RATES.paid_leave_day),
    lateDeductPerMin: Number(employee.lateDeductPerMin || employee.late_deduct_per_min || 0),
    absentDeduct: Number(employee.absentDeduct || employee.absent_deduct || Math.round(salary / Math.max(standardWorkDays, 1))),
  };
}

// Đồng bộ checklist mới vào các phiếu đánh giá chưa hoàn thành (COMPLETED giữ nguyên).
// Giữ điểm NV đã nhập nếu công việc trùng (theo taskId, rồi theo tên); phiếu chờ QL chấm quay về chờ NV tự đánh giá.
function syncPendingEvaluations(db, employeeId, checklist) {
  let synced = 0;
  (db.performanceEvaluations || []).forEach((ev) => {
    if (ev.employeeId !== employeeId) return;
    if (ev.status !== "PENDING_EMPLOYEE" && ev.status !== "PENDING_MANAGER") return;
    const old = ev.checklistScores || [];
    ev.checklistScores = checklist.map((t) => {
      const prev = old.find((o) => o.taskId === t.id) || old.find((o) => String(o.taskName || "").trim() === String(t.task || "").trim());
      return { taskId: t.id || idFor("CHK"), taskName: t.task || "", weight: Number(t.weight) || 0, employeeScore: Number(prev?.employeeScore) || 0, managerScore: 0 };
    });
    Object.assign(ev, { status: "PENDING_EMPLOYEE", employeeTotalScore: 0, managerTotalScore: 0, finalScore: 0, systemRemark: "", updatedAt: new Date().toISOString() });
    synced += 1;
  });
  return synced;
}

function normalizeEmployeePayload(body = {}) {
  const cfg = defaultEmployeeConfig(body);
  const levelRole = body.level === "Director" ? "director" : body.level === "Manager" ? "manager" : "employee";
  const allowedRoles = new Set(["employee", "manager", "deputy_manager", "hr_staff", "hr_admin", "director"]);
  const selectedRole = allowedRoles.has(body.systemRole) ? body.systemRole : levelRole;
  const annualLeave = Number(body.annualLeave || body.annual_leave || 12);
  const leaveCarriedOver = Number(body.leaveCarriedOver || body.leave_carried_over || 0);
  const leaveAccrualPerMonth = Number(body.leaveAccrualPerMonth || body.leave_accrual_per_month || annualLeave / 12);
  const contractType = body.contractType || body.contract_type || (body.status === "Thử việc" ? "probation" : "12m");
  const configuredGross = cfg.baseSalary + cfg.kpiAmount + payrollAllowanceParts(cfg).total + cfg.bonusAmount + cfg.commissionAmount;
  const { password, passwordHash, ...safeBody } = body;
  return {
    ...safeBody,
    status: body.status || "Đang làm",
    systemRole: selectedRole,
    annualLeave,
    leaveCarriedOver,
    leaveAccrualPerMonth,
    contractType,
    contractEndDate: body.contractEndDate || body.contract_end_date || "",
    probationStartDate: cfg.probationStartDate,
    jobChecklist: Array.isArray(body.jobChecklist) ? body.jobChecklist : [],
    probationEndDate: cfg.probationEndDate,
    probationSalaryPercent: cfg.probationSalaryPercent,
    allowanceMeal: Number(body.allowanceMeal || body.allowance_meal || 0),
    allowancePhone: Number(body.allowancePhone || body.allowance_phone || 0),
    allowanceTransport: Number(body.allowanceTransport || body.allowance_transport || 0),
    allowanceUniform: Number(body.allowanceUniform || body.allowance_uniform || 0),
    allowanceHazard: Number(body.allowanceHazard || body.allowance_hazard || 0),
    allowanceResponsibility: Number(body.allowanceResponsibility || body.allowance_responsibility || 0),
    allowanceOther: Number(body.allowanceOther || body.allowance_other || 0),
    allowanceTaxable: cfg.allowanceTaxable,
    allowanceNonTaxable: cfg.allowanceNonTaxable,
    bonusAmount: cfg.bonusAmount,
    commissionAmount: cfg.commissionAmount,
    allowanceNote: body.allowanceNote || body.allowance_note || "",
    salaryGross: Number(body.salaryGross || configuredGross || 0),
    workDays: cfg.workDays,
    standardWorkDays: cfg.standardWorkDays,
    shiftStart: cfg.shiftStart,
    shiftEnd: cfg.shiftEnd,
    checkinWindow: cfg.checkinWindow,
    checkoutWindow: cfg.checkoutWindow,
    salaryType: cfg.salaryType,
    baseSalary: cfg.baseSalary,
    kpiAmount: cfg.kpiAmount,
    insuranceApplicable: cfg.insuranceApplicable,
    insuranceSalary: cfg.insuranceSalary,
    socialInsurancePercent: cfg.socialInsurancePercent,
    healthInsurancePercent: cfg.healthInsurancePercent,
    unemploymentInsurancePercent: cfg.unemploymentInsurancePercent,
    employerSocialInsurancePercent: cfg.employerSocialInsurancePercent,
    employerHealthInsurancePercent: cfg.employerHealthInsurancePercent,
    employerUnemploymentInsurancePercent: cfg.employerUnemploymentInsurancePercent,
    personalIncomeTax: cfg.personalIncomeTax,
    numberOfDependents: cfg.numberOfDependents,
    pitCommitmentAvailable: cfg.pitCommitmentAvailable,
    minimumWageRegion: cfg.minimumWageRegion,
    advancePayment: cfg.advancePayment,
    otherDeduction: cfg.otherDeduction,
    nightShiftRate: cfg.nightShiftRate,
    overtimeRateWeekday: cfg.overtimeRateWeekday,
    overtimeRateWeeklyDayOff: cfg.overtimeRateWeeklyDayOff,
    overtimeRatePublicHoliday: cfg.overtimeRatePublicHoliday,
    overtimeRatePaidLeaveDay: cfg.overtimeRatePaidLeaveDay,
    lateDeductPerMin: cfg.lateDeductPerMin,
    absentDeduct: cfg.absentDeduct,
  };
}

function employeeAllowanceTotal(employee = {}) {
  return [
    "allowanceTransport",
    "allowanceMeal",
    "allowancePhone",
    "allowanceUniform",
    "allowanceHazard",
    "allowanceResponsibility",
    "allowanceOther",
  ].reduce((sum, key) => sum + Number(employee[key] || 0), 0);
}

function payrollAllowanceParts(employee = {}, record = {}, standardDays = 0, actualDays = 0) {
  let itemizedAllowance = employeeAllowanceTotal(employee);
  if (standardDays > 0) {
    const ratio = Math.min(1.0, actualDays / standardDays);
    itemizedAllowance = Math.round(itemizedAllowance * ratio);
  }
  const hasRecordAllowance = "allowance" in record && record.allowance !== "" && record.allowance !== null;
  const recordAllowance = Number(record.allowance || 0);
  
  const nonTaxable = hasRecordAllowance ? recordAllowance : itemizedAllowance;
  const taxable = 0;
  
  return {
    taxable,
    nonTaxable,
    total: taxable + nonTaxable,
    unclassified: false,
  };
}

function normalizedContractType(employee = {}) {
  const type = employee.contractType || employee.contract_type || "";
  if (["probation", "probation_contract"].includes(type)) return "probation_contract";
  if (["labor_contract", "12m", "24m", "indefinite"].includes(type)) return "labor_contract";
  return type || "labor_contract";
}

function isProbationContract(employee = {}) {
  return normalizedContractType(employee) === "probation_contract";
}

function policyForMonth(policies = [], month = "") {
  const payrollMonth = String(month || new Date().toISOString().slice(0, 7));
  return [...policies]
    .filter((policy) => !policy.effectiveFrom || String(policy.effectiveFrom) <= payrollMonth)
    .sort((a, b) => String(b.effectiveFrom || "").localeCompare(String(a.effectiveFrom || "")))[0]
    || policies[0]
    || {};
}

function payrollInsurance(employee = {}, record = {}) {
  if (employee.insuranceApplicable === false || isProbationContract(employee)) {
    return { employeeInsurance: 0, employerInsurance: 0, employeeRate: 0, employerRate: 0, warnings: [] };
  }
  const policy = policyForMonth(INSURANCE_POLICIES, record.month);
  const insuranceSalary = Number(record.insuranceSalary || employee.insuranceSalary || employee.baseSalary || 0);
  const employeeRate = Number(record.socialInsurancePercent ?? employee.socialInsurancePercent ?? (policy.employeeRates?.bhxh || 0) * 100)
    + Number(record.healthInsurancePercent ?? employee.healthInsurancePercent ?? (policy.employeeRates?.bhyt || 0) * 100)
    + Number(record.unemploymentInsurancePercent ?? employee.unemploymentInsurancePercent ?? (policy.employeeRates?.bhtn || 0) * 100);
  const employerRate = Number(record.employerSocialInsurancePercent ?? employee.employerSocialInsurancePercent ?? (policy.employerRates?.bhxh || 0) * 100)
    + Number(record.employerHealthInsurancePercent ?? employee.employerHealthInsurancePercent ?? (policy.employerRates?.bhyt || 0) * 100)
    + Number(record.employerUnemploymentInsurancePercent ?? employee.employerUnemploymentInsurancePercent ?? (policy.employerRates?.bhtn || 0) * 100);
  const warnings = [];
  if (policy.needMinMaxBaseByRegion) warnings.push("BHXH đang dùng mức lương đóng BH đã nhập; cần cấu hình trần/sàn theo vùng trước khi chốt lương thật.");
  return {
    employeeInsurance: insuranceSalary * employeeRate / 100,
    employerInsurance: insuranceSalary * employerRate / 100,
    employeeRate,
    employerRate,
    policyCode: policy.code || "",
    warnings,
  };
}

function personalIncomeTaxOfficial(taxableAfterDeduction, policy = TAX_POLICIES[0]) {
  let remaining = Math.max(0, Number(taxableAfterDeduction || 0));
  let tax = 0;
  for (const bracket of policy.progressiveBrackets || []) {
    if (remaining <= 0) break;
    const from = Number(bracket.from || 0);
    const to = bracket.to === null || bracket.to === undefined ? Infinity : Number(bracket.to);
    const size = Math.max(0, to - from);
    const rate = Number(bracket.rate || 0);
    const amount = Math.min(remaining, size);
    tax += amount * rate;
    remaining -= amount;
  }
  return tax;
}

function calculatePayrollTax(employee = {}, gross = 0, nonTaxableAllowance = 0, employeeInsurance = 0, record = {}) {
  if (record.pitCalculationMode === "manual") return Math.max(0, Number(record.manualPitAmount || 0));
  const policy = policyForMonth(TAX_POLICIES, record.month);
  const taxableIncome = Math.max(0, gross - Number(nonTaxableAllowance || 0));
  if (isProbationContract(employee)) {
    return taxableIncome >= 2000000 && !employee.pitCommitmentAvailable ? taxableIncome * 0.1 : 0;
  }
  const personalDeduction = Number(policy.personalDeduction || 0);
  const dependentDeduction = Number(employee.numberOfDependents || 0) * Number(policy.dependentDeduction || 0);
  return personalIncomeTaxOfficial(taxableIncome - employeeInsurance - personalDeduction - dependentDeduction, policy);
}

function minimumWageForRegion(region = "I") {
  return { I: 5310000, II: 4730000, III: 4140000, IV: 3700000 }[region] || 5310000;
}

function payrollWarnings(employee = {}, record = {}, allowanceParts = {}) {
  const warnings = [];
  if (Number(employee.probationSalaryPercent || 85) < 85) warnings.push("Lương thử việc thấp hơn 85% lương chính thức.");
  if (Number(employee.baseSalary || 0) > 0 && Number(employee.baseSalary || 0) < minimumWageForRegion(employee.minimumWageRegion)) warnings.push("Lương chính thức thấp hơn lương tối thiểu vùng.");
  if (!Number(record.workDays || employee.standardWorkDays || 0) || !Number(record.payrollPaidDays ?? record.actualDays ?? 0)) warnings.push("Thiếu hoặc chưa có ngày công để tính lương chính xác.");
  if (employee.insuranceApplicable !== false && !isProbationContract(employee) && !Number(employee.insuranceSalary || 0)) warnings.push("Có đóng bảo hiểm nhưng chưa cấu hình mức lương đóng BHXH.");
  if (isProbationContract(employee) && !employee.pitCommitmentAvailable) warnings.push("Cần kiểm tra cam kết thuế nếu thu nhập thử việc từ 2 triệu/lần trở lên.");
  if (allowanceParts.unclassified) warnings.push("Phụ cấp chưa phân loại chịu thuế/không chịu thuế, hệ thống tạm tính là chịu thuế.");
  const insuranceParts = record.insuranceParts || {};
  if (Array.isArray(insuranceParts.warnings)) warnings.push(...insuranceParts.warnings);
  return warnings;
}

function dateOnly(value) {
  if (!value) return null;
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function probationPercent(employee = {}) {
  const value = Number(employee.probationSalaryPercent || employee.probation_salary_percent || 85);
  if (!Number.isFinite(value) || value <= 0) return 85;
  return Math.min(value, 100);
}

function isProbationDate(dateValue, employee = {}) {
  const date = dateOnly(dateValue);
  const start = dateOnly(employee.probationStartDate || employee.probation_start_date || employee.startDate);
  const end = dateOnly(employee.probationEndDate || employee.probation_end_date);
  if (!date) return false;
  if (start && end) return date >= start && date <= end;
  const status = String(employee.employmentStatus || employee.employment_status || employee.status || "").toLowerCase();
  return ["probation", "thu viec", "thử việc"].includes(status);
}

function monthProbationRatio(month, employee = {}) {
  const [year, mon] = String(month || "").split("-").map(Number);
  const start = dateOnly(employee.probationStartDate || employee.probation_start_date || employee.startDate);
  const end = dateOnly(employee.probationEndDate || employee.probation_end_date);
  if (!year || !mon || !start || !end) return 0;
  const monthStart = new Date(year, mon - 1, 1);
  const monthEnd = new Date(year, mon, 0);
  const overlapStart = start > monthStart ? start : monthStart;
  const overlapEnd = end < monthEnd ? end : monthEnd;
  if (overlapStart > overlapEnd) return 0;
  const overlapDays = Math.floor((overlapEnd - overlapStart) / 86400000) + 1;
  return overlapDays / monthEnd.getDate();
}

function probationBaseBreakdown(employee = {}, baseSalary = 0, workDays = 26, paidDays = 0, attendanceDates = [], month = "") {
  const cappedDays = Math.min(Math.max(Number(paidDays) || 0, 0), Math.max(Number(workDays) || 1, 1));
  const uniqueDates = [...new Set((attendanceDates || []).filter(Boolean).map((date) => String(date).slice(0, 10)))];
  let probationDays = uniqueDates.filter((date) => isProbationDate(date, employee)).length;
  let officialDays = Math.max(0, uniqueDates.length - probationDays);
  const unknownDays = Math.max(0, cappedDays - uniqueDates.length);
  if (unknownDays > 0) {
    probationDays += Math.min(unknownDays, Math.round(unknownDays * monthProbationRatio(month, employee)));
    officialDays = Math.max(0, cappedDays - probationDays);
  } else if (uniqueDates.length > cappedDays) {
    const diff = uniqueDates.length - cappedDays;
    if (officialDays >= diff) {
      officialDays -= diff;
    } else {
      probationDays -= (diff - officialDays);
      officialDays = 0;
    }
  }
  if (!uniqueDates.length && unknownDays === 0) officialDays = cappedDays;
  const dayRate = Number(baseSalary || 0) / Math.max(Number(workDays || 1), 1);
  const rate = probationPercent(employee) / 100;
  const baseEarned = dayRate * (officialDays + probationDays * rate);
  return {
    baseEarned,
    probationDays: Number(probationDays.toFixed(2)),
    officialDays: Number(officialDays.toFixed(2)),
    probationSalaryPercent: probationPercent(employee),
  };
}

function salaryBaseForDate(employee = {}, dateValue = "") {
  const baseSalary = Number(employee.baseSalary || employee.base_salary || employee.salaryGross || 0);
  return isProbationDate(dateValue, employee) ? baseSalary * (probationPercent(employee) / 100) : baseSalary;
}

function contractLabel(type) {
  return {
    probation: "Thử việc",
    probation_contract: "Hợp đồng thử việc",
    fixed_term_labor_contract: "HĐLĐ xác định thời hạn",
    labor_contract: "HĐLĐ",
    "12m": "HĐ 12 tháng",
    "24m": "HĐ 24 tháng",
    indefinite: "Không xác định hạn",
    indefinite_labor_contract: "HĐLĐ không xác định thời hạn",
    seasonal: "Thời vụ",
    seasonal_or_specific_contract: "Hợp đồng thời vụ/theo công việc",
  }[type] || type || "Chưa phân loại";
}

function daysUntil(dateValue) {
  if (!dateValue) return null;
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const end = new Date(`${dateValue}T00:00:00`);
  if (Number.isNaN(end.getTime())) return null;
  return Math.ceil((end - start) / 86400000);
}

function normalizeContractType(type = "") {
  if (["probation", "probation_contract"].includes(type)) return "probation_contract";
  if (["12m", "24m", "labor_contract", "fixed_term", "fixed_term_labor_contract"].includes(type)) return "fixed_term_labor_contract";
  if (["indefinite", "indefinite_labor_contract"].includes(type)) return "indefinite_labor_contract";
  if (["seasonal", "seasonal_or_specific_contract"].includes(type)) return "seasonal_or_specific_contract";
  return type || "fixed_term_labor_contract";
}

function contractPolicySeverity(daysUntilExpiry, daysAfterExpiry) {
  if (daysAfterExpiry > 0) return "critical";
  if (daysUntilExpiry === 0) return "high";
  if (daysUntilExpiry <= 7) return "high";
  if (daysUntilExpiry <= 30) return "medium";
  return "low";
}

function latestContractRows(db) {
  const rows = [];
  const activeStatuses = new Set(["ended", "cancelled", "renewed", "SUPERSEDED"]);
  for (const employee of db.employees || []) {
    if (employee.status === "Đã nghỉ việc") continue;
    const contracts = (db.employeeContracts || [])
      .filter((contract) => contract.employeeId === employee.id && !activeStatuses.has(contract.status))
      .sort((a, b) => String(b.startDate || b.createdAt || "").localeCompare(String(a.startDate || a.createdAt || "")));
    const contract = contracts.find((item) => item.isLatest === true) || contracts[0] || null;
    rows.push({ employee, contract });
  }
  return rows;
}

function contractWarnings(db, withinDays = 60) {
  const today = new Date();
  const todayDate = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return latestContractRows(db)
    .map(({ employee, contract }) => {
      const contractType = normalizeContractType(contract?.contractType || employee.contractType);
      if (contractType === "indefinite_labor_contract") return null;
      const endDate = contract?.endDate || employee.contractEndDate || "";
      const end = endDate ? new Date(`${String(endDate).slice(0, 10)}T00:00:00`) : null;
      if (!end || Number.isNaN(end.getTime())) {
        return {
          id: `CONTRACT_MISSING_END_${contract?.id || employee.id}`,
          type: "CONTRACT_MISSING_END_DATE",
          severity: "critical",
          employeeId: employee.id,
          contractId: contract?.id || "",
          title: `Hợp đồng của ${employee.fullName} thiếu ngày kết thúc`,
          detail: "Hợp đồng có thời hạn nhưng chưa có ngày kết thúc để theo dõi nhắc hạn.",
          status: "OPEN",
          createdAt: new Date().toISOString(),
          daysLeft: null,
          recommendedAction: "update_contract_end_date",
        };
      }
      const diff = Math.ceil((end - todayDate) / 86400000);
      const daysAfterExpiry = diff < 0 ? Math.abs(diff) : 0;
      if (diff > withinDays && daysAfterExpiry === 0) return null;
      const severity = contractPolicySeverity(diff, daysAfterExpiry);
      const conversionRequired = daysAfterExpiry >= CONTRACT_EXPIRY_POLICY.criticalAfterExpiryDays;
      return {
        id: `${daysAfterExpiry > 0 ? "CONTRACT_EXPIRED" : "CONTRACT_EXPIRING"}_${contract?.id || employee.id}`,
        type: conversionRequired ? "CONTRACT_CONVERSION_REQUIRED" : daysAfterExpiry > 0 ? "CONTRACT_EXPIRED" : "CONTRACT_EXPIRING",
        severity: severity.toUpperCase(),
        employeeId: employee.id,
        contractId: contract?.id || "",
        contractNo: contract?.contractNo || "",
        contractType,
        contractTypeLabel: contractLabel(contractType),
        startDate: contract?.startDate || employee.startDate || "",
        endDate: String(endDate).slice(0, 10),
        title: daysAfterExpiry > 0 ? `${employee.fullName} đã hết hạn hợp đồng ${daysAfterExpiry} ngày` : `${employee.fullName} sắp hết hạn hợp đồng`,
        detail: daysAfterExpiry > 0
          ? `${contractLabel(contractType)} đã hết hạn ngày ${String(endDate).slice(0, 10)} (${daysAfterExpiry} ngày).`
          : `${contractLabel(contractType)} hết hạn ngày ${String(endDate).slice(0, 10)} (${diff} ngày nữa).`,
        status: "OPEN",
        createdAt: new Date().toISOString(),
        daysLeft: diff,
        daysUntilExpiry: diff,
        daysAfterExpiry,
        actionRequired: conversionRequired ? "convert_to_indefinite_or_create_legal_review" : "",
        recommendedAction: conversionRequired ? "convert_to_indefinite" : "review_for_renewal",
      };
    })
    .filter(Boolean)
    .sort((a, b) => (a.daysUntilExpiry ?? 9999) - (b.daysUntilExpiry ?? 9999));
}

function contractNotificationType(alert) {
  if (alert.type === "CONTRACT_MISSING_END_DATE") return "CONTRACT_MISSING_END_DATE";
  if (alert.type === "CONTRACT_CONVERSION_REQUIRED") return "CONTRACT_CONVERSION_REQUIRED";
  if (alert.daysAfterExpiry > 0) return "CONTRACT_EXPIRED";
  if (alert.daysUntilExpiry === 0) return "CONTRACT_EXPIRES_TODAY";
  return "CONTRACT_EXPIRING";
}

function notificationExistsToday(db, key) {
  const today = new Date().toISOString().slice(0, 10);
  return (db.notifications || []).some((item) => item.dedupeKey === key && String(item.createdAt || "").slice(0, 10) === today);
}

function createContractExpiryNotifications(db, actor = { id: "SYSTEM", role: "SYSTEM" }) {
  const alerts = contractWarnings(db, 60);
  const created = [];
  const employeeById = Object.fromEntries((db.employees || []).map((employee) => [employee.id, employee]));
  const departmentById = Object.fromEntries((db.departments || []).map((department) => [department.id, department]));
  for (const alert of alerts) {
    const type = contractNotificationType(alert);
    const reminderAllowed = alert.daysAfterExpiry > 0
      ? CONTRACT_EXPIRY_POLICY.notifyAfterExpiryDays.includes(alert.daysAfterExpiry) || alert.daysAfterExpiry >= CONTRACT_EXPIRY_POLICY.criticalAfterExpiryDays
      : CONTRACT_EXPIRY_POLICY.reminderDaysBeforeExpiry.includes(alert.daysUntilExpiry) || (alert.daysUntilExpiry === 0 && CONTRACT_EXPIRY_POLICY.notifyOnExpiryDate) || type === "CONTRACT_MISSING_END_DATE";
    if (!reminderAllowed) continue;
    const dedupeKey = `${alert.employeeId}|${alert.contractId || ""}|${type}|${new Date().toISOString().slice(0, 10)}`;
    if (notificationExistsToday(db, dedupeKey)) continue;
    const employee = employeeById[alert.employeeId] || {};
    const department = departmentById[employee.departmentId] || {};
    const content = [
      `Nhân viên: ${employee.fullName || ""} - ${employee.code || ""}`,
      `Phòng ban: ${department.name || ""}`,
      `Chức danh: ${employee.position || ""}`,
      `Loại hợp đồng: ${alert.contractTypeLabel || ""}`,
      `Số hợp đồng: ${alert.contractNo || ""}`,
      `Ngày bắt đầu: ${alert.startDate || ""}`,
      `Ngày hết hạn: ${alert.endDate || ""}`,
      alert.daysAfterExpiry > 0 ? `Đã quá hạn: ${alert.daysAfterExpiry} ngày` : `Số ngày còn lại: ${alert.daysUntilExpiry}`,
      `Hành động đề xuất: ${alert.recommendedAction || "review_for_renewal"}`,
    ].join("\n");
    const notification = {
      id: idFor("N"),
      audience: "HR",
      title: alert.title,
      channel: "In-app",
      content,
      employeeId: alert.employeeId,
      departmentId: employee.departmentId || "",
      notificationType: type,
      severity: alert.severity,
      dedupeKey,
      createdAt: new Date().toISOString(),
    };
    db.notifications.unshift(notification);
    db.auditLogs.unshift({
      id: idFor("LOG"),
      action: type === "CONTRACT_CONVERSION_REQUIRED" ? "CONTRACT_CONVERSION_REQUIRED_ALERT" : `${type}_NOTIFICATION_CREATED`,
      entity: "employeeContracts",
      entityId: alert.contractId || "",
      actorId: actor.id || "SYSTEM",
      actorRole: actor.role || "SYSTEM",
      beforeValue: null,
      afterValue: { notificationType: type, daysUntilExpiry: alert.daysUntilExpiry, daysAfterExpiry: alert.daysAfterExpiry },
      reason: "Daily contract expiry job",
      createdAt: new Date().toISOString(),
    });
    created.push(notification);
  }
  return { alerts, created };
}

function payrollContractWarnings(db, employee = {}) {
  if (!employee?.id || employee.status === "Đã nghỉ việc") return [];
  const alert = contractWarnings(db, 0).find((item) => item.employeeId === employee.id && Number(item.daysAfterExpiry || 0) > 0);
  if (!alert) return [];
  const warnings = [`Nhân viên đang active nhưng hợp đồng đã hết hạn ${alert.daysAfterExpiry} ngày/chưa gia hạn.`];
  if (Number(alert.daysAfterExpiry || 0) >= CONTRACT_EXPIRY_POLICY.criticalAfterExpiryDays) warnings.push("CRITICAL: Hợp đồng quá hạn từ 30 ngày, cần HR review trước khi chốt lương.");
  return warnings;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function formatMoneyVnd(value) {
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(Number(value || 0));
}

function payrollStatusLabel(status) {
  return {
    PENDING_EMPLOYEE: "Chờ nhân viên xác nhận",
    EMPLOYEE_CONFIRMED: "Nhân viên đã xác nhận",
    EMPLOYEE_COMPLAINED: "Nhân viên khiếu nại",
    FINALIZED: "Đã chốt lương",
    DISPUTED: "Nhân viên khiếu nại",
    PENDING_DIRECTOR: "Chờ Ban giám đốc duyệt",
    APPROVED: "Đã duyệt",
    DIRECTOR_REJECTED: "BGĐ yêu cầu kiểm tra lại",
  }[status] || status || "Chưa rõ";
}

function departmentNameFor(db, employee) {
  return db.departments.find((item) => item.id === employee.departmentId)?.name || "Chưa phân phòng";
}

function contractStatusLabel(status) {
  return {
    active: "Đang hiệu lực",
    expiring_soon: "Sắp hết hạn",
    renewal_pending_manager: "Chờ trưởng phòng đánh giá gia hạn",
    renewal_pending_hr: "Chờ HR xử lý gia hạn",
    renewal_pending_director: "Chờ duyệt gia hạn",
    contract_prepared: "Đã chuẩn bị hợp đồng mới",
    signing_pending: "Chờ ký hợp đồng",
    renewed: "Đã gia hạn/ký mới",
    expired_grace_period: "Đã hết hạn trong thời gian xử lý",
    conversion_required: "Cần chuyển HĐLĐ không xác định thời hạn",
    ended: "Đã kết thúc",
    cancelled: "Đã hủy",
    SENT_TO_EMPLOYEE: "Đã gửi nhân viên",
    ACKNOWLEDGED: "Nhân viên đã xem",
    SUPERSEDED: "Đã thay thế",
  }[status] || status || "Đã gửi nhân viên";
}

function buildContractContent(db, employee) {
  const today = new Date();
  const contractEnd = employee.contractEndDate ? formatDateForContract(employee.contractEndDate) : "Không xác định thời hạn";
  const allowances = [
    ["Phụ cấp ăn trưa", Number(employee.allowanceMeal || 0)],
    ["Phụ cấp điện thoại", Number(employee.allowancePhone || 0)],
    ["Phụ cấp trách nhiệm", Number(employee.allowanceResponsibility || 0)],
    ["Phụ cấp khác", Number(employee.allowanceOther || 0)],
  ];
  const totalAllowance = allowances.reduce((sum, [, value]) => sum + value, 0);
  const totalIncome = Number(employee.salaryGross || employee.baseSalary || 0) + totalAllowance;
  const parts = {
    company: "Công ty Vitalia",
    code: escapeHtml(employee.code),
    name: escapeHtml(employee.fullName),
    dob: employee.dob ? formatDateForContract(employee.dob) : "Chưa cập nhật",
    phone: escapeHtml(employee.phone || "Chưa cập nhật"),
    email: escapeHtml(employee.email || "Chưa cập nhật"),
    department: escapeHtml(departmentNameFor(db, employee)),
    position: escapeHtml(employee.position || employee.level || "Nhân viên"),
    startDate: employee.startDate ? formatDateForContract(employee.startDate) : "Chưa cập nhật",
    contractType: escapeHtml(contractLabel(employee.contractType)),
    contractEnd,
    workDays: escapeHtml(formatWorkDays(employee.workDays) || "Theo phân công"),
    shift: escapeHtml(`${employee.shiftStart || "08:00"} - ${employee.shiftEnd || "17:00"}`),
    salary: escapeHtml(formatMoneyVnd(employee.salaryGross || employee.baseSalary)),
    totalAllowance: escapeHtml(formatMoneyVnd(totalAllowance)),
    totalIncome: escapeHtml(formatMoneyVnd(totalIncome)),
    allowanceNote: escapeHtml(employee.allowanceNote || "Các khoản phụ cấp được chi trả theo kỳ lương và theo quy chế hiện hành của Vitalia."),
    day: String(today.getDate()).padStart(2, "0"),
    month: String(today.getMonth() + 1).padStart(2, "0"),
    year: today.getFullYear(),
  };
  const allowanceRows = allowances
    .map(([label, value]) => `<tr><td>${escapeHtml(label)}</td><td>${escapeHtml(formatMoneyVnd(value))}</td></tr>`)
    .join("");

  return `
    <div class="contract-document-title">
      <h3>HỢP ĐỒNG LAO ĐỘNG</h3>
      <p>Số: HDLĐ-${parts.code}-${parts.year}</p>
    </div>
    <p>Hôm nay, ngày ${parts.day}/${parts.month}/${parts.year}, ${parts.company} lập hợp đồng lao động với người lao động có thông tin sau:</p>
    <div class="contract-clause-grid">
      <span><b>Mã nhân viên</b>${parts.code}</span>
      <span><b>Họ tên</b>${parts.name}</span>
      <span><b>Ngày sinh</b>${parts.dob}</span>
      <span><b>Liên hệ</b>${parts.phone} · ${parts.email}</span>
      <span><b>Phòng ban</b>${parts.department}</span>
      <span><b>Chức vụ</b>${parts.position}</span>
    </div>
    <ol>
      <li>Loại hợp đồng: <strong>${parts.contractType}</strong>, hiệu lực từ <strong>${parts.startDate}</strong> đến <strong>${parts.contractEnd}</strong>.</li>
      <li>Thời gian làm việc: <strong>${parts.workDays}</strong>, ca làm <strong>${parts.shift}</strong>.</li>
      <li>Mức lương gross: <strong>${parts.salary}</strong>/tháng hoặc theo chính sách lương đã cấu hình cho nhân viên.</li>
      <li>Người lao động có trách nhiệm tuân thủ nội quy, quy định bảo mật, quy trình chấm công WiFi và các chính sách nhân sự của Vitalia.</li>
      <li>Hợp đồng mẫu này được hệ thống HRM sinh tự động từ hồ sơ nhân viên và gửi đến tài khoản nhân viên để xem ngay sau khi HR tạo hồ sơ.</li>
    </ol>
    <h4>Các khoản phụ cấp</h4>
    <table class="contract-allowance-table">
      <thead><tr><th>Khoản phụ cấp</th><th>Mức hưởng</th></tr></thead>
      <tbody>
        ${allowanceRows}
        <tr><td><strong>Tổng phụ cấp</strong></td><td><strong>${parts.totalAllowance}</strong></td></tr>
        <tr><td><strong>Tổng thu nhập tham chiếu</strong></td><td><strong>${parts.totalIncome}</strong></td></tr>
      </tbody>
    </table>
    <p><strong>Ghi chú phụ cấp:</strong> ${parts.allowanceNote}</p>
    <div class="contract-signatures">
      <span><b>Đại diện Vitalia</b><small>Ban Giám đốc / HR</small></span>
      <span><b>Người lao động</b><small>${parts.name}</small></span>
    </div>
  `;
}

function formatDateForContract(value) {
  if (!value) return "";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("vi-VN");
}

function createEmployeeContract(db, employee) {
  const createdAt = new Date().toISOString();
  const contractType = normalizeContractType(employee.contractType || (employee.status === "Thử việc" ? "probation_contract" : "fixed_term_labor_contract"));
  return {
    id: idFor("HD"),
    employeeId: employee.id,
    contractNo: `HDLĐ-${employee.code}-${new Date().getFullYear()}`,
    title: `Hợp đồng lao động - ${employee.fullName}`,
    contractType,
    startDate: employee.contractStartDate || employee.startDate || "",
    endDate: contractType === "indefinite_labor_contract" ? "" : (employee.contractEndDate || employee.probationEndDate || ""),
    renewalCount: 0,
    previousContractId: null,
    nextContractId: null,
    isLatest: true,
    isExceptionMultipleFixedTermAllowed: false,
    renewalDecisionStatus: "not_started",
    templateVersion: "Vitalia-HDLĐ-v2",
    status: "active",
    createdAt,
    updatedAt: createdAt,
    sentAt: createdAt,
    contentHtml: buildContractContent(db, employee),
    scanPdfUrl: employee.contractScanPdfUrl || "",
  };
}

function ensureEmployeeContracts(db) {
  if (!Array.isArray(db.employeeContracts)) db.employeeContracts = [];
  let changed = false;
  for (const employee of db.employees) {
    const existing = db.employeeContracts.find((item) => item.employeeId === employee.id && item.status !== "SUPERSEDED");
    if (existing) {
      const updated = createEmployeeContract(db, employee);
      const next = {
        contractNo: updated.contractNo,
        title: updated.title,
        contractType: existing.contractType || updated.contractType,
        startDate: existing.startDate || updated.startDate,
        endDate: existing.endDate || updated.endDate,
        isLatest: existing.isLatest ?? true,
        renewalDecisionStatus: existing.renewalDecisionStatus || "not_started",
        templateVersion: updated.templateVersion,
        status: existing.status || "active",
        sentAt: existing.sentAt || updated.sentAt,
        contentHtml: updated.contentHtml,
      };
      if (Object.entries(next).some(([key, value]) => existing[key] !== value)) {
        Object.assign(existing, next);
        changed = true;
      }
    } else {
      db.employeeContracts.unshift(createEmployeeContract(db, employee));
      changed = true;
    }
  }
  return changed;
}

function readJsonDb() {
  if (!fs.existsSync(path.dirname(DB_FILE))) fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
  if (!fs.existsSync(DB_FILE)) fs.writeFileSync(DB_FILE, JSON.stringify(defaultDb, null, 2), "utf8");
  return JSON.parse(fs.readFileSync(DB_FILE, "utf8").replace(/^\uFEFF/, ""));
}

function normalizeDb(db) {
  let changed = false;
  for (const [key, value] of Object.entries(defaultDb)) {
    if (Array.isArray(value) && !Array.isArray(db[key])) {
      db[key] = key === "adminAccounts" ? value : [];
      changed = true;
    }
  }
  if (!Array.isArray(db.adminAccounts) || !db.adminAccounts.length) {
    db.adminAccounts = defaultDb.adminAccounts;
    changed = true;
  }
  if (!db.urgentAlerts.length) {
    db.urgentAlerts = defaultDb.urgentAlerts;
    changed = true;
  }
  if (!db.nightShiftRequests || !db.nightShiftRequests.length) {
    db.nightShiftRequests = defaultDb.nightShiftRequests || [];
    changed = true;
  }
  if (!db.overtimeRequests.length) {
    db.overtimeRequests = defaultDb.overtimeRequests;
    changed = true;
  }
  if (!db.companyNetworks || !db.companyNetworks.length) {
    db.companyNetworks = defaultDb.companyNetworks;
    changed = true;
  }
  if (!Array.isArray(db.sessions)) {
    db.sessions = [];
    changed = true;
  }
  if (migratePasswords(db)) changed = true;
  db.employees = db.employees.map((employee) => {
    const normalized = normalizeEmployeePayload(employee);
    const merged = { ...employee, ...normalized };
    if (JSON.stringify(employee) !== JSON.stringify(merged)) changed = true;
    return merged;
  });
  if (ensureEmployeeContracts(db)) changed = true;
  return { db, changed };
}

function mysqlConfig() {
  if (process.env.DATABASE_URL) {
    const url = new URL(process.env.DATABASE_URL);
    return {
      host: url.hostname,
      port: Number(url.port || 3306),
      user: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      database: url.pathname.replace(/^\//, ""),
      waitForConnections: true,
      connectionLimit: 5,
      charset: "utf8mb4",
    };
  }
  return {
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    waitForConnections: true,
    connectionLimit: 5,
    charset: "utf8mb4",
  };
}

async function ensureMysql() {
  if (!MYSQL_ENABLED) return null;
  if (!mysqlPool) mysqlPool = mysql.createPool(mysqlConfig());
  if (!mysqlReady) {
    await mysqlPool.query(`
      CREATE TABLE IF NOT EXISTS \`${MYSQL_STATE_TABLE}\` (
        id VARCHAR(64) NOT NULL PRIMARY KEY,
        data LONGTEXT NOT NULL,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
    `);
    mysqlReady = true;
  }
  return mysqlPool;
}

async function readMysqlDb() {
  const pool = await ensureMysql();
  const [rows] = await pool.query(`SELECT data FROM \`${MYSQL_STATE_TABLE}\` WHERE id = ? LIMIT 1`, ["main"]);
  if (rows.length) return JSON.parse(rows[0].data);
  const seed = readJsonDb();
  await pool.query(`INSERT INTO \`${MYSQL_STATE_TABLE}\` (id, data) VALUES (?, ?)`, ["main", JSON.stringify(seed)]);
  return seed;
}

async function ensureDb() {
  return readDb();
}

async function readDb() {
  const raw = MYSQL_ENABLED ? await readMysqlDb() : readJsonDb();
  const normalized = normalizeDb(raw);
  if (normalized.changed) await writeDb(normalized.db);
  return normalized.db;
}

async function writeDb(db) {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), "utf8");
  if (MYSQL_ENABLED) {
    const pool = await ensureMysql();
    await pool.query(
      `INSERT INTO \`${MYSQL_STATE_TABLE}\` (id, data) VALUES (?, ?) ON DUPLICATE KEY UPDATE data = VALUES(data)`,
      ["main", JSON.stringify(db)]
    );
  }
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.pbkdf2Sync(String(password || ""), salt, 120000, 32, "sha256").toString("hex");
  return `pbkdf2$sha256$120000$${salt}$${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored) return false;
  const parts = String(stored).split("$");
  if (parts.length !== 5 || parts[0] !== "pbkdf2" || parts[1] !== "sha256") return false;
  const [, , roundsText, salt, expected] = parts;
  const actual = crypto.pbkdf2Sync(String(password || ""), salt, Number(roundsText), 32, "sha256").toString("hex");
  // Guard against buffer length mismatch which would throw an exception
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(actual, "hex"), Buffer.from(expected, "hex"));
}

function migratePasswords(db) {
  let changed = false;
  for (const account of db.adminAccounts || []) {
    if (account.password && !account.passwordHash) {
      account.passwordHash = hashPassword(account.password);
      delete account.password;
      changed = true;
    }
  }
  for (const employee of db.employees || []) {
    if (employee.password && !employee.passwordHash) {
      employee.passwordHash = hashPassword(employee.password);
      delete employee.password;
      changed = true;
    }
  }
  return changed;
}

function issueSession(db, principal) {
  if (!Array.isArray(db.sessions)) db.sessions = [];
  const session = {
    id: crypto.randomBytes(24).toString("hex"),
    userId: principal.id,
    role: principal.role,
    accountType: principal.accountType,
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + SESSION_TTL_HOURS * 60 * 60 * 1000).toISOString(),
  };
  db.sessions.unshift(session);
  db.sessions = db.sessions.slice(0, 200);
  return Buffer.from(JSON.stringify({ sid: session.id })).toString("base64");
}

function send(res, status, data, headers = {}) {
  const body = typeof data === "string" ? data : JSON.stringify(data);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", ...headers });
  res.end(body);
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 1_000_000) reject(new Error("Payload too large"));
    });
    req.on("end", () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (error) {
        reject(error);
      }
    });
  });
}

function parseMultipart(req, maxBytes = 10 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error("File PDF vượt quá giới hạn 10MB."));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const type = req.headers["content-type"] || "";
        const match = type.match(/boundary=([^;]+)/);
        if (!match) return reject(new Error("Upload không hợp lệ."));
        const boundary = Buffer.from(`--${match[1]}`);
        const raw = Buffer.concat(chunks);
        const parts = [];
        let start = raw.indexOf(boundary);
        while (start !== -1) {
          start += boundary.length;
          if (raw[start] === 45 && raw[start + 1] === 45) break;
          if (raw[start] === 13 && raw[start + 1] === 10) start += 2;
          const end = raw.indexOf(boundary, start);
          if (end === -1) break;
          let part = raw.slice(start, end);
          if (part.length >= 2 && part[part.length - 2] === 13 && part[part.length - 1] === 10) part = part.slice(0, -2);
          const split = part.indexOf(Buffer.from("\r\n\r\n"));
          if (split !== -1) {
            const headerText = part.slice(0, split).toString("utf8");
            const content = part.slice(split + 4);
            const name = headerText.match(/name="([^"]+)"/)?.[1] || "";
            const filename = headerText.match(/filename="([^"]*)"/)?.[1] || "";
            parts.push({ name, filename, content, headerText });
          }
          start = end;
        }
        resolve(parts);
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

function tokenEmployee(db, tokenUser) {
  if (!tokenUser || tokenUser.accountType === "admin") return null;
  return db.employees.find((item) => item.id === tokenUser.id) || null;
}

function hasRole(tokenUser, roles) {
  return roles.includes(tokenUser?.role);
}

function isSystemAdmin(tokenUser) {
  return tokenUser?.role === "hr_admin" && tokenUser?.accountType === "admin";
}

function canManageEmployees(tokenUser) {
  return hasRole(tokenUser, ["hr_admin", "hr_staff"]);
}

function canRunPayroll(tokenUser) {
  return hasRole(tokenUser, ["hr_admin", "hr_staff"]);
}

function canAdjustSalary(tokenUser) {
  return hasRole(tokenUser, ["hr_admin"]);
}

function canManualPit(tokenUser) {
  return hasRole(tokenUser, ["hr_admin", "payroll_admin"]);
}

function canBroadcast(tokenUser) {
  return hasRole(tokenUser, ["hr_admin", "hr_staff", "director", "manager", "deputy_manager"]);
}

function canAccessEmployee(db, tokenUser, employeeId) {
  if (hasRole(tokenUser, ["hr_admin", "hr_staff", "director"])) return true;
  const actor = tokenEmployee(db, tokenUser);
  const employee = db.employees.find((item) => item.id === employeeId);
  if (!actor || !employee) return false;
  if (employee.id === actor.id) return true;
  if (["manager", "deputy_manager"].includes(tokenUser.role)) return isInManagedDepartment(actor, employee);
  return false;
}


function getEmployeeDepartmentIds(employee) {
  if (!employee) return [];
  const primary = employee.departmentId ? [employee.departmentId] : [];
  const secondary = Array.isArray(employee.secondaryDepartmentIds) ? employee.secondaryDepartmentIds : [];
  return [...new Set([...primary, ...secondary])].filter(Boolean);
}

function isInManagedDepartment(actor, employee) {
  const actorDepts = getEmployeeDepartmentIds(actor);
  const empDepts = getEmployeeDepartmentIds(employee);
  return actorDepts.some(id => empDepts.includes(id));
}

function directApprover(db, employee) {
  if (!employee?.managerId) return null;
  return db.employees.find((entry) => entry.id === employee.managerId && ["manager", "deputy_manager", "director"].includes(entry.systemRole) && entry.status !== "Đã nghỉ việc") || null;
}

function canApproveForEmployee(db, tokenUser, employeeId) {
  if (hasRole(tokenUser, ["hr_admin", "hr_staff", "director"])) return true;
  const actor = tokenEmployee(db, tokenUser);
  const employee = db.employees.find((item) => item.id === employeeId);
  if (actor?.id && actor.id === employeeId) return false;
  return Boolean(actor && employee && ["manager", "deputy_manager"].includes(tokenUser.role) && isInManagedDepartment(actor, employee));
}

function canSubmitOvertimeForEmployee(db, tokenUser, employeeId) {
  const actor = tokenEmployee(db, tokenUser);
  const employee = db.employees.find((item) => item.id === employeeId);
  if (!actor || !employee) return false;
  if (tokenUser?.role === "employee") return employee.id === actor.id;
  if (["manager", "deputy_manager"].includes(tokenUser?.role)) return employee.id === actor.id || isInManagedDepartment(actor, employee);
  return false;
}

function canEnterManualAttendanceForEmployee(db, tokenUser, employeeId) {
  const actor = tokenEmployee(db, tokenUser);
  const employee = db.employees.find((item) => item.id === employeeId);
  if (hasRole(tokenUser, ["hr_admin", "hr_staff"])) return true;
  return Boolean(actor && employee && ["manager", "deputy_manager"].includes(tokenUser?.role) && (employee.id === actor.id || isInManagedDepartment(actor, employee)));
}

function scopedEmployeeIdsForToken(db, tokenUser) {
  if (hasRole(tokenUser, ["hr_admin", "hr_staff", "director"])) return new Set(db.employees.map((item) => item.id));
  const actor = tokenEmployee(db, tokenUser);
  if (!actor) return new Set();
  if (["manager", "deputy_manager"].includes(tokenUser.role)) {
    return new Set(db.employees.filter((item) => item.id === actor.id || isInManagedDepartment(actor, item)).map((item) => item.id));
  }
  // employee: trả về chính mình + toàn bộ đồng nghiệp cùng phòng (để hiển thị sơ đồ tổ chức)
  const deptIds = new Set([
    actor.departmentId,
    ...(Array.isArray(actor.secondaryDepartmentIds) ? actor.secondaryDepartmentIds : []),
  ].filter(Boolean));
  const colleagueIds = deptIds.size > 0
    ? db.employees.filter((item) => item.status !== "Đã nghỉ việc" && (deptIds.has(item.departmentId) || (Array.isArray(item.secondaryDepartmentIds) && item.secondaryDepartmentIds.some((d) => deptIds.has(d))))).map((item) => item.id)
    : [];
  return new Set([actor.id, ...colleagueIds]);
}

function notificationVisibleTo(db, tokenUser, item) {
  if (hasRole(tokenUser, ["hr_admin", "hr_staff"])) return true;
  const actor = tokenEmployee(db, tokenUser);
  if (!actor) return false;
  return (
    item.senderId === actor.id ||
    item.employeeId === actor.id ||
    item.audience === actor.code ||
    item.audience === "Toàn công ty" ||
    item.audience === "company" ||
    (item.departmentId && getEmployeeDepartmentIds(actor).includes(item.departmentId))
  );
}

function sanitizeEmployeeForToken(employee, tokenUser) {
  const canSeeCompensation = hasRole(tokenUser, ["hr_admin", "payroll_admin", "system_admin"]) || employee.id === tokenUser?.id;
  if (canSeeCompensation) return employee;
  const {
    salaryGross,
    baseSalary,
    salaryType,
    overtimeRate,
    lateDeductPerMin,
    absentDeduct,
    allowanceMeal,
    allowancePhone,
    allowanceResponsibility,
    allowanceOther,
    allowanceNote,
    ...safe
  } = employee;
  return safe;
}

function scopedDashboard(db, tokenUser) {
  if (hasRole(tokenUser, ["hr_admin", "hr_staff", "director"])) return dashboard(db);
  const ids = scopedEmployeeIdsForToken(db, tokenUser);
  const scopedDb = {
    ...db,
    employees: db.employees.filter((item) => ids.has(item.id)),
    leaveRequests: db.leaveRequests.filter((item) => ids.has(item.employeeId)),
    urgentAlerts: [],
    overtimeRequests: db.overtimeRequests.filter((item) => ids.has(item.employeeId)),
  };
  return { ...dashboard(scopedDb), salaryFund: 0 };
}

function scopedBootstrap(db, view, tokenUser) {
  const employeeIds = scopedEmployeeIdsForToken(db, tokenUser);
  const canSeeHrData = hasRole(tokenUser, ["hr_admin", "hr_staff", "director"]);
  const canSeeAttendanceLogs = hasRole(tokenUser, ["hr_admin", "hr_staff", "manager", "deputy_manager", "director"]);
  const actor = tokenEmployee(db, tokenUser);
  const canSeePayroll = hasRole(tokenUser, ["hr_admin", "hr_staff"]) || ["employee", "manager", "deputy_manager", "director"].includes(tokenUser?.role);
  const payrollRows = hasRole(tokenUser, ["hr_admin", "hr_staff"])
    ? view.payrollRecords.filter((item) => employeeIds.has(item.employeeId))
    : view.payrollRecords.filter((item) => actor && item.employeeId === actor.id);
  // Luôn include managers/directors để dropdown "Trưởng phòng duyệt" không rỗng
  const managerIds = new Set(db.employees.filter((item) => ["manager", "deputy_manager", "director", "hr_admin", "hr_staff"].includes(item.systemRole) && item.status !== "Đã nghỉ việc").map((item) => item.id));
  const visibleIds = new Set([...employeeIds, ...managerIds]);
  return {
    ...view,
    employeeById: Object.fromEntries(Object.entries(view.employeeById).filter(([id]) => employeeIds.has(id))),
    employees: view.employees.filter((item) => visibleIds.has(item.id)).map((item) => sanitizeEmployeeForToken(item, tokenUser)),

    leaveRequests: view.leaveRequests.filter((item) => employeeIds.has(item.employeeId) || (actor && item.managerId === actor.id)),
    attendanceLogs: canSeeAttendanceLogs
      ? view.attendanceLogs.filter((item) => employeeIds.has(item.employeeId))
      : (actor ? view.attendanceLogs.filter((item) => item.employeeId === actor.id) : []),
    deviceRequests: canSeeHrData ? (view.deviceRequests || []).filter((item) => employeeIds.has(item.employeeId)) : [],
    urgentAlerts: view.urgentAlerts.filter((item) => canSeeHrData && employeeIds.has(item.employeeId)),
    overtimeRequests: view.overtimeRequests.filter((item) => employeeIds.has(item.employeeId) || (actor && item.managerId === actor.id)),
    nightShiftRequests: view.nightShiftRequests.filter((item) => employeeIds.has(item.employeeId) || (actor && item.managerId === actor.id)),
    salaryAdjustments: canSeeHrData ? view.salaryAdjustments.filter((item) => employeeIds.has(item.employeeId)) : [],
    payrollRecords: canSeePayroll ? payrollRows : [],
    employeeContracts: view.employeeContracts.filter((item) => employeeIds.has(item.employeeId)),
    candidates: canSeeHrData ? db.candidates : [],
    trainings: canSeeHrData ? db.trainings : [],
    notifications: db.notifications.filter((item) => notificationVisibleTo(db, tokenUser, item)).map((item) => ({
      ...item,
      employeeName: view.employeeById[item.employeeId]?.fullName || item.employeeName || "",
      departmentName: view.departmentById[item.departmentId]?.name || item.departmentName || "",
    })),
    auditLogs: isSystemAdmin(tokenUser) ? db.auditLogs.slice(0, 30) : [],
    evaluationCycles: db.evaluationCycles || [],
    performanceEvaluations: (db.performanceEvaluations || []).filter(item => employeeIds.has(item.employeeId) || (actor && item.managerId === actor.id) || canSeeHrData),
    paidHolidays: db.paidHolidays || [],
    companyNetworks: hasRole(tokenUser, ["hr_admin", "hr_staff"]) ? (db.companyNetworks || []) : [],
  };
}

function idFor(prefix) {
  return `${prefix}${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
}

function nextEmployeeCode(db) {
  const maxNo = (db.employees || []).reduce((max, employee) => {
    const match = String(employee.code || "").match(/^(?:VIT|VT-)(\d{4})$/i);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  return `VIT${String(maxNo + 1).padStart(4, "0")}`;
}

function businessDaysBetween(start, end, halfStart, halfEnd, employee = null) {
  const from = new Date(`${start}T00:00:00`);
  const to = new Date(`${end}T00:00:00`);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) return 0;
  const workDays = employee ? parseWorkDays(employee.workDays) : [1, 2, 3, 4, 5];
  let days = 0;
  for (let d = new Date(from); d <= to; d.setDate(d.getDate() + 1)) {
    if (workDays.includes(d.getDay())) days += 1;
  }
  if (start === end) {
    if ((halfStart && !halfEnd) || (!halfStart && halfEnd)) {
      if (days > 0) days -= 0.5;
    }
  } else {
    if (halfStart && workDays.includes(from.getDay())) days -= 0.5;
    if (halfEnd && workDays.includes(to.getDay())) days -= 0.5;
  }
  return Math.max(days, 0);
}

function validateLeaveRequest(db, employee, leaveType, body, days) {
  if (!leaveType) return "Loại phép không hợp lệ.";
  if (!employee) return "Không tìm thấy nhân viên.";
  if (leaveType.applicableGender && leaveType.applicableGender !== "ALL" && leaveType.applicableGender !== employee.gender) {
    return "Loại phép này không áp dụng cho giới tính của nhân viên.";
  }
  if (leaveType.requiresDocument && !String(body.documentUrl || body.attachmentUrl || "").trim()) {
    return "Loại phép này cần có chứng từ/đường dẫn tài liệu.";
  }
  const year = new Date(`${body.startDate}T00:00:00`).getFullYear();
  const usage = leaveUsage(db, employee.id, year);
  if (Number(leaveType.maxDaysPerYear || 0) > 0 && usage.used + usage.pending + days > Number(leaveType.maxDaysPerYear)) {
    return `Số ngày nghỉ vượt giới hạn ${leaveType.maxDaysPerYear} ngày/năm của loại phép này.`;
  }
  if (leaveType.id === "ANNUAL_LEAVE" || leaveType.code === "ANNUAL_LEAVE" || leaveType.id === "LT001") {
    const balance = leaveBalanceForEmployee(db, employee.id, year, new Date(`${body.startDate}T00:00:00`).getMonth() + 1);
    if (days > balance.remaining) return `Số ngày nghỉ vượt số dư phép năm còn lại (${balance.remaining} ngày).`;
  }
  return "";
}

function leaveUsage(db, employeeId, year) {
  return db.leaveRequests
    .filter((item) => item.employeeId === employeeId && item.startDate.startsWith(String(year)))
    .reduce(
      (sum, item) => {
        if (item.status === "APPROVED") sum.used += Number(item.days || 0);
        if (item.status.startsWith("PENDING")) sum.pending += Number(item.days || 0);
        return sum;
      },
      { used: 0, pending: 0 }
    );
}

function leaveBalanceForEmployee(db, employeeId, year = new Date().getFullYear(), month = new Date().getMonth() + 1) {
  const employee = db.employees.find((item) => item.id === employeeId);
  const usage = leaveUsage(db, employeeId, year);
  const annualLeave = Number(employee?.annualLeave || 12);
  const carriedOver = Number(employee?.leaveCarriedOver || 0);
  const monthlyAccrual = Number(employee?.leaveAccrualPerMonth || annualLeave / 12);
  const accrued = annualLeave; // Cấp full phép năm từ đầu năm
  const entitled = Number((carriedOver + accrued).toFixed(2));
  const remaining = Number((entitled - usage.used - usage.pending).toFixed(2));
  return { employeeId, year, month, annualLeave, carriedOver, monthlyAccrual, accrued, entitled, used: usage.used, pending: usage.pending, remaining };
}

function leaveNeedsDirectorApproval(item, leaveType) {
  return Number(item.days || 0) >= 3 || Number(leaveType?.approvalLevel || 0) >= 2;
}

function decorate(db) {
  const departmentById = Object.fromEntries(db.departments.map((item) => [item.id, item]));
  const employeeById = Object.fromEntries(db.employees.map((item) => [item.id, item]));
  const leaveTypeById = Object.fromEntries(db.leaveTypes.map((item) => [item.id, item]));
  return {
    departmentById,
    employeeById,
    leaveTypeById,
    allowanceTypes: db.allowanceTypes || ALLOWANCE_TYPES,
    employees: db.employees.map((item) => {
      const { password, ...safeEmployee } = item;
      return {
        ...safeEmployee,
        hasPassword: Boolean(password),
        departmentName: departmentById[item.departmentId]?.name || "",
        managerName: employeeById[item.managerId]?.fullName || "",
        workDaysLabel: formatWorkDays(item.workDays),
        shiftLabel: `${item.shiftStart || "08:00"} - ${item.shiftEnd || "17:00"}`,
        contractLabel: contractLabel(item.contractType),
        daysUntilContractEnd: daysUntil(item.contractEndDate),
      };
    }),
    leaveRequests: db.leaveRequests.map((item) => ({
      ...item,
      employeeName: employeeById[item.employeeId]?.fullName || "",
      departmentName: departmentById[employeeById[item.employeeId]?.departmentId]?.name || "",
      leaveTypeName: leaveTypeById[item.leaveTypeId]?.name || "",
      leaveColor: leaveTypeById[item.leaveTypeId]?.color || "#64748b",
    })),
    attendanceLogs: db.attendanceLogs.map((item) => ({
      ...item,
      employeeName: employeeById[item.employeeId]?.fullName || "",
      departmentName: departmentById[employeeById[item.employeeId]?.departmentId]?.name || "",
    })),
    deviceRequests: (db.deviceRequests || []).map((item) => ({
      ...item,
      employeeName: employeeById[item.employeeId]?.fullName || "",
      employeeCode: employeeById[item.employeeId]?.code || "",
      departmentName: departmentById[employeeById[item.employeeId]?.departmentId]?.name || "",
    })),
    urgentAlerts: db.urgentAlerts.map((item) => ({
      ...item,
      employeeName: employeeById[item.employeeId]?.fullName || "",
      departmentName: departmentById[employeeById[item.employeeId]?.departmentId]?.name || "",
    })),
    overtimeRequests: db.overtimeRequests.map((item) => ({
      ...item,
      employeeName: employeeById[item.employeeId]?.fullName || "",
      departmentName: departmentById[employeeById[item.employeeId]?.departmentId]?.name || "",
    })),
    nightShiftRequests: (db.nightShiftRequests || []).map((item) => ({
      ...item,
      employeeName: employeeById[item.employeeId]?.fullName || "",
      departmentName: departmentById[employeeById[item.employeeId]?.departmentId]?.name || "",
    })),
    salaryAdjustments: db.salaryAdjustments.map((item) => ({
      ...item,
      employeeName: employeeById[item.employeeId]?.fullName || "",
      departmentName: departmentById[employeeById[item.employeeId]?.departmentId]?.name || "",
    })),
    payrollRecords: db.payrollRecords.map((item) => {
      const emp = employeeById[item.employeeId] || {};
      const cfg = defaultEmployeeConfig(emp);
      const standardDays = Number(item.workDays || cfg.standardWorkDays || 26);
      const attendanceDayCount = Number(item.attendanceDays ?? (Array.isArray(item.attendanceDates) ? item.attendanceDates.length : 0));
      const paidLeaveDays = Number(item.paidLeaveDays || 0);
      const paidHolidayDays = Number(item.paidHolidayDays || 0);
      const payrollPaidDays = Number(item.payrollPaidDays ?? item.actualDays ?? (attendanceDayCount + paidLeaveDays + paidHolidayDays));
      const baseBreakdown = probationBaseBreakdown(cfg, cfg.baseSalary, standardDays, payrollPaidDays, item.attendanceDates || [], item.month);
      const base = Number(item.baseEarned || 0) || baseBreakdown.baseEarned;
      const nightShiftBreakdown = approvedNightShiftBreakdownInMonth(db, { ...cfg, id: emp.id }, item.month);
      const nightShiftPay = Number(item.nightShiftPay || 0) || nightShiftBreakdown.nightShiftPay;
      const overtimeBreakdown = approvedOvertimeBreakdownInMonth(db, { ...cfg, id: emp.id }, item.month, standardDays, 8);
      const overtimePay = Number(item.overtimePay || 0) || overtimeBreakdown.overtimePay;
      const allowanceParts = payrollAllowanceParts(cfg, item, standardDays, payrollPaidDays);
      const allowance = allowanceParts.total;
      const kpiAmount = Number(item.kpiAmount || 0) || cfg.kpiAmount;
      const bonus = Number(item.bonus ?? cfg.bonusAmount ?? 0);
      const commission = Number(item.commission ?? cfg.commissionAmount ?? 0);
      const gross = Number(item.gross || item.grossSalary || 0) || base + kpiAmount + allowance + bonus + commission + overtimePay + nightShiftPay;
      const insuranceParts = payrollInsurance(cfg, item);
      const insurance = Number(item.insurance || 0) || insuranceParts.employeeInsurance;
      const tax = Number(item.tax || 0) || calculatePayrollTax(cfg, gross, allowanceParts.nonTaxable, insurance, item);
      const otherDeduction = Number(item.otherDeduction || 0) || cfg.otherDeduction;
      const advancePayment = Number(item.advancePayment || 0) || cfg.advancePayment;
      const deduction = Number(item.deduction || 0) || (Number(item.attendanceDeduction || 0) + otherDeduction + advancePayment);
      const net = Number(item.net || item.netSalary || 0) || (gross - deduction - insurance - tax);
      const employerInsurance = Number(item.employerInsurance || 0) || insuranceParts.employerInsurance;
      const warnings = item.warnings || payrollWarnings(cfg, { ...item, payrollPaidDays, insuranceParts }, allowanceParts);
      return { ...item, employeeName: emp.fullName || "", departmentName: departmentById[emp.departmentId]?.name || "", attendanceDays: attendanceDayCount, paidLeaveDays, paidHolidayDays, payrollPaidDays, actualDays: payrollPaidDays, baseEarned: Math.round(base), probationDays: Number(item.probationDays ?? baseBreakdown.probationDays), officialDays: Number(item.officialDays ?? baseBreakdown.officialDays), probationSalaryPercent: Number(item.probationSalaryPercent ?? baseBreakdown.probationSalaryPercent), kpiAmount: Math.round(kpiAmount), allowanceTaxable: Math.round(item.allowanceTaxable ?? allowanceParts.taxable), allowanceNonTaxable: Math.round(item.allowanceNonTaxable ?? allowanceParts.nonTaxable), allowance: Math.round(allowance), bonus: Math.round(bonus), commission: Math.round(commission), gross: Math.round(gross), overtimeHours: Number(item.overtimeHours ?? overtimeBreakdown.overtimeHours), probationOvertimeHours: Number(item.probationOvertimeHours ?? overtimeBreakdown.probationOvertimeHours), officialOvertimeHours: Number(item.officialOvertimeHours ?? overtimeBreakdown.officialOvertimeHours), overtimePay: Math.round(overtimePay),
        nightShiftHours: Number(item.nightShiftHours ?? nightShiftBreakdown.nightShiftHours),
        nightShiftPay: Math.round(nightShiftPay), insuranceApplicable: cfg.insuranceApplicable, disableInsuranceCheckbox: cfg.disableInsuranceCheckbox, insurance: Math.round(insurance), employerInsurance: Math.round(employerInsurance), tax: Math.round(tax), pitCalculationMode: item.pitCalculationMode || "auto", advancePayment: Math.round(advancePayment), otherDeduction: Math.round(otherDeduction), deduction: Math.round(deduction), net: Math.round(net), companyTotalCost: Math.round(gross + employerInsurance), warnings };
    }),
    employeeContracts: db.employeeContracts.map((item) => {
      const emp = employeeById[item.employeeId] || {};
      return {
        ...item,
        employeeCode: emp.code || "",
        employeeName: emp.fullName || "",
        departmentName: departmentById[emp.departmentId]?.name || "",
        position: emp.position || "",
        contractLabel: contractLabel(item.contractType || emp.contractType),
        contractEndDate: item.endDate || emp.contractEndDate || "",
        statusLabel: contractStatusLabel(item.status),
      };
    }),
  };
}

function dashboard(db) {
  const year = 2026;
  const contractDue = contractWarnings(db);
  const pendingLeaves = db.leaveRequests.filter((item) => item.status.startsWith("PENDING")).length;
  const openAlerts = db.urgentAlerts.filter((item) => item.status === "OPEN").length;
  const pendingOvertime = db.overtimeRequests.filter((item) => ["PENDING", "PENDING_MANAGER", "PENDING_DIRECTOR"].includes(item.status)).length;
  const activeEmployees = db.employees.filter((item) => item.status !== "Đã nghỉ việc").length;
  const salaryFund = db.employees
    .filter((item) => item.status !== "Đã nghỉ việc")
    .reduce((sum, item) => sum + Number(item.salaryGross || 0), 0);
  const leaveDays = db.leaveRequests.filter((item) => item.startDate.startsWith(String(year))).reduce((sum, item) => sum + Number(item.days || 0), 0);
  return {
    activeEmployees,
    departments: db.departments.length,
    pendingLeaves,
    openAlerts,
    pendingOvertime,
    salaryFund: Math.round(salaryFund),
    leaveDays,
    candidates: db.candidates.length,
    contractAlerts: contractDue.length,
  };
}

async function routeCollection(db, name, prefix, body) {
  const item = { id: idFor(prefix), ...body, createdAt: body.createdAt || new Date().toISOString() };
  db[name].unshift(item);
  db.auditLogs.unshift({ id: idFor("LOG"), action: `CREATE_${name}`, targetId: item.id, createdAt: new Date().toISOString() });
  await writeDb(db);
  return item;
}

function minutesFromTime(value) {
  const [hour, minute] = String(value || "00:00").split(":").map(Number);
  return hour * 60 + minute;
}

function overtimePayrollStatus(status) {
  return OVERTIME_PAYROLL_STATUSES.has(String(status || ""));
}

function overtimeDayRate(item = {}, employee = null) {
  const dayType = item.dayType || item.day_type || "weekday";
  if (employee) {
    if (dayType === "weekday" && employee.overtimeRateWeekday) return employee.overtimeRateWeekday;
    if (dayType === "weekly_day_off" && employee.overtimeRateWeeklyDayOff) return employee.overtimeRateWeeklyDayOff;
    if (dayType === "public_holiday" && employee.overtimeRatePublicHoliday) return employee.overtimeRatePublicHoliday;
    if (dayType === "paid_leave_day" && employee.overtimeRatePaidLeaveDay) return employee.overtimeRatePaidLeaveDay;
  }
  return OVERTIME_DAY_RATES[dayType] || OVERTIME_DAY_RATES.weekday;
}

function nightOverlapHours(startValue, endValue) {
  let start = minutesFromTime(startValue);
  let end = minutesFromTime(endValue);
  if (end <= start) end += 24 * 60;
  const windows = [
    [0, 6 * 60],
    [22 * 60, 30 * 60],
  ];
  return windows.reduce((sum, [from, to]) => sum + Math.max(0, Math.min(end, to) - Math.max(start, from)), 0) / 60;
}

function overtimePayableHours(item = {}) {
  return Number(item.payableOvertimeHours ?? item.hrConfirmedHours ?? item.actualOvertimeHours ?? item.hours ?? 0);
}

function netOvertimeHours(startTime, endTime, breakMinutes = 0) {
  const gross = hoursBetween(startTime, endTime);
  const net = Math.max(0, gross - Math.max(0, Number(breakMinutes || 0)) / 60);
  return {
    grossOvertimeHours: Number(gross.toFixed(2)),
    actualOvertimeHours: Number(net.toFixed(2)),
  };
}

function isPayrollReadyOvertime(item = {}) {
  const approvedByManager = item.managerApprovalStatus === "approved" || Boolean(item.managerApprovedAt);
  const approvedByDirector = item.directorApprovalStatus === "approved" || Boolean(item.directorApprovedAt);
  const confirmedByHr = item.hrConfirmationStatus === "confirmed" || Boolean(item.hrConfirmedAt);
  return overtimePayrollStatus(item.status)
    && item.employeeConsent === true
    && approvedByManager
    && approvedByDirector
    && confirmedByHr
    && overtimePayableHours(item) > 0;
}

function overtimeHoursInMonth(db, employeeId, month) {
  return db.overtimeRequests
    .filter((item) => item.employeeId === employeeId)
    .filter((item) => String(item.date || "").startsWith(month))
    .filter((item) => !["REJECTED", "CANCELLED"].includes(item.status))
    .reduce((sum, item) => sum + Number(item.hours || 0), 0);
}

function approvedOvertimeHoursInMonth(db, employeeId, month) {
  return db.overtimeRequests
    .filter((item) => item.employeeId === employeeId)
    .filter((item) => String(item.date || "").startsWith(month))
    .filter(isPayrollReadyOvertime)
    .reduce((sum, item) => sum + overtimePayableHours(item), 0);
}

function approvedNightShiftBreakdownInMonth(db, employee, month) {
  const reqs = db.nightShiftRequests.filter(r => 
    r.employeeId === employee.id && 
    r.month === month && 
    (r.status === "APPROVED" || r.status === "HR_CONFIRMED" || r.status === "PAYROLL_READY" || r.status === "PAYROLL_LOCKED")
  );
  const hours = reqs.reduce((sum, r) => sum + (Number(r.hours) || 0), 0);
  const pay = hours * (Number(employee.nightShiftRate) || 0);
  return { nightShiftHours: hours, nightShiftPay: pay };
}
function approvedOvertimeBreakdownInMonth(db, employee = {}, month = "", workDays = 26, normalHoursPerDay = 8) {
  const hours = {
    overtimeHours: 0,
    probationOvertimeHours: 0,
    officialOvertimeHours: 0,
    overtimePay: 0,
  };
  db.overtimeRequests
    .filter((item) => item.employeeId === employee.id)
    .filter((item) => String(item.date || "").startsWith(month))
    .filter(isPayrollReadyOvertime)
    .forEach((item) => {
      const otHours = overtimePayableHours(item);
      const base = salaryBaseForDate(employee, item.date);
      const hourly = employee.salaryType === "hourly"
        ? base
        : employee.salaryType === "shift"
          ? base / Math.max(normalHoursPerDay, 1)
          : base / Math.max(workDays, 1) / Math.max(normalHoursPerDay, 1);
      hours.overtimeHours += otHours;
      if (isProbationDate(item.date, employee)) hours.probationOvertimeHours += otHours;
      else hours.officialOvertimeHours += otHours;
      const nightHours = item.isNightOvertime ? Math.min(otHours, nightOverlapHours(item.startTime, item.endTime)) : 0;
      hours.overtimePay += (otHours * hourly * overtimeDayRate(item, employee)) + (nightHours * hourly * 0.3) + (nightHours * hourly * 0.2);
    });
  return hours;
}

function parseWorkDays(value) {
  if (Array.isArray(value)) return value.map(Number).filter((day) => day >= 0 && day <= 6);
  return String(value || "1,2,3,4,5")
    .split(",")
    .map((item) => Number(item.trim()))
    .filter((day) => day >= 0 && day <= 6);
}

function formatWorkDays(days) {
  const names = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
  return parseWorkDays(days).map((day) => names[day]).join(", ");
}

function hoursBetween(start, end) {
  let minutes = minutesFromTime(end) - minutesFromTime(start);
  if (minutes < 0) minutes += 24 * 60;
  return Math.max(minutes / 60, 0);
}

function attendanceEligibility(employee, action, dateValue, timeValue, testMode = false) {
  const cfg = defaultEmployeeConfig(employee);
  const date = new Date(`${dateValue}T00:00:00`);
  const dow = date.getDay();
  if (!cfg.workDays.includes(dow) && !testMode) {
    return { ok: false, error: "Hôm nay không phải ngày làm việc theo lịch cá nhân của bạn." };
  }
  const time = minutesFromTime(timeValue);
  const shiftStart = minutesFromTime(cfg.shiftStart);
  const shiftEnd = minutesFromTime(cfg.shiftEnd);
  if (action === "checkin") {
    const lateMinutes = Math.max(0, time - shiftStart);
    return { ok: true, lateMinutes, isLate: lateMinutes > 0 };
  }
  const earlyLeaveMinutes = Math.max(0, shiftEnd - time);
  return { ok: true, earlyLeaveMinutes, isEarlyLeave: earlyLeaveMinutes > 0 };
}

function minutesToClock(value) {
  const normalized = ((value % 1440) + 1440) % 1440;
  return `${String(Math.floor(normalized / 60)).padStart(2, "0")}:${String(normalized % 60).padStart(2, "0")}`;
}

function addAlert(db, alert) {
  db.urgentAlerts.unshift({ id: idFor("AL"), status: "OPEN", createdAt: new Date().toISOString(), ...alert });
}

function upsertDeviceRequest(db, employee, deviceId, req) {
  if (!Array.isArray(db.deviceRequests)) db.deviceRequests = [];
  const existing = db.deviceRequests.find((item) => item.employeeId === employee.id && item.deviceId === deviceId && item.status === "PENDING");
  if (existing) return existing;
  const item = {
    id: idFor("DR"),
    employeeId: employee.id,
    deviceId,
    userAgent: req.headers["user-agent"] || "",
    requestIp: clientIp(req),
    status: "PENDING",
    createdAt: new Date().toISOString(),
  };
  db.deviceRequests.unshift(item);
  db.auditLogs.unshift({ id: idFor("LOG"), action: "DEVICE_REQUEST", targetId: employee.id, note: deviceId, createdAt: new Date().toISOString() });
  return item;
}

function safeFilePart(value) {
  return String(value || "")
    .replace(/[^\w.-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40) || "file";
}

function saveAttendanceSelfie(body, employee, action) {
  const dataUrl = String(body.selfieDataUrl || "");
  const match = dataUrl.match(/^data:image\/(?:jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) throw Object.assign(new Error("Ảnh selfie không đúng định dạng."), { statusCode: 422 });
  const binary = Buffer.from(match[1], "base64");
  if (binary.length < 1024) throw Object.assign(new Error("Ảnh selfie không hợp lệ."), { statusCode: 422 });
  if (binary.length > 1_600_000) throw Object.assign(new Error("Ảnh selfie quá lớn. Vui lòng chụp lại."), { statusCode: 413 });
  fs.mkdirSync(ATTENDANCE_UPLOAD_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\..+$/, "");
  const filename = `${safeFilePart(employee.code || employee.id)}-${safeFilePart(action)}-${stamp}-${crypto.randomBytes(3).toString("hex")}.jpg`;
  fs.writeFileSync(path.join(ATTENDANCE_UPLOAD_DIR, filename), binary);
  return `/uploads/attendance/${filename}`;
}

function normalizeIp(value) {
  return String(value || "")
    .split(",")[0]
    .trim()
    .replace("::ffff:", "");
}

function clientIp(req) {
  const forwarded = TRUST_PROXY ? req.headers["x-forwarded-for"] : "";
  return normalizeIp(forwarded || req.socket.remoteAddress);
}

function ipv4ToInt(ip) {
  const parts = String(ip || "").split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return null;
  return parts.reduce((value, part) => ((value << 8) + part) >>> 0, 0);
}

function ipMatchesRule(ip, rule) {
  const normalizedIp = normalizeIp(ip);
  const normalizedRule = normalizeIp(rule);
  if (!normalizedIp || !normalizedRule) return false;
  if (!normalizedRule.includes("/")) return normalizedIp === normalizedRule;
  const [base, prefixText] = normalizedRule.split("/");
  const prefix = Number(prefixText);
  const ipInt = ipv4ToInt(normalizedIp);
  const baseInt = ipv4ToInt(base);
  if (ipInt === null || baseInt === null || !Number.isInteger(prefix) || prefix < 0 || prefix > 32) return false;
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  return (ipInt & mask) === (baseInt & mask);
}

function configuredOfficeIpRules(db) {
  return [
    ...OFFICE_IPS,
    ...(db.companyNetworks || []).flatMap((network) => [network.ip, network.cidr]).filter(Boolean),
  ];
}

function isConfiguredOfficeWifi(db, ip) {
  const normalized = normalizeIp(ip);
  if (!normalized) return false;
  if (
    ALLOW_LOCAL_IPS && (
    normalized === "::1" ||
    normalized === "127.0.0.1" ||
    normalized.startsWith("192.168.") ||
    normalized.startsWith("10.") ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(normalized)
    )
  ) {
    return true;
  }
  return configuredOfficeIpRules(db).some((rule) => ipMatchesRule(normalized, rule));
}

function isMobileUserAgent(req) {
  return /Android|iPhone|iPad|Mobile/i.test(req.headers["user-agent"] || "");
}

function isInShiftWindow(type, date = new Date()) {
  const windows = {
    checkin: { from: "07:00", to: "09:00" },
    checkout: { from: "17:00", to: "19:00" },
  };
  const shift = windows[type];
  if (!shift) return false;
  const now = date.getHours() * 60 + date.getMinutes();
  return now >= minutesFromTime(shift.from) && now <= minutesFromTime(shift.to);
}

function decodeToken(req, db) {
  const auth = req.headers.authorization || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token) return null;
  try {
    const payload = JSON.parse(Buffer.from(token, "base64").toString("utf8"));
    const session = (db.sessions || []).find((item) => item.id === payload.sid);
    if (!session) return null;
    if (session.expiresAt && new Date(session.expiresAt).getTime() < Date.now()) return null;
    if (session.accountType === "admin") {
      const admin = db.adminAccounts.find((item) => item.id === session.userId && item.status !== "DISABLED");
      if (!admin) return null;
      return { id: admin.id, role: "hr_admin", accountType: "admin" };
    }
    const employee = db.employees.find((item) => item.id === session.userId && item.status !== "Đã nghỉ việc");
    if (!employee) return null;
    return { id: employee.id, role: employee.systemRole || "employee", accountType: "employee" };
  } catch {
    return null;
  }
}

function requiredWorkDaysInMonth(employee, month) {
  const [year, mon] = month.split("-").map(Number);
  const daysInMonth = new Date(year, mon, 0).getDate();
  const workDays = parseWorkDays(employee.workDays);
  let count = 0;
  for (let day = 1; day <= daysInMonth; day++) {
    if (workDays.includes(new Date(year, mon - 1, day).getDay())) count++;
  }
  return count;
}

function calculatePayrollForEmployee(db, employeeId, month) {
  const employee = db.employees.find((item) => item.id === employeeId);
  if (!employee) throw new Error("Không tìm thấy nhân viên.");
  const cfg = defaultEmployeeConfig(employee);
  const logs = db.attendanceLogs.filter((item) => item.employeeId === employeeId && String(item.date || "").startsWith(month));
  const leaveSummary = approvedLeaveSummaryInMonth(db, employeeId, month);
  const approvedLeaveDays = leaveSummary.days;
  const paidLeaveDays = leaveSummary.paidDays;
  const bhxhSickLeaveBenefit = leaveSummary.bhxhSickLeaveBenefit;
  const completed = logs.filter((item) => item.checkIn && item.checkOut);
  const attendanceDays = new Set(logs.filter((item) => item.checkIn || item.checkOut).map((item) => item.date));
  const requiredDays = cfg.standardWorkDays > 0 ? cfg.standardWorkDays : requiredWorkDaysInMonth(employee, month);
  let attendanceDayCount = 0;
  for (const date of attendanceDays) {
    const dailyLogs = logs.filter(item => item.date === date);
    const checkIn = dailyLogs.map(item => item.checkIn).filter(Boolean).sort()[0];
    const checkOut = dailyLogs.map(item => item.checkOut).filter(Boolean).sort().pop();
    if (!checkIn || !checkOut) continue; // Thiếu check-in hoặc check-out → không tính
    const ciMinutes = minutesFromTime(checkIn);
    const coMinutes = minutesFromTime(checkOut);
    const shiftEnd = minutesFromTime(dailyLogs[0].shiftEnd || cfg.shiftEnd || "17:00");
    const fullDayCoThreshold = shiftEnd - 60; // Check-out trong vòng 1h trước tan ca
    const halfDayCoThreshold = 11 * 60; // Check-out sau 11h
    const morningCiThreshold = 12 * 60; // Check-in trước 12h mới tính buổi sáng
    if (ciMinutes < morningCiThreshold && coMinutes >= fullDayCoThreshold) {
      // Đi làm buổi sáng + về đúng giờ tan ca (hoặc trong vòng 1h trước tan ca) → 1 ngày
      attendanceDayCount += 1;
    } else if (coMinutes >= halfDayCoThreshold) {
      // Còn lại nếu check-out sau 11h → 0.5 ngày
      attendanceDayCount += 0.5;
    }
    // Các trường hợp khác → 0 ngày
  }
  const paidHolidayDates = (db.paidHolidays || []).filter(h => String(h.date || "").startsWith(month)).map(h => h.date);
  const paidHolidayDays = paidHolidayDates.filter(d => !attendanceDays.has(d) && cfg.workDays.includes(new Date(d + "T00:00:00").getDay())).length;
  const payrollPaidDays = attendanceDayCount + paidLeaveDays + paidHolidayDays;
  const shiftHours = hoursBetween(cfg.shiftStart, cfg.shiftEnd);
  const totalHours = completed.reduce((sum, item) => sum + Number(item.totalHours || hoursBetween(item.checkIn, item.checkOut)), 0);
  const overtimeBreakdown = approvedOvertimeBreakdownInMonth(db, { ...cfg, id: employeeId }, month, requiredDays, shiftHours);
  const overtimeHours = overtimeBreakdown.overtimeHours;
  const overtimePay = overtimeBreakdown.overtimePay;
  const lateMinutes = logs.reduce((sum, item) => sum + Number(item.lateMinutes || 0), 0);
  const earlyLeaveMinutes = logs.reduce((sum, item) => sum + Number(item.earlyLeaveMinutes || 0), 0);
  const absentDays = Math.max(0, requiredDays - attendanceDayCount - approvedLeaveDays);
  const unpaidApprovedLeaveDays = Math.max(0, approvedLeaveDays - paidLeaveDays);
  let baseEarned = 0;
  let probationDays = 0;
  let officialDays = attendanceDayCount;
  let probationSalaryPercent = cfg.probationSalaryPercent || 85;
  if (cfg.salaryType === "hourly") {
    baseEarned = completed.reduce((sum, item) => {
      const base = salaryBaseForDate(cfg, item.date);
      return sum + Number(item.totalHours || hoursBetween(item.checkIn, item.checkOut)) * base;
    }, 0) + paidLeaveDays * shiftHours * (cfg.baseSalary * (1 - monthProbationRatio(month, cfg) * (1 - probationPercent(cfg) / 100)));
  } else if (cfg.salaryType === "shift") {
    baseEarned = [...attendanceDays].reduce((sum, date) => sum + salaryBaseForDate(cfg, date), 0)
      + paidLeaveDays * (cfg.baseSalary * (1 - monthProbationRatio(month, cfg) * (1 - probationPercent(cfg) / 100)));
  } else {
    const baseBreakdown = probationBaseBreakdown(cfg, cfg.baseSalary, requiredDays, payrollPaidDays, [...attendanceDays], month);
    baseEarned = baseBreakdown.baseEarned;
    probationDays = baseBreakdown.probationDays;
    officialDays = baseBreakdown.officialDays;
    probationSalaryPercent = baseBreakdown.probationSalaryPercent;
  }
  const nightShiftBreakdown = approvedNightShiftBreakdownInMonth(db, { ...cfg, id: employeeId }, month);
  const nightShiftHours = nightShiftBreakdown.nightShiftHours;
  const nightShiftPay = nightShiftBreakdown.nightShiftPay;
  baseEarned = Math.max(0, baseEarned);
  const allowanceParts = payrollAllowanceParts(cfg, {}, requiredDays, payrollPaidDays);
  const allowance = allowanceParts.total;
  const kpiAmount = cfg.kpiAmount;
  const bonus = cfg.bonusAmount;
  const commission = cfg.commissionAmount;
  const gross = baseEarned + kpiAmount + allowance + bonus + commission + overtimePay + nightShiftPay;
  const attendanceDeduction = lateMinutes * cfg.lateDeductPerMin + earlyLeaveMinutes * cfg.lateDeductPerMin;
  const insuranceParts = payrollInsurance(cfg, { month });
  const insurance = insuranceParts.employeeInsurance;
  const employerInsurance = insuranceParts.employerInsurance;
  const tax = calculatePayrollTax(cfg, gross, allowanceParts.nonTaxable, insurance, { pitCalculationMode: "auto", month });
  const advancePayment = cfg.advancePayment;
  const deductions = attendanceDeduction + insurance + tax + advancePayment + cfg.otherDeduction;
  const net = Math.max(0, gross - deductions);
  const warningList = [
    ...payrollWarnings(cfg, { workDays: requiredDays, actualDays: payrollPaidDays, payrollPaidDays, insuranceParts }, allowanceParts),
    ...payrollContractWarnings(db, employee),
  ];
  return {
    employeeId,
    month,
    workDays: requiredDays,
    attendanceDays: attendanceDayCount,
    paidLeaveDays: Number(paidLeaveDays.toFixed(2)),
    paidHolidayDays,
    payrollPaidDays: Number(payrollPaidDays.toFixed(2)),
    actualDays: Number(payrollPaidDays.toFixed(2)),
    totalHours: Number(totalHours.toFixed(2)),
    overtimeHours: Number(overtimeHours.toFixed(2)),
    probationOvertimeHours: Number(overtimeBreakdown.probationOvertimeHours.toFixed(2)),
    officialOvertimeHours: Number(overtimeBreakdown.officialOvertimeHours.toFixed(2)),
    overtimePay: Math.round(overtimePay),
    nightShiftHours: Number(nightShiftHours.toFixed(2)),
    nightShiftPay: Math.round(nightShiftPay),
    lateMinutes,
    earlyLeaveMinutes,
    absentDays,
    approvedLeaveDays,
    unpaidApprovedLeaveDays: Number(unpaidApprovedLeaveDays.toFixed(2)),
    bhxhSickLeaveDays: Number((leaveSummary.bhxhSickLeaveDays || 0).toFixed(2)),
    bhxhSickLeaveBenefit: Math.round(bhxhSickLeaveBenefit || 0),
    baseEarned: Math.round(baseEarned),
    probationDays: Number(probationDays || 0),
    officialDays: Number(officialDays || payrollPaidDays),
    probationSalaryPercent: Number(probationSalaryPercent || cfg.probationSalaryPercent || 85),
    attendanceDates: [...attendanceDays],
    kpiAmount: Math.round(kpiAmount),
    allowanceTaxable: Math.round(allowanceParts.taxable),
    allowanceNonTaxable: Math.round(allowanceParts.nonTaxable),
    allowance: Math.round(allowance),
    bonus: Math.round(bonus),
    commission: Math.round(commission),
    gross: Math.round(gross),
    insuranceSalary: Math.round(cfg.insuranceSalary),
    insuranceApplicable: cfg.insuranceApplicable,
    disableInsuranceCheckbox: cfg.disableInsuranceCheckbox,
    socialInsurancePercent: cfg.socialInsurancePercent,
    healthInsurancePercent: cfg.healthInsurancePercent,
    unemploymentInsurancePercent: cfg.unemploymentInsurancePercent,
    insurance: Math.round(insurance),
    employerInsurance: Math.round(employerInsurance),
    tax: Math.round(tax),
    pitCalculationMode: "auto",
    numberOfDependents: cfg.numberOfDependents,
    pitCommitmentAvailable: cfg.pitCommitmentAvailable,
    minimumWageRegion: cfg.minimumWageRegion,
    advancePayment: Math.round(advancePayment),
    otherDeduction: Math.round(cfg.otherDeduction),
    attendanceDeduction: Math.round(attendanceDeduction),
    deduction: Math.round(attendanceDeduction + cfg.otherDeduction + advancePayment),
    net: Math.round(net),
    companyTotalCost: Math.round(gross + employerInsurance),
    warnings: warningList,
    salaryType: cfg.salaryType,
    status: "Nháp",
    employeeNote: "",
    directorNote: "",
  };
}

function approvedLeaveSummaryInMonth(db, employeeId, month) {
  const employee = db.employees.find((item) => item.id === employeeId);
  if (!employee) return { days: 0, paidDays: 0, unpaidDays: 0, bhxhSickLeaveDays: 0, bhxhSickLeaveBenefit: 0 };
  const leaveTypeById = Object.fromEntries(db.leaveTypes.map((item) => [item.id, item]));
  const workDays = parseWorkDays(employee.workDays);
  const [year, mon] = month.split("-").map(Number);
  let days = 0;
  let paidDays = 0;
  let unpaidDays = 0;
  let bhxhSickLeaveDays = 0;
  for (const request of db.leaveRequests) {
    if (request.employeeId !== employeeId || request.status !== "APPROVED") continue;
    const leaveType = leaveTypeById[request.leaveTypeId] || {};
    const paidRate = leaveType.paid === true ? Number(leaveType.paidRate ?? 100) / 100 : Number(leaveType.paidRate ?? 0) / 100;
    const from = new Date(`${request.startDate}T00:00:00`);
    const to = new Date(`${request.endDate}T00:00:00`);
    for (let d = new Date(from); d <= to; d.setDate(d.getDate() + 1)) {
      if (d.getFullYear() === year && d.getMonth() === mon - 1 && workDays.includes(d.getDay())) {
        days += 1;
        if (leaveType.salarySource === "social_insurance" || leaveType.code === "SICK_LEAVE_BHXH" || request.leaveTypeId === "SICK_LEAVE_BHXH") {
          bhxhSickLeaveDays += 1;
          unpaidDays += 1;
        } else if (paidRate > 0 && leaveType.countAsWorkingDay !== false) {
          paidDays += paidRate;
        } else {
          unpaidDays += 1;
        }
      }
    }
  }
  const cfg = defaultEmployeeConfig(employee);
  const bhxhSickLeaveBenefit = cfg.insuranceSalary / 24 * 0.75 * bhxhSickLeaveDays;
  return { days, paidDays, unpaidDays, bhxhSickLeaveDays, bhxhSickLeaveBenefit };
}

function approvedLeaveDaysInMonth(db, employeeId, month) {
  return approvedLeaveSummaryInMonth(db, employeeId, month).days;
}

function upsertPayrollRecord(db, record) {
  const existing = db.payrollRecords.find((item) => item.employeeId === record.employeeId && item.month === record.month);
  if (existing) {
    Object.assign(existing, record, { id: existing.id, recalculatedAt: new Date().toISOString() });
    return existing;
  }
  const item = { id: idFor("P"), ...record, createdAt: new Date().toISOString() };
  db.payrollRecords.unshift(item);
  return item;
}

function buildPayrollExcel(db, record) {
  const employee = db.employees.find((item) => item.id === record.employeeId) || {};
  const department = departmentNameFor(db, employee);
  const cfg = defaultEmployeeConfig(employee);
  const insurance = Math.round(Number(record.insurance || 0) || cfg.insuranceSalary * (cfg.socialInsurancePercent + cfg.healthInsurancePercent + cfg.unemploymentInsurancePercent) / 100);
  const rows = [
    ["Mã nhân viên", employee.code || ""],
    ["Họ tên", employee.fullName || ""],
    ["Phòng ban", department],
    ["Chức vụ", employee.position || employee.level || ""],
    ["Tháng lương", record.month || ""],
    ["Trạng thái", payrollStatusLabel(record.status)],
    ["Ngày công chuẩn", record.workDays || 0],
    ["Ngày công thực tế", record.actualDays || 0],
    ["Ngày thử việc", record.probationDays || 0],
    ["Ngày chính thức", record.officialDays || 0],
    ["Tỷ lệ lương thử việc", `${record.probationSalaryPercent || cfg.probationSalaryPercent || 85}%`],
    ["Lương cơ bản hưởng", formatMoneyVnd(record.baseEarned || 0)],
    ["KPI", formatMoneyVnd(record.kpiAmount || cfg.kpiAmount || 0)],
    ["Tổng giờ làm", record.totalHours || 0],
    ["Giờ tăng ca đã duyệt", record.overtimeHours || 0],
    ["Tiền tăng ca", formatMoneyVnd(record.overtimePay || 0)],
    ["Phụ cấp chịu thuế", formatMoneyVnd(record.allowanceTaxable || 0)],
    ["Phụ cấp không chịu thuế", formatMoneyVnd(record.allowanceNonTaxable || 0)],
    ["Phụ cấp", formatMoneyVnd(record.allowance || employeeAllowanceTotal(cfg))],
    ["Thưởng", formatMoneyVnd(record.bonus || 0)],
    ["Hoa hồng", formatMoneyVnd(record.commission || 0)],
    ["Gross", formatMoneyVnd(record.gross || record.grossSalary || 0)],
    ["Mức lương đóng BHXH", formatMoneyVnd(record.insuranceSalary || cfg.insuranceSalary || 0)],
    ["BHXH/BHYT/BHTN", `${record.socialInsurancePercent || cfg.socialInsurancePercent}% / ${record.healthInsurancePercent || cfg.healthInsurancePercent}% / ${record.unemploymentInsurancePercent || cfg.unemploymentInsurancePercent}%`],
    ["BH bắt buộc", formatMoneyVnd(insurance)],
    ["BH doanh nghiệp", formatMoneyVnd(record.employerInsurance || 0)],
    ["Thuế TNCN", formatMoneyVnd(record.tax || 0)],
    ["Số người phụ thuộc", record.numberOfDependents ?? cfg.numberOfDependents ?? 0],
    ["Tạm ứng", formatMoneyVnd(record.advancePayment || 0)],
    ["Khấu trừ khác", formatMoneyVnd(record.deduction || 0)],
    ["Đi muộn", `${record.lateMinutes || 0} phút`],
    ["Về sớm", `${record.earlyLeaveMinutes || 0} phút`],
    ["Nghỉ không phép", `${record.absentDays || 0} ngày`],
    ["Phép đã duyệt", `${record.approvedLeaveDays || 0} ngày`],
    ["Nghỉ bệnh BHXH", `${record.bhxhSickLeaveDays || 0} ngày`],
    ["Tiền chế độ BHXH tham khảo", formatMoneyVnd(record.bhxhSickLeaveBenefit || 0)],
    ["Thực nhận", formatMoneyVnd(record.net || record.netSalary || 0)],
    ["Tổng chi phí công ty", formatMoneyVnd(record.companyTotalCost || 0)],
    ["Cảnh báo", Array.isArray(record.warnings) ? record.warnings.join("; ") : ""],
    ["Ghi chú nhân viên", record.employeeNote || ""],
    ["Ghi chú HR", record.hrNote || ""],
    ["Ghi chú BGĐ", record.directorNote || ""],
  ];
  const bodyRows = rows.map(([label, value]) => `<tr><td>${escapeHtml(label)}</td><td>${escapeHtml(value)}</td></tr>`).join("");
  return `\ufeff<html>
    <head>
      <meta charset="UTF-8" />
      <style>
        body { font-family: Arial, sans-serif; }
        table { border-collapse: collapse; width: 100%; }
        th, td { border: 1px solid #999; padding: 8px; text-align: left; }
        th { background: #d9ead3; font-weight: bold; }
        .title { font-size: 18px; font-weight: bold; margin-bottom: 12px; }
      </style>
    </head>
    <body>
      <div class="title">CHI TIẾT BẢNG LƯƠNG ${escapeHtml(record.month || "")}</div>
      <table>
        <thead><tr><th>Chỉ tiêu</th><th>Giá trị</th></tr></thead>
        <tbody>${bodyRows}</tbody>
      </table>
    </body>
  </html>`;
}

function excelText(value) {
  return escapeHtml(value ?? "");
}

function excelCell(value, style = "") {
  const attr = style ? ` ss:StyleID="${style}"` : "";
  const type = typeof value === "number" ? "Number" : "String";
  return `<Cell${attr}><Data ss:Type="${type}">${excelText(value)}</Data></Cell>`;
}

function safeSheetName(value, fallback) {
  const clean = String(value || fallback || "Sheet")
    .replace(/[\[\]\:\*\?\/\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 31);
  return clean || fallback || "Sheet";
}

function payrollExportRow(db, record) {
  const employee = db.employees.find((item) => item.id === record.employeeId) || {};
  const cfg = defaultEmployeeConfig(employee);
  const workDays = Number(record.workDays || cfg.standardWorkDays || 0);
  const actualDays = Number(record.actualDays || 0);
  const baseBreakdown = probationBaseBreakdown(cfg, cfg.baseSalary, workDays || cfg.standardWorkDays, actualDays, record.attendanceDates || [], record.month);
  const baseEarned = Number(record.baseEarned || 0) || Math.round(baseBreakdown.baseEarned);
  const kpiAmount = Number(record.kpiAmount || cfg.kpiAmount || 0);
  const allowanceParts = payrollAllowanceParts(cfg, record, workDays, actualDays);
  const allowance = allowanceParts.total;
  const overtimePay = Number(record.overtimePay || 0);
  const bonus = Number(record.bonus ?? cfg.bonusAmount ?? 0);
  const commission = Number(record.commission ?? cfg.commissionAmount ?? 0);
  const nightShiftBreakdown = approvedNightShiftBreakdownInMonth(db, { ...cfg, id: employee.id }, record.month);
  const nightShiftPay = Number(record.nightShiftPay || 0) || nightShiftBreakdown.nightShiftPay;
  const gross = Number(record.gross || record.grossSalary || 0) || baseEarned + kpiAmount + allowance + overtimePay + nightShiftPay + bonus + commission;
  const insuranceParts = payrollInsurance(cfg, record);
  const insurance = Math.round(Number(record.insurance || 0) || insuranceParts.employeeInsurance);
  const employerInsurance = Math.round(Number(record.employerInsurance || 0) || insuranceParts.employerInsurance);
  const tax = Number(record.tax || 0) || Math.round(calculatePayrollTax(cfg, gross, allowanceParts.nonTaxable, insurance, record));
  const otherDeduction = Number(record.otherDeduction || cfg.otherDeduction || 0);
  const advancePayment = Number(record.advancePayment || cfg.advancePayment || 0);
  const deduction = Number(record.deduction || 0);
  const net = Number(record.net || record.netSalary || 0) || Math.max(0, gross - insurance - tax - deduction);
  return {
    employeeCode: employee.code || "",
    employeeName: employee.fullName || "",
    email: employee.email || "",
    department: departmentNameFor(db, employee),
    position: employee.position || employee.level || "",
    month: record.month || "",
    status: payrollStatusLabel(record.status),
    workDays,
    actualDays,
    probationDays: Number(record.probationDays ?? baseBreakdown.probationDays),
    officialDays: Number(record.officialDays ?? baseBreakdown.officialDays),
    probationSalaryPercent: Number(record.probationSalaryPercent ?? baseBreakdown.probationSalaryPercent),
    baseEarned,
    kpiAmount,
    totalHours: Number(record.totalHours || 0),
    overtimeHours: Number(record.overtimeHours || 0),
    overtimePay,
    nightShiftHours: Number(record.nightShiftHours || 0),
    nightShiftPay: Math.round(nightShiftPay),
    allowanceTaxable: Number(record.allowanceTaxable ?? allowanceParts.taxable),
    allowanceNonTaxable: Number(record.allowanceNonTaxable ?? allowanceParts.nonTaxable),
    allowance,
    gross,
    bonus,
    commission,
    insuranceSalary: Number(record.insuranceSalary || cfg.insuranceSalary || 0),
    socialInsurancePercent: Number(record.socialInsurancePercent || cfg.socialInsurancePercent || 0),
    healthInsurancePercent: Number(record.healthInsurancePercent || cfg.healthInsurancePercent || 0),
    unemploymentInsurancePercent: Number(record.unemploymentInsurancePercent || cfg.unemploymentInsurancePercent || 0),
    insurance,
    employerInsurance,
    tax,
    numberOfDependents: Number(record.numberOfDependents ?? cfg.numberOfDependents ?? 0),
    advancePayment,
    otherDeduction,
    deduction,
    lateMinutes: Number(record.lateMinutes || 0),
    earlyLeaveMinutes: Number(record.earlyLeaveMinutes || 0),
    absentDays: Number(record.absentDays || 0),
    approvedLeaveDays: Number(record.approvedLeaveDays || 0),
    net,
    companyTotalCost: Number(record.companyTotalCost || 0) || gross + employerInsurance,
    warnings: Array.isArray(record.warnings) ? record.warnings.join("; ") : "",
    employeeNote: record.employeeNote || "",
    hrNote: record.hrNote || "",
    directorNote: record.directorNote || "",
  };
}

function buildPayrollMonthWorkbook(db, month, records) {
  const columns = [
    ["Mã nhân viên", "employeeCode"],
    ["Họ tên", "employeeName"],
    ["Email", "email"],
    ["Phòng ban", "department"],
    ["Chức vụ", "position"],
    ["Tháng lương", "month"],
    ["Trạng thái", "status"],
    ["Ngày công chuẩn", "workDays"],
    ["Ngày có mặt", "attendanceDays"],
    ["Nghỉ hưởng lương", "paidLeaveDays"],
    ["Ngày công tính lương", "payrollPaidDays"],
    ["Ngày thử việc", "probationDays"],
    ["Ngày chính thức", "officialDays"],
    ["% lương thử việc", "probationSalaryPercent"],
    ["Lương cơ bản hưởng", "baseEarned"],
    ["KPI", "kpiAmount"],
    ["Tổng giờ làm", "totalHours"],
    ["Giờ tăng ca đã duyệt", "overtimeHours"],
    ["Tiền tăng ca", "overtimePay"],
    ["Phụ cấp chịu thuế", "allowanceTaxable"],
    ["Phụ cấp không chịu thuế", "allowanceNonTaxable"],
    ["Phụ cấp", "allowance"],
    ["Thưởng", "bonus"],
    ["Hoa hồng", "commission"],
    ["Gross", "gross"],
    ["Mức lương đóng BHXH", "insuranceSalary"],
    ["% BHXH", "socialInsurancePercent"],
    ["% BHYT", "healthInsurancePercent"],
    ["% BHTN", "unemploymentInsurancePercent"],
    ["BH NLĐ", "insurance"],
    ["BH doanh nghiệp", "employerInsurance"],
    ["Thuế TNCN", "tax"],
    ["Số người phụ thuộc", "numberOfDependents"],
    ["Tạm ứng", "advancePayment"],
    ["Khấu trừ khác", "otherDeduction"],
    ["Tổng khấu trừ khác", "deduction"],
    ["Đi muộn phút", "lateMinutes"],
    ["Về sớm phút", "earlyLeaveMinutes"],
    ["Nghỉ không phép", "absentDays"],
    ["Phép đã duyệt", "approvedLeaveDays"],
    ["Nghỉ bệnh BHXH", "bhxhSickLeaveDays"],
    ["Tiền chế độ BHXH tham khảo", "bhxhSickLeaveBenefit"],
    ["Thực nhận", "net"],
    ["Tổng chi phí công ty", "companyTotalCost"],
    ["Cảnh báo", "warnings"],
    ["Ghi chú nhân viên", "employeeNote"],
    ["Ghi chú HR", "hrNote"],
    ["Ghi chú BGĐ", "directorNote"],
  ];
  const rows = records.map((record) => payrollExportRow(db, record));
  const summaryRows = [
    `<Row>${columns.map(([label]) => excelCell(label, "Header")).join("")}</Row>`,
    ...rows.map((row) => `<Row>${columns.map(([, key]) => excelCell(row[key])).join("")}</Row>`),
  ].join("");
  const employeeSheets = rows.map((row, index) => {
    const details = columns.map(([label, key]) => `<Row>${excelCell(label, "Label")}${excelCell(row[key])}</Row>`).join("");
    return `<Worksheet ss:Name="${excelText(safeSheetName(`${row.employeeCode} ${row.employeeName}`, `NV ${index + 1}`))}">
      <Table ss:DefaultColumnWidth="140">
        <Column ss:Width="170" /><Column ss:Width="240" />
        <Row><Cell ss:MergeAcross="1" ss:StyleID="Title"><Data ss:Type="String">CHI TIẾT BẢNG LƯƠNG ${excelText(month)}</Data></Cell></Row>
        ${details}
      </Table>
    </Worksheet>`;
  }).join("");
  return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Styles>
    <Style ss:ID="Title"><Font ss:Bold="1" ss:Size="14" ss:Color="#FFFFFF"/><Interior ss:Color="#0F766E" ss:Pattern="Solid"/><Alignment ss:Horizontal="Center"/></Style>
    <Style ss:ID="Header"><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#0F766E" ss:Pattern="Solid"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/></Borders></Style>
    <Style ss:ID="Label"><Font ss:Bold="1"/><Interior ss:Color="#D9EAD3" ss:Pattern="Solid"/></Style>
  </Styles>
  <Worksheet ss:Name="MailMerge">
    <Table ss:DefaultColumnWidth="128">
      ${summaryRows}
    </Table>
  </Worksheet>
  ${employeeSheets}
</Workbook>`;
}

function crc32(buffer) {
  let crc = ~0;
  for (let i = 0; i < buffer.length; i++) {
    crc ^= buffer[i];
    for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return ~crc >>> 0;
}

function dosDateTime(date = new Date()) {
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  const dosDate = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  return { time, date: dosDate };
}

function zipStore(files) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  const { time, date } = dosDateTime();
  files.forEach(({ name, data }) => {
    const nameBuffer = Buffer.from(name, "utf8");
    const dataBuffer = Buffer.isBuffer(data) ? data : Buffer.from(String(data), "utf8");
    const crc = crc32(dataBuffer);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(dataBuffer.length, 18);
    local.writeUInt32LE(dataBuffer.length, 22);
    local.writeUInt16LE(nameBuffer.length, 26);
    localParts.push(local, nameBuffer, dataBuffer);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(time, 12);
    central.writeUInt16LE(date, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(dataBuffer.length, 20);
    central.writeUInt32LE(dataBuffer.length, 24);
    central.writeUInt16LE(nameBuffer.length, 28);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, nameBuffer);
    offset += local.length + nameBuffer.length + dataBuffer.length;
  });
  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...localParts, ...centralParts, end]);
}

function xmlEscape(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function xlsxCol(index) {
  let name = "";
  let n = index + 1;
  while (n > 0) {
    const mod = (n - 1) % 26;
    name = String.fromCharCode(65 + mod) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
}

function xlsxSheet(rows, widths = []) {
  const cols = widths.length ? `<cols>${widths.map((width, i) => `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`).join("")}</cols>` : "";
  const xmlRows = rows.map((row, r) => `<row r="${r + 1}">${row.map((cell, c) => {
    const value = typeof cell === "object" && cell !== null ? cell.value : cell;
    const style = typeof cell === "object" && cell !== null ? cell.style : "";
    const ref = `${xlsxCol(c)}${r + 1}`;
    const styleAttr = style ? ` s="${style}"` : "";
    if (typeof value === "number") return `<c r="${ref}"${styleAttr}><v>${value}</v></c>`;
    return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t>${xmlEscape(value)}</t></is></c>`;
  }).join("")}</row>`).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${cols}<sheetData>${xmlRows}</sheetData></worksheet>`;
}

function buildPayrollXlsx(db, month, records) {
  const columns = [
    ["Mã nhân viên", "employeeCode"],
    ["Họ tên", "employeeName"],
    ["Email", "email"],
    ["Phòng ban", "department"],
    ["Chức vụ", "position"],
    ["Tháng lương", "month"],
    ["Trạng thái", "status"],
    ["Ngày công chuẩn", "workDays"],
    ["Ngày công thực tế", "actualDays"],
    ["Ngày thử việc", "probationDays"],
    ["Ngày chính thức", "officialDays"],
    ["% lương thử việc", "probationSalaryPercent"],
    ["Lương cơ bản hưởng", "baseEarned"],
    ["KPI", "kpiAmount"],
    ["Tổng giờ làm", "totalHours"],
    ["Giờ tăng ca đã duyệt", "overtimeHours"],
    ["Tiền tăng ca", "overtimePay"],
    ["Phụ cấp chịu thuế", "allowanceTaxable"],
    ["Phụ cấp không chịu thuế", "allowanceNonTaxable"],
    ["Phụ cấp", "allowance"],
    ["Thưởng", "bonus"],
    ["Hoa hồng", "commission"],
    ["Gross", "gross"],
    ["Mức lương đóng BHXH", "insuranceSalary"],
    ["% BHXH", "socialInsurancePercent"],
    ["% BHYT", "healthInsurancePercent"],
    ["% BHTN", "unemploymentInsurancePercent"],
    ["BH NLĐ", "insurance"],
    ["BH doanh nghiệp", "employerInsurance"],
    ["Thuế TNCN", "tax"],
    ["Số người phụ thuộc", "numberOfDependents"],
    ["Tạm ứng", "advancePayment"],
    ["Khấu trừ khác", "otherDeduction"],
    ["Tổng khấu trừ khác", "deduction"],
    ["Đi muộn phút", "lateMinutes"],
    ["Về sớm phút", "earlyLeaveMinutes"],
    ["Nghỉ không phép", "absentDays"],
    ["Phép đã duyệt", "approvedLeaveDays"],
    ["Nghỉ bệnh BHXH", "bhxhSickLeaveDays"],
    ["Tiền chế độ BHXH tham khảo", "bhxhSickLeaveBenefit"],
    ["Thực nhận", "net"],
    ["Tổng chi phí công ty", "companyTotalCost"],
    ["Cảnh báo", "warnings"],
    ["Ghi chú nhân viên", "employeeNote"],
    ["Ghi chú HR", "hrNote"],
    ["Ghi chú BGĐ", "directorNote"],
  ];
  const rows = records.map((record) => payrollExportRow(db, record));
  const sheets = [{
    name: "MailMerge",
    rows: [
      columns.map(([label]) => ({ value: label, style: 2 })),
      ...rows.map((row) => columns.map(([, key]) => row[key])),
    ],
    widths: columns.map(([label]) => Math.max(12, Math.min(28, label.length + 4))),
  }];
  rows.forEach((row, index) => {
    sheets.push({
      name: safeSheetName(`${row.employeeCode} ${row.employeeName}`, `NV ${index + 1}`),
      rows: [
        [{ value: `CHI TIẾT BẢNG LƯƠNG ${month}`, style: 1 }, ""],
        ...columns.map(([label, key]) => [{ value: label, style: 3 }, row[key]]),
      ],
      widths: [24, 36],
    });
  });
  const files = [];
  files.push({ name: "[Content_Types].xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}
</Types>` });
  files.push({ name: "_rels/.rels", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` });
  files.push({ name: "xl/workbook.xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((sheet, i) => `<sheet name="${xmlEscape(sheet.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>` });
  files.push({ name: "xl/_rels/workbook.xml.rels", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` });
  files.push({ name: "xl/styles.xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="3"><font/><font><b/><color rgb="FFFFFFFF"/><sz val="14"/></font><font><b/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0F766E"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFD9EAD3"/></patternFill></fill></fills><borders count="2"><border/><border><left style="thin"/><right style="thin"/><top style="thin"/><bottom style="thin"/></border></borders><cellXfs count="4"><xf fontId="0" fillId="0" borderId="0"/><xf fontId="1" fillId="2" borderId="1" applyFill="1" applyFont="1"/><xf fontId="2" fillId="2" borderId="1" applyFill="1" applyFont="1"/><xf fontId="2" fillId="3" borderId="1" applyFill="1" applyFont="1"/></cellXfs></styleSheet>` });
  sheets.forEach((sheet, i) => files.push({ name: `xl/worksheets/sheet${i + 1}.xml`, data: xlsxSheet(sheet.rows, sheet.widths) }));
  return zipStore(files);
}

function serveStatic(req, res) {
  const urlPath = decodeURIComponent(new URL(req.url, `http://${req.headers.host}`).pathname);
  const safePath = urlPath === "/" ? "/index.html" : urlPath;
  const filePath = path.normalize(path.join(PUBLIC_DIR, safePath));
  if (!filePath.startsWith(PUBLIC_DIR)) return send(res, 403, { error: "Forbidden" });
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) return send(res, 404, { error: "Not found" });
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream", "Cache-Control": "no-store" });
  fs.createReadStream(filePath).pipe(res);
}

async function handleApi(req, res) {
  const db = await readDb();
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname;
  const view = decorate(db);
  const tokenUser = decodeToken(req, db);

  if (req.method === "GET" && pathname === "/api/health") {
    return send(res, 200, {
      ok: true,
      service: "vitalia-hrm",
      environment: NODE_ENV,
      trustProxy: TRUST_PROXY,
      allowLocalIps: ALLOW_LOCAL_IPS,
      autoRegisterDevices: AUTO_REGISTER_DEVICES,
      sessionTtlHours: SESSION_TTL_HOURS,
      time: new Date().toISOString(),
    });
  }

  const publicEndpoints = ["/api/login", "/api/employees/activation-status", "/api/employees/first-password"];
  if (!(req.method === "POST" && publicEndpoints.includes(pathname)) && !tokenUser) {
    return send(res, 401, { error: "Vui lòng đăng nhập để sử dụng hệ thống." });
  }

  if (req.method === "GET" && pathname === "/api/client-info") {
    return send(res, 200, {
      clientIp: clientIp(req),
      serverTime: new Date().toISOString(),
    });
  }

  if (req.method === "GET" && pathname === "/api/contracts/expiring") {
    if (!hasRole(tokenUser, ["hr_admin", "hr_staff", "director", "manager", "system_admin"])) return send(res, 403, { error: "Bạn không có quyền xem cảnh báo hợp đồng." });
    const days = Number(url.searchParams.get("days") || 60);
    const scopedIds = scopedEmployeeIdsForToken(db, tokenUser);
    const items = contractWarnings(db, days)
      .filter((item) => scopedIds.has(item.employeeId))
      .map((item) => ({
        ...item,
        employeeName: view.employeeById[item.employeeId]?.fullName || "",
        employeeCode: view.employeeById[item.employeeId]?.code || "",
        departmentName: view.departmentById[view.employeeById[item.employeeId]?.departmentId]?.name || "",
        position: view.employeeById[item.employeeId]?.position || "",
      }));
    return send(res, 200, { items });
  }

  if (req.method === "GET" && pathname.startsWith("/api/contracts/") && pathname.endsWith("/scan")) {
    const [, , , id] = pathname.split("/");
    const contract = db.employeeContracts.find((item) => item.id === id);
    if (!contract) return send(res, 404, { error: "Không tìm thấy hợp đồng." });
    if (!canAccessEmployee(db, tokenUser, contract.employeeId)) return send(res, 403, { error: "Bạn không có quyền xem file scan hợp đồng này." });
    if (!contract.scanPdfUrl) return send(res, 404, { error: "Hợp đồng chưa có file scan PDF." });
    const filename = path.basename(contract.scanPdfUrl);
    const filePath = path.join(UPLOAD_DIR, filename);
    if (!filePath.startsWith(UPLOAD_DIR) || !fs.existsSync(filePath)) return send(res, 404, { error: "Không tìm thấy file scan PDF." });
    res.writeHead(200, { "Content-Type": "application/pdf", "Cache-Control": "private, no-store" });
    fs.createReadStream(filePath).pipe(res);
    return;
  }

  if (req.method === "GET" && pathname.startsWith("/api/payroll/") && pathname.endsWith("/export")) {
    const [, , , id] = pathname.split("/");
    const record = db.payrollRecords.find((item) => item.id === id);
    if (!record) return send(res, 404, { error: "Không tìm thấy bảng lương." });
    if (!canAccessEmployee(db, tokenUser, record.employeeId)) return send(res, 403, { error: "Bạn không có quyền xuất bảng lương này." });
    const employee = db.employees.find((item) => item.id === record.employeeId) || {};
    const safeCode = String(employee.code || record.employeeId || "nhan-vien").replace(/[^\w-]+/g, "_");
    const safeMonth = String(record.month || "bang-luong").replace(/[^\w-]+/g, "_");
    const filename = `bang-luong-${safeCode}-${safeMonth}.xlsx`;
    const body = buildPayrollXlsx(db, record.month || safeMonth, [record]);
    res.writeHead(200, {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    });
    res.end(body);
    return;
  }

  if (req.method === "GET" && pathname === "/api/payroll/export-month") {
    if (!canRunPayroll(tokenUser)) return send(res, 403, { error: "Bạn không có quyền xuất bảng lương hàng loạt." });
    const month = url.searchParams.get("month") || new Date().toISOString().slice(0, 7);
    const scopedIds = scopedEmployeeIdsForToken(db, tokenUser);
    const records = db.payrollRecords
      .filter((item) => item.month === month && scopedIds.has(item.employeeId))
      .sort((a, b) => {
        const ea = db.employees.find((item) => item.id === a.employeeId) || {};
        const eb = db.employees.find((item) => item.id === b.employeeId) || {};
        return String(ea.code || "").localeCompare(String(eb.code || ""));
      });
    if (!records.length) return send(res, 404, { error: `Không có bảng lương tháng ${month}.` });
    const filename = `bang-luong-mail-merge-${String(month).replace(/[^\w-]+/g, "_")}.xlsx`;
    const body = buildPayrollXlsx(db, month, records);
    res.writeHead(200, {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    });
    res.end(body);
    return;
  }

  if (req.method === "GET" && pathname === "/api/bootstrap") {
    const contractDueAlerts = contractWarnings(db).map((item) => ({
      ...item,
      employeeName: view.employeeById[item.employeeId]?.fullName || "",
      departmentName: view.departmentById[view.employeeById[item.employeeId]?.departmentId]?.name || "",
    }));
    const scoped = scopedBootstrap(db, { ...view, contractDueAlerts }, tokenUser);
    return send(res, 200, { ...scoped, departments: db.departments, leaveTypes: db.leaveTypes, contractDueAlerts: scoped.contractDueAlerts.filter((item) => scopedEmployeeIdsForToken(db, tokenUser).has(item.employeeId)), dashboard: scopedDashboard(db, tokenUser) });
  }
  if (req.method === "GET" && pathname.startsWith("/api/leave/balance/")) {
    const employeeId = pathname.split("/").pop();
    if (!canAccessEmployee(db, tokenUser, employeeId)) return send(res, 403, { error: "Bạn không có quyền xem số dư phép của nhân viên này." });
    const year = Number(url.searchParams.get("year") || new Date().getFullYear());
    const month = Number(url.searchParams.get("month") || new Date().getMonth() + 1);
    return send(res, 200, leaveBalanceForEmployee(db, employeeId, year, month));
  }
  if (req.method === "POST") {
    const body = await parseBody(req);
    if (pathname === "/api/contracts/check-expiry") {
      if (!hasRole(tokenUser, ["hr_admin", "system_admin"])) return send(res, 403, { error: "Chỉ HR Admin hoặc System Admin được chạy kiểm tra hạn hợp đồng." });
      const result = createContractExpiryNotifications(db, { id: tokenUser?.id || "SYSTEM", role: tokenUser?.role || "SYSTEM" });
      await writeDb(db);
      return send(res, 200, { alerts: result.alerts, created: result.created.length });
    }
    if (pathname.startsWith("/api/contracts/") && pathname.endsWith("/renewal-decision")) {
      const [, , , id] = pathname.split("/");
      const contract = db.employeeContracts.find((item) => item.id === id);
      if (!contract) return send(res, 404, { error: "Không tìm thấy hợp đồng." });
      if (tokenUser?.id === contract.employeeId) return send(res, 403, { error: "Không được tự duyệt/gia hạn hợp đồng của chính mình." });
      if (!hasRole(tokenUser, ["hr_admin", "hr_staff", "director", "manager"])) return send(res, 403, { error: "Bạn không có quyền xử lý gia hạn hợp đồng." });
      const reason = String(body.reason || "").trim();
      if (!reason) return send(res, 422, { error: "Cần nhập lý do xử lý hợp đồng." });
      const decision = String(body.decision || "").trim();
      const validDecisions = new Set(["renew", "convert_to_indefinite", "no_renewal", "need_more_review"]);
      if (!validDecisions.has(decision)) return send(res, 422, { error: "Quyết định gia hạn không hợp lệ." });
      const nextContractType = normalizeContractType(body.nextContractType || "");
      if (decision === "renew" && nextContractType === "fixed_term_labor_contract" && !body.isExceptionMultipleFixedTermAllowed) {
        const fixedTermCount = (db.employeeContracts || []).filter((item) => item.employeeId === contract.employeeId && normalizeContractType(item.contractType) === "fixed_term_labor_contract").length;
        if (fixedTermCount >= 2) return send(res, 422, { error: "Nhân viên đã có đủ số lần HĐLĐ xác định thời hạn. Cần chuyển sang HĐLĐ không xác định thời hạn hoặc đánh dấu ngoại lệ hợp lệ." });
      }
      const beforeValue = { ...contract };
      contract.renewalDecisionStatus = tokenUser?.role === "manager" ? "manager_recommended_renewal" : decision === "convert_to_indefinite" ? "approved_for_indefinite_contract" : decision === "no_renewal" ? "approved_for_no_renewal" : "hr_review_pending";
      contract.renewalDecision = decision;
      contract.renewalDecisionReason = reason;
      contract.renewalDecisionBy = tokenUser?.id || "";
      contract.renewalDecisionAt = new Date().toISOString();
      contract.nextContractType = body.nextContractType || "";
      contract.nextStartDate = body.nextStartDate || "";
      contract.nextEndDate = body.nextEndDate || "";
      contract.updatedAt = new Date().toISOString();
      db.auditLogs.unshift({
        id: idFor("LOG"),
        action: "CONTRACT_RENEWAL_DECISION_CREATED",
        entity: "employeeContracts",
        entityId: contract.id,
        actorId: tokenUser?.id || "",
        actorRole: tokenUser?.role || "",
        beforeValue,
        afterValue: { ...contract },
        reason,
        createdAt: new Date().toISOString(),
      });
      await writeDb(db);
      return send(res, 200, contract);
    }
    if (pathname === "/api/employees/activation-status" && req.method === "POST") {
      const user = db.employees.find((e) => e.code === body.code);
      if (!user) return send(res, 404, { error: "Không tìm thấy nhân viên." });
      const needsActivation = !user.passwordHash;
      return send(res, 200, { needsActivation });
    }
    if (pathname === "/api/employees/first-password" && req.method === "POST") {
      const user = db.employees.find((e) => e.code === body.code);
      if (!user) return send(res, 404, { error: "Không tìm thấy nhân viên." });
      if (user.passwordHash) return send(res, 400, { error: "Tài khoản này đã có mật khẩu. Vui lòng đăng nhập bình thường hoặc liên hệ Admin HR để reset." });
      const password = String(body.password || "").trim();
      if (password.length < 3) return send(res, 422, { error: "Mật khẩu phải có ít nhất 3 ký tự." });
      user.passwordHash = hashPassword(password);
      user.passwordChangedAt = new Date().toISOString();
      db.auditLogs.unshift({ id: idFor("LOG"), action: "FIRST_LOGIN_PASSWORD_SET", targetId: user.id, note: `Tự đặt mật khẩu lần đầu cho ${user.code}`, createdAt: new Date().toISOString() });
      const token = issueSession(db, { id: user.id, role: user.systemRole || "employee", accountType: "employee" });
      await writeDb(db);
      return send(res, 200, { success: true, token, user: { id: user.id, code: user.code, fullName: user.fullName, systemRole: user.systemRole || "employee", accountType: "employee", departmentId: user.departmentId } });
    }
    if (pathname === "/api/login") {
      const admin = db.adminAccounts.find((account) => account.username === body.code && verifyPassword(body.password, account.passwordHash) && account.status !== "DISABLED");
      if (admin) {
        const token = issueSession(db, { id: admin.id, role: "hr_admin", accountType: "admin" });
        await writeDb(db);
        return send(res, 200, { token, user: { id: admin.id, code: admin.username, fullName: admin.fullName, systemRole: "hr_admin", accountType: "admin", departmentId: "" } });
      }
      const user = db.employees.find((e) => e.code === body.code && verifyPassword(body.password, e.passwordHash));
      if (!user) return send(res, 401, { error: "Mã nhân viên hoặc mật khẩu không đúng." });
      if (user.status === "Đã nghỉ việc") return send(res, 403, { error: "Tài khoản nhân viên đã nghỉ việc không được đăng nhập." });
      const token = issueSession(db, { id: user.id, role: user.systemRole || "employee", accountType: "employee" });
      await writeDb(db);
      return send(res, 200, { token, user: { id: user.id, code: user.code, fullName: user.fullName, systemRole: user.systemRole || "employee", accountType: "employee", departmentId: user.departmentId } });
    }
    if (pathname === "/api/evaluation-cycles") {
      if (!hasRole(tokenUser, ["hr_admin", "hr_staff", "director"])) return send(res, 403, { error: "Bạn không có quyền tạo đợt đánh giá." });
      const month = body.month || new Date().toISOString().slice(0, 7);
      let cycle = (db.evaluationCycles || []).find(c => c.month === month);
      const isNewCycle = !cycle;
      if (!cycle) {
        cycle = { id: idFor("EVC"), month, status: "OPEN", createdAt: new Date().toISOString() };
        if (!db.evaluationCycles) db.evaluationCycles = [];
        db.evaluationCycles.unshift(cycle);
      }

      // Auto generate evaluations for all active employees (idempotent: skip NV đã có phiếu tháng này)
      let created = 0;
      let alreadyHad = 0;
      const skippedEmployees = [];
      for (const emp of db.employees) {
        if (emp.status === "Đã nghỉ việc") continue;
        if (!emp.jobChecklist || emp.jobChecklist.length === 0) {
          skippedEmployees.push({ code: emp.code, fullName: emp.fullName, departmentId: emp.departmentId });
          continue;
        }
        const exists = (db.performanceEvaluations || []).find(e => e.employeeId === emp.id && e.month === month);
        if (exists) { alreadyHad++; continue; }

        db.performanceEvaluations.unshift({
          id: idFor("PEV"),
          employeeId: emp.id,
          cycleId: cycle.id,
          month: cycle.month,
          status: "PENDING_EMPLOYEE", // PENDING_EMPLOYEE -> PENDING_MANAGER -> COMPLETED
          checklistScores: emp.jobChecklist.map(t => ({ taskId: t.id, taskName: t.task, weight: Number(t.weight) || 0, employeeScore: 0, managerScore: 0 })),
          employeeTotalScore: 0,
          managerTotalScore: 0,
          finalScore: 0,
          systemRemark: "",
          managerId: null,
          createdAt: new Date().toISOString()
        });
        created++;
      }

      db.auditLogs.unshift({ id: idFor("LOG"), action: isNewCycle ? "EVALUATION_CYCLE_CREATED" : "EVALUATION_CYCLE_TOPUP", actorId: tokenUser?.id, actorRole: tokenUser?.role, createdAt: new Date().toISOString() });
      await writeDb(db);
      return send(res, 200, { success: true, cycle, isNewCycle, created, alreadyHad, skipped: skippedEmployees.length, skippedEmployees });
    }
    
    if (pathname === "/api/evaluation-single") {
      if (!hasRole(tokenUser, ["hr_admin", "hr_staff", "director"])) return send(res, 403, { error: "Bạn không có quyền tạo đánh giá." });
      const month = body.month || new Date().toISOString().slice(0, 7);
      const employeeId = body.employeeId;
      if (!employeeId) return send(res, 400, { error: "Chưa chọn nhân viên." });
      
      const emp = db.employees.find(e => e.id === employeeId);
      if (!emp) return send(res, 404, { error: "Không tìm thấy nhân viên." });
      if (emp.status === "Đã nghỉ việc") return send(res, 400, { error: "Nhân viên đã nghỉ việc." });
      if (!emp.jobChecklist || emp.jobChecklist.length === 0) return send(res, 400, { error: "Nhân viên này chưa được thiết lập checklist công việc." });
      
      // Find or create cycle
      let cycle = (db.evaluationCycles || []).find(c => c.month === month);
      if (!cycle) {
        cycle = { id: idFor("EVC"), month, status: "OPEN", createdAt: new Date().toISOString() };
        if (!db.evaluationCycles) db.evaluationCycles = [];
        db.evaluationCycles.unshift(cycle);
      }
      
      // Check if already exists
      const existing = (db.performanceEvaluations || []).find(e => e.employeeId === employeeId && e.month === month);
      if (existing && !body.replace) {
        return send(res, 409, { error: "Nhân viên này đã có phiếu đánh giá trong tháng " + month, code: "EVALUATION_EXISTS", existingStatus: existing.status, month });
      }
      if (existing) {
        // HR xác nhận tạo lại: bỏ phiếu cũ (lưu bản sao vào audit log) và tạo phiếu mới theo checklist hiện tại
        db.performanceEvaluations = db.performanceEvaluations.filter(e => e.id !== existing.id);
        db.auditLogs.unshift({ id: idFor("LOG"), action: "EVALUATION_REPLACED", targetId: emp.id, actorId: tokenUser?.id, actorRole: tokenUser?.role, note: JSON.stringify(existing), createdAt: new Date().toISOString() });
      }

      db.performanceEvaluations.unshift({
        id: idFor("PEV"),
        employeeId: emp.id,
        cycleId: cycle.id,
        month: cycle.month,
        status: "PENDING_EMPLOYEE",
        checklistScores: emp.jobChecklist.map(t => ({ taskId: t.id, taskName: t.task, weight: Number(t.weight) || 0, employeeScore: 0, managerScore: 0 })),
        employeeTotalScore: 0,
        managerTotalScore: 0,
        finalScore: 0,
        systemRemark: "",
        managerId: null,
        createdAt: new Date().toISOString()
      });
      
      db.auditLogs.unshift({ id: idFor("LOG"), action: "EVALUATION_SINGLE_CREATED", targetId: emp.id, actorId: tokenUser?.id, actorRole: tokenUser?.role, createdAt: new Date().toISOString() });
      await writeDb(db);
      return send(res, 200, { success: true });
    }

    if (pathname === "/api/performance-evaluations/self") {
      const { evaluationId, scores } = body;
      const evaluation = db.performanceEvaluations.find(e => e.id === evaluationId);
      if (!evaluation) return send(res, 404, { error: "Không tìm thấy phiếu đánh giá." });
      if (evaluation.employeeId !== tokenUser?.id) return send(res, 403, { error: "Chỉ nhân viên mới được tự đánh giá." });
      if (evaluation.status !== "PENDING_EMPLOYEE") return send(res, 400, { error: "Phiếu này không ở trạng thái chờ tự đánh giá." });
      
      let totalWeight = 0;
      let totalScore = 0;
      let hasWeight = false;
      
      for (const item of evaluation.checklistScores) {
        const submitted = scores.find(s => s.taskId === item.taskId);
        if (submitted) {
          item.employeeScore = Number(submitted.score) || 0;
        }
        totalWeight += Number(item.weight) || 0;
        totalScore += (item.employeeScore * (Number(item.weight) || 0));
        if (Number(item.weight) > 0) hasWeight = true;
      }
      
      if (!hasWeight && evaluation.checklistScores.length > 0) {
        evaluation.employeeTotalScore = evaluation.checklistScores.reduce((sum, item) => sum + item.employeeScore, 0) / evaluation.checklistScores.length;
      } else {
        evaluation.employeeTotalScore = totalWeight > 0 ? (totalScore / totalWeight) : 0;
      }
      
      evaluation.status = "PENDING_MANAGER";
      evaluation.updatedAt = new Date().toISOString();
      
      await writeDb(db);
      return send(res, 200, { success: true, evaluation });
    }
    if (pathname === "/api/performance-evaluations/manager") {
      const { evaluationId, scores } = body;
      const evaluation = db.performanceEvaluations.find(e => e.id === evaluationId);
      if (!evaluation) return send(res, 404, { error: "Không tìm thấy phiếu đánh giá." });
      if (!hasRole(tokenUser, ["hr_admin", "hr_staff", "manager", "deputy_manager", "director"])) return send(res, 403, { error: "Bạn không có quyền đánh giá." });
      // Chặn privilege escalation: manager/deputy_manager chỉ được chấm NV trong phòng ban mình quản lý (kể cả kiêm nhiệm).
      // HR/Director đã được canAccessEmployee cho qua ở line 1141.
      if (!canAccessEmployee(db, tokenUser, evaluation.employeeId)) {
        return send(res, 403, { error: "Bạn không có quyền chấm điểm cho nhân viên ngoài phòng ban mình quản lý." });
      }
      // Chặn trưởng phòng/phó phòng tự chấm cho chính mình (phải do cấp trên chấm).
      const actor = tokenEmployee(db, tokenUser);
      if (actor && actor.id === evaluation.employeeId && !hasRole(tokenUser, ["hr_admin", "hr_staff", "director"])) {
        return send(res, 403, { error: "Bạn không thể tự chấm điểm cấp quản lý cho chính mình." });
      }
      
      let totalWeight = 0;
      let managerScoreTotal = 0;
      let hasWeight = false;
      
      for (const item of evaluation.checklistScores) {
        const submitted = scores.find(s => s.taskId === item.taskId);
        if (submitted) {
          item.managerScore = Number(submitted.score) || 0;
        }
        totalWeight += Number(item.weight) || 0;
        managerScoreTotal += (item.managerScore * (Number(item.weight) || 0));
        if (Number(item.weight) > 0) hasWeight = true;
      }
      
      if (!hasWeight && evaluation.checklistScores.length > 0) {
        evaluation.managerTotalScore = evaluation.checklistScores.reduce((sum, item) => sum + item.managerScore, 0) / evaluation.checklistScores.length;
      } else {
        evaluation.managerTotalScore = totalWeight > 0 ? (managerScoreTotal / totalWeight) : 0;
      }
      
      evaluation.finalScore = (evaluation.managerTotalScore * 0.6) + ((evaluation.employeeTotalScore || 0) * 0.4);
      
      if (evaluation.finalScore >= 9) evaluation.systemRemark = "Xuất sắc";
      else if (evaluation.finalScore >= 7) evaluation.systemRemark = "Tốt";
      else if (evaluation.finalScore >= 5) evaluation.systemRemark = "Đạt";
      else evaluation.systemRemark = "Cần cải thiện";
      
      evaluation.managerId = tokenUser?.id;
      evaluation.status = "COMPLETED";
      evaluation.updatedAt = new Date().toISOString();
      
      await writeDb(db);
      return send(res, 200, { success: true, evaluation });
    }

    if (pathname === "/api/performance-evaluations/refresh-checklist") {
      if (!hasRole(tokenUser, ["hr_admin", "hr_staff", "director"])) {
        return send(res, 403, { error: "Chỉ HR/Director được làm mới phiếu đánh giá." });
      }
      const { evaluationId } = body;
      const evaluation = db.performanceEvaluations.find(e => e.id === evaluationId);
      if (!evaluation) return send(res, 404, { error: "Không tìm thấy phiếu đánh giá." });
      if (evaluation.status === "COMPLETED") {
        return send(res, 400, { error: "Phiếu đã hoàn tất, không thể làm mới. Vui lòng tạo đợt mới." });
      }
      const emp = db.employees.find(x => x.id === evaluation.employeeId);
      if (!emp) return send(res, 404, { error: "Không tìm thấy nhân viên của phiếu." });
      if (!emp.jobChecklist || emp.jobChecklist.length === 0) {
        return send(res, 400, { error: "Nhân viên này chưa có checklist công việc. Hãy cập nhật ở hồ sơ trước." });
      }

      evaluation.checklistScores = emp.jobChecklist.map(t => ({
        taskId: t.id,
        taskName: t.task,
        weight: Number(t.weight) || 0,
        employeeScore: 0,
        managerScore: 0
      }));
      evaluation.employeeTotalScore = 0;
      evaluation.managerTotalScore = 0;
      evaluation.finalScore = 0;
      evaluation.systemRemark = "";
      evaluation.managerId = null;
      evaluation.status = "PENDING_EMPLOYEE";
      evaluation.updatedAt = new Date().toISOString();

      db.auditLogs.unshift({
        id: idFor("LOG"),
        action: "EVALUATION_CHECKLIST_REFRESHED",
        targetId: evaluation.id,
        actorId: tokenUser?.id,
        actorRole: tokenUser?.role,
        createdAt: new Date().toISOString()
      });
      await writeDb(db);
      return send(res, 200, { success: true, evaluation });
    }

    if (pathname === "/api/employees/reset-annual-leave" && req.method === "POST") {
      if (!canManageEmployees(tokenUser)) return send(res, 403, { error: "Bạn không có quyền reset phép năm." });
      let count = 0;
      db.employees.forEach(emp => {
        if (["Đang làm", "Thử việc", "Nghỉ thai sản", "Tạm nghỉ"].includes(emp.status)) {
          emp.annualLeave = 12;
          emp.leaveCarriedOver = 0;
          count++;
        }
      });
      const currentYear = new Date().getFullYear();
      const originalCount = db.leaveRequests.length;
      db.leaveRequests = db.leaveRequests.filter(req => Number(req.startDate.split("-")[0]) >= currentYear);
      const deletedCount = originalCount - db.leaveRequests.length;
      db.auditLogs.unshift({ id: idFor("LOG"), action: "RESET_ANNUAL_LEAVE", targetId: "ALL", createdAt: new Date().toISOString() });
      await writeDb(db);
      return send(res, 200, { message: `Đã reset phép năm (12 ngày) cho ${count} nhân viên và xóa ${deletedCount} đơn phép cũ.` });
    }
    if (pathname === "/api/employees") {
      if (!canManageEmployees(tokenUser)) return send(res, 403, { error: "Bạn không có quyền tạo hồ sơ nhân viên." });
      const item = { id: idFor("E"), ...normalizeEmployeePayload({ annualLeave: 12, ...body, code: body.code || nextEmployeeCode(db) }), createdAt: new Date().toISOString() };
      const contract = createEmployeeContract(db, item);
      db.employees.unshift(item);
      db.employeeContracts.unshift(contract);
      db.notifications.unshift({
        id: idFor("N"),
        audience: item.code,
        title: "Hợp đồng lao động đã sẵn sàng",
        channel: "In-app",
        content: `Hợp đồng ${contract.contractNo} đã được tạo từ hồ sơ nhân viên. Vào mục Hợp đồng để xem chi tiết.`,
        employeeId: item.id,
        createdAt: new Date().toISOString(),
      });
      db.auditLogs.unshift({ id: idFor("LOG"), action: "CREATE_employees_AND_contract", targetId: item.id, createdAt: new Date().toISOString() });
      await writeDb(db);
      return send(res, 201, { ...item, contractId: contract.id });
    }
    if (pathname === "/api/departments") {
      return send(res, 403, { error: "Cấu trúc phòng ban đang được cố định theo Ban giám đốc, Khối và Phòng/Khoa." });
    }
    if (pathname === "/api/candidates") {
      if (!hasRole(tokenUser, ["hr_admin", "hr_staff"])) return send(res, 403, { error: "Bạn không có quyền tạo hồ sơ ứng viên." });
      return send(res, 201, await routeCollection(db, "candidates", "C", { stage: "Nộp hồ sơ", score: 0, ...body }));
    }
    if (pathname === "/api/attendance/preflight") {
      const latestDb = await readDb();
      const wifiPortal = body.source === "wifi_portal" || body.mode === "Chấm công Wifi";
      const ip = clientIp(req);
      const tokenUser = decodeToken(req, latestDb);
      let employee = latestDb.employees.find((entry) => entry.id === body.employeeId);
      if (wifiPortal && tokenUser?.id) employee = latestDb.employees.find((entry) => entry.id === tokenUser.id);
      if (!employee && body.employeeCode) employee = latestDb.employees.find((entry) => entry.code === body.employeeCode);
      if (!wifiPortal) return send(res, 400, { error: "Preflight chỉ dùng cho chấm công WiFi." });
      if (!tokenUser) return send(res, 401, { error: "Vui lòng đăng nhập trước khi chấm công." });
      if (!employee) return send(res, 404, { error: "Không tìm thấy nhân viên." });
      if (tokenUser.id !== employee.id) return send(res, 403, { error: "Token đăng nhập không khớp nhân viên." });
      if (!isConfiguredOfficeWifi(latestDb, ip)) {
        addAlert(latestDb, {
          type: "Sai Wifi",
          severity: "HIGH",
          employeeId: employee.id,
          title: "Từ chối chấm công sai WiFi",
          detail: `${employee.fullName} bị từ chối vì IP ${ip} không thuộc WiFi công ty.`,
        });
        await writeDb(latestDb);
        return send(res, 403, { error: `Chỉ chấm công khi kết nối WiFi công ty. IP hiện tại: ${ip}` });
      }
      if (!isMobileUserAgent(req)) {
        return send(res, 403, { error: "Chỉ chấm công bằng điện thoại." });
      }
      const today = body.date || new Date().toISOString().slice(0, 10);
      const deviceId = body.fingerprint || body.deviceId || "";
      const action = body.action || "checkin";
      const eventTime = action === "checkout" ? (body.checkOut || new Date().toTimeString().slice(0, 5)) : (body.checkIn || new Date().toTimeString().slice(0, 5));
      const eligibility = attendanceEligibility(employee, action, today, eventTime, false);
      if (!eligibility.ok) return send(res, 403, { error: eligibility.error });
      if (!deviceId) return send(res, 422, { error: "Không nhận diện được fingerprint thiết bị." });
      const assignedToOther = latestDb.employees.find((entry) => entry.id !== employee.id && entry.deviceFingerprint === deviceId);
      if (assignedToOther) return send(res, 403, { error: "Thiết bị này đã được đăng ký cho nhân viên khác." });
      if (!employee.deviceFingerprint) {
        if (!AUTO_REGISTER_DEVICES) {
          upsertDeviceRequest(latestDb, employee, deviceId, req);
          await writeDb(latestDb);
          return send(res, 403, { error: "Thiết bị chưa được đăng ký. Hệ thống đã gửi yêu cầu chờ Admin/IT duyệt thiết bị này." });
        }
        employee.deviceFingerprint = deviceId;
        employee.deviceRegisteredAt = new Date().toISOString();
      } else if (employee.deviceFingerprint !== deviceId) {
        // Tự động cập nhật fingerprint khi không khớp (do cập nhật OS/trình duyệt).
        // An toàn vì nhân viên đã xác thực đúng WiFi + tài khoản.
        employee.deviceFingerprint = deviceId;
        employee.deviceRegisteredAt = new Date().toISOString();
      }
      const todayLogs = latestDb.attendanceLogs.filter((l) => l.date === today);
      const otherEmployee = todayLogs.find((l) => l.deviceId === deviceId && l.employeeId !== employee.id);
      if (otherEmployee) return send(res, 403, { error: "Thiết bị này đã được dùng để chấm công cho nhân viên khác trong ngày hôm nay." });
      const employeeTodayLogs = todayLogs.filter((l) => l.employeeId === employee.id);
      if (action === "checkin" && employeeTodayLogs.some((l) => l.checkIn)) return send(res, 409, { error: "Hôm nay bạn đã check-in rồi." });
      if (action === "checkout") {
        const checkinLog = employeeTodayLogs.find((l) => l.checkIn);
        if (!checkinLog) return send(res, 400, { error: "Bạn chưa check-in hôm nay. Vui lòng check-in trước khi check-out." });
        if (checkinLog.checkOut) return send(res, 409, { error: "Hôm nay bạn đã check-out rồi." });
      }
      await writeDb(latestDb);
      return send(res, 200, { ok: true, clientIp: ip, serverTime: new Date().toISOString() });
    }
    if (pathname === "/api/attendance") {
      const latestDb = await readDb();
      const wifiPortal = body.source === "wifi_portal" || body.mode === "Chấm công Wifi";
      const ip = clientIp(req);
      const tokenUser = decodeToken(req, latestDb);
      let employee = latestDb.employees.find((entry) => entry.id === body.employeeId);
      if (wifiPortal && tokenUser?.id) employee = latestDb.employees.find((entry) => entry.id === tokenUser.id);
      if (!employee && body.employeeCode) employee = latestDb.employees.find((entry) => entry.code === body.employeeCode);
      if (!employee) return send(res, 404, { error: "Không tìm thấy nhân viên." });
      if (!wifiPortal && !canEnterManualAttendanceForEmployee(latestDb, tokenUser, employee.id)) {
        return send(res, 403, { error: "Chỉ trưởng phòng được ghi nhận chấm công thủ công cho nhân viên cùng phòng ban." });
      }

      const today = body.date || new Date().toISOString().slice(0, 10);
      const deviceId = body.fingerprint || body.deviceId || "";
      const action = body.action || "checkin"; // "checkin" or "checkout"
      const testMode = NODE_ENV !== "production" && body.testMode === true;
      const eventTime = action === "checkout" ? (body.checkOut || new Date().toTimeString().slice(0, 5)) : (body.checkIn || new Date().toTimeString().slice(0, 5));
      const eligibility = attendanceEligibility(employee, action, today, eventTime, testMode);

      if (wifiPortal) {
        if (!tokenUser) return send(res, 401, { error: "Vui lòng đăng nhập trước khi chấm công." });
        if (tokenUser.id !== employee.id) return send(res, 403, { error: "Token đăng nhập không khớp nhân viên." });
        if (!isConfiguredOfficeWifi(latestDb, ip)) {
          addAlert(latestDb, {
            type: "Sai Wifi",
            severity: "HIGH",
            employeeId: employee.id,
            title: "Từ chối chấm công sai WiFi",
            detail: `${employee.fullName} bị từ chối vì IP ${ip} không thuộc WiFi công ty.`,
          });
          await writeDb(latestDb);
          return send(res, 403, { error: `Chỉ chấm công khi kết nối WiFi công ty. IP hiện tại: ${ip}` });
        }
        if (!testMode && !isMobileUserAgent(req)) {
          return send(res, 403, { error: "Chỉ chấm công bằng điện thoại. Bật chế độ kiểm thử local nếu đang demo trên máy tính." });
        }
        if (!eligibility.ok) return send(res, 403, { error: eligibility.error });
        if (!deviceId) return send(res, 422, { error: "Không nhận diện được fingerprint thiết bị." });
        if (!employee.deviceFingerprint) {
          if (!AUTO_REGISTER_DEVICES) {
            upsertDeviceRequest(latestDb, employee, deviceId, req);
            await writeDb(latestDb);
            return send(res, 403, { error: "Thiết bị chưa được đăng ký. Hệ thống đã gửi yêu cầu chờ Admin/IT duyệt thiết bị này." });
          }
          employee.deviceFingerprint = deviceId;
          employee.deviceRegisteredAt = new Date().toISOString();
        } else if (employee.deviceFingerprint !== deviceId) {
          // Tự động cập nhật fingerprint khi không khớp (do cập nhật OS/trình duyệt).
          // An toàn vì nhân viên đã xác thực đúng WiFi + tài khoản.
          employee.deviceFingerprint = deviceId;
          employee.deviceRegisteredAt = new Date().toISOString();
        }
      }

      // --- Chống chấm dùm: Kiểm tra Device ID và trạng thái trong ngày ---
      if (deviceId) {
        const todayLogs = latestDb.attendanceLogs.filter((l) => l.date === today && l.deviceId === deviceId);

        // Thiết bị này đã chấm cho ai khác hôm nay chưa?
        const otherEmployee = todayLogs.find((l) => l.employeeId !== employee.id);
        if (otherEmployee) {
          return send(res, 403, { error: "Thiết bị này đã được dùng để chấm công cho nhân viên khác trong ngày hôm nay. Vui lòng dùng thiết bị cá nhân của bạn." });
        }

        if (action === "checkin") {
          const alreadyCheckedIn = todayLogs.find((l) => l.checkIn);
          if (alreadyCheckedIn) {
            return send(res, 409, { error: `Thiết bị này đã check-in hôm nay lúc ${alreadyCheckedIn.checkIn}. Mỗi thiết bị chỉ được check-in 1 lần/ngày.` });
          }
        }

        if (action === "checkout") {
          const checkinLog = todayLogs.find((l) => l.checkIn && l.employeeId === employee.id)
            || latestDb.attendanceLogs.find((l) => l.date === today && l.employeeId === employee.id && l.checkIn);
          if (!checkinLog) {
            return send(res, 400, { error: "Bạn chưa check-in hôm nay. Vui lòng check-in trước khi check-out." });
          }
          if (checkinLog.checkOut) {
            return send(res, 409, { error: `Bạn đã check-out hôm nay lúc ${checkinLog.checkOut}.` });
          }
          checkinLog.checkOut = eventTime;
          checkinLog.checkoutIp = ip;
          checkinLog.checkoutAt = new Date().toISOString();
          checkinLog.isEarlyLeave = eligibility.isEarlyLeave || false;
          checkinLog.earlyLeaveMinutes = eligibility.earlyLeaveMinutes || 0;
          checkinLog.totalHours = hoursBetween(checkinLog.checkIn, checkinLog.checkOut);
          checkinLog.overtimeHours = Math.max(0, checkinLog.totalHours - hoursBetween(employee.shiftStart || "08:00", employee.shiftEnd || "17:00"));
          latestDb.auditLogs.unshift({ id: idFor("LOG"), action: wifiPortal ? "WIFI_CHECKOUT" : "CHECKOUT", targetId: checkinLog.id, createdAt: new Date().toISOString() });
          await writeDb(latestDb);
          return send(res, 200, { ...checkinLog, success: true, time: checkinLog.checkOut, network: latestDb.companyNetworks.find((network) => normalizeIp(network.ip) === normalizeIp(ip))?.name || "WiFi công ty" });
        }
      }

      const isManual = !wifiPortal;
      const employeeTodayLogs = latestDb.attendanceLogs.filter((l) => l.date === today && l.employeeId === employee.id);

      if (isManual && employeeTodayLogs.length > 0) {
        const existing = employeeTodayLogs[0];
        if (body.checkIn) existing.checkIn = body.checkIn;
        if (body.checkOut) {
          existing.checkOut = body.checkOut;
          existing.checkoutIp = ip;
          existing.checkoutAt = new Date().toISOString();
          const coTime = minutesFromTime(body.checkOut);
          const shiftEnd = minutesFromTime(employee.shiftEnd || "17:00");
          existing.isEarlyLeave = coTime < shiftEnd;
          existing.earlyLeaveMinutes = Math.max(0, shiftEnd - coTime);
          existing.totalHours = hoursBetween(existing.checkIn, existing.checkOut);
          existing.overtimeHours = Math.max(0, existing.totalHours - hoursBetween(employee.shiftStart || "08:00", employee.shiftEnd || "17:00"));
        }
        if (body.note) existing.note = body.note;
        existing.mode = body.mode || existing.mode;
        latestDb.auditLogs.unshift({ id: idFor("LOG"), action: "MANUAL_UPDATE_ATTENDANCE", targetId: existing.id, createdAt: new Date().toISOString() });
        await writeDb(latestDb);
        return send(res, 200, { ...existing, success: true });
      }

      if (action === "checkin" && employeeTodayLogs.some((l) => l.checkIn)) {
        return send(res, 409, { error: "Hôm nay bạn đã check-in rồi." });
      }
      if (action === "checkout") {
        const checkinLog = employeeTodayLogs.find((l) => l.checkIn);
        if (!checkinLog) return send(res, 400, { error: "Bạn chưa check-in hôm nay. Vui lòng check-in trước khi check-out." });
        if (checkinLog.checkOut) return send(res, 409, { error: "Hôm nay bạn đã check-out rồi." });
        checkinLog.checkOut = eventTime;
        checkinLog.checkoutIp = ip;
        checkinLog.checkoutAt = new Date().toISOString();
        checkinLog.isEarlyLeave = eligibility.isEarlyLeave || false;
        checkinLog.earlyLeaveMinutes = eligibility.earlyLeaveMinutes || 0;
        checkinLog.totalHours = hoursBetween(checkinLog.checkIn, checkinLog.checkOut);
        checkinLog.overtimeHours = Math.max(0, checkinLog.totalHours - hoursBetween(employee.shiftStart || "08:00", employee.shiftEnd || "17:00"));
        latestDb.auditLogs.unshift({ id: idFor("LOG"), action: "WIFI_CHECKOUT", targetId: checkinLog.id, createdAt: new Date().toISOString() });
        await writeDb(latestDb);
        return send(res, 200, { ...checkinLog, success: true, time: checkinLog.checkOut, network: latestDb.companyNetworks.find((network) => normalizeIp(network.ip) === normalizeIp(ip))?.name || "WiFi công ty" });
      }

      const validNetwork = latestDb.companyNetworks.find((net) => normalizeIp(net.ip) === normalizeIp(ip));
      const { selfieDataUrl, ...attendanceBody } = body;
      const attendance = { ...attendanceBody, id: idFor("A"), employeeId: employee.id, date: today, deviceId, fingerprint: deviceId, gpsDistanceMeters: 0, clientIp: ip, networkName: validNetwork?.name || "", mode: wifiPortal ? "Chấm công Wifi" : body.mode || "Trưởng phòng nhập thủ công", checkIn: eventTime, checkOut: "", isLate: eligibility.isLate || false, lateMinutes: eligibility.lateMinutes || 0, isEarlyLeave: false, earlyLeaveMinutes: 0, shiftStart: employee.shiftStart || "08:00", shiftEnd: employee.shiftEnd || "17:00", salaryType: employee.salaryType || "monthly", createdAt: new Date().toISOString() };
      latestDb.attendanceLogs.unshift(attendance);

      if (attendance.lateMinutes > 0) {
        addAlert(latestDb, {
          type: "Đi trễ",
          severity: "MEDIUM",
          employeeId: attendance.employeeId,
          title: "Chấm công trễ",
          detail: `${employee?.fullName || "Nhân viên"} check-in lúc ${attendance.checkIn}, muộn ${attendance.lateMinutes} phút theo ca cá nhân ${attendance.shiftStart}.`,
        });
      }
      latestDb.auditLogs.unshift({ id: idFor("LOG"), action: wifiPortal ? "WIFI_CHECKIN" : "CREATE_attendanceLogs", targetId: attendance.id, createdAt: new Date().toISOString() });
      await writeDb(latestDb);
      return send(res, 201, { ...attendance, success: true, time: attendance.checkIn, network: validNetwork?.name || "WiFi công ty" });
    }
    if (pathname === "/api/payroll/calculate") {
      if (!canRunPayroll(tokenUser)) return send(res, 403, { error: "Bạn không có quyền chạy tính lương." });
      const month = body.month || new Date().toISOString().slice(0, 7);
      const ids = body.employeeId ? [body.employeeId] : db.employees.filter((item) => item.status !== "Đã nghỉ việc").map((item) => item.id);
      const results = ids.map((id) => upsertPayrollRecord(db, calculatePayrollForEmployee(db, id, month)));
      db.auditLogs.unshift({ id: idFor("LOG"), action: "PAYROLL_CALCULATE", targetId: month, createdAt: new Date().toISOString() });
      await writeDb(db);
      return send(res, 200, { month, results });
    }
    if (pathname === "/api/payroll/finalize-month") {
      if (!canRunPayroll(tokenUser)) return send(res, 403, { error: "Bạn không có quyền chốt lương." });
      const month = body.month || new Date().toISOString().slice(0, 7);
      let finalized = 0;
      db.payrollRecords.forEach((record) => {
        if (record.month === month && record.status === "EMPLOYEE_CONFIRMED") {
          record.status = "FINALIZED";
          record.finalizedAt = new Date().toISOString();
          finalized += 1;
        }
      });
      db.auditLogs.unshift({ id: idFor("LOG"), action: "PAYROLL_FINALIZE_MONTH", targetId: month, note: `${finalized} phiếu`, createdAt: new Date().toISOString() });
      await writeDb(db);
      return send(res, 200, { month, finalized });
    }
    if (pathname === "/api/payroll") {
      if (!canRunPayroll(tokenUser)) return send(res, 403, { error: "Bạn không có quyền tạo bảng lương." });
      const employee = db.employees.find((entry) => entry.id === body.employeeId);
      const cfg = defaultEmployeeConfig(employee || {});
      const month = body.month || new Date().toISOString().slice(0, 7);
      const workDays = Number(body.workDays || cfg.standardWorkDays || 26);
      const shiftHours = hoursBetween(cfg.shiftStart, cfg.shiftEnd);
      const overtimeBreakdown = approvedOvertimeBreakdownInMonth(db, { ...cfg, id: body.employeeId }, month, workDays, shiftHours);
      const overtimeHours = overtimeBreakdown.overtimeHours;
      const overtimePay = Math.round(overtimeBreakdown.overtimePay);
      const nightShiftBreakdown = approvedNightShiftBreakdownInMonth(db, { ...cfg, id: body.employeeId }, month);
      const nightShiftHours = nightShiftBreakdown.nightShiftHours;
      const nightShiftPay = Math.round(nightShiftBreakdown.nightShiftPay);
      const attendanceDayCount = Number(body.attendanceDays ?? body.actualDays ?? 0);
      const paidLeaveDays = Number(body.paidLeaveDays || 0);
      const paidHolidayDays = Number(body.paidHolidayDays || 0);
      const payrollPaidDays = Number(body.payrollPaidDays ?? (attendanceDayCount + paidLeaveDays + paidHolidayDays));
      const actualDays = payrollPaidDays;
      const baseBreakdown = probationBaseBreakdown(cfg, cfg.baseSalary, workDays, payrollPaidDays, [], month);
      const baseEarned = Math.round(baseBreakdown.baseEarned);
      const allowanceParts = payrollAllowanceParts(cfg, body, workDays, actualDays);
      const allowance = allowanceParts.total;
      const kpiAmount = Number(body.kpiAmount || 0) || cfg.kpiAmount;
      const bonus = Number(body.bonus ?? cfg.bonusAmount ?? 0);
      const commission = Number(body.commission ?? cfg.commissionAmount ?? 0);
      const insuranceParts = payrollInsurance(cfg, body);
      const insurance = Math.round(insuranceParts.employeeInsurance);
      const pitCalculationMode = body.pitCalculationMode === "manual" ? "manual" : "auto";
      const manualPitAmount = Number(body.manualPitAmount || 0);
      const manualPitReason = String(body.manualPitReason || "").trim();
      if (pitCalculationMode === "manual") {
        if (!canManualPit(tokenUser)) return send(res, 403, { error: "Chỉ HR Admin hoặc Payroll Admin được nhập thuế TNCN thủ công." });
        if (manualPitAmount < 0 || !manualPitReason) return send(res, 422, { error: "Nhập thuế TNCN thủ công cần số tiền và lý do." });
      }
      const otherDeduction = Number(body.otherDeduction || cfg.otherDeduction || 0);
      const advancePayment = Number(body.advancePayment || cfg.advancePayment || 0);
      const deduction = Number(body.deduction || 0) + otherDeduction + advancePayment;
      const gross = baseEarned + kpiAmount + allowance + bonus + commission + overtimePay + nightShiftPay;
      const pitAudit = pitCalculationMode === "manual" ? { manualPitAmount, manualPitReason, manualPitUpdatedBy: tokenUser?.id || tokenUser?.username || "", manualPitUpdatedAt: new Date().toISOString() } : {};
      const tax = Math.round(calculatePayrollTax(cfg, gross, allowanceParts.nonTaxable, insurance, { pitCalculationMode, manualPitAmount }));
      const net = Math.max(0, gross - deduction - insurance - tax);
      const employerInsurance = Math.round(insuranceParts.employerInsurance);
      const warnings = payrollWarnings(cfg, { workDays, actualDays, payrollPaidDays, insuranceParts }, allowanceParts);
      const record = { status: "Nháp", employeeNote: "", directorNote: "", ...body, month, workDays, attendanceDays: attendanceDayCount, paidLeaveDays, paidHolidayDays, payrollPaidDays, actualDays, overtimeHours: Number(overtimeHours.toFixed(2)), probationOvertimeHours: Number(overtimeBreakdown.probationOvertimeHours.toFixed(2)), officialOvertimeHours: Number(overtimeBreakdown.officialOvertimeHours.toFixed(2)), overtimePay, nightShiftHours: Number(nightShiftHours.toFixed(2)), nightShiftPay, baseEarned, probationDays: baseBreakdown.probationDays, officialDays: baseBreakdown.officialDays, probationSalaryPercent: baseBreakdown.probationSalaryPercent, kpiAmount, allowanceTaxable: Math.round(allowanceParts.taxable), allowanceNonTaxable: Math.round(allowanceParts.nonTaxable), allowance, bonus, commission, gross, insuranceApplicable: cfg.insuranceApplicable, disableInsuranceCheckbox: cfg.disableInsuranceCheckbox, insuranceSalary: Math.round(cfg.insuranceSalary), socialInsurancePercent: cfg.socialInsurancePercent, healthInsurancePercent: cfg.healthInsurancePercent, unemploymentInsurancePercent: cfg.unemploymentInsurancePercent, insurance, employerInsurance, tax, pitCalculationMode, ...pitAudit, numberOfDependents: cfg.numberOfDependents, pitCommitmentAvailable: cfg.pitCommitmentAvailable, minimumWageRegion: cfg.minimumWageRegion, advancePayment, otherDeduction, deduction, net, companyTotalCost: gross + employerInsurance, warnings };
      const existing = db.payrollRecords.find((entry) => entry.employeeId === record.employeeId && entry.month === record.month);
      const writeManualPitAudit = (recordId) => {
        if (pitCalculationMode !== "manual") return;
        db.auditLogs.unshift({
          id: idFor("A"),
          actorId: tokenUser?.id || "",
          actorName: tokenUser?.username || tokenUser?.role || "",
          action: "MANUAL_PIT",
          target: recordId,
          content: `Nhập tay thuế TNCN kỳ ${month}: ${manualPitAmount}. Lý do: ${manualPitReason}`,
          createdAt: new Date().toISOString(),
        });
      };
      if (existing) {
        Object.assign(existing, record, { updatedAt: new Date().toISOString() });
        writeManualPitAudit(existing.id);
        await writeDb(db);
        return send(res, 200, existing);
      }
      const item = { id: idFor("P"), ...record, createdAt: new Date().toISOString() };
      db.payrollRecords.unshift(item);
      writeManualPitAudit(item.id);
      await writeDb(db);
      return send(res, 201, item);
    }
        if (pathname === "/api/night-shift") {
      const employee = db.employees.find((entry) => entry.id === body.employeeId);
      if (!employee) return send(res, 404, { error: "Khong tim thay nhan vien." });
      
      const reason = String(body.reason || "").trim();
      const task = String(body.nightShiftTask || body.task || "").trim();
      const location = String(body.nightShiftLocation || body.location || "").trim();
      
      if (!reason || !task || !location) return send(res, 422, { error: "Vui long nhap ly do, cong viec va dia diem truc dem." });
      
      const manager = db.employees.find((entry) => entry.id === body.managerId && ["manager", "deputy_manager", "director"].includes(entry.systemRole));
      if (!manager) return send(res, 422, { error: "Vui long chon truong phong duyet hop le." });
      
      const start = minutesFromTime(body.startTime);
      let end = minutesFromTime(body.endTime);
      if (end <= start) end += 24 * 60;
      
      const hours = Math.max((end - start) / 60, 0);
      if (!hours) return send(res, 422, { error: "Gio truc khong hop le." });
      
      const month = String(body.date || new Date().toISOString().slice(0, 10)).slice(0, 7);
      
      const isManagerEmployee = employee.systemRole === "manager";
      const item = {
        ...body,
        reason,
        task,
        location,
        hours,
        month,
        managerId: manager.id,
        managerName: manager.fullName,
        status: isManagerEmployee ? "PENDING_DIRECTOR" : "SUBMITTED",
        managerApprovalStatus: "pending",
        directorApprovalStatus: "pending",
        hrConfirmationStatus: "pending",
        createdAt: new Date().toISOString()
      };
      item.id = idFor("NS");
      db.nightShiftRequests.unshift(item);
      
      db.notifications.unshift({
        id: idFor("N"),
        audience: manager.id,
        title: employee.fullName + " gui don truc dem",
        channel: "In-app",
        content: employee.fullName + " vua tao don truc dem. Vui long vao kiem tra va phe duyet.",
        employeeId: employee.id,
        createdAt: new Date().toISOString()
      });
      
      await writeDb(db);
      return send(res, 201, item);
    }
    if (pathname === "/api/overtime-requests/bulk") {
      // Duyệt/Từ chối nhiều đơn tăng ca cùng lúc (giảm thao tác cho TP/PP/BGĐ).
      const { ids = [], action, note = "" } = body || {};
      if (!Array.isArray(ids) || ids.length === 0) return send(res, 422, { error: "Danh sách đơn trống." });
      if (!["approve", "reject"].includes(action)) return send(res, 422, { error: "Hành động không hợp lệ." });
      if (action === "reject" && !String(note).trim()) return send(res, 422, { error: "Vui lòng nhập lý do từ chối." });
      const actorId = tokenEmployee(db, tokenUser)?.id;
      const canHrHandle = hasRole(tokenUser, ["hr_admin", "hr_staff"]);
      const canDirectorHandle = tokenUser?.role === "director";
      let successCount = 0;
      const skipped = [];
      for (const id of ids) {
        const item = db.overtimeRequests.find((entry) => entry.id === id);
        if (!item) { skipped.push({ id, reason: "không tồn tại" }); continue; }
        if (item.employeeId === actorId) { skipped.push({ id, reason: "đơn của chính mình" }); continue; }
        const hasManagerPermission = item.managerId ? (tokenUser.id === item.managerId) : canApproveForEmployee(db, tokenUser, item.employeeId);
        const canManagerHandle = ["manager", "deputy_manager"].includes(tokenUser?.role) && hasManagerPermission;
        const status = item.status || "";
        if (!["SUBMITTED", "PENDING", "PENDING_MANAGER"].includes(status)) { skipped.push({ id, reason: "không ở bước chờ duyệt" }); continue; }
        if (action === "approve") {
          const submitter = db.employees.find((e) => e.id === item.employeeId);
          const submitterIsManager = submitter?.systemRole === "manager";
          if (canDirectorHandle && submitterIsManager) {
            item.status = "DIRECTOR_APPROVED";
            item.managerApprovalStatus = "approved";
            item.managerApprovedAt = new Date().toISOString();
            item.directorApprovalStatus = "approved";
            item.directorApprovedAt = new Date().toISOString();
          } else if (canManagerHandle || canHrHandle) {
            item.managerApprovalStatus = "approved";
            item.managerApprovedAt = new Date().toISOString();
            if (item.overMonthlyLimit) {
              item.status = "MANAGER_APPROVED";
            } else {
              item.status = "EMPLOYEE_CONFIRMED";
              item.directorApprovalStatus = "skipped";
              item.directorApprovedAt = new Date().toISOString();
              item.employeeConsent = true;
              item.employeeConfirmedAt = new Date().toISOString();
            }
          } else {
            skipped.push({ id, reason: "không có quyền duyệt" }); continue;
          }
          item.approverNote = note || item.approverNote || "";
        } else {
          // reject
          if (!canManagerHandle && !canHrHandle && !canDirectorHandle) { skipped.push({ id, reason: "không có quyền từ chối" }); continue; }
          item.status = "MANAGER_REJECTED";
          item.managerApprovalStatus = "rejected";
          item.approverNote = String(note).trim();
        }
        db.notifications.unshift({
          id: idFor("N"),
          audience: db.employees.find((employee) => employee.id === item.employeeId)?.code || "Nhân viên",
          title: action === "reject" ? "Đơn tăng ca bị từ chối" : "Đơn tăng ca đã được cập nhật",
          channel: "In-app",
          content: `${item.date} · ${item.startTime} - ${item.endTime} · ${item.hours} giờ.${item.approverNote ? " Ghi chú: " + item.approverNote : ""}`,
          employeeId: item.employeeId,
          createdAt: new Date().toISOString(),
        });
        db.auditLogs.unshift({ id: idFor("LOG"), action: `OVERTIME_${action.toUpperCase()}_BULK`, targetId: id, note: item.approverNote, actorId: tokenUser?.id, createdAt: new Date().toISOString() });
        successCount++;
      }
      await writeDb(db);
      return send(res, 200, { success: successCount, skipped: skipped.length, skippedDetail: skipped });
    }
    if (pathname === "/api/overtime") {
      if (!canSubmitOvertimeForEmployee(db, tokenUser, body.employeeId)) return send(res, 403, { error: "Bạn không có quyền gửi tăng ca cho nhân viên này." });
      const employee = db.employees.find((entry) => entry.id === body.employeeId);
      if (!employee) return send(res, 404, { error: "Không tìm thấy nhân viên đăng ký tăng ca." });
      const reason = String(body.reason || "").trim();
      const overtimeTask = String(body.overtimeTask || body.task || "").trim();
      const overtimeLocation = String(body.overtimeLocation || body.location || "").trim();
      const dayType = OVERTIME_DAY_RATES[body.dayType] ? body.dayType : "weekday";
      if (!reason || !overtimeTask || !overtimeLocation) return send(res, 422, { error: "Vui lòng nhập đủ lý do, công việc và địa điểm tăng ca." });
      const manager = db.employees.find((entry) => entry.id === body.managerId && ["manager", "deputy_manager", "director"].includes(entry.systemRole) && entry.status !== "Đã nghỉ việc");
      if (!manager) return send(res, 422, { error: "Vui lòng chọn trưởng phòng duyệt hợp lệ." });
      const start = minutesFromTime(body.startTime);
      let end = minutesFromTime(body.endTime);
      if (end <= start) end += 24 * 60;
      if (end - start > 24 * 60) return send(res, 422, { error: "Thời gian tăng ca không hợp lệ." });
      const breakMinutes = Math.max(0, Number(body.breakMinutes || 0));
      const grossOvertimeHours = Math.max((end - start) / 60, 0);
      const hours = Math.max(0, Number((grossOvertimeHours - breakMinutes / 60).toFixed(2)));
      if (!grossOvertimeHours || !hours) return send(res, 422, { error: "Giờ tăng ca không hợp lệ sau khi trừ thời gian nghỉ giữa giờ." });
      const month = String(body.date || new Date().toISOString().slice(0, 10)).slice(0, 7);
      const monthlyHoursBefore = overtimeHoursInMonth(db, body.employeeId, month);
      const monthlyHoursAfter = Number((monthlyHoursBefore + hours).toFixed(2));
      const item = {
        ...body,
        reason,
        overtimeTask,
        overtimeLocation,
        dayType,
        isNightOvertime: Boolean(body.isNightOvertime) || nightOverlapHours(body.startTime, body.endTime) > 0,
        breakMinutes,
        grossOvertimeHours: Number(grossOvertimeHours.toFixed(2)),
        actualOvertimeHours: hours,
        hours,
        requestedHours: Number(grossOvertimeHours.toFixed(2)),
        month,
        managerId: manager?.id || "",
        managerName: manager?.fullName || "",
        monthlyHoursBefore,
        monthlyHoursAfter,
        overMonthlyLimit: monthlyHoursAfter > 40,
        status: employee.systemRole === "manager" ? "PENDING_DIRECTOR" : "SUBMITTED",
        managerApprovalStatus: "pending",
        directorApprovalStatus: "pending",
        hrConfirmationStatus: "pending",
        employeeConsent: false,
        payableOvertimeHours: 0,
        approverNote: "",
        managerEscalationNote: "",
        directorNote: "",
        hrNote: "",
      };
      item.id = idFor("OT");
      item.createdAt = new Date().toISOString();
      db.overtimeRequests.unshift(item);
      // Gửi thông báo
      const isManagerEmployee = employee.systemRole === "manager";
      db.notifications.unshift({
        id: idFor("N"),
        audience: isManagerEmployee ? "Ban Giám đốc" : (manager?.code || "Trưởng phòng"),
        title: isManagerEmployee ? "Đơn tăng ca của Trưởng phòng chờ duyệt" : "Đơn tăng ca mới chờ duyệt",
        channel: "In-app",
        content: `${employee?.fullName || "Nhân viên"} đăng ký tăng ca ngày ${item.date}. Vui lòng xem và duyệt đơn.`,
        departmentId: employee?.departmentId || "",
        createdAt: new Date().toISOString(),
      });
      await writeDb(db);
      return send(res, 201, item);
    }
    if (pathname === "/api/trainings") {
      if (!hasRole(tokenUser, ["hr_admin", "hr_staff"])) return send(res, 403, { error: "Bạn không có quyền tạo khóa đào tạo." });
      return send(res, 201, await routeCollection(db, "trainings", "T", { durationHours: Number(body.durationHours || 0), passScore: Number(body.passScore || 0), ...body }));
    }
    if (pathname === "/api/notifications") {
      if (!canBroadcast(tokenUser)) return send(res, 403, { error: "Bạn không có quyền gửi thông báo." });
      return send(res, 201, await routeCollection(db, "notifications", "N", body));
    }
    if (pathname === "/api/leave/requests") {
      const leaveType = db.leaveTypes.find((item) => item.id === body.leaveTypeId);
      const employee = db.employees.find((entry) => entry.id === body.employeeId);
      if (!employee) return send(res, 404, { error: "Không tìm thấy nhân viên." });
      const days = businessDaysBetween(body.startDate, body.endDate, body.halfStart, body.halfEnd, employee);
      if (!days) return send(res, 422, { error: "Ngày nghỉ không hợp lệ hoặc không có ngày làm việc." });
      const policyError = validateLeaveRequest(db, employee, leaveType, body, days);
      if (policyError) return send(res, 422, { error: policyError });
      if (!canAccessEmployee(db, tokenUser, employee.id)) return send(res, 403, { error: "Bạn không có quyền gửi đơn nghỉ phép cho nhân viên này." });
      const manager = db.employees.find((entry) => entry.id === body.managerId && ["manager", "deputy_manager", "director"].includes(entry.systemRole) && entry.status !== "Đã nghỉ việc");
      if (!manager) return send(res, 422, { error: "Vui lòng chọn trưởng phòng duyệt hợp lệ." });
      const isManagerEmployee = employee.systemRole === "manager";
      const status = isManagerEmployee ? "PENDING_DIRECTOR" : (manager && tokenUser?.id !== manager.id ? (manager.systemRole === "director" ? "PENDING_DIRECTOR" : "PENDING_MANAGER") : "PENDING_HR");
      const requiresDirectorApproval = leaveNeedsDirectorApproval({ days }, leaveType);
      const item = {
        id: idFor("LR"),
        ...body,
        days,
        status,
        requiresDirectorApproval,
        managerId: manager?.id || "",
        managerName: manager?.fullName || "",
        approverNote: "",
        hrNote: "",
        createdAt: new Date().toISOString(),
      };
      db.leaveRequests.unshift(item);
      const notifyApprover = status === "PENDING_MANAGER" || status === "PENDING_DIRECTOR";
      db.notifications.unshift({
        id: idFor("N"),
        audience: notifyApprover ? manager.code : "HR",
        title: status === "PENDING_DIRECTOR" ? "Có đơn nghỉ phép chờ Ban Giám đốc duyệt" : status === "PENDING_MANAGER" ? "Có đơn nghỉ phép chờ Trưởng phòng duyệt" : "Có đơn nghỉ phép chờ HR duyệt",
        channel: "In-app",
        content: `${employee?.fullName || "Nhân viên"} xin nghỉ ${item.startDate} đến ${item.endDate}. ${item.reason || ""}`,
        employeeId: notifyApprover ? manager.id : "",
        departmentId: employee?.departmentId || "",
        createdAt: new Date().toISOString(),
      });
      db.auditLogs.unshift({ id: idFor("LOG"), action: "CREATE_leaveRequests", targetId: item.id, createdAt: new Date().toISOString() });
      await writeDb(db);
      return send(res, 201, item);
    }
    if (pathname === "/api/company-networks") {
      if (!hasRole(tokenUser, ["hr_admin", "hr_staff"])) return send(res, 403, { error: "Bạn không có quyền cấu hình IP WiFi." });
      const name = String(body.name || "").trim();
      const ip = String(body.ip || "").trim();
      if (!name || !ip) return send(res, 422, { error: "Vui lòng nhập đủ tên WiFi và địa chỉ IP." });
      if (!/^(\d{1,3}\.){3}\d{1,3}(\/\d{1,2})?$/.test(ip)) return send(res, 422, { error: "Địa chỉ IP không hợp lệ." });
      db.companyNetworks = db.companyNetworks || [];
      if (db.companyNetworks.some((n) => n.ip === ip)) return send(res, 409, { error: "IP này đã có trong danh sách." });
      const item = { id: idFor("NET"), name, ip };
      db.companyNetworks.push(item);
      db.auditLogs.unshift({ id: idFor("LOG"), action: "ADD_COMPANY_NETWORK", targetId: item.id, note: ip, createdAt: new Date().toISOString() });
      await writeDb(db);
      return send(res, 201, item);
    }
  }
  if (req.method === "PUT" && pathname.startsWith("/api/leave/requests/")) {
    const [, , , , id, action] = pathname.split("/");
    const body = await parseBody(req);
    const item = db.leaveRequests.find((entry) => entry.id === id);
    if (!item) return send(res, 404, { error: "Không tìm thấy đơn." });
    const employee = db.employees.find((entry) => entry.id === item.employeeId);
    const leaveType = db.leaveTypes.find((entry) => entry.id === item.leaveTypeId);
    const requiresDirectorApproval = item.requiresDirectorApproval || leaveNeedsDirectorApproval(item, leaveType);
    const isHrRole = ["hr_admin", "hr_staff"].includes(tokenUser?.role);
    const isManagerStep = ["PENDING_MANAGER", "PENDING_L1"].includes(item.status);
    // Trường hợp đặc biệt: đơn bị PENDING_HR nhưng managerId trỏ đúng manager này & chưa duyệt
    const isManagerStepFallback = item.status === "PENDING_HR" && item.managerId && item.managerId === tokenEmployee(db, tokenUser)?.id && !item.managerApprovedAt;
    if ((action === "approve" || action === "reject") && tokenUser.id === item.employeeId) return send(res, 403, { error: "Bạn không thể tự duyệt/từ chối đơn của chính mình." });
    const isHrStep = ["PENDING_HR", "PENDING_L2"].includes(item.status);
    const isDirectorStep = item.status === "PENDING_DIRECTOR";
    if (action === "approve") {
      const hasManagerPermission = item.managerId ? (tokenUser.id === item.managerId) : canApproveForEmployee(db, tokenUser, item.employeeId);
      if ((isManagerStep || isManagerStepFallback) && ["manager", "deputy_manager"].includes(tokenUser?.role) && hasManagerPermission) {
        item.status = requiresDirectorApproval ? "PENDING_DIRECTOR" : "APPROVED";
        item.requiresDirectorApproval = requiresDirectorApproval;
        item.managerApprovedAt = new Date().toISOString();
        item.managerNote = body.note || item.managerNote || "";
        // Thông báo cho Giám đốc nếu cần, hoặc thông báo NV đã duyệt xong
        if (requiresDirectorApproval) {
          db.notifications.unshift({
            id: idFor("N"),
            audience: "Ban Giám đốc",
            title: "Đơn nghỉ phép dài ngày chờ Giám đốc duyệt",
            channel: "In-app",
            content: `${employee?.fullName || "Nhân viên"} xin nghỉ ${item.startDate} đến ${item.endDate}. ${item.managerNote ? `Ghi chú trưởng phòng: ${item.managerNote}` : "Vui lòng xem và duyệt đơn."}`,
            departmentId: employee?.departmentId || "",
            createdAt: new Date().toISOString(),
          });
          db.notifications.unshift({
            id: idFor("N"),
            audience: employee?.code || "",
            title: "Đơn nghỉ phép của bạn đã được Trưởng phòng duyệt",
            channel: "In-app",
            content: `${item.startDate} đến ${item.endDate}. Đơn đang chờ Giám đốc duyệt bước cuối.${item.managerNote ? ` Ghi chú: ${item.managerNote}` : ""}`,
            employeeId: item.employeeId,
            createdAt: new Date().toISOString(),
          });
        } else {
          db.notifications.unshift({
            id: idFor("N"),
            audience: employee?.code || "",
            title: "Đơn nghỉ phép của bạn đã được duyệt",
            channel: "In-app",
            content: `${item.startDate} đến ${item.endDate}. Đơn đã được duyệt thành công.${item.managerNote ? ` Ghi chú: ${item.managerNote}` : ""}`,
            employeeId: item.employeeId,
            createdAt: new Date().toISOString(),
          });
        }
      } else if (isHrStep && isHrRole && !isManagerStepFallback) {
        const nextStatus = (requiresDirectorApproval && !item.directorApprovedAt) ? "PENDING_DIRECTOR" : "APPROVED";
        item.status = nextStatus;
        item.requiresDirectorApproval = requiresDirectorApproval;
        item.hrApprovedAt = new Date().toISOString();
        item.hrNote = body.note || item.hrNote || "";
      } else if (isHrRole && isManagerStep && !item.managerId) {
        const nextStatus = (requiresDirectorApproval && !item.directorApprovedAt) ? "PENDING_DIRECTOR" : "APPROVED";
        item.status = nextStatus;
        item.requiresDirectorApproval = requiresDirectorApproval;
        item.hrApprovedAt = new Date().toISOString();
        item.hrNote = body.note || item.hrNote || "";
      } else if (isDirectorStep && tokenUser?.role === "director") {
        item.status = "APPROVED";
        item.directorApprovedAt = new Date().toISOString();
        item.directorNote = body.note || item.directorNote || "";
      } else {
        return send(res, 403, { error: "Đơn nghỉ phép chưa đúng bước duyệt của vai trò hiện tại." });
      }
    }
    if (action === "reject") {
      const hasManagerPermission = item.managerId ? (tokenUser.id === item.managerId) : canApproveForEmployee(db, tokenUser, item.employeeId);
      const canManagerReject = (["PENDING_MANAGER", "PENDING_L1"].includes(item.status) || isManagerStepFallback) && ["manager", "deputy_manager"].includes(tokenUser?.role) && hasManagerPermission;
      const canHrReject = ["PENDING_HR", "PENDING_L2"].includes(item.status) && isHrRole && !isManagerStepFallback;
      const canDirectorReject = item.status === "PENDING_DIRECTOR" && tokenUser?.role === "director";
      if (!canManagerReject && !canHrReject && !canDirectorReject) return send(res, 403, { error: "Đơn nghỉ phép chưa đúng bước từ chối của vai trò hiện tại." });
      if (canDirectorReject) item.directorNote = body.note || item.directorNote || "";
      item.status = "REJECTED";
    }
    let oldStatus = item.status;
    if (action === "cancel") {
      if (tokenUser?.id !== item.employeeId || !String(item.status || "").startsWith("PENDING")) return send(res, 403, { error: "Bạn chỉ được hủy đơn đang chờ của chính mình." });
      item.status = "CANCELLED";
    }
    if (action === "revoke") {
      if (!isHrRole) return send(res, 403, { error: "Chỉ HR được thu hồi đơn nghỉ phép." });
      item.status = "REVOKED";
    }
    item.approverNote = body.note || item.approverNote || "";
    if (["approve", "reject", "cancel"].includes(action)) {
      db.notifications.unshift({
        id: idFor("N"),
        audience: db.employees.find((employee) => employee.id === item.employeeId)?.code || "Nhân viên",
        title: action === "reject" ? "Đơn nghỉ phép của bạn đã bị từ chối" : action === "approve" ? "Đơn nghỉ phép của bạn đã được cập nhật" : "Đơn nghỉ phép của bạn đã được hủy",
        channel: "In-app",
        content: `${item.startDate} đến ${item.endDate}. ${item.approverNote ? `Lý do/ghi chú: ${item.approverNote}` : "Vui lòng xem chi tiết trong mục Nghỉ phép."}`,
        employeeId: item.employeeId,
        createdAt: new Date().toISOString(),
      });
      if (action === "revoke" && oldStatus === "APPROVED") {
        const emp = db.employees.find((e) => e.id === item.employeeId);
        const notifyIds = new Set();
        if (item.managerId) notifyIds.add(item.managerId);
        db.employees.filter(e => ["hr_admin", "hr_staff"].includes(e.systemRole)).forEach(hr => notifyIds.add(hr.id));
        for (const nid of notifyIds) {
          const nEmp = db.employees.find(e => e.id === nid);
          if (nEmp) {
            db.notifications.unshift({
              id: idFor("N"),
              audience: nEmp.code,
              title: `Đơn phép đã duyệt bị thu hồi: ${emp?.fullName || item.employeeId}`,
              channel: "In-app",
              content: `Nhân sự đã thu hồi đơn phép từ ${item.startDate} đến ${item.endDate}. Hệ thống đã tự động hoàn lại phép.`,
              employeeId: nid,
              createdAt: new Date().toISOString(),
            });
          }
        }
      }
    }
    db.auditLogs.unshift({ id: idFor("LOG"), action: `LEAVE_${action?.toUpperCase()}`, targetId: id, note: item.approverNote, createdAt: new Date().toISOString() });
    await writeDb(db);
    return send(res, 200, item);
  }
  if (req.method === "PUT" && pathname.startsWith("/api/night-shift/")) {
    const [, , , id, action] = pathname.split("/");
    const body = await parseBody(req);
    const item = db.nightShiftRequests.find((entry) => entry.id === id);
    if (!item) return send(res, 404, { error: "Không tìm thấy đơn trực đêm." });

    const actorId = tokenEmployee(db, tokenUser)?.id;
    const hasManagerPermission = item.managerId ? (tokenUser.id === item.managerId) : canApproveForEmployee(db, tokenUser, item.employeeId);
    const canManagerHandle = ["manager", "deputy_manager"].includes(tokenUser?.role) && item.employeeId !== actorId && hasManagerPermission;
    if ((action === "approve" || action === "reject") && tokenUser.id === item.employeeId) return send(res, 403, { error: "Bạn không thể tự duyệt/từ chối đơn của chính mình." });

    const canHrHandle = hasRole(tokenUser, ["hr_admin", "hr_staff"]);
    const canDirectorHandle = tokenUser?.role === "director";
    const status = item.status || "SUBMITTED";

    if (action === "approve") {
      if (["SUBMITTED", "PENDING"].includes(status)) {
        const submitter = db.employees.find((e) => e.id === item.employeeId);
        const submitterIsManager = submitter?.systemRole === "manager";

        if (canDirectorHandle && submitterIsManager) {
          item.status = "MANAGER_APPROVED";
          item.managerApprovalStatus = "approved";
          item.managerApprovedAt = new Date().toISOString();
          item.directorApprovalStatus = "approved";
          item.directorApprovedAt = new Date().toISOString();
          item.approverNote = body.note || "";
        } else if (canManagerHandle || canHrHandle) {
          item.status = "MANAGER_APPROVED";
          item.managerApprovalStatus = "approved";
          item.managerApprovedAt = new Date().toISOString();
          item.approverNote = body.note || "";
        } else {
          return send(res, 403, { error: "Bạn không có quyền duyệt đơn này." });
        }
      } else {
        return send(res, 422, { error: "Đơn trực đêm chưa đúng bước duyệt." });
      }
    }

    if (action === "confirm") {
      if (!canHrHandle) return send(res, 403, { error: "Chỉ HR được xác nhận trực đêm." });
      if (status !== "MANAGER_APPROVED") return send(res, 422, { error: "Đơn trực đêm chưa được trưởng phòng hoặc BGD duyệt." });
      item.status = "HR_CONFIRMED";
      item.hrConfirmationStatus = "confirmed";
      item.hrConfirmedAt = new Date().toISOString();
      item.hrNote = body.note || "";
    }

    if (action === "reject") {
      const note = String(body.note || "").trim();
      if (!note) return send(res, 422, { error: "Vui lòng nhập lý do từ chối trực đêm." });

      if (["SUBMITTED", "PENDING"].includes(status)) {
        const submitter = db.employees.find((e) => e.id === item.employeeId);
        const submitterIsManager = submitter?.systemRole === "manager";
        if (submitterIsManager && canDirectorHandle) {
          item.status = "REJECTED";
          item.directorApprovalStatus = "rejected";
          item.approverNote = note;
        } else if (canManagerHandle || canHrHandle) {
          item.status = "REJECTED";
          item.managerApprovalStatus = "rejected";
          item.approverNote = note;
        } else {
          return send(res, 403, { error: "Bạn không có quyền từ chối đơn này." });
        }
      } else if (status === "MANAGER_APPROVED") {
        if (!canHrHandle) return send(res, 403, { error: "Chỉ HR được từ chối ở bước này." });
        item.status = "REJECTED";
        item.hrConfirmationStatus = "rejected";
        item.approverNote = note;
      } else {
        return send(res, 422, { error: "Đơn trực đêm chưa đúng bước từ chối." });
      }
    }

    db.notifications.unshift({
      id: idFor("N"),
      audience: db.employees.find((employee) => employee.id === item.employeeId)?.code || "Nhân viên",
      title: action === "reject" ? "Đơn trực đêm đã bị từ chối" : "Đơn trực đêm đã được cập nhật",
      channel: "In-app",
      content: `Đơn trực đêm ngày ${item.date} đã được cập nhật trạng thái.`,
      employeeId: item.employeeId,
      createdAt: new Date().toISOString()
    });

    await writeDb(db);
    return send(res, 200, item);
  }
  if (req.method === "PUT" && pathname.startsWith("/api/overtime/")) {
    const [, , , id, rawAction] = pathname.split("/");
    const action = rawAction === "submit-director" ? "approve" : rawAction;
    const body = await parseBody(req);
    const item = db.overtimeRequests.find((entry) => entry.id === id);
    if (!item) return send(res, 404, { error: "Không tìm thấy đơn tăng ca." });
    // Manager không được duyệt đơn tăng ca của chính mình
    const overtimeActorId = tokenEmployee(db, tokenUser)?.id;
    const hasManagerPermission = item.managerId ? (tokenUser.id === item.managerId) : canApproveForEmployee(db, tokenUser, item.employeeId);
    const canManagerHandle = ["manager", "deputy_manager"].includes(tokenUser?.role) && item.employeeId !== overtimeActorId && hasManagerPermission;
    if ((action === "approve" || action === "reject") && tokenUser.id === item.employeeId) return send(res, 403, { error: "Bạn không thể tự duyệt/từ chối đơn của chính mình." });
    const canHrHandle = hasRole(tokenUser, ["hr_admin", "hr_staff"]);
    const canDirectorHandle = tokenUser?.role === "director";
    const status = item.status || "";
    if (action === "approve") {
      if (["SUBMITTED", "PENDING", "PENDING_MANAGER"].includes(status)) {
        const submitter = db.employees.find((e) => e.id === item.employeeId);
        const submitterIsManager = submitter?.systemRole === "manager";
        if (canDirectorHandle && submitterIsManager) {
          item.status = "DIRECTOR_APPROVED";
          item.managerApprovalStatus = "approved";
          item.managerApprovedAt = new Date().toISOString();
          item.directorApprovalStatus = "approved";
          item.directorApprovedAt = new Date().toISOString();
          item.directorNote = body.note || "";
          item.approverNote = body.note || "";
        } else if (canManagerHandle || canHrHandle) {
          item.managerApprovalStatus = "approved";
          item.managerApprovedAt = new Date().toISOString();
          item.managerNote = body.note || item.managerNote || "";
          if (item.overMonthlyLimit) {
            item.status = "MANAGER_APPROVED";
            // Gửi thông báo cho Ban Giám đốc khi đơn vượt ngưỡng cần duyệt tiếp
            db.notifications.unshift({
              id: idFor("N"),
              audience: "Ban Giám đốc",
              title: "Đơn tăng ca vượt ngưỡng chờ duyệt",
              channel: "In-app",
              content: `Đơn tăng ca của ${submitter?.fullName || "nhân viên"} (${item.hours} giờ) đã qua bước duyệt của Trưởng phòng và cần BGD duyệt do vượt ngưỡng.`,
              employeeId: item.employeeId,
              createdAt: new Date().toISOString(),
            });
          } else {
            item.status = "EMPLOYEE_CONFIRMED";
            item.directorApprovalStatus = "skipped";
            item.directorApprovedAt = new Date().toISOString();
            item.employeeConsent = true;
            item.employeeConfirmedAt = new Date().toISOString();
          }
        } else {
          return send(res, 403, { error: "Bạn không có quyền duyệt bước trưởng phòng." });
        }
      } else if (["MANAGER_APPROVED", "PENDING_DIRECTOR"].includes(status)) {
        if (!canDirectorHandle) return send(res, 403, { error: "Chỉ Ban Giám đốc được duyệt bước này." });
        item.status = "EMPLOYEE_CONFIRMED";
        item.directorApprovalStatus = "approved";
        item.directorApprovedAt = new Date().toISOString();
        item.directorNote = body.note || item.directorNote || "";
        item.employeeConsent = true;
        item.employeeConfirmedAt = new Date().toISOString();
      } else {
        return send(res, 422, { error: "Đơn tăng ca chưa đúng bước duyệt." });
      }
      if (body.note) item.approverNote = body.note;
    }
    if (action === "confirm") {
      if (tokenUser?.id !== item.employeeId) return send(res, 403, { error: "Bạn chỉ được xác nhận đơn tăng ca của chính mình." });
      if (!["DIRECTOR_APPROVED", "APPROVED"].includes(status)) return send(res, 422, { error: "Chỉ xác nhận sau khi Ban Giám đốc đã duyệt." });
      const legacyMissingApproval = status === "APPROVED" && (!(item.managerApprovalStatus === "approved" || item.managerApprovedAt) || !(item.directorApprovalStatus === "approved" || item.directorApprovedAt));
      if (legacyMissingApproval) {
        return send(res, 422, { error: "Đơn tăng ca APPROVED cũ thiếu dấu duyệt trưởng phòng/BGĐ, cần HR rà soát lại trước khi tính lương." });
      }
      item.status = "EMPLOYEE_CONFIRMED";
      item.employeeConsent = true;
      item.employeeConfirmedAt = new Date().toISOString();
      item.employeeNote = body.note || item.employeeNote || "";
    }
    if (action === "hr-confirm") {
      if (!canHrHandle) return send(res, 403, { error: "Chỉ HR được xác nhận giờ tăng ca tính lương." });
      if (!["EMPLOYEE_CONFIRMED", "DIRECTOR_APPROVED", "APPROVED"].includes(status)) return send(res, 422, { error: "Đơn tăng ca chưa đủ bước để HR xác nhận tính lương." });
      if (status === "APPROVED" && (!(item.managerApprovalStatus === "approved" || item.managerApprovedAt) || !(item.directorApprovalStatus === "approved" || item.directorApprovedAt))) {
        return send(res, 422, { error: "Đơn tăng ca APPROVED cũ thiếu dấu duyệt trưởng phòng/BGĐ, cần HR rà soát lại trước khi tính lương." });
      }
      const actualOvertimeHours = Number(item.actualOvertimeHours ?? item.hours ?? 0);
      const confirmedHours = Math.min(Number(body.hrConfirmedHours || actualOvertimeHours || 0), actualOvertimeHours);
      if (confirmedHours <= 0) return send(res, 422, { error: "Số giờ HR xác nhận phải lớn hơn 0." });
      item.status = "PAYROLL_READY";
      item.employeeConsent = true;
      item.hrConfirmationStatus = "confirmed";
      item.hrConfirmedAt = new Date().toISOString();
      item.hrConfirmedHours = confirmedHours;
      item.payableOvertimeHours = confirmedHours;
      item.hrNote = body.note || item.hrNote || "";
    }
    if (action === "payroll-lock") {
      if (!canHrHandle) return send(res, 403, { error: "Chỉ HR được khóa tăng ca vào kỳ lương." });
      if (status !== "PAYROLL_READY") return send(res, 422, { error: "Chỉ khóa đơn đã sẵn sàng tính lương." });
      item.status = "PAYROLL_LOCKED";
      item.payrollLockedAt = new Date().toISOString();
    }
    if (action === "reject") {
      const note = String(body.note || "").trim();
      if (!note) return send(res, 422, { error: "Vui lòng nhập lý do từ chối tăng ca." });
      if (["SUBMITTED", "PENDING", "PENDING_MANAGER"].includes(status)) {
        if (!canManagerHandle && !canHrHandle) return send(res, 403, { error: "Bạn không có quyền từ chối đơn tăng ca này." });
        item.status = "MANAGER_REJECTED";
        item.managerApprovalStatus = "rejected";
      } else if (["MANAGER_APPROVED", "PENDING_DIRECTOR"].includes(status)) {
        if (!canDirectorHandle) return send(res, 403, { error: "Chỉ Ban Giám đốc được từ chối bước này." });
        item.status = "DIRECTOR_REJECTED";
        item.directorApprovalStatus = "rejected";
      } else {
        return send(res, 422, { error: "Đơn tăng ca chưa đúng bước từ chối." });
      }
      item.approverNote = note;
    }
    if (["approve", "reject", "confirm", "hr-confirm", "payroll-lock"].includes(action)) {
      db.notifications.unshift({
        id: idFor("N"),
        audience: db.employees.find((employee) => employee.id === item.employeeId)?.code || "Nhân viên",
        title: action === "reject" ? "Đơn tăng ca của bạn đã bị từ chối" : "Đơn tăng ca của bạn đã được cập nhật",
        channel: "In-app",
        content: `${item.date} · ${item.startTime} - ${item.endTime} · ${item.hours} giờ. ${item.approverNote ? `Lý do/ghi chú: ${item.approverNote}` : "Vui lòng xem chi tiết trong mục Đăng ký tăng ca."}`,
        employeeId: item.employeeId,
        createdAt: new Date().toISOString(),
      });
    }
    db.auditLogs.unshift({ id: idFor("LOG"), action: `OVERTIME_${action?.toUpperCase()}`, targetId: id, note: item.approverNote, createdAt: new Date().toISOString() });
    await writeDb(db);
    return send(res, 200, item);
  }
  if (req.method === "PUT" && pathname === "/api/payroll/paid-holidays") {
    if (!canRunPayroll(tokenUser)) return send(res, 403, { error: "Bạn không có quyền cấu hình ngày nghỉ hưởng lương." });
    const body = await parseBody(req);
    const month = body.month;
    if (!month) return send(res, 422, { error: "Thiếu tháng áp dụng." });
    db.paidHolidays = db.paidHolidays || [];
    db.paidHolidays = db.paidHolidays.filter(h => !h.date?.startsWith(month));
    const holidays = (body.holidays || []).map(h => ({ date: h.date, name: h.name || "" }));
    db.paidHolidays.push(...holidays);
    db.auditLogs.unshift({ id: idFor("LOG"), action: "UPDATE_PAID_HOLIDAYS", targetId: month, createdAt: new Date().toISOString() });
    await writeDb(db);
    return send(res, 200, { success: true, count: holidays.length });
  }
  if (req.method === "PUT" && pathname.startsWith("/api/payroll/")) {
    const [, , , id, action] = pathname.split("/");
    const body = await parseBody(req);
    const item = db.payrollRecords.find((entry) => entry.id === id);
    if (!item) return send(res, 404, { error: "Không tìm thấy phiếu lương." });
    if (action === "send" || action === "send-employee") {
      if (!canRunPayroll(tokenUser)) return send(res, 403, { error: "Bạn không có quyền gửi phiếu lương." });
      item.status = "PENDING_EMPLOYEE";
    }
    if (action === "confirm") {
      if (tokenUser?.id !== item.employeeId) return send(res, 403, { error: "Bạn chỉ được xác nhận phiếu lương của chính mình." });
      item.status = "EMPLOYEE_CONFIRMED";
      item.employeeNote = body.note || "Nhân viên xác nhận đúng.";
      item.employeeReviewedAt = new Date().toISOString();
    }
    if (action === "complain") {
      if (tokenUser?.id !== item.employeeId) return send(res, 403, { error: "Bạn chỉ được khiếu nại phiếu lương của chính mình." });
      item.status = "DISPUTED";
      item.employeeNote = body.note || "Nhân viên khiếu nại phiếu lương.";
      item.employeeReviewedAt = new Date().toISOString();
    }
    if (action === "resend") {
      if (!canRunPayroll(tokenUser)) return send(res, 403, { error: "Bạn không có quyền xử lý khiếu nại lương." });
      item.status = "PENDING_EMPLOYEE";
      item.hrNote = body.note || "HR đã xử lý khiếu nại và gửi lại nhân viên kiểm tra.";
      item.hrResolvedAt = new Date().toISOString();
    }
    if (["send", "send-employee", "resend"].includes(action)) {
      const employee = db.employees.find((entry) => entry.id === item.employeeId);
      db.notifications.unshift({
        id: idFor("N"),
        title: "Phiếu lương cần kiểm tra",
        content: `Phiếu lương tháng ${item.month || ""} đã được gửi để bạn kiểm tra.`,
        channel: "In-app",
        audience: employee?.code || "",
        employeeId: employee?.id || item.employeeId,
        employeeName: employee?.fullName || "",
        createdAt: new Date().toISOString(),
      });
    }
    if (action === "approve") {
      if (tokenUser?.role !== "director") return send(res, 403, { error: "Chỉ Ban Giám đốc được duyệt phiếu lương." });
      item.status = "APPROVED";
      item.directorNote = body.note || "";
      item.directorApprovedAt = new Date().toISOString();
    }
    if (action === "reject") {
      if (tokenUser?.role !== "director") return send(res, 403, { error: "Chỉ Ban Giám đốc được yêu cầu kiểm tra lại phiếu lương." });
      item.status = "DIRECTOR_REJECTED";
      item.directorNote = body.note || "Ban giám đốc yêu cầu HR kiểm tra lại.";
    }
    db.auditLogs.unshift({ id: idFor("LOG"), action: `PAYROLL_${action?.toUpperCase()}`, targetId: id, note: body.note || "", createdAt: new Date().toISOString() });
    await writeDb(db);
    return send(res, 200, item);
  }
  if (req.method === "PUT" && pathname.startsWith("/api/alerts/")) {
    const [, , , id, action] = pathname.split("/");
    if (!hasRole(tokenUser, ["hr_admin", "hr_staff", "director"])) return send(res, 403, { error: "Bạn không có quyền xử lý cảnh báo." });
    const item = db.urgentAlerts.find((entry) => entry.id === id);
    if (!item) return send(res, 404, { error: "Không tìm thấy cảnh báo." });
    if (action === "resolve") item.status = "RESOLVED";
    db.auditLogs.unshift({ id: idFor("LOG"), action: `ALERT_${action?.toUpperCase()}`, targetId: id, createdAt: new Date().toISOString() });
    await writeDb(db);
    return send(res, 200, item);
  }
  if (req.method === "PUT" && pathname.startsWith("/api/employees/") && pathname.endsWith("/reset-device")) {
    const [, , , id] = pathname.split("/");
    if (!canManageEmployees(tokenUser)) return send(res, 403, { error: "Chỉ Admin HR/Nhân sự được reset thiết bị chấm công." });
    const employee = db.employees.find((entry) => entry.id === id);
    if (!employee) return send(res, 404, { error: "Không tìm thấy nhân viên." });
    employee.deviceFingerprint = "";
    employee.deviceRegisteredAt = "";
    db.auditLogs.unshift({ id: idFor("LOG"), action: "RESET_DEVICE", targetId: id, createdAt: new Date().toISOString() });
    await writeDb(db);
    return send(res, 200, { success: true, employeeId: id });
  }
  if (req.method === "PUT" && /^\/api\/device-requests\/[^/]+\/(approve|reject)$/.test(pathname)) {
    if (!canManageEmployees(tokenUser)) return send(res, 403, { error: "Chỉ Admin HR được duyệt thiết bị chấm công." });
    const parts = pathname.split("/");
    const id = parts[3];
    const action = parts[4];
    const item = (db.deviceRequests || []).find((entry) => entry.id === id);
    if (!item) return send(res, 404, { error: "Không tìm thấy yêu cầu thiết bị." });
    if (item.status !== "PENDING") return send(res, 409, { error: "Yêu cầu thiết bị này đã được xử lý." });
    const employee = db.employees.find((entry) => entry.id === item.employeeId);
    if (!employee) return send(res, 404, { error: "Không tìm thấy nhân viên của yêu cầu thiết bị." });
    item.status = action === "approve" ? "APPROVED" : "REJECTED";
    item.reviewedAt = new Date().toISOString();
    item.reviewedBy = tokenUser.id;
    if (action === "approve") {
      employee.deviceFingerprint = item.deviceId;
      employee.deviceRegisteredAt = item.reviewedAt;
      employee.deviceRegisteredBy = tokenUser.id;
    }
    db.auditLogs.unshift({ id: idFor("LOG"), action: `DEVICE_${action.toUpperCase()}`, targetId: employee.id, note: item.deviceId, createdAt: new Date().toISOString() });
    await writeDb(db);
    return send(res, 200, { success: true, request: item });
  }
  if (req.method === "PUT" && /^\/api\/employees\/[^/]+$/.test(pathname)) {
    const [, , , id] = pathname.split("/");
    const body = await parseBody(req);
    if (!canManageEmployees(tokenUser)) return send(res, 403, { error: "Bạn không có quyền cập nhật hồ sơ nhân viên." });
    const employee = db.employees.find((entry) => entry.id === id || entry.code === id);
    if (!employee) return send(res, 404, { error: "Không tìm thấy nhân viên." });
    const normalized = normalizeEmployeePayload({ ...employee, ...body, id: employee.id, code: employee.code });
    Object.assign(employee, normalized, {
      id: employee.id,
      code: employee.code,
      createdAt: employee.createdAt,
      updatedAt: new Date().toISOString(),
    });
    const syncedEvaluations = Array.isArray(body.jobChecklist) ? syncPendingEvaluations(db, employee.id, body.jobChecklist) : 0;
    db.auditLogs.unshift({ id: idFor("LOG"), action: "UPDATE_EMPLOYEE", targetId: id, note: syncedEvaluations ? `syncedEvaluations=${syncedEvaluations}` : undefined, createdAt: new Date().toISOString() });
    await writeDb(db);
    return send(res, 200, { ...employee, syncedEvaluations });
  }
  if (req.method === "POST" && pathname.startsWith("/api/employees/") && pathname.endsWith("/contract-scan")) {
    const [, , , id] = pathname.split("/");
    if (!canManageEmployees(tokenUser)) return send(res, 403, { error: "Chỉ Admin HR/Nhân sự được upload file scan hợp đồng." });
    const employee = db.employees.find((entry) => entry.id === id);
    if (!employee) return send(res, 404, { error: "Không tìm thấy nhân viên." });
    const parts = await parseMultipart(req);
    const file = parts.find((part) => part.name === "contractScanPdf" && part.filename);
    if (!file) return send(res, 422, { error: "Vui lòng chọn file PDF hợp đồng." });
    if (!/\.pdf$/i.test(file.filename) || file.content.slice(0, 4).toString("utf8") !== "%PDF") {
      return send(res, 422, { error: "File hợp đồng phải là PDF hợp lệ." });
    }
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    const safeCode = String(employee.code || employee.id).replace(/[^a-z0-9_-]/gi, "");
    const filename = `${safeCode}-${Date.now()}-${crypto.randomBytes(3).toString("hex")}.pdf`;
    const target = path.join(UPLOAD_DIR, filename);
    fs.writeFileSync(target, file.content);
    const url = `/uploads/contracts/${filename}`;
    employee.contractScanPdfUrl = url;
    const activeContract = db.employeeContracts.find((contract) => contract.employeeId === id && contract.status !== "SUPERSEDED");
    if (activeContract) activeContract.scanPdfUrl = url;
    db.auditLogs.unshift({ id: idFor("LOG"), action: "UPLOAD_CONTRACT_SCAN", targetId: id, note: url, createdAt: new Date().toISOString() });
    await writeDb(db);
    return send(res, 200, { success: true, employeeId: id, url });
  }
  if (req.method === "PUT" && pathname.startsWith("/api/employees/") && pathname.endsWith("/contract")) {
    const [, , , id] = pathname.split("/");
    if (!canManageEmployees(tokenUser)) return send(res, 403, { error: "Chỉ Admin HR/Nhân sự được làm hợp đồng cho nhân viên." });
    const employee = db.employees.find((entry) => entry.id === id);
    if (!employee) return send(res, 404, { error: "Không tìm thấy nhân viên." });
    db.employeeContracts
      .filter((item) => item.employeeId === id && item.status !== "SUPERSEDED")
      .forEach((item) => {
        item.status = "SUPERSEDED";
        item.supersededAt = new Date().toISOString();
      });
    const contract = createEmployeeContract(db, employee);
    db.employeeContracts.unshift(contract);
    db.notifications.unshift({
      id: idFor("N"),
      audience: employee.code,
      title: "Hợp đồng lao động đã được cập nhật",
      channel: "In-app",
      content: `Hợp đồng ${contract.contractNo} gồm HĐLĐ và các khoản phụ cấp đã được gửi vào tài khoản của bạn.`,
      employeeId: employee.id,
      createdAt: new Date().toISOString(),
    });
    db.auditLogs.unshift({ id: idFor("LOG"), action: "CREATE_EMPLOYEE_CONTRACT", targetId: id, note: contract.contractNo, createdAt: new Date().toISOString() });
    await writeDb(db);
    return send(res, 200, contract);
  }
  if (req.method === "PUT" && pathname.startsWith("/api/employees/") && pathname.endsWith("/password")) {
    const [, , , id] = pathname.split("/");
    const body = await parseBody(req);
    if (!canManageEmployees(tokenUser)) return send(res, 403, { error: "Chỉ Admin HR/Nhân sự được đặt mật khẩu nhân viên." });
    const employee = db.employees.find((entry) => entry.id === id);
    if (!employee) return send(res, 404, { error: "Không tìm thấy nhân viên." });
    const password = String(body.password || "").trim();
    if (password.length < 3) return send(res, 422, { error: "Mật khẩu phải có ít nhất 3 ký tự." });
    employee.passwordHash = hashPassword(password);
    delete employee.password;
    employee.passwordChangedAt = new Date().toISOString();
    db.auditLogs.unshift({ id: idFor("LOG"), action: "SET_EMPLOYEE_PASSWORD", targetId: id, note: `Đặt mật khẩu cho ${employee.code}`, createdAt: new Date().toISOString() });
    await writeDb(db);
    return send(res, 200, { success: true, employeeId: id, hasPassword: true });
  }
  if (req.method === "PUT" && pathname.startsWith("/api/employees/") && pathname.endsWith("/reset-password")) {
    const parts = pathname.split("/");
    const id = parts[parts.length - 2];
    if (!canManageEmployees(tokenUser)) return send(res, 403, { error: "Chỉ Admin HR/Nhân sự được reset mật khẩu nhân viên." });
    const employee = db.employees.find((entry) => entry.id === id);
    if (!employee) return send(res, 404, { error: "Không tìm thấy nhân viên." });
    // Xóa mật khẩu → nhân viên sẽ được yêu cầu nhập mật khẩu lần đầu khi đăng nhập lại
    delete employee.passwordHash;
    delete employee.password;
    employee.passwordChangedAt = new Date().toISOString();
    db.auditLogs.unshift({ id: idFor("LOG"), action: "RESET_EMPLOYEE_PASSWORD", targetId: id, note: `Reset mật khẩu cho ${employee.code}`, createdAt: new Date().toISOString() });
    await writeDb(db);
    return send(res, 200, { success: true, employeeId: id, hasPassword: false });
  }
  if (req.method === "PUT" && pathname.startsWith("/api/employees/") && pathname.endsWith("/status")) {
    const [, , , id] = pathname.split("/");
    const body = await parseBody(req);
    if (!canManageEmployees(tokenUser)) return send(res, 403, { error: "Chỉ Admin HR/Nhân sự được đổi trạng thái nhân viên." });
    const employee = db.employees.find((entry) => entry.id === id);
    if (!employee) return send(res, 404, { error: "Không tìm thấy nhân viên." });
    employee.status = body.status || employee.status;
    employee.statusReason = body.reason || "";
    employee.statusChangedAt = new Date().toISOString();
    if (employee.status === "Đã nghỉ việc") employee.terminationDate = body.effectiveDate || new Date().toISOString().slice(0, 10);
    if (employee.status !== "Đã nghỉ việc") delete employee.terminationDate;
    db.auditLogs.unshift({ id: idFor("LOG"), action: "EMPLOYEE_STATUS", targetId: id, note: `${employee.status} - ${employee.statusReason}`, createdAt: new Date().toISOString() });
    await writeDb(db);
    return send(res, 200, employee);
  }
  if (req.method === "PUT" && pathname.startsWith("/api/employees/") && pathname.endsWith("/role")) {
    const [, , , id] = pathname.split("/");
    const body = await parseBody(req);
    if (!canManageEmployees(tokenUser)) return send(res, 403, { error: "Chỉ Admin HR/Nhân sự được đổi phân quyền phần mềm." });
    const allowedRoles = new Set(["employee", "manager", "deputy_manager", "hr_staff", "hr_admin", "director"]);
    if (!allowedRoles.has(body.systemRole)) return send(res, 422, { error: "Phân quyền phần mềm không hợp lệ." });
    const employee = db.employees.find((entry) => entry.id === id);
    if (!employee) return send(res, 404, { error: "Không tìm thấy nhân viên." });
    employee.systemRole = body.systemRole;
    employee.roleChangedAt = new Date().toISOString();
    db.auditLogs.unshift({ id: idFor("LOG"), action: "EMPLOYEE_ROLE", targetId: id, note: body.systemRole, createdAt: new Date().toISOString() });
    await writeDb(db);
    return send(res, 200, employee);
  }
  if (req.method === "PUT" && pathname.startsWith("/api/employees/") && pathname.endsWith("/salary")) {
    const [, , , id] = pathname.split("/");
    const body = await parseBody(req);
    if (!canAdjustSalary(tokenUser)) return send(res, 403, { error: "Bạn không có quyền điều chỉnh lương." });
    const employee = db.employees.find((entry) => entry.id === id);
    if (!employee) return send(res, 404, { error: "Không tìm thấy nhân viên." });
    const oldSalary = Number(employee.salaryGross || 0);
    employee.salaryGross = Number(body.salaryGross || oldSalary);
    const adjustment = {
      id: idFor("SA"),
      employeeId: id,
      oldSalary,
      newSalary: employee.salaryGross,
      effectiveDate: body.effectiveDate || new Date().toISOString().slice(0, 10),
      reason: body.reason || "",
      createdAt: new Date().toISOString(),
    };
    db.salaryAdjustments.unshift(adjustment);
    db.auditLogs.unshift({ id: idFor("LOG"), action: "SALARY_ADJUST", targetId: id, note: adjustment.reason, createdAt: new Date().toISOString() });
    await writeDb(db);
    return send(res, 200, adjustment);
  }
  if (req.method === "PUT" && pathname.startsWith("/api/employees/") && pathname.split("/").length === 4) {
    const [, , , id] = pathname.split("/");
    if (!hasRole(tokenUser, ["hr_admin", "hr_staff"])) return send(res, 403, { error: "Bạn không có quyền cập nhật hồ sơ nhân viên." });
    const body = await parseBody(req);
    const employee = db.employees.find((entry) => entry.id === id || entry.code === id);
    if (!employee) return send(res, 404, { error: "Không tìm thấy nhân viên." });
    const protectedKeys = new Set(["id", "code", "password", "hashedPassword", "deviceFingerprint", "deviceRegisteredAt"]);
    Object.keys(body).forEach((key) => {
      if (protectedKeys.has(key)) return;
      if (body[key] === undefined) return;
      employee[key] = body[key];
    });
    const syncedEvaluations = Array.isArray(body.jobChecklist) ? syncPendingEvaluations(db, employee.id, body.jobChecklist) : 0;
    db.auditLogs.unshift({ id: idFor("LOG"), action: "UPDATE_EMPLOYEE", targetId: id, createdAt: new Date().toISOString() });
    await writeDb(db);
    return send(res, 200, { ...employee, syncedEvaluations });
  }
  if (req.method === "DELETE" && pathname.startsWith("/api/company-networks/")) {
    if (!hasRole(tokenUser, ["hr_admin", "hr_staff"])) return send(res, 403, { error: "Bạn không có quyền xóa IP WiFi." });
    const [, , , id] = pathname.split("/");
    db.companyNetworks = (db.companyNetworks || []).filter((n) => n.id !== id);
    db.auditLogs.unshift({ id: idFor("LOG"), action: "DELETE_COMPANY_NETWORK", targetId: id, createdAt: new Date().toISOString() });
    await writeDb(db);
    return send(res, 200, { success: true });
  }
  return send(res, 404, { error: "API not found" });
}

const server = http.createServer((req, res) => {
  if (req.url.startsWith("/api/")) {
    handleApi(req, res).catch((error) => send(res, error.statusCode || 500, { error: error.message }));
    return;
  }
  if (req.url.startsWith("/uploads/contracts/")) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Use the authenticated contract scan API.");
    return;
  }
  if (req.url.startsWith("/uploads/attendance/")) {
    const filename = path.basename(decodeURIComponent(new URL(req.url, `http://${req.headers.host}`).pathname));
    const filePath = path.join(ATTENDANCE_UPLOAD_DIR, filename);
    if (!filePath.startsWith(ATTENDANCE_UPLOAD_DIR) || !fs.existsSync(filePath)) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found");
      return;
    }
    res.writeHead(200, { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store" });
    fs.createReadStream(filePath).pipe(res);
    return;
  }
  serveStatic(req, res);
});

ensureDb()
  .then(() => {
    server.listen(PORT, () => {
      console.log(`HRM prototype is running at http://localhost:${PORT}`);
      console.log(`Database: ${MYSQL_ENABLED ? `MySQL table ${MYSQL_STATE_TABLE}` : "JSON file"}`);
    });
  })
  .catch((error) => {
    console.error("Cannot initialize database:", error);
    process.exit(1);
  });

