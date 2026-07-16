const assert = require("node:assert/strict");

function money(value) {
  return Math.round(Number(value || 0));
}

function probationSalary(baseSalary, probationRate = 85) {
  return baseSalary * probationRate / 100;
}

function overtimePay({ baseSalary, probationRate = 85, probation = false, workDays = 26, hoursPerDay = 8, overtimeHours = 0, rate = 1.5 }) {
  const salaryBase = probation ? probationSalary(baseSalary, probationRate) : baseSalary;
  return salaryBase / workDays / hoursPerDay * overtimeHours * rate;
}

function insurance({ contractType = "labor_contract", insuranceSalary = 0, employeeRate = 10.5, employerRate = 21.5 }) {
  if (contractType === "probation_contract") return { employeeInsurance: 0, employerInsurance: 0 };
  return {
    employeeInsurance: insuranceSalary * employeeRate / 100,
    employerInsurance: insuranceSalary * employerRate / 100,
  };
}

function payroll({ baseEarned, kpi = 0, overtime = 0, taxableAllowance = 0, nonTaxableAllowance = 0, employeeInsurance = 0, pit = 0, otherDeduction = 0 }) {
  const gross = baseEarned + kpi + overtime + taxableAllowance + nonTaxableAllowance;
  const net = gross - employeeInsurance - pit - otherDeduction;
  return { gross: money(gross), net: money(net) };
}

function bhxhSickLeaveBenefit({ insuranceSalaryBase, sickLeaveDays }) {
  return insuranceSalaryBase / 24 * 0.75 * sickLeaveDays;
}

function attendanceUnit({ checkIn = "", checkOut = "", totalHours = 0, normalHours = 8 }) {
  if (!checkIn && !checkOut) return 0;
  return checkIn && checkOut && totalHours >= normalHours ? 1 : 0.5;
}

function payrollPaidDays({ attendanceDays = 0, paidLeaveDays = 0, paidHolidayDays = 0 }) {
  return attendanceDays + paidLeaveDays + paidHolidayDays;
}

function paidLeaveAfterAttendance({ leaveUnit = 1, attendanceUnit = 0, paidRate = 100 }) {
  return Math.max(0, leaveUnit - attendanceUnit) * paidRate / 100;
}

function paidHolidayAfterExclusions({ holidayUnit = 1, attendanceUnit = 0, hasPaidLeave = false }) {
  if (attendanceUnit > 0 || hasPaidLeave) return 0;
  return holidayUnit;
}

function canAutoOverwritePayroll(status) {
  return !["PENDING_EMPLOYEE", "EMPLOYEE_CONFIRMED", "EMPLOYEE_COMPLAINED", "PENDING_DIRECTOR", "FINALIZED", "DISPUTED", "DIRECTOR_REJECTED"].includes(status);
}

function isPayrollReadyOvertime({ status, employeeConsent, managerApproved, directorApproved, hrConfirmed, hours }) {
  return ["HR_CONFIRMED", "PAYROLL_READY", "PAYROLL_LOCKED"].includes(status)
    && employeeConsent === true
    && managerApproved === true
    && directorApproved === true
    && hrConfirmed === true
    && hours > 0;
}

const probationOt = overtimePay({ baseSalary: 10_000_000, probation: true, overtimeHours: 2 });
const officialOt = overtimePay({ baseSalary: 10_000_000, probation: false, overtimeHours: 2 });
assert.equal(money(probationSalary(10_000_000)), 8_500_000, "Probation salary must be 85% by default");
assert.ok(probationOt < officialOt, "Probation overtime must use probation salary base");
assert.equal(money(probationOt), 122_596, "Probation OT sample should match expected rounded amount");

assert.deepEqual(
  insurance({ contractType: "probation_contract", insuranceSalary: 8_500_000 }),
  { employeeInsurance: 0, employerInsurance: 0 },
  "Separate probation contract must not deduct insurance",
);

const laborInsurance = insurance({ contractType: "labor_contract", insuranceSalary: 10_000_000 });
assert.equal(money(laborInsurance.employeeInsurance), 1_050_000, "Labor contract employee insurance should use configured employee rate");

const slip = payroll({
  baseEarned: 10_000_000,
  kpi: 1_000_000,
  overtime: 300_000,
  taxableAllowance: 500_000,
  nonTaxableAllowance: 730_000,
  employeeInsurance: 1_050_000,
  pit: 0,
  otherDeduction: 200_000,
});
assert.equal(slip.gross, 12_530_000, "Gross must include salary, KPI, overtime and all allowances");
assert.equal(slip.net, 11_280_000, "Net must equal gross minus insurance, PIT and deductions");

assert.equal(
  money(bhxhSickLeaveBenefit({ insuranceSalaryBase: 9_600_000, sickLeaveDays: 2 })),
  600_000,
  "BHXH sick leave benefit should be separated from company salary",
);

assert.equal(attendanceUnit({ checkIn: "08:00", checkOut: "17:00", totalHours: 9 }), 1, "Full check-in/out day should count as 1 workday");
assert.equal(attendanceUnit({ checkIn: "08:00", checkOut: "", totalHours: 0 }), 0.5, "Missing checkout should only count as half day");
assert.equal(payrollPaidDays({ attendanceDays: 2, paidLeaveDays: 0, paidHolidayDays: 0 }), 2, "Two actual attendance days must not become 26/26");
assert.equal(paidLeaveAfterAttendance({ leaveUnit: 1, attendanceUnit: 1, paidRate: 100 }), 0, "Paid leave must not duplicate an attended day");
assert.equal(paidLeaveAfterAttendance({ leaveUnit: 1, attendanceUnit: 0.5, paidRate: 100 }), 0.5, "Half attended day may still receive half paid leave if approved");
assert.equal(paidHolidayAfterExclusions({ holidayUnit: 1, attendanceUnit: 1, hasPaidLeave: false }), 0, "Paid holiday must not duplicate an attended day");
assert.equal(paidHolidayAfterExclusions({ holidayUnit: 1, attendanceUnit: 0, hasPaidLeave: true }), 0, "Paid holiday must not duplicate an approved paid leave day");
assert.equal(canAutoOverwritePayroll("Nháp"), true, "Draft payroll can be recalculated");
assert.equal(canAutoOverwritePayroll("PENDING_EMPLOYEE"), false, "Payroll sent to employee must not be overwritten by auto calculate");
assert.equal(canAutoOverwritePayroll("FINALIZED"), false, "Finalized payroll must not be overwritten by auto calculate");
assert.equal(isPayrollReadyOvertime({ status: "HR_CONFIRMED", employeeConsent: true, managerApproved: true, directorApproved: true, hrConfirmed: true, hours: 2 }), true, "Fully approved overtime should enter payroll");
assert.equal(isPayrollReadyOvertime({ status: "HR_CONFIRMED", employeeConsent: true, managerApproved: true, directorApproved: false, hrConfirmed: true, hours: 2 }), false, "Overtime missing director approval must not enter payroll");

console.log("Payroll safety sample tests passed.");
