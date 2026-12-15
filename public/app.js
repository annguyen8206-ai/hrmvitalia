const user = JSON.parse(localStorage.getItem('hrmUser') || '{}');
const state = {
  data: null,
  safety: null,
  currentView: "dashboard",
  role: user.systemRole || "employee",
  actorId: user.id || "",
  selectedEmployeeId: "",
  editingEmployeeId: "",
  employeeDetailTab: "personal",
  employeeAttendanceMonth: "",
  selectedContractId: "",
  contractSearch: "",
  deviceSearch: "",
  attendanceSearch: "",
  leaveSearch: "",
  overtimeSearch: "",
  payrollMonth: "",
  commsPage: "compose",
  showSalaryFund: false,
  pagination: {
    employees: 1,
    contracts: 1,
    devices: 1,
    dashboardAlerts: 1,
    dashboardLeaves: 1,
    leave: 1,
    overtime: 1,
    attendance: 1,
    payroll: 1,
    salaryAdjustments: 1,
    candidates: 1,
    training: 1,
    notifications: 1,
  },
  orgPages: {},
};

const PAGE_SIZE = 50;
const CARD_PAGE_SIZE = 10;

const titles = {
  dashboard: "Tổng quan hệ thống",
  evaluations: "Đánh giá Năng lực",
  evaluations: "Đánh giá Năng lực",
  employees: "Hồ sơ nhân viên & cơ cấu",
  contracts: "Hợp đồng lao động",
  leave: "Quản lý nghỉ phép",
  attendance: "Đăng ký tăng ca",
  attendanceLogs: "Quản lý log chấm công",
  payroll: "Tính lương & phúc lợi",
  recruitment: "Tuyển dụng & onboarding",
  training: "Đào tạo & phát triển",
  comms: "Thông báo nội bộ",
};

const policies = {
  system_admin: {
    label: "System Admin",
    scope: "Quản trị hệ thống, kiểm tra cấu hình vận hành và an toàn dữ liệu",
    views: ["dashboard", "employees", "org", "leave", "attendance", "nightShift", "attendanceLogs", "payroll", "recruitment", "training", "comms", "evaluations"],
    actions: ["Kiểm tra cấu hình vận hành", "Xem checklist an toàn", "Theo dõi audit log", "Hỗ trợ phân quyền hệ thống"],
    canCreateEmployee: true,
    canSubmitLeaveForAll: true,
    canApproveLeave: true,
    canRunPayroll: true,
    canAdjustSalary: true,
    canResolvePayrollDispute: true,
    canApproveOvertime: true,
    canSeeAlerts: true,
    canRecruit: true,
    canManageTraining: true,
    canBroadcast: true,
    canSeeAudit: true,
    canManageContracts: true,
    canManageEmployeeAccounts: true,
    canManageEmployeeStatus: true,
    canManageDevices: true,
    canSeeSafetyRisks: true,
    dataScope: "all",
  },
  hr_admin: {
    label: "Admin HR",
    scope: "Toàn quyền cấu hình, nhập liệu và xem mọi dữ liệu",
    views: ["dashboard", "employees", "org", "leave", "attendance", "nightShift", "attendanceLogs", "payroll", "recruitment", "training", "comms", "evaluations"],
    actions: ["Tạo/sửa hồ sơ nhân viên", "Tạo và gửi hợp đồng tự động", "Điều chỉnh lương", "Duyệt tăng ca", "Xử lý cảnh báo khẩn", "Xem audit log"],
    canCreateEmployee: true,
    canSubmitLeaveForAll: true,
    canApproveLeave: true,
    canRunPayroll: true,
    canAdjustSalary: true,
    canResolvePayrollDispute: true,
    canApproveOvertime: true,
    canSeeAlerts: true,
    canRecruit: true,
    canManageTraining: true,
    canBroadcast: true,
    canSeeAudit: true,
    canManageContracts: true,
    canManageEmployeeAccounts: true,
    canManageEmployeeStatus: true,
    canManageDevices: true,
    canEnterAttendance: true,
    dataScope: "all",
  },
  hr_staff: {
    label: "Nhân sự",
    scope: "Thao tác nhân sự cơ bản: hồ sơ, phép, hợp đồng và thông báo nội bộ",
    views: ["dashboard", "employees", "org", "leave", "attendance", "nightShift", "attendanceLogs", "payroll", "recruitment", "training", "comms", "evaluations"],
    actions: ["Tạo hồ sơ nhân viên", "Tạo hợp đồng theo mẫu", "Duyệt bước HR của đơn phép", "Tạo bảng lương nháp", "Tuyển dụng và đào tạo"],
    canCreateEmployee: true,
    canSubmitLeaveForAll: true,
    canApproveLeave: true,
    canRunPayroll: true,
    canApproveOvertime: true,
    canSeeAlerts: true,
    canRecruit: true,
    canManageTraining: true,
    canBroadcast: true,
    canManageContracts: true,
    canEnterAttendance: true,
    dataScope: "all",
  },
  director: {
    label: "Ban giám đốc",
    scope: "Xem toàn công ty, duyệt trường hợp đặc biệt, không nhập liệu vận hành hằng ngày",
    views: ["dashboard", "employees", "org", "leave", "attendance", "nightShift", "recruitment", "training", "comms", "evaluations"],
    actions: ["Xem báo cáo tổng hợp", "Xem nhân sự toàn công ty", "Duyệt phép đặc biệt", "Duyệt tăng ca vượt ngưỡng", "Theo dõi cảnh báo khẩn"],
    canApproveLeave: true,
    canApproveOvertime: true,
    canSeeAlerts: true,
    canBroadcast: true,
    dataScope: "all",
  },
  manager: {
    label: "Trưởng phòng",
    scope: "Quản lý nhân viên trong phòng ban/team của mình",
    views: ["dashboard", "org", "leave", "attendance", "nightShift", "attendanceLogs", "payroll", "comms", "evaluations"],
    actions: ["Xem hồ sơ team", "Duyệt nghỉ phép team", "Duyệt tăng ca team", "Xem chấm công team", "Theo dõi đào tạo team"],
    canApproveLeave: true,
    canApproveOvertime: true,
    canSubmitOwnLeave: true,
    canSubmitOvertime: true,
    canEnterAttendance: true,
    canSelfCheckin: true,
    canBroadcast: true,
    canReviewOwnPayroll: true,
    dataScope: "team",
  },
  deputy_manager: {
    label: "Phó phòng",
    scope: "Hỗ trợ quản lý nhân viên trong phòng ban của mình",
    views: ["dashboard", "org", "leave", "attendance", "nightShift", "attendanceLogs", "payroll", "comms", "evaluations"],
    actions: ["Xem hồ sơ team", "Duyệt nghỉ phép team", "Duyệt tăng ca team", "Xem chấm công team", "Theo dõi đào tạo team"],
    canApproveLeave: true,
    canApproveOvertime: true,
    canSubmitOwnLeave: true,
    canSubmitOvertime: true,
    canEnterAttendance: true,
    canSelfCheckin: true,
    canBroadcast: true,
    canReviewOwnPayroll: true,
    dataScope: "team",
  },
  employee: {
    label: "Nhân viên",
    scope: "Tự phục vụ: xem thông tin cá nhân, gửi đơn phép, chấm công và xem lương của mình",
    views: ["dashboard", "attendance", "nightShift", "leave", "payroll", "comms", "org", "evaluations"],
    actions: ["Xem hồ sơ cá nhân", "Xem hợp đồng lao động", "Gửi đơn nghỉ phép", "Nhập vai/xả vai", "Gửi giờ tăng ca", "Xem phiếu lương cá nhân"],
    canSubmitOwnLeave: true,
    canSelfCheckin: true,
    canSubmitOvertime: true,
    canReviewOwnPayroll: true,
    dataScope: "own",
  },
};

const money = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 });
const number = new Intl.NumberFormat("vi-VN");
const usePhpApi = false;
const moneyFieldNames = new Set([
  "baseSalary",
  "salaryGross",
  "gross",
  "net",
  "kpiAmount",
  "allowance",
  "allowanceMeal",
  "allowancePhone",
  "allowanceTransport",
  "allowanceUniform",
  "allowanceHazard",
  "allowanceOther",
  "allowanceTaxable",
  "allowanceNonTaxable",
  "bonus",
  "bonusAmount",
  "commission",
  "commissionAmount",
  "manualPitAmount",
  "deduction",
  "otherDeduction",
  "advancePayment",
  "insuranceSalary",
  "absentDeduct",
  "lateDeductPerMin",
  "personalIncomeTax",
  "nightShiftRate",
]);

function apiEndpoint(path) {
  if (usePhpApi && path.startsWith("/api/")) return `/hrm${path.slice(4)}`;
  return path;
}

function phpFallbackEndpoint(path) {
  if (path.startsWith("/api/")) return `/api/index.php?path=${encodeURIComponent(path)}`;
  return path;
}

async function fetchTextWithFallback(path, options = {}) {
  let response = await fetch(apiEndpoint(path), options);
  let text = await response.text();
  const looksLikeHtml = text.trim().startsWith("<");
  if (usePhpApi && path.startsWith("/api/") && (!text.trim() || (!response.ok && looksLikeHtml))) {
    response = await fetch(phpFallbackEndpoint(path), options);
    text = await response.text();
  }
  return { response, text };
}

function parseJsonResponse(response, text) {
  if (!text.trim()) {
    throw new Error(`API không trả dữ liệu JSON (HTTP ${response.status}).`);
  }
  try {
    return JSON.parse(text);
  } catch (error) {
    const preview = text.replace(/\s+/g, " ").trim().slice(0, 160);
    throw new Error(`API trả về không phải JSON (HTTP ${response.status}): ${preview}`);
  }
}

function $(selector, root = document) {
  return root.querySelector(selector);
}

function $all(selector, root = document) {
  return [...root.querySelectorAll(selector)];
}

function policy() {
  return policies[state.role] || policies.employee;
}

function actor() {
  if (user.accountType === "admin") return null;
  return state.data?.employees.find((item) => item.id === state.actorId) || null;
}

function canViewCompensation(employeeId = "") {
  return ["hr_admin", "hr_staff"].includes(state.role) || employeeId === state.actorId;
}

function toast(message, duration = 2600) {
  const el = $("#toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove("show"), duration);
}

async function api(path, options = {}) {
  const token = localStorage.getItem('hrmToken');
  const { response, text } = await fetchTextWithFallback(path, {
    headers: { "Content-Type": "application/json", "Authorization": "Bearer " + token, ...(options.headers || {}) },
    ...options,
  });
  if (response.status === 401) {
    localStorage.removeItem("hrmToken");
    localStorage.removeItem("hrmUser");
    if (!location.pathname.endsWith("/login.html")) {
      location.href = "/login.html";
    }
    throw new Error("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
  }
  const data = parseJsonResponse(response, text);
  if (!response.ok) {
    const err = new Error(data.error || "Có lỗi xảy ra.");
    err.status = response.status;
    err.data = data;
    throw err;
  }
  return data;
}

async function downloadFile(path) {
  const token = localStorage.getItem("hrmToken");
  const response = await fetch(apiEndpoint(path), { headers: { Authorization: "Bearer " + token } });
  if (!response.ok) {
    let message = "Không tải được file.";
    try {
      const data = await response.json();
      message = data.error || message;
    } catch (_) {}
    throw new Error(message);
  }
  const blob = await response.blob();
  const disposition = response.headers.get("Content-Disposition") || "";
  const match = disposition.match(/filename="([^"]+)"/);
  const filename = match ? match[1] : "bang-luong.csv";
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

async function uploadApi(path, formData) {
  const token = localStorage.getItem('hrmToken');
  const response = await fetch(apiEndpoint(path), {
    method: "POST",
    headers: { "Authorization": "Bearer " + token },
    body: formData,
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Có lỗi xảy ra khi upload file.");
  return data;
}

async function load() {
  state.data = await api("/api/bootstrap");
  normalizeActor();
  state.safety = null;
  if (policy().canSeeSafetyRisks) {
    try {
      state.safety = await api("/api/safety/checklist");
    } catch (error) {
      state.safety = { error: error.message, risks: [] };
    }
  }
  mountAttendanceLogView();
  fillSelects();
  initSearchableSelects();
  fillOvertimeTimeOptions();
  fillNightShiftTimeOptions();
  wireManagerFilterForms();
  applyPermissions();
  render();
}

function mountAttendanceLogView() {
  const target = $("#attendanceLogsGrid");
  if (!target || target.dataset.mounted === "true") return;
  ["attendanceForm", "attendanceLogPanel", "deviceRegistryPanel"].forEach((id) => {
    const panel = document.getElementById(id);
    if (panel) target.appendChild(panel);
  });
  target.dataset.mounted = "true";
}

function normalizeActor() {
  if (user.accountType === "admin") {
    state.role = user.systemRole || "hr_admin";
    state.actorId = user.id || "ADM001";
    return;
  }
  const employee = state.data?.employees.find((item) => item.id === state.actorId);
  if (employee) state.role = employee.systemRole || "employee";
}

function fillSelects() {
  const { departments, employees, leaveTypes } = state.data;
  const employeeOptions = visibleEmployeesForForms().map((item) => [item.id, `${item.code} - ${item.fullName}`]);
  const managerOptions = [
    ["", "-- Chọn trưởng phòng / phó phòng --"],
    ...employees
      .filter((item) => ["manager", "deputy_manager"].includes(item.systemRole) && item.status !== "Đã nghỉ việc")
      .map((item) => [item.id, `${item.position || "Quản lý"} - ${item.fullName}`])
  ];

  const sources = {
    departments: departments.map((item) => [item.id, item.name]),
    employees: employeeOptions,
    leaveTypes: leaveTypes.map((item) => [item.id, item.name]),
    managers: managerOptions,
  };

  $all("[data-options]").forEach((select) => {
    const currentValue = select.value;
    const isNightShiftEmpSelect = select.closest("#nightShiftForm") && select.name === "employeeId";
    const isOvertimeEmpSelect = select.closest("#overtimeForm") && select.name === "employeeId";
    const items = (isOvertimeEmpSelect || isNightShiftEmpSelect)
      ? overtimeEmployeesForForm().map((item) => [item.id, `${item.code} - ${item.fullName}`])
      : sources[select.dataset.options] || [];
    select.innerHTML = items.map(([id, label]) => `<option value="${id}">${label}</option>`).join("");
    if (select.closest("#payrollAutoForm") && select.name === "employeeId") {
      select.insertAdjacentHTML("afterbegin", `<option value="">Tất cả nhân viên đang làm</option>`);
    }
    if (select.multiple) {
      select.value = "";
    } else {
      select.value = items.some(([id]) => id === currentValue) ? currentValue : items[0]?.[0] || "";
    }
    if (select.closest("#payrollAutoForm") && select.name === "employeeId" && currentValue === "") select.value = "";
  });
}

function updateManagerSelectForForm(form) {
  if (!form) return;
  const empSel = form.querySelector("select[name='employeeId']");
  const mgrSel = form.querySelector("select[name='managerId']");
  if (!empSel || !mgrSel) return;
  const employees = (state.data && state.data.employees) || [];
  const employee = employees.find((e) => e.id === empSel.value);
  const previousValue = mgrSel.value;
  const empRole = employee && employee.systemRole;
  const active = (e) => e.status !== "Đã nghỉ việc";

  let managers = [];
  let label = "-- Chọn trưởng phòng / phó phòng --";

  if (empRole === "manager") {
    // Trưởng phòng nộp mọi loại đơn -> Ban Giám đốc duyệt
    managers = employees.filter((e) => e.systemRole === "director" && active(e));
    label = "-- Chọn Ban Giám đốc --";
  } else if (empRole === "deputy_manager") {
    // Phó phòng nộp -> chỉ hiện trưởng phòng (manager) cùng phòng ban
    const empDepts = new Set([
      employee.departmentId,
      ...(Array.isArray(employee.secondaryDepartmentIds) ? employee.secondaryDepartmentIds : [])
    ].filter(Boolean));
    managers = employees.filter((e) => e.systemRole === "manager" && active(e) && (
      empDepts.has(e.departmentId) ||
      (Array.isArray(e.secondaryDepartmentIds) && e.secondaryDepartmentIds.some((d) => empDepts.has(d)))
    ));
    label = "-- Chọn trưởng phòng --";
    // Fallback: nếu không có manager cùng phòng, hiện tất cả manager
    if (!managers.length) managers = employees.filter((e) => e.systemRole === "manager" && active(e));
  } else {
    // Nhân viên thường -> hiện trưởng/phó phòng cùng phòng ban
    let all = employees.filter((e) => (e.systemRole === "manager" || e.systemRole === "deputy_manager") && active(e));
    if (employee) {
      const empDepts = new Set([
        employee.departmentId,
        ...(Array.isArray(employee.secondaryDepartmentIds) ? employee.secondaryDepartmentIds : [])
      ].filter(Boolean));
      if (empDepts.size > 0) {
        const sameDept = all.filter((m) => empDepts.has(m.departmentId) || (Array.isArray(m.secondaryDepartmentIds) && m.secondaryDepartmentIds.some((d) => empDepts.has(d))));
        if (sameDept.length) all = sameDept;
      }
    }
    managers = all;
  }

  const options = ['<option value="">' + label + '</option>']
    .concat(managers.map((m) => '<option value="' + m.id + '">' + (m.position || (m.systemRole === "director" ? "Giám đốc" : "Quản lý")) + ' - ' + m.fullName + '</option>'));
  mgrSel.innerHTML = options.join("");
  if (managers.some((m) => m.id === previousValue)) mgrSel.value = previousValue;
}

function wireManagerFilterForms() {
  ["#leaveForm", "#overtimeForm", "#nightShiftForm"].forEach((selector) => {
    const form = document.querySelector(selector);
    if (!form) return;
    updateManagerSelectForForm(form);
  });
}

if (!window.__managerFilterBound) {
  window.__managerFilterBound = true;
  document.addEventListener("change", function(e) {
    const target = e.target;
    if (!target || target.name !== "employeeId") return;
    const form = target.closest("#leaveForm, #overtimeForm, #nightShiftForm");
    if (form) updateManagerSelectForForm(form);
  }, true);
}

function standardWorkDaysForEmployee(employee) {
  const value = Number(employee?.standardWorkDays || employee?.payrollWorkDays || employee?.monthlyWorkDays || 0);
  return value > 0 ? value : 26;
}

function syncEmployeeInsuranceFields() {
  const form = $("#employeeForm");
  if (!form) return;
  const contractType = form.elements.contractType?.value;
  const insurance = form.elements.insuranceApplicable;
  if (!insurance) return;
  const disabled = contractType === "probation" || contractType === "probation_contract";
  insurance.disabled = disabled;
  if (disabled) insurance.checked = false;
}

function fillOvertimeTimeOptions() {
  const options = [];
  for (let total = 0; total < 24 * 60; total += 15) {
    const hour = String(Math.floor(total / 60)).padStart(2, "0");
    const minute = String(total % 60).padStart(2, "0");
    options.push(`${hour}:${minute}`);
  }
  $all("[data-overtime-time]").forEach((select) => {
    const currentValue = select.value;
    const isStart = select.dataset.overtimeTime === "start";
    select.innerHTML = options.map((time) => `<option value="${time}">${time}</option>`).join("");
    select.value = options.includes(currentValue) ? currentValue : (isStart ? "17:00" : "20:00");
    if (!options.includes(select.value)) select.value = options[0] || "";
  });
}

function fillNightShiftTimeOptions() {
  const options = [];
  for (let total = 0; total < 24 * 60; total += 30) {
    const hour = String(Math.floor(total / 60)).padStart(2, "0");
    const minute = String(total % 60).padStart(2, "0");
    options.push(`${hour}:${minute}`);
  }
  $all("[data-nightshift-time]").forEach((select) => {
    const currentValue = select.value;
    const isStart = select.dataset.nightshiftTime === "start";
    select.innerHTML = options.map((time) => `<option value="${time}">${time}</option>`).join("");
    select.value = options.includes(currentValue) ? currentValue : (isStart ? "17:00" : "22:00");
    if (!options.includes(select.value)) select.value = options[0] || "";
  });
}

function activeEmployees(employeesList) {
  if (!employeesList) return [];
  const resignedStatuses = [
    "Đã nghỉ việc", "Nghỉ việc", "inactive", "resigned",
    "?A ngh% vic", "Da ngh? vi?c"
  ];
  return employeesList.filter((item) => {
    if (!item.status) return true;
    const s = String(item.status);
    if (resignedStatuses.includes(s)) return false;
    
    const lower = s.toLowerCase();
    if ((lower.startsWith("da ngh") || lower.startsWith("đã ngh") || lower.startsWith("?a ngh")) && lower.includes("vi") && !lower.includes("th")) return false;
    
    if (s === "\x3FA ngh\x25 vic" || s === "?A ngh% vic" || s.includes("A ngh")) return false;
    
    return true;
  });
}

function visibleEmployeesForForms() {
  if (!state.data) return [];
  if (policy().canSubmitLeaveForAll || policy().canRunPayroll || policy().canAdjustSalary) return activeEmployees(state.data.employees);
  if (["manager", "deputy_manager"].includes(state.role)) return activeEmployees(scopedEmployees());
  return activeEmployees(scopedEmployees());
}

function overtimeEmployeesForForm() {
  if (!state.data) return [];
  if (["manager", "deputy_manager"].includes(state.role) || state.role === "employee") return activeEmployees(scopedEmployees());
  return [];
}

function scopedEmployees() {
  const employees = state.data.employees;
  const currentActor = actor();
  if (!currentActor || policy().dataScope === "all") return employees;
  if (policy().dataScope === "own") return employees.filter((item) => item.id === currentActor.id);
  // dataScope === "team": lấy tất cả nhân viên cùng phòng (bao gồm cả kiêm nhiệm)
  const actorDeptIds = new Set([
    currentActor.departmentId,
    ...(Array.isArray(currentActor.secondaryDepartmentIds) ? currentActor.secondaryDepartmentIds : []),
  ].filter(Boolean));
  if (actorDeptIds.size === 0) return employees.filter((item) => item.id === currentActor.id);
  return employees.filter((item) => {
    if (item.id === currentActor.id) return true;
    if (actorDeptIds.has(item.departmentId)) return true;
    if (Array.isArray(item.secondaryDepartmentIds)) {
      return item.secondaryDepartmentIds.some((d) => actorDeptIds.has(d));
    }
    return false;
  });
}

function scopedEmployeeIds() {
  return new Set(scopedEmployees().map((item) => item.id));
}

function activeAccountLabel() {
  const currentActor = actor();
  const title = currentActor?.position || policy().label;
  const name = currentActor?.fullName || user.fullName || policy().label;
  return `${title} [${name}]`;
}

function applyPermissions() {
  const p = policy();
  document.body.dataset.role = state.role;
  $("#activeRoleLabel").textContent = activeAccountLabel();
  $all(".nav button").forEach((button) => {
    const allowed = p.views.includes(button.dataset.view);
    button.hidden = !allowed;
    if (!allowed && state.currentView === button.dataset.view) state.currentView = "dashboard";
  });

  toggle("#openEmployeeModal", p.canCreateEmployee);
  toggle("#resetAnnualLeaveBtn", p.canCreateEmployee);
  toggle("#editEmployeeDetail", p.canCreateEmployee);
  toggle("#candidateForm", p.canRecruit);
  toggle("#trainingForm", p.canManageTraining);
  toggle("#notificationForm", p.canBroadcast);
  toggle('[data-comms-page="compose"]', p.canBroadcast);
  toggle("#payrollAutoForm", p.canRunPayroll);
  toggle("#paidHolidayForm", p.canRunPayroll);
  toggle("#payrollMonthTools", p.canRunPayroll);
  toggle("#payrollMonthExport", p.canRunPayroll);
  toggle("#attendanceForm", p.canEnterAttendance);
  toggle("#employeeWifiCard", false);
  toggle("#attendanceLogPanel", p.canEnterAttendance || p.canApproveOvertime || state.role === "director");
  toggle("#deviceRegistryPanel", p.canManageDevices);
  toggle("#overtimeForm", p.canSubmitOvertime);
  toggle("#nightShiftForm", p.canSubmitOvertime);
  toggle("#leaveForm", p.canSubmitLeaveForAll || p.canSubmitOwnLeave || ["manager", "deputy_manager"].includes(state.role));
  toggle("#urgentPanel", p.canSeeAlerts);
  setupNotificationForm();
  $("#leaveTableTitle").textContent = p.canApproveLeave ? "Duyệt đơn nghỉ phép" : "Đơn nghỉ phép của tôi";
  $("#leaveTableScope").textContent = p.canApproveLeave ? "Quản lý / HR" : "Theo dõi trạng thái";
  $("#overtimeTableTitle").textContent = p.canApproveOvertime ? "Duyệt tăng ca" : "Đơn tăng ca của tôi";
  $("#overtimeTableScope").textContent = p.canApproveOvertime ? "Quản lý / Ban Giám đốc" : "Theo dõi trạng thái";
  if ($("#nightShiftTableTitle")) $("#nightShiftTableTitle").textContent = p.canApproveOvertime ? "Duyệt trực đêm" : "Đơn trực đêm của tôi";
  switchCommsPage(p.canBroadcast ? state.commsPage : "board");

  switchView(state.currentView);
}

function setupNotificationForm() {
  const form = $("#notificationForm");
  if (!form) return;
  const audience = form.elements.audience;
  const channel = form.elements.channel;
  let employeeTarget = $("#notificationEmployeeTarget");
  let departmentTarget = $("#notificationDepartmentTarget");
  if (!employeeTarget) {
    const contentLabel = form.elements.content?.closest("label");
    departmentTarget = document.createElement("label");
    departmentTarget.id = "notificationDepartmentTarget";
    departmentTarget.innerHTML = `Phòng ban nhận <small style="font-weight: normal; color: var(--muted); margin-bottom: 2px;">Giữ Ctrl/Cmd để chọn nhiều phòng ban</small> <select name="departmentIds" data-options="departments" multiple style="height: 110px; padding: 6px;"></select>`;
    form.insertBefore(departmentTarget, contentLabel);
    employeeTarget = document.createElement("label");
    employeeTarget.id = "notificationEmployeeTarget";
    employeeTarget.innerHTML = `Nhân viên nhận <small style="font-weight: normal; color: var(--muted); margin-bottom: 2px;">Giữ Ctrl/Cmd để chọn nhiều nhân viên</small> <select name="employeeIds" data-options="employees" multiple style="height: 110px; padding: 6px;"></select>`;
    form.insertBefore(employeeTarget, contentLabel);
    fillSelects();
  initSearchableSelects();
  }
  const previousAudience = audience.value;
  if (["director", "manager", "deputy_manager", "hr_admin", "hr_staff"].includes(state.role)) {
    audience.innerHTML = `
      <option value="company">Toàn công ty</option>
      <option value="department">Một số phòng ban</option>
      <option value="employee">Một số cá nhân</option>
    `;
    audience.value = ["company", "department", "employee"].includes(previousAudience) ? previousAudience : "company";
    channel.disabled = false;
  }
  departmentTarget.hidden = audience.value !== "department";
  employeeTarget.hidden = audience.value !== "employee";
}

function switchCommsPage(page = state.commsPage) {
  const canCompose = Boolean(policy().canBroadcast);
  state.commsPage = canCompose ? (page || "compose") : "board";
  if (!canCompose && state.commsPage === "compose") state.commsPage = "board";
  $all("[data-comms-page]").forEach((button) => {
    button.classList.toggle("active", button.dataset.commsPage === state.commsPage);
  });
  $all("[data-comms-panel]").forEach((panel) => {
    panel.classList.toggle("active-comms-panel", panel.dataset.commsPanel === state.commsPage);
  });
}

function toggle(selector, visible) {
  const el = $(selector);
  if (el) el.hidden = !visible;
}

function switchView(view) {
  if (!policy().views.includes(view)) view = "dashboard";
  state.currentView = view;
  $all(".nav button").forEach((button) => button.classList.toggle("active", button.dataset.view === view));
  $all(".view").forEach((section) => section.classList.toggle("active-view", section.id === view));
  $("#pageTitle").textContent = titles[view] || "Sơ đồ tổ chức";
  if (view === "evaluations") renderEvaluations();
}

function render() {
  renderDashboard();
  renderOrg();
  renderEmployees();
  renderContracts();
  renderLeaves();
  renderAttendance();
  renderCompanyNetworks();
  renderDeviceRegistry();
  renderOvertime();
  renderNightShift();
  renderPayroll();
  renderCandidates();
  renderTraining();
  renderNotifications();
  renderBalance();
  renderEmployeeDetail();
  renderEvaluations();
  renderContractDetail();
  if (typeof formatAllMoneyInputs === "function") formatAllMoneyInputs();
  if (typeof fillNightShiftTimeOptions === "function") fillNightShiftTimeOptions();
  if (typeof wireManagerFilterForms === "function") wireManagerFilterForms();
}

function renderSafetyPanel() {
  const panel = $("#safetyRiskPanel");
  if (!panel) return;
  const canSee = !!policy().canSeeSafetyRisks;
  panel.hidden = !canSee;
  if (!canSee) return;
  const risks = state.safety?.risks || [];
  const summary = state.safety?.summary || {};
  const criticalHigh = Number(summary.critical || 0) + Number(summary.high || 0);
  $("#safetyRiskSummary").textContent = state.safety?.error
    ? "Không tải được checklist"
    : `${risks.length} mục · ${criticalHigh} nghiêm trọng`;
  if (state.safety?.error) {
    $("#safetyRiskList").innerHTML = `<article class="safety-risk high"><strong>Lỗi tải checklist</strong><span>${state.safety.error}</span></article>`;
    return;
  }
  $("#safetyRiskList").innerHTML = risks.length
    ? risks.slice(0, 6).map((item) => `
        <article class="safety-risk ${String(item.severity || "").toLowerCase()}">
          <span class="risk-severity">${item.severity}</span>
          <strong>${item.title}</strong>
          <span>${item.impact}</span>
          <small>${item.fix}</small>
        </article>
      `).join("")
    : `<article class="safety-risk low"><span class="risk-severity">OK</span><strong>Chưa phát hiện rủi ro Critical/High</strong><span>Vẫn cần backup và đối soát lương trước khi dùng thật.</span></article>`;
}

function renderDashboard() {
  if (state.role === "employee") {
    renderEmployeeDashboard();
    return;
  }
  if (["manager", "deputy_manager"].includes(state.role)) {
    renderManagerDashboard();
    return;
  }
  toggle("#managerHome", false);
  toggle("#employeeHome", false);
  toggle("#adminDashboard", true);
  renderSafetyPanel();
  $("#adminDashboard").classList.toggle("director-dashboard", state.role === "director");
  toggle("#urgentPanel", state.role !== "director" && policy().canSeeAlerts);
  const employees = scopedEmployees();
  const employeeIds = scopedEmployeeIds();
  const isManagerRole = ["manager", "deputy_manager"].includes(state.role);
  const leaves = state.data.leaveRequests.filter((item) =>
    employeeIds.has(item.employeeId) ||
    (isManagerRole && item.managerId === state.actorId)
  );
  const alerts = [...state.data.urgentAlerts, ...(state.data.contractDueAlerts || [])].filter((item) => employeeIds.has(item.employeeId) && item.status === "OPEN");
  const overtime = state.data.overtimeRequests.filter((item) =>
    employeeIds.has(item.employeeId) ||
    (isManagerRole && item.managerId === state.actorId)
  );
  const pendingLeaveRows = leaves.filter((item) => item.status.startsWith("PENDING"));
  const pendingOvertimeRows = overtime.filter((item) => ["PENDING", "PENDING_MANAGER", "PENDING_DIRECTOR", "EMPLOYEE_CONFIRMED"].includes(item.status));
  const directorLeaveRows = leaves.filter((item) => item.status === "PENDING_DIRECTOR");
  const directorOvertimeRows = overtime.filter((item) => item.status === "PENDING_DIRECTOR");
  const contractRows = (state.data.contractDueAlerts || []).filter((item) => employeeIds.has(item.employeeId));
  const directorApprovalTotal = directorLeaveRows.length + directorOvertimeRows.length;
  const metrics = state.role === "director"
    ? [
        { label: "Nhân sự toàn công ty", value: number.format(employees.length), view: "employees" },
        { label: "Chờ Ban giám đốc", value: number.format(directorApprovalTotal), view: "dashboard", target: "directorQueuePanel" },
        { label: "Tăng ca trình BGĐ", value: number.format(directorOvertimeRows.length), view: "attendance" },
      ]
    : [
        { label: "Nhân sự trong phạm vi", value: number.format(employees.length), view: "employees" },
        { label: "Cảnh báo khẩn", value: number.format(alerts.length), view: "dashboard", target: "urgentPanel" },
        { label: "Tuyển dụng", value: number.format(state.data.candidates?.length || 0), view: "recruitment" },
      ];
  $("#metrics").innerHTML = metrics.map((item) => `
    <button type="button" class="metric ${item.wide ? "metric-wide" : ""}" data-quick-view="${item.view}" ${item.target ? `data-scroll-target="${item.target}"` : ""}>
      <span>${item.label}</span>
      <strong>${item.value}</strong>
      ${item.sensitive ? `<span class="salary-eye" role="button" tabindex="0" data-toggle-salary-fund aria-label="${state.showSalaryFund ? "Ẩn quỹ lương" : "Hiện quỹ lương"}">👁</span>` : ""}
    </button>
  `).join("");
  $("#dashboardFocusTitle").textContent = state.role === "director" ? "Cần Ban giám đốc duyệt" : "Việc cần xử lý";
  $("#permissionScope").textContent = policy().label;
  const taskCards = state.role === "director"
    ? [
        ["Duyệt nghỉ phép dài ngày", `${directorLeaveRows.length} đơn chờ BGĐ`, "leave"],
        ["Duyệt tăng ca vượt ngưỡng", `${directorOvertimeRows.length} đơn đã báo cáo`, "attendance"],
      ]
    : [
        ["Duyệt nghỉ phép", `${pendingLeaveRows.length} đơn đang chờ`, "leave"],
        ["Duyệt tăng ca", `${pendingOvertimeRows.length} đơn đang chờ`, "attendance"],
        ["Cảnh báo khẩn", `${alerts.length} mục cần kiểm tra`, "dashboard", "urgentPanel"],
        ["Hợp đồng sắp hết hạn", `${contractRows.length} hồ sơ`, "employees"],
      ];
  $("#permissionGrid").innerHTML = taskCards.map(([title, detail, view, target]) => `<button type="button" class="permission-card dashboard-task" data-quick-view="${view}" ${target ? `data-scroll-target="${target}"` : ""}><strong>${title}</strong><span>${detail}</span></button>`).join("");

  const pending = pendingLeaveRows;
  $("#pendingPanelTitle").textContent = state.role === "director" ? "Hồ sơ đang chờ phê duyệt" : "Đơn nghỉ phép chờ duyệt";
  if (state.role === "director") {
    const totalDirectorItems = directorLeaveRows.length + directorOvertimeRows.length;
    $("#pendingLeaveCount").textContent = `${totalDirectorItems} đơn (${directorLeaveRows.length} nghỉ phép, ${directorOvertimeRows.length} tăng ca)`;
    if (!totalDirectorItems) {
      $("#pendingLeaves").innerHTML = `<article class="list-item"><strong>Không có hồ sơ chờ BGĐ</strong><span>Nghỉ phép dài ngày và tăng ca vượt ngưỡng sẽ xuất hiện tại đây.</span></article>`;
    } else {
      const leaveHtml = directorLeaveRows.length
        ? `<div class="director-approval-section">
            <div class="director-approval-head"><strong>📅 Nghỉ phép dài ngày (${directorLeaveRows.length})</strong></div>
            ${directorLeaveRows.map(item => `
              <article class="list-item director-approval-item">
                <div class="director-approval-info">
                  <strong>${item.employeeName}${item.departmentName ? ` · ${item.departmentName}` : ""}</strong>
                  <span>${formatDate(item.startDate)} → ${formatDate(item.endDate)} · <b>${item.days} ngày</b> · ${item.leaveTypeName || ""}</span>
                  <span class="muted">${item.reason || "(không có lý do)"}</span>
                </div>
                <div class="director-approval-actions">
                  <button class="ghost" data-leave-action="approve" data-id="${item.id}" data-days="${item.days}">✓ Duyệt</button>
                  <button class="danger" data-leave-action="reject" data-id="${item.id}">✗ Từ chối</button>
                </div>
              </article>
            `).join("")}
          </div>`
        : "";
      const overtimeHtml = directorOvertimeRows.length
        ? `<div class="director-approval-section">
            <div class="director-approval-head"><strong>⏱ Tăng ca vượt ngưỡng (${directorOvertimeRows.length})</strong></div>
            ${directorOvertimeRows.map(item => `
              <article class="list-item director-approval-item">
                <div class="director-approval-info">
                  <strong>${item.employeeName}${item.departmentName ? ` · ${item.departmentName}` : ""}</strong>
                  <span>${formatDate(item.date)} · ${item.startTime || ""}–${item.endTime || ""} · <b>${item.hours || 0} giờ</b> · ${item.overtimeTypeLabel || item.overtimeType || ""}</span>
                  <span class="muted">${item.reason || "(không có lý do)"}</span>
                </div>
                <div class="director-approval-actions">
                  <button class="ghost" data-overtime-action="approve" data-id="${item.id}">✓ Duyệt</button>
                  <button class="danger" data-overtime-action="reject" data-id="${item.id}">✗ Từ chối</button>
                </div>
              </article>
            `).join("")}
          </div>`
        : "";
      $("#pendingLeaves").innerHTML = leaveHtml + overtimeHtml;
    }
  } else {
    const pendingPage = pageRows("dashboardLeaves", pending, 2);
    renderPager("#dashboardLeavePager", "dashboardLeaves", pendingPage);
    $("#pendingLeaveCount").textContent = `${pending.length} đơn`;
    $("#pendingLeaves").innerHTML = pendingPage.rows.length
      ? pendingPage.rows.map((item) => `<article class="list-item"><strong>${item.employeeName} - ${item.leaveTypeName}</strong><span>${formatDate(item.startDate)} đến ${formatDate(item.endDate)} · ${item.days} ngày · ${item.departmentName}</span></article>`).join("")
      : `<article class="list-item"><strong>Không có đơn chờ duyệt</strong><span>Các đơn mới sẽ xuất hiện ở đây.</span></article>`;
  }
  if (state.role !== "director") {
    const alertPage = pageRows("dashboardAlerts", alerts, 2);
    renderPager("#dashboardAlertPager", "dashboardAlerts", alertPage);
    $("#alertCount").textContent = `${alerts.length} cảnh báo`;
    $("#urgentAlerts").innerHTML = alertPage.rows.length
      ? alertPage.rows.map((item) => `<article class="list-item alert-item ${item.severity === "HIGH" ? "high" : ""}"><strong>${item.title}</strong><span>${item.employeeName} · ${item.departmentName}</span><span>${item.detail}</span>${policy().canSeeAlerts ? `<button class="ghost" data-alert-action="resolve" data-id="${item.id}">Đã xử lý</button>` : ""}</article>`).join("")
      : `<article class="list-item"><strong>Không có cảnh báo mở</strong><span>Các bất thường GPS, đi trễ sẽ hiển thị tại đây.</span></article>`;
  } else {
    renderPager("#dashboardAlertPager", "dashboardAlerts", { totalRows: 0, pageSize: 2 });
  }
}

function renderEmployeeDashboard() {
  toggle("#employeeHome", true);
  toggle("#managerHome", false);
  toggle("#adminDashboard", false);
  const currentActor = actor();
  const employeeIds = scopedEmployeeIds();
  const leaves = state.data.leaveRequests.filter((item) => employeeIds.has(item.employeeId));
  const overtime = state.data.overtimeRequests.filter((item) => employeeIds.has(item.employeeId));
  $("#employeeHomeGreeting").textContent = currentActor ? `Xin chào, ${currentActor.fullName}` : "Xin chào";
  $("#employeeHomeShift").textContent = currentActor ? `${currentActor.departmentName || "Phòng ban"} · ${currentActor.shiftLabel || "Ca làm"} · ${currentActor.workDaysLabel || "Lịch làm"}` : "Sẵn sàng cho ngày làm việc.";

  renderTodayAttendance(currentActor);

  const notices = employeeNoticeItems(currentActor, leaves, overtime);
  $("#employeeNoticeCount").textContent = `${notices.length} mục`;
  $("#employeeNoticeList").innerHTML = notices.length
    ? notices.map((item) => `
      <article class="employee-notice ${item.tone || ""}">
        <span>${item.kind}</span>
        <strong>${item.title}</strong>
        <p>${item.detail}</p>
      </article>
    `).join("")
    : `<article class="employee-notice"><span>Hôm nay</span><strong>Chưa có thông báo mới</strong><p>Các cập nhật về nghỉ phép, tăng ca và thông báo nội bộ sẽ xuất hiện tại đây.</p></article>`;
}

function renderTodayAttendance(currentActor, prefix) {
  prefix = prefix || "";
  const cap = prefix ? prefix.charAt(0).toUpperCase() + prefix.slice(1) : "";
  const id = (name) => prefix ? prefix + cap.substring(0,1).toLowerCase() + name.substring(1) : name;
  // Simpler: just use prefix + name directly
  const P = (name) => prefix ? prefix + name.charAt(0).toUpperCase() + name.slice(1) : name;
  const card = document.getElementById(P("todayAttendanceCard"));
  if (!card) return;
  if (!currentActor) { card.hidden = true; return; }
  card.hidden = false;
  const today = new Date().toISOString().slice(0, 10);
  const dateEl = document.getElementById(P("todayAttendanceDate"));
  if (dateEl) {
    const d = new Date();
    const days = ["Chủ nhật","Thứ Hai","Thứ Ba","Thứ Tư","Thứ Năm","Thứ Sáu","Thứ Bảy"];
    dateEl.textContent = `${days[d.getDay()]}, ${String(d.getDate()).padStart(2,"0")}/${String(d.getMonth()+1).padStart(2,"0")}/${d.getFullYear()}`;
  }
  const logs = (state.data?.attendanceLogs || []).filter((l) => l.date === today && l.employeeId === currentActor.id);
  const log = logs.find((l) => l.checkIn) || {};
  const hasCheckIn = !!log.checkIn;
  const hasCheckOut = !!log.checkOut;

  const setSlot = (slotName, filled, time, mode, network) => {
    const slot = document.getElementById(P(slotName + "Slot"));
    const icon = slot?.querySelector(".slot-icon");
    if (icon) { icon.dataset.status = filled ? "done" : "empty"; icon.textContent = filled ? "✓" : "○"; }
    const timeEl = document.getElementById(P(slotName + "Time"));
    if (timeEl) timeEl.textContent = filled ? time : "--:--";
    const metaEl = document.getElementById(P(slotName + "Meta"));
    if (metaEl) {
      const lines = [];
      if (filled && mode) lines.push(`📶 ${mode}`);
      if (filled && network) lines.push(`📍 ${network}`);
      metaEl.innerHTML = lines.join("<br>");
    }
  };
  setSlot("todayCheckin", hasCheckIn, log.checkIn, log.mode, log.networkName || log.clientIp);
  setSlot("todayCheckout", hasCheckOut, log.checkOut, log.mode, log.networkName || log.clientIp);

  const statusEl = document.getElementById(P("todayAttendanceStatus"));
  if (statusEl) {
    if (hasCheckIn && hasCheckOut) {
      statusEl.textContent = "✓ Đã chấm công đầy đủ · Cảm ơn bạn đã hoàn thành chấm công hôm nay!";
      statusEl.className = "done";
    } else if (hasCheckIn) {
      statusEl.textContent = "Đã check-in. Nhớ check-out khi tan ca.";
      statusEl.className = "";
    } else {
      statusEl.textContent = "Chưa chấm công hôm nay";
      statusEl.className = "";
    }
  }
}

function renderManagerDashboard() {
  toggle("#employeeHome", false);
  toggle("#managerHome", true);
  toggle("#adminDashboard", false);
  const currentActor = actor();
  const team = scopedEmployees().filter((item) => item.id !== currentActor?.id);
  const ownLeaves = state.data.leaveRequests.filter((item) => item.employeeId === currentActor?.id);
  const ownOvertime = state.data.overtimeRequests.filter((item) => item.employeeId === currentActor?.id);
  $("#managerHomeGreeting").textContent = currentActor ? `Xin chào, ${currentActor.fullName}` : "Xin chào";
  $("#managerHomeShift").textContent = currentActor ? `${currentActor.departmentName || "Phòng ban"} · ${team.length} nhân viên trong phạm vi quản lý · ${currentActor.shiftLabel || "Ca làm"}` : "Sẵn sàng cho ngày làm việc.";
  renderTodayAttendance(currentActor, "mgr");

  const personalNotices = employeeNoticeItems(currentActor, ownLeaves, ownOvertime);
  $("#managerNoticeCount").textContent = `${personalNotices.length} mục`;
  $("#managerNoticeList").innerHTML = personalNotices.length
    ? personalNotices.map((item) => noticeCard(item)).join("")
    : `<article class="employee-notice"><span>Hôm nay</span><strong>Chưa có thông báo cá nhân</strong><p>Các cập nhật nghỉ phép, tăng ca và thông báo nội bộ sẽ xuất hiện tại đây.</p></article>`;

  const approvalItems = managerApprovalItems(currentActor);
  $("#managerApprovalCount").textContent = `${approvalItems.length} mục`;
  $("#managerApprovalList").innerHTML = approvalItems.length
    ? approvalItems.map((item) => noticeCard(item)).join("")
    : `<article class="employee-notice ok"><span>Phê duyệt</span><strong>Không có yêu cầu đang chờ</strong><p>Các đơn nghỉ phép và tăng ca của nhân viên cùng phòng ban sẽ xuất hiện tại đây.</p></article>`;
}

function noticeCard(item) {
  return `
    <article class="employee-notice ${item.tone || ""}">
      <span>${item.kind}</span>
      <strong>${item.title}</strong>
      <p>${item.detail}</p>
    </article>
  `;
}

function managerApprovalItems(currentActor) {
  const employeeIds = scopedEmployeeIds();
  const ownId = currentActor?.id || "";
  const leaves = state.data.leaveRequests
    .filter((item) =>
      item.employeeId !== ownId &&
      ["PENDING_MANAGER", "PENDING_L1"].includes(item.status) &&
      (employeeIds.has(item.employeeId) || item.managerId === ownId)
    )
    .map((item) => ({
      kind: "Nghỉ phép",
      tone: "warn",
      title: `${item.employeeName} gửi đơn ${item.leaveTypeName}`,
      detail: `${formatDate(item.startDate)} đến ${formatDate(item.endDate)} · ${item.days} ngày · ${item.reason || "Chưa có lý do"}`,
      at: item.createdAt || item.startDate,
    }));
  const overtime = state.data.overtimeRequests
    .filter((item) =>
      item.employeeId !== ownId &&
      ["PENDING", "PENDING_MANAGER"].includes(item.status) &&
      (employeeIds.has(item.employeeId) || item.managerId === ownId)
    )
    .map((item) => ({
      kind: "Tăng ca",
      tone: item.status === "PENDING_MANAGER" ? "bad" : "warn",
      title: `${item.employeeName} gửi đơn tăng ca`,
      detail: `${formatDate(item.date)} · ${item.startTime} - ${item.endTime} · ${item.hours} giờ · ${overtimeStepLabel(item.status) || "Chờ phê duyệt"} · ${item.reason || "Chưa có lý do"}`,
      at: item.createdAt || item.date,
    }));
  return [...leaves, ...overtime]
    .sort((a, b) => new Date(b.at || 0) - new Date(a.at || 0))
    .slice(0, 8);
}

function employeeNoticeItems(currentActor, leaves, overtime) {
  const code = currentActor?.code || "";
  const employeeId = currentActor?.id || "";
  const items = [];
  leaves.slice(0, 4).forEach((item) => {
    const approved = item.status === "APPROVED";
    const rejected = item.status === "REJECTED";
    if (!approved && !rejected && !item.status.startsWith("PENDING")) return;
    const note = item.approverNote ? ` · Lý do: ${item.approverNote}` : "";
    items.push({
      kind: "Nghỉ phép",
      tone: approved ? "ok" : rejected ? "bad" : "warn",
      title: approved ? "Đơn nghỉ phép của bạn đã được chấp nhận" : rejected ? "Đơn nghỉ phép của bạn đã bị từ chối" : "Đơn nghỉ phép đang chờ duyệt",
      detail: `${item.leaveTypeName || "Nghỉ phép"} · ${formatDate(item.startDate)} đến ${formatDate(item.endDate)} · ${item.days} ngày${note}`,
      at: item.createdAt || item.startDate,
    });
  });
  overtime.slice(0, 4).forEach((item) => {
    const approved = item.status === "APPROVED";
    const rejected = item.status === "REJECTED";
    const note = item.approverNote ? ` · Lý do: ${item.approverNote}` : "";
    items.push({
      kind: "Tăng ca",
      tone: approved ? "ok" : rejected ? "bad" : "warn",
      title: approved ? "Đơn tăng ca của bạn đã được chấp nhận" : rejected ? "Đơn tăng ca của bạn đã bị từ chối" : overtimeStatusLabel(item.status),
      detail: `${formatDate(item.date)} · ${item.startTime} - ${item.endTime} · ${item.hours} giờ${note}`,
      at: item.createdAt || item.date,
    });
  });
  visibleNotifications()
    .slice(0, 5)
    .forEach((item) => items.push({
      kind: "Thông báo",
      tone: "info",
      title: item.title,
      detail: item.content,
      at: item.createdAt,
    }));
  return items
    .sort((a, b) => new Date(b.at || 0) - new Date(a.at || 0))
    .slice(0, 6);
}

function renderOrg() {
  const container = $("#orgDirectory");
  if (!container || !state.data) return;
  const currentActor = actor();
  let employees = scopedEmployees();
  if (state.role === "employee" && currentActor) {
    employees = state.data.employees.filter((item) => item.departmentId === currentActor.departmentId || (Array.isArray(item.secondaryDepartmentIds) && item.secondaryDepartmentIds.includes(currentActor.departmentId)));
  }
  const departments = state.data.departments || [];
  const employeeIds = new Set(employees.map((item) => item.id));
  const visibleDepartmentIds = new Set();
  employees.forEach((employee) => {
    let department = departments.find((item) => item.id === employee.departmentId);
    while (department) {
      visibleDepartmentIds.add(department.id);
      department = departments.find((item) => item.id === department.parentId);
    }
  });
  const visibleDepartments = policy().dataScope === "all"
    ? departments
    : departments.filter((item) => visibleDepartmentIds.has(item.id));
  const roots = visibleDepartments.filter((item) => !item.parentId || !visibleDepartments.some((dept) => dept.id === item.parentId));
  const departmentName = currentActor?.departmentName || (policy().dataScope === "all" ? "Toàn công ty" : "Phòng ban");
  $("#orgScope").textContent = ["manager", "deputy_manager", "employee"].includes(state.role) ? `${departmentName} · ${employees.length} nhân sự` : `${policy().label} · ${employees.length} nhân sự`;
  container.className = "org-directory org-tree";
  container.innerHTML = roots.length
    ? roots.map((department) => orgDepartmentNode(department, visibleDepartments, activeEmployees(state.data.employees).filter((employee) => employeeIds.has(employee.id)))).join("")
    : `<article class="org-card empty"><strong>Chưa có phòng ban trong phạm vi quản lý</strong><span>Dữ liệu nhân sự sẽ hiển thị khi hồ sơ được phân phòng ban.</span></article>`;
}

function orgDepartmentNode(department, departments, employees) {
  const children = departments
    .filter((item) => item.parentId === department.id)
    .sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "vi"));
  const members = employees
    .filter((item) => item.departmentId === department.id || (Array.isArray(item.secondaryDepartmentIds) && item.secondaryDepartmentIds.includes(department.id)));

  // Chỉ làm nổi bật các tài khoản có phân quyền quản lý
  const isManagerMember = (m) => ["director", "manager", "deputy_manager"].includes(m.systemRole);

  const managers = members.filter(isManagerMember);
  const managerIds = new Set(managers.map((m) => m.id));

  const roleWeight = (role) => {
    if (role === "director") return 3;
    if (role === "manager") return 2;
    if (role === "deputy_manager") return 1;
    return 0;
  };

  const membersSorted = [...members].sort((a, b) => {
    const weightA = roleWeight(a.systemRole);
    const weightB = roleWeight(b.systemRole);
    if (weightA !== weightB) return weightB - weightA; // Giảm dần (manager lên đầu)
    return String(a.fullName || "").localeCompare(String(b.fullName || ""), "vi");
  });

  const total = members.length + children.reduce((sum, child) => sum + orgDepartmentCount(child, departments, employees), 0);
  const pageSize = 3;
  const totalPages = Math.max(1, Math.ceil(membersSorted.length / pageSize));
  const currentPage = Math.min(Math.max(Number(state.orgPages[department.id] || 1), 1), totalPages);
  state.orgPages[department.id] = currentPage;
  const visibleMembers = membersSorted.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const managerNamesHtml = managers.length
    ? `<p class="org-manager-name"><span class="org-manager-label">Trưởng phòng</span>${managers.map((m) => m.fullName).join(" &amp; ")}</p>`
    : "";

  return `
    <article class="org-unit org-${department.type || "department"}">
      <div class="org-unit-head">
        <span>${department.type === "board" ? "Cấp cao nhất" : "Phòng ban"}</span>
        <h3>${department.name}</h3>
        <p class="org-member-count">${total} nhân sự</p>
      </div>
      ${membersSorted.length ? `<ul class="org-name-list">${visibleMembers.map((item) => orgMemberName(item, managerIds, department.id)).join("")}</ul>` : ""}
      ${membersSorted.length > pageSize ? orgMemberPager(department.id, currentPage, totalPages) : ""}
      ${children.length ? `<div class="org-unit-children">${children.map((child) => orgDepartmentNode(child, departments, employees)).join("")}</div>` : ""}
    </article>
  `;
}

function orgMemberName(item, managerIds, departmentId) {
  const isManager = managerIds instanceof Set ? managerIds.has(item.id) : false;
  const isConcurrent = item.departmentId !== departmentId;
  const roleText = item.position || policyLabel(item.systemRole || "employee");
  const concurrentText = isConcurrent ? ` <em style="font-size:0.85em; opacity:0.8">(Kiêm nhiệm)</em>` : "";
  return `<li class="${isManager ? "manager" : ""}" style="align-items: flex-start;">
    <div style="line-height:1.4">
      <div>
        ${isManager ? `<span class="org-star">★</span>` : ""}
        <strong>${item.fullName || "Chưa cập nhật"}</strong>${concurrentText}
      </div>
      <div style="font-size:0.85em; opacity:0.75; margin-top:2px;">${roleText}</div>
    </div>
  </li>`;
}

function orgMemberPager(departmentId, current, total) {
  return `
    <div class="org-member-pager">
      <button type="button" class="ghost" data-org-page="${departmentId}" data-org-delta="-1" ${current <= 1 ? "disabled" : ""}>Trước</button>
      <span>${current}/${total}</span>
      <button type="button" class="ghost" data-org-page="${departmentId}" data-org-delta="1" ${current >= total ? "disabled" : ""}>Sau</button>
    </div>
  `;
}

function orgDepartmentCount(department, departments, employees) {
  const own = employees.filter((item) => item.departmentId === department.id || (Array.isArray(item.secondaryDepartmentIds) && item.secondaryDepartmentIds.includes(department.id))).length;
  return own + departments
    .filter((item) => item.parentId === department.id)
    .reduce((sum, child) => sum + orgDepartmentCount(child, departments, employees), 0);
}

function renderEmployees() {
  const keyword = ($("#employeeSearch")?.value || "").toLowerCase().trim();
  const rows = scopedEmployees().filter((item) => `${item.code} ${item.fullName} ${item.departmentName} ${item.position}`.toLowerCase().includes(keyword));
  const page = pageRows("employees", rows, PAGE_SIZE);
  renderPager("#employeePager", "employees", page);
  const showSalary = ["hr_admin", "hr_staff", "director"].includes(state.role);
  const container = $("#employeeTable");
  container.className = "employee-directory";
  if (!rows.length) {
    container.innerHTML = `<article class="employee-record empty"><strong>Không tìm thấy nhân viên</strong><span>Thử đổi từ khóa tìm kiếm hoặc kiểm tra phạm vi phân quyền.</span></article>`;
    return;
  }
  container.innerHTML = page.rows.map((item) => employeeRecord(item, showSalary)).join("");
}

function employeeRecord(item, showSalary) {
  return `
    <article class="employee-record">
      <div class="employee-identity">
        <span class="employee-code">${item.code}</span>
        <strong>${item.fullName}</strong>
      </div>
      <div class="employee-info-grid">
        <span class="employee-kv"><b>Phòng ban</b>${item.departmentName || "Chưa phân phòng"}</span>
        <span class="employee-kv"><b>Điện thoại</b>${item.phone || "Chưa cập nhật"}</span>
        <span class="employee-kv"><b>Email công ty</b>${item.email || "Chưa cập nhật"}</span>
        <span class="employee-kv"><b>Tình trạng</b>${badge(item.status, item.status === "Đang làm" ? "ok" : "warn")}</span>
      </div>
      <div class="employee-actions compact">
        <button class="ghost" type="button" data-employee-detail="${item.id}">Chi tiết</button>
      </div>
    </article>
  `;
}

function employeeDetailValue(label, value) {
  return `<span class="employee-kv detail-kv"><b>${label}:</b> ${value || "Chưa cập nhật"}</span>`;
}

function employeeSkills(item) {
  const source = `${item.jobDescription || ""} ${item.cvSummary || ""} ${item.position || ""}`.toLowerCase();
  const skills = [];
  [
    ["Dịch vụ khách hàng", "khách hàng"],
    ["Vận hành", "vận hành"],
    ["Báo cáo", "báo cáo"],
    ["Tuyển dụng", "tuyển dụng"],
    ["Đào tạo", "đào tạo"],
    ["Quản lý đội nhóm", "quản lý"],
    ["Hành chính nhân sự", "nhân sự"],
    ["Kinh doanh", "kinh doanh"],
  ].forEach(([label, keyword]) => {
    if (source.includes(keyword)) skills.push(label);
  });
  if (!skills.length && item.position) skills.push(item.position);
  return skills.slice(0, 6).map((skill) => `<span class="badge ok">${skill}</span>`).join("");
}

function employeeDetailPanel(item) {
  const allowanceTotal = ["allowanceTransport", "allowanceMeal", "allowancePhone", "allowanceUniform", "allowanceHazard", "allowanceResponsibility", "allowanceOther"]
    .reduce((sum, key) => sum + Number(item[key] || 0), 0);
  const classifiedAllowance = Number(item.allowanceTaxable || 0) + Number(item.allowanceNonTaxable || 0);
  const payrollAllowance = classifiedAllowance > 0 ? classifiedAllowance : allowanceTotal;
  const configuredGross = Number(item.baseSalary || 0) + Number(item.kpiAmount || 0) + payrollAllowance + Number(item.bonusAmount || 0) + Number(item.commissionAmount || 0);
  const latestPayroll = (state.data.payrollRecords || []).find((row) => row.employeeId === item.id);
  const allAttendanceRows = (state.data.attendanceLogs || [])
    .filter((row) => row.employeeId === item.id)
    .slice()
    .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  const roleLabel = policyLabel(item.systemRole || "employee");
  const contract = contractBadge(item);
  const tab = state.employeeDetailTab;
  if (tab === "salary" && !canViewCompensation(item.id)) {
    return `<section class="detail-section"><h3>Lương & phụ cấp</h3><p>Vai trò hiện tại không có quyền xem thông tin lương của nhân viên này.</p></section>`;
  }
  if (tab === "job") {
    return `
      <div class="employee-detail-grid">
        ${employeeDetailValue("Chức vụ", item.position || item.level)}
        ${employeeDetailValue("Phòng ban", item.departmentName)}
        ${employeeDetailValue("Lịch làm", item.workDaysLabel)}
        ${employeeDetailValue("Ca làm", item.shiftLabel)}
      </div>
      <section class="detail-section">
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <h3>Checklist công việc (KPI)</h3>
          ${(["hr_admin", "hr_staff", "director", "manager", "deputy_manager"].includes(state.role)) ? `<button class="ghost" type="button" onclick="editJobChecklist('${item.id}')">Chỉnh sửa Checklist</button>` : ''}
        </div>
        ${(item.jobChecklist || []).length > 0 ? 
          `<table class="table" style="margin-top: 8px;">
            <thead><tr><th>Công việc</th><th style="width:100px; text-align:right;">Trọng số</th></tr></thead>
            <tbody>
              ${(item.jobChecklist || []).map(t => `<tr><td>${t.task}</td><td style="text-align:right;">${t.weight}%</td></tr>`).join("")}
            </tbody>
          </table>`
          : `<p>Chưa thiết lập checklist công việc.</p>`
        }
      </section>
      <section class="detail-section"><h3>CV apply khi phỏng vấn</h3><p>${item.cvSummary || "Chưa lưu tóm tắt CV ứng tuyển."}</p></section>
      <section class="detail-section"><h3>Phân tích kỹ năng</h3><div class="skill-tags">${employeeSkills(item) || "<span>Chưa đủ dữ liệu để phân tích.</span>"}</div></section>
    `;
  }
  if (tab === "salary") {
    return `
      <div class="employee-detail-grid">
        ${employeeDetailValue("Gross dự kiến", money.format(configuredGross))}
        ${employeeDetailValue("Loại lương", salaryTypeLabel(item.salaryType))}
        ${employeeDetailValue("Ngày công chuẩn/tháng", standardWorkDaysForEmployee(item))}
        ${employeeDetailValue("Thử việc", item.probationStartDate && item.probationEndDate ? `${formatDate(item.probationStartDate)} - ${formatDate(item.probationEndDate)}` : "Không áp dụng")}
        ${employeeDetailValue("% lương thử việc", item.probationStartDate && item.probationEndDate ? `${Number(item.probationSalaryPercent || 85)}%` : "")}
        ${employeeDetailValue("Lương cơ bản", money.format(Number(item.baseSalary || 0)))}
        ${employeeDetailValue("KPI cố định", money.format(Number(item.kpiAmount || 0)))}
        ${employeeDetailValue("Tổng phụ cấp", money.format(payrollAllowance))}
        ${employeeDetailValue("Phụ cấp chịu thuế", money.format(Number(item.allowanceTaxable || (classifiedAllowance > 0 ? 0 : allowanceTotal))))}
        ${employeeDetailValue("Phụ cấp không chịu thuế", money.format(Number(item.allowanceNonTaxable || 0)))}
        ${employeeDetailValue("Phụ cấp xăng xe", money.format(Number(item.allowanceTransport || 0)))}
        ${employeeDetailValue("Phụ cấp ăn trưa", money.format(Number(item.allowanceMeal || 0)))}
        ${employeeDetailValue("Phụ cấp điện thoại", money.format(Number(item.allowancePhone || 0)))}
        ${employeeDetailValue("Phụ cấp trang phục", money.format(Number(item.allowanceUniform || 0)))}
        ${employeeDetailValue("Phụ cấp độc hại", money.format(Number(item.allowanceHazard || 0)))}
        ${employeeDetailValue("Mức lương đóng BHXH", money.format(Number(item.insuranceSalary || item.baseSalary || 0)))}
        ${employeeDetailValue("Tỷ lệ BH", `${Number(item.socialInsurancePercent ?? 8)}% + ${Number(item.healthInsurancePercent ?? 1.5)}% + ${Number(item.unemploymentInsurancePercent ?? 1)}%`)}
        ${employeeDetailValue("Số người phụ thuộc", Number(item.numberOfDependents || 0))}
        ${employeeDetailValue("Vùng lương tối thiểu", item.minimumWageRegion ? `Vùng ${item.minimumWageRegion}` : "Chưa chọn")}
        ${employeeDetailValue("Cam kết thuế thử việc", String(item.pitCommitmentAvailable) === "true" || item.pitCommitmentAvailable === true ? "Có" : "Không")}
        ${employeeDetailValue("Thuế TNCN tham khảo", money.format(Number(item.personalIncomeTax || 0)))}
        ${employeeDetailValue("Tạm ứng", money.format(Number(item.advancePayment || 0)))}
        ${employeeDetailValue("Khấu trừ khác", money.format(Number(item.otherDeduction || 0)))}
        ${employeeDetailValue("Tăng ca đã duyệt tháng gần nhất", money.format(Number(latestPayroll?.overtimePay || 0)))}
        ${employeeDetailValue("Đơn giá trực đêm", money.format(Number(item.nightShiftRate || 0)) + "/giờ")}
        ${employeeDetailValue("Trực đêm đã duyệt tháng gần nhất", money.format(Number(latestPayroll?.nightShiftPay || 0)))}
      </div>
      <section class="detail-section"><h3>Bảng lương gần nhất</h3><p>${latestPayroll ? `${latestPayroll.month || ""} · ${payrollStatusLabel(latestPayroll.status)} · OT ${Number(latestPayroll.overtimeHours || 0).toFixed(2)} giờ` : "Chưa có bảng lương."}</p></section>
      <section class="detail-section"><h3>Ghi chú phụ cấp</h3><p>${item.allowanceNote || "Theo chính sách hiện hành của Vitalia."}</p></section>
    `;
  }
  if (tab === "attendance") {
    if (!state.employeeAttendanceMonth) state.employeeAttendanceMonth = String(allAttendanceRows[0]?.date || new Date().toISOString().slice(0, 10)).slice(0, 7);
    const attendanceMonth = state.employeeAttendanceMonth;
    const attendanceRows = allAttendanceRows.filter((row) => String(row.date || "").startsWith(attendanceMonth));
    const totalLate = attendanceRows.reduce((sum, row) => sum + Number(row.lateMinutes || 0), 0);
    const approvedOt = (state.data.overtimeRequests || [])
      .filter((row) => row.employeeId === item.id && ["HR_CONFIRMED", "PAYROLL_READY", "PAYROLL_LOCKED"].includes(row.status))
      .filter((row) => String(row.date || "").startsWith(attendanceMonth))
      .reduce((sum, row) => sum + Number(row.hrConfirmedHours || row.hours || 0), 0);
    return `
      <div class="employee-detail-toolbar">
        <label>Tháng chấm công <input id="employeeAttendanceMonth" type="month" value="${attendanceMonth}" /></label>
      </div>
      <div class="employee-detail-grid">
        ${employeeDetailValue("Tổng log trong tháng", `${attendanceRows.length} dòng`)}
        ${employeeDetailValue("Đi muộn", `${totalLate} phút`)}
        ${employeeDetailValue("Tăng ca đã duyệt", `${Number(approvedOt.toFixed(2))} giờ`)}
      </div>
      <section class="detail-section">
        <h3>Log chấm công tháng ${attendanceMonth}</h3>
        <div class="attendance-mini-list">
          ${attendanceRows.length ? attendanceRows.map((row) => `
            <article>
              <strong>${formatDate(row.date)}</strong>
              <span>${row.checkIn || "--:--"} - ${row.checkOut || "--:--"} · ${row.mode || "WiFi"} · ${row.networkName || row.clientIp || ""}</span>
              <em>${attendanceSummary(row)}</em>
            </article>
          `).join("") : "<p>Chưa có log chấm công trong tháng này.</p>"}
        </div>
      </section>
    `;
  }
  if (tab === "settings") {
    const contractAction = policy().canManageContracts ? contractCell(item) : badge("Chỉ xem hợp đồng", "warn");
    const accountAction = policy().canManageEmployeeAccounts ? accountCell(item) : badge(roleLabel, "ok");
    const statusAction = policy().canManageEmployeeStatus ? employeeStatusActions(item) : badge(item.status, item.status === "Đang làm" ? "ok" : "warn");
    const deviceAction = policy().canManageDevices ? deviceCell(item) : (item.deviceRegistered ? badge("Đã đăng ký", "ok") : badge("Chưa đăng ký", "warn"));
    return `
      <div class="employee-detail-grid">
        ${employeeDetailValue("Phân quyền phần mềm", roleLabel)}
        ${employeeDetailValue("Loại tài khoản", item.accountType || "Nhân viên")}
        ${employeeDetailValue("Thiết bị chấm công", item.deviceRegistered ? "Đã đăng ký" : "Chưa đăng ký")}
        ${employeeDetailValue("Mật khẩu", item.password ? "Đã có mật khẩu" : "Chưa set mật khẩu")}
      </div>
      <div class="employee-settings-grid">
        <div class="employee-action-block"><b>Hợp đồng</b>${contractAction}</div>
        <div class="employee-action-block"><b>Trạng thái nhân viên</b>${statusAction}</div>
        <div class="employee-action-block"><b>Tài khoản</b>${accountAction}</div>
        <div class="employee-action-block"><b>Thiết bị WiFi</b>${deviceAction}</div>
      </div>
    `;
  }
  return `
    <div class="employee-detail-grid">
      ${employeeDetailValue("Mã nhân viên", item.code)}
      ${employeeDetailValue("Họ tên", item.fullName)}
      ${employeeDetailValue("Giới tính", genderLabel(item.gender))}
      ${employeeDetailValue("Số CCCD", item.identityNo || item.cccd)}
      ${employeeDetailValue("Ngày sinh", formatDate(item.dob))}
      ${employeeDetailValue("Điện thoại", item.phone)}
      ${employeeDetailValue("Email công ty", item.email)}
      ${employeeDetailValue("Học vấn", item.education)}
      ${employeeDetailValue("Chuyên ngành", item.major)}
      ${employeeDetailValue("Số CCHN", item.cchnNo)}
      ${employeeDetailValue("Ngày cấp", formatDate(item.cchnIssueDate))}
      ${employeeDetailValue("Ngày vào làm", formatDate(item.startDate))}
      ${employeeDetailValue("Hợp đồng", contract)}
      ${employeeDetailValue("Trạng thái", item.status)}
    </div>
  `;
}

function policyLabel(role) {
  return (policies[role] || policies.employee).label;
}

function genderLabel(value) {
  return { MALE: "Nam", FEMALE: "Nữ", OTHER: "Khác" }[value] || value || "";
}

function renderEmployeeDetail() {
  const modal = $("#employeeDetailModal");
  if (!modal || modal.hidden) return;
  const item = state.data.employees.find((employee) => employee.id === state.selectedEmployeeId);
  if (!item) {
    closeEmployeeDetail();
    return;
  }
  $("#employeeDetailName").textContent = item.fullName;
  $("#employeeDetailMeta").textContent = `${item.code} · ${item.departmentName || "Chưa phân phòng"} · ${item.position || "Chưa cập nhật chức vụ"}`;
  $all("[data-employee-tab]").forEach((button) => button.classList.toggle("active", button.dataset.employeeTab === state.employeeDetailTab));
  $("#employeeDetailBody").innerHTML = employeeDetailPanel(item);
}

function openEmployeeDetail(id) {
  state.selectedEmployeeId = id;
  state.employeeDetailTab = "personal";
  state.employeeAttendanceMonth = "";
  const modal = $("#employeeDetailModal");
  if (!modal) return;
  modal.hidden = false;
  document.body.classList.add("modal-open");
  renderEmployeeDetail();
}

function closeEmployeeDetail() {
  const modal = $("#employeeDetailModal");
  if (!modal) return;
  modal.hidden = true;
  state.selectedEmployeeId = "";
  document.body.classList.remove("modal-open");
}

function contractSearchText(item) {
  return [
    item.contractNo,
    item.title,
    item.employeeCode,
    item.employeeName,
    item.departmentName,
    item.position,
    item.contractLabel,
    item.statusLabel,
  ].join(" ").toLowerCase();
}

function renderContracts() {
  const container = $("#contractList");
  if (!container) return;
  const searchInput = $("#contractSearch");
  if (searchInput && searchInput.value !== state.contractSearch) searchInput.value = state.contractSearch;
  const employeeIds = scopedEmployeeIds();
  const keyword = state.contractSearch.trim().toLowerCase();
  const rows = (state.data.employeeContracts || [])
    .filter((item) => employeeIds.has(item.employeeId) && item.status !== "SUPERSEDED")
    .filter((item) => !keyword || contractSearchText(item).includes(keyword));
  const page = pageRows("contracts", rows, CARD_PAGE_SIZE);
  renderPager("#contractPager", "contracts", page);
  const title = $("#contractScope");
  if (title) title.textContent = state.role === "employee" ? "Tài khoản nhân viên" : `${rows.length} hợp đồng trong phạm vi`;
  if (!rows.length) {
    container.innerHTML = `<article class="contract-card empty"><strong>Không có hợp đồng phù hợp</strong><span>Thử tìm theo tên, mã nhân viên, phòng ban hoặc số hợp đồng.</span></article>`;
    return;
  }
  container.innerHTML = page.rows.map(contractCard).join("");
}

function contractCard(item) {
  const endDate = item.contractEndDate ? `Hết hạn ${formatDate(item.contractEndDate)}` : "Không xác định thời hạn";
  return `
    <article class="contract-card">
      <div class="contract-card-head">
        <div>
          <span class="employee-code">${item.contractNo || item.id}</span>
          <h3>${item.title}</h3>
          <p>${item.employeeCode || ""} · ${item.employeeName || ""} · ${item.departmentName || ""}</p>
        </div>
        <div class="contract-status-stack">
          ${badge(item.statusLabel || "Đã gửi nhân viên", "ok")}
          ${badge(item.contractLabel || "Hợp đồng", "contract")}
        </div>
      </div>
      <div class="contract-meta">
        <span><b>Ngày gửi</b>${formatDateTime(item.sentAt || item.createdAt)}</span>
        <span><b>Chức vụ</b>${item.position || "Chưa cập nhật"}</span>
        <span><b>Thời hạn</b>${endDate}</span>
      </div>
      <div class="contract-summary-actions">
        <span>${item.scanPdfUrl ? "Đã có file scan PDF hợp đồng." : "Chưa upload file scan PDF."}</span>
        <button class="ghost" type="button" data-contract-detail="${item.id}">Xem chi tiết</button>
      </div>
    </article>
  `;
}

function renderContractDetail() {
  const modal = $("#contractDetailModal");
  if (!modal || modal.hidden) return;
  const item = (state.data.employeeContracts || []).find((contract) => contract.id === state.selectedContractId);
  if (!item) {
    closeContractDetail();
    return;
  }
  const endDate = item.contractEndDate ? `Hết hạn ${formatDate(item.contractEndDate)}` : "Không xác định thời hạn";
  $("#contractDetailTitle").textContent = item.title || "Chi tiết hợp đồng";
  $("#contractDetailMeta").textContent = `${item.contractNo || item.id} · ${item.employeeCode || ""} · ${item.employeeName || ""}`;
  $("#contractDetailBody").innerHTML = `
    <div class="contract-meta">
      <span><b>Trạng thái</b>${item.statusLabel || item.status || "Đã gửi nhân viên"}</span>
      <span><b>Loại hợp đồng</b>${item.contractLabel || "Hợp đồng"}</span>
      <span><b>Thời hạn</b>${endDate}</span>
      <span><b>Phòng ban</b>${item.departmentName || "Chưa cập nhật"}</span>
      <span><b>Chức vụ</b>${item.position || "Chưa cập nhật"}</span>
      <span><b>Ngày gửi</b>${formatDateTime(item.sentAt || item.createdAt)}</span>
    </div>
    ${item.scanPdfUrl ? `<div class="contract-file-row"><button class="ghost" type="button" data-contract-pdf="${item.id}">Mở file scan PDF</button></div>` : `<div class="contract-file-row"><span class="badge warn">Chưa có file scan PDF</span></div>`}
    <div class="contract-document">${item.contentHtml || "<p>Chưa có nội dung hợp đồng.</p>"}</div>
  `;
}

function openContractDetail(id) {
  state.selectedContractId = id;
  const modal = $("#contractDetailModal");
  if (!modal) return;
  modal.hidden = false;
  document.body.classList.add("modal-open");
  renderContractDetail();
}

function closeContractDetail() {
  const modal = $("#contractDetailModal");
  if (!modal) return;
  modal.hidden = true;
  state.selectedContractId = "";
  document.body.classList.remove("modal-open");
}

async function openContractPdf(contractId) {
  const token = localStorage.getItem("hrmToken");
  const response = await fetch(apiEndpoint(`/api/contracts/${contractId}/scan`), {
    headers: { "Authorization": "Bearer " + token },
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Không mở được file scan PDF.");
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  window.open(url, "_blank", "noopener");
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function renderLeaves() {
  const employeeIds = scopedEmployeeIds();
  const keyword = (state.leaveSearch || "").trim().toLowerCase();
  // Hiển thị đơn của nhân viên trong scope HOẶC đơn mà manager này được chỉ định duyệt
  let rows = state.data.leaveRequests.filter((item) =>
    employeeIds.has(item.employeeId) ||
    (["manager", "deputy_manager"].includes(state.role) && item.managerId === state.actorId)
  );
  if (keyword) {
    rows = rows.filter((item) => [item.employeeName, item.departmentName, item.leaveTypeName, item.reason].join(" ").toLowerCase().includes(keyword));
  }
  // Sắp xếp: PENDING trước, APPROVED sau, còn lại xuống cuối — giúp HR thấy nút Thu hồi
  const statusOrder = (s) => s.startsWith("PENDING") ? 0 : s === "APPROVED" ? 1 : 2;
  rows = [...rows].sort((a, b) => statusOrder(a.status) - statusOrder(b.status) || (b.startDate || "").localeCompare(a.startDate || ""));
  const page = pageRows("leave", rows, CARD_PAGE_SIZE);

  renderPager("#leavePager", "leave", page);
  if (state.role === "employee") {
    renderTable("#leaveTable", ["Loại phép", "Thời gian", "Số ngày", "Trạng thái", "Lý do / phản hồi", "Thao tác"], page.rows.map((item) => [
      `<span class="badge" style="background:${hexToSoft(item.leaveColor)};color:${item.leaveColor}">${item.leaveTypeName}</span>`,
      `${formatDate(item.startDate)}<br>${formatDate(item.endDate)}`,
      item.days,
      badge(requestStatusLabel(item.status), statusTone(item.status)),
      compactRequestNote(item),
      leaveActions(item),
    ]));
    return;
  }
  if (["manager", "deputy_manager"].includes(state.role)) {
    renderTable("#leaveTable", ["Nhân viên", "Thời gian", "Số ngày", "Trạng thái", "Lý do / phản hồi", "Thao tác"], page.rows.map((item) => [
      `<strong>${item.employeeName}</strong><br><span>${item.leaveTypeName}</span>`,
      `${formatDate(item.startDate)}<br>${formatDate(item.endDate)}`,
      item.days,
      badge(requestStatusLabel(item.status), statusTone(item.status)),
      compactRequestNote(item),
      leaveActions(item),
    ]));
    return;
  }
  renderTable("#leaveTable", ["Nhân viên", "Nghỉ phép / Thao tác"], page.rows.map((item) => {
    const actions = leaveActions(item);
    const note = compactRequestNote(item);
    return [
      `<strong>${item.employeeName}</strong><br><span>${item.departmentName}</span>`,
      `<span class="badge" style="background:${hexToSoft(item.leaveColor)};color:${item.leaveColor}">${item.leaveTypeName}</span>` +
      `<span>${formatDate(item.startDate)} - ${formatDate(item.endDate)}</span>` +
      `<span>${item.days} ngày</span>` +
      `${badge(requestStatusLabel(item.status), statusTone(item.status))}` +
      (note ? `<span style="color:var(--muted);font-size:12px">${note}</span>` : "") +
      (actions ? `<div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap">${actions}</div>` : ""),
    ];
  }));
}

function renderAttendance() {
  const employeeIds = scopedEmployeeIds();
  const searchInput = $("#attendanceLogSearch");
  if (searchInput && searchInput.value !== state.attendanceSearch) searchInput.value = state.attendanceSearch;
  const keyword = state.attendanceSearch.trim().toLowerCase();
  let rows = state.data.attendanceLogs
    .filter((item) => employeeIds.has(item.employeeId))
    .filter((item) => {
      const text = [
        item.employeeName,
        item.departmentName,
        item.date,
        formatDate(item.date),
        item.checkIn,
        item.checkOut,
        item.clientIp,
        item.networkName,
        item.deviceId,
        item.mode,
        item.note,
      ].join(" ").toLowerCase();
      return !keyword || text.includes(keyword);
    })
    .sort((a, b) => `${b.date || ""} ${b.checkIn || ""}`.localeCompare(`${a.date || ""} ${a.checkIn || ""}`));
  if (state.role === "employee") {
    rows = rows.filter((item) => ["Chấm công Wifi", "HR nhập thủ công", "Trưởng phòng nhập thủ công"].includes(item.mode));
    const page = pageRows("attendance", rows, PAGE_SIZE);
    renderAttendancePager(page);
    renderTable("#attendanceTable", ["Ngày", "Vào", "Ra", "Công", "Nguồn", "Ghi chú"], page.rows.map((item) => [
      formatDate(item.date),
      item.checkIn,
      item.checkOut || "Chưa check-out",
      attendanceSummary(item),
      item.mode === "Chấm công Wifi" ? badge("WiFi", "ok") : badge("Quản lý ghi nhận", "warn"),
      `${item.note || ""}${attendanceSelfieLinks(item)}`,
    ]));
    return;
  }
  const page = pageRows("attendance", rows, PAGE_SIZE);
  renderAttendancePager(page);
  renderTable("#attendanceTable", ["Nhân viên", "Ngày", "Vào", "Ra", "Công", "Mạng/IP", "Thiết bị", "Phương thức", "Ghi chú"], page.rows.map((item) => [
    `<strong>${item.employeeName}</strong><br><span>${item.departmentName}</span>`,
    formatDate(item.date),
    item.checkIn,
    item.checkOut || "Chưa check-out",
    attendanceSummary(item),
    item.networkName ? `${item.networkName}<br><span>${item.clientIp || ""}</span>` : (item.clientIp || `${item.gpsDistanceMeters || 0}m`),
    item.deviceId ? `${String(item.deviceId).slice(0, 12)}...` : "",
    item.mode,
    `${item.note || ""}${attendanceSelfieLinks(item)}`,
  ]));
}

function exportAttendanceExcel() {
  const employeeIds = scopedEmployeeIds();
  const monthFilter = ($("#attendanceExportMonth")?.value || "").trim();
  if (!monthFilter) {
    alert("Vui lòng chọn tháng cần xuất (ô Tháng bên cạnh nút).");
    return;
  }
  const rows = (state.data.attendanceLogs || [])
    .filter((item) => employeeIds.has(item.employeeId))
    .filter((item) => String(item.date || "").startsWith(monthFilter));
  if (!rows.length) {
    alert(`Không có log chấm công cho tháng ${monthFilter}.`);
    return;
  }
  const groups = new Map();
  rows.forEach((item) => {
    const key = item.employeeCode || item.employeeId || "N/A";
    if (!groups.has(key)) {
      groups.set(key, {
        code: item.employeeCode || "",
        name: item.employeeName || "",
        department: item.departmentName || "",
        logs: [],
      });
    }
    groups.get(key).logs.push(item);
  });
  const sortedGroups = [...groups.values()].sort((a, b) => String(a.code).localeCompare(String(b.code), "vi", { numeric: true }));
  sortedGroups.forEach((g) => {
    g.logs.sort((a, b) => {
      const byDate = String(a.date || "").localeCompare(String(b.date || ""));
      if (byDate !== 0) return byDate;
      return String(a.checkIn || "").localeCompare(String(b.checkIn || ""));
    });
  });
  const esc = (v) => String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const headers = ["Ngày", "Giờ vào", "Giờ ra", "Công", "Mạng WiFi", "IP", "Thiết bị", "Phương thức", "Ghi chú"];
  let bodyHtml = "";
  sortedGroups.forEach((g) => {
    bodyHtml += `<tr><td colspan="${headers.length}" style="background:#0A3D3A;color:#fff;font-weight:bold;font-size:13px">${esc(g.code)} — ${esc(g.name)}${g.department ? " · " + esc(g.department) : ""}</td></tr>`;
    bodyHtml += `<tr>${headers.map((h) => `<th style="background:#F5CE2B;color:#0A3D3A;font-weight:bold">${esc(h)}</th>`).join("")}</tr>`;
    g.logs.forEach((item) => {
      const summary = typeof attendanceSummary === "function" ? String(attendanceSummary(item) || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : "";
      const cells = [
        item.date || "",
        item.checkIn || "",
        item.checkOut || "",
        summary,
        item.networkName || "",
        item.clientIp || "",
        item.deviceId || "",
        item.mode || "",
        (item.note || "").replace(/[\r\n]+/g, " "),
      ];
      bodyHtml += `<tr>${cells.map((c) => `<td style="mso-number-format:'@'">${esc(c)}</td>`).join("")}</tr>`;
    });
    bodyHtml += `<tr><td colspan="${headers.length}" style="height:6px;background:#ffffff"></td></tr>`;
  });
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="UTF-8"><!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>ChamCong_${esc(monthFilter)}</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]--></head>
<body><table border="1" style="border-collapse:collapse"><tbody>${bodyHtml}</tbody></table></body></html>`;
  const bom = "﻿";
  const blob = new Blob([bom + html], { type: "application/vnd.ms-excel;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `ChamCong_${monthFilter}.xls`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportEvaluationsExcel() {
  const monthFilter = ($("#evaluationExportMonth")?.value || "").trim();
  if (!monthFilter) {
    alert("Vui lòng chọn tháng cần xuất Excel đánh giá (ô Tháng bên cạnh nút).");
    return;
  }
  const d = state.data || {};
  const empMap = {};
  (d.employees || []).forEach((e) => { empMap[e.id] = e; });
  const deptMap = {};
  (d.departments || []).forEach((dp) => { deptMap[dp.id] = dp.name; });
  const statusLabel = {
    PENDING_EMPLOYEE: "Chờ NV tự chấm",
    PENDING_MANAGER: "Chờ QL chấm",
    COMPLETED: "Hoàn tất",
  };
  const rows = (d.performanceEvaluations || []).filter((ev) => String(ev.month || "") === monthFilter);
  if (!rows.length) {
    alert(`Không có phiếu đánh giá nào cho tháng ${monthFilter}.`);
    return;
  }
  const groups = new Map();
  rows.forEach((ev) => {
    const emp = empMap[ev.employeeId] || {};
    const deptId = emp.departmentId || "";
    const deptName = deptMap[deptId] || "(Không rõ phòng ban)";
    if (!groups.has(deptId)) groups.set(deptId, { name: deptName, items: [] });
    groups.get(deptId).items.push({ ev, emp });
  });
  const sortedGroups = [...groups.values()].sort((a, b) => String(a.name).localeCompare(String(b.name), "vi"));
  sortedGroups.forEach((g) => {
    g.items.sort((a, b) => String(a.emp.code || "").localeCompare(String(b.emp.code || ""), "vi", { numeric: true }));
  });
  const esc = (v) => String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const fmt = (v) => (typeof v === "number" ? Number(v).toFixed(2) : (v || ""));
  const headers = ["Mã NV", "Họ tên", "Chức vụ", "Trạng thái", "Điểm NV", "Điểm QL", "Điểm cuối", "Xếp loại", "Người chấm", "Ngày cập nhật"];
  let bodyHtml = "";
  let totalEmp = 0, totalCompleted = 0, sumFinal = 0;
  sortedGroups.forEach((g) => {
    bodyHtml += `<tr><td colspan="${headers.length}" style="background:#0A3D3A;color:#fff;font-weight:bold;font-size:13px">${esc(g.name)} · ${g.items.length} NV</td></tr>`;
    bodyHtml += `<tr>${headers.map((h) => `<th style="background:#F5CE2B;color:#0A3D3A;font-weight:bold">${esc(h)}</th>`).join("")}</tr>`;
    let deptCompleted = 0, deptSumFinal = 0;
    g.items.forEach(({ ev, emp }) => {
      totalEmp++;
      const mgr = empMap[ev.managerId];
      const cells = [
        emp.code || "",
        emp.fullName || "",
        emp.position || "",
        statusLabel[ev.status] || ev.status || "",
        fmt(ev.employeeTotalScore),
        fmt(ev.managerTotalScore),
        fmt(ev.finalScore),
        ev.systemRemark || "",
        mgr ? `${mgr.code} — ${mgr.fullName}` : "",
        (ev.updatedAt || ev.createdAt || "").slice(0, 19).replace("T", " "),
      ];
      if (ev.status === "COMPLETED") {
        totalCompleted++;
        deptCompleted++;
        sumFinal += Number(ev.finalScore) || 0;
        deptSumFinal += Number(ev.finalScore) || 0;
      }
      bodyHtml += `<tr>${cells.map((c, i) => {
        const align = (i >= 4 && i <= 6) ? "text-align:right;" : "";
        return `<td style="mso-number-format:'@';${align}">${esc(c)}</td>`;
      }).join("")}</tr>`;
    });
    const deptAvg = deptCompleted > 0 ? (deptSumFinal / deptCompleted).toFixed(2) : "—";
    bodyHtml += `<tr><td colspan="${headers.length}" style="background:#f3f4f6;font-style:italic;font-size:11px">Trung bình điểm cuối (phòng này): <b>${esc(deptAvg)}</b> · Hoàn tất: ${deptCompleted}/${g.items.length}</td></tr>`;
    bodyHtml += `<tr><td colspan="${headers.length}" style="height:6px;background:#ffffff"></td></tr>`;
  });
  const overallAvg = totalCompleted > 0 ? (sumFinal / totalCompleted).toFixed(2) : "—";
  bodyHtml =
    `<tr><td colspan="${headers.length}" style="background:#10233f;color:#fff;font-weight:bold;font-size:14px;text-align:center">TỔNG KẾT ĐÁNH GIÁ NĂNG LỰC — THÁNG ${esc(monthFilter)}</td></tr>` +
    `<tr><td colspan="${headers.length}" style="background:#e5e7eb;font-size:12px;text-align:center">Tổng số phiếu: <b>${totalEmp}</b> · Đã hoàn tất: <b>${totalCompleted}</b> · Điểm cuối trung bình (toàn công ty): <b>${esc(overallAvg)}</b></td></tr>` +
    `<tr><td colspan="${headers.length}" style="height:6px;background:#ffffff"></td></tr>` +
    bodyHtml;
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="UTF-8"><!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>DanhGia_${esc(monthFilter)}</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]--></head>
<body><table border="1" style="border-collapse:collapse"><tbody>${bodyHtml}</tbody></table></body></html>`;
  const bom = "﻿";
  const blob = new Blob([bom + html], { type: "application/vnd.ms-excel;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `DanhGiaNangLuc_${monthFilter}.xls`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function attendanceSelfieLinks(item) {
  const links = [];
  if (item.checkInSelfieUrl) links.push(`<a class="inline-link" href="${item.checkInSelfieUrl}" target="_blank" rel="noopener">Ảnh vào</a>`);
  if (item.checkOutSelfieUrl) links.push(`<a class="inline-link" href="${item.checkOutSelfieUrl}" target="_blank" rel="noopener">Ảnh ra</a>`);
  return links.length ? `<div class="selfie-log-links">${links.join(" · ")}</div>` : "";
}

function renderAttendancePager(page) {
  const panelMeta = $("#attendanceLogCount");
  if (panelMeta) panelMeta.textContent = page.totalRows ? `${page.totalRows} log` : "Chưa có log";
  renderPager("#attendanceDayPager", "attendance", page);
}

function renderDeviceRequests() {
  const panel = $("#deviceRequestPanel");
  if (!panel) return;
  const canManage = policy().canManageDevices;
  panel.hidden = !canManage;
  if (!canManage) return;
  const rows = (state.data.deviceRequests || []).filter((item) => item.status === "PENDING");
  $("#deviceRequestCount").textContent = `${rows.length} yêu cầu`;
  renderTable("#deviceRequestTable", ["Nhân viên", "Thiết bị", "IP", "Thời gian", "Thao tác"], rows.map((item) => [
    `<strong>${item.employeeCode || ""} - ${item.employeeName || ""}</strong><br><span>${item.departmentName || ""}</span>`,
    `${String(item.deviceId || "").slice(0, 18)}...<br><span>${item.userAgent ? escapeText(item.userAgent).slice(0, 80) : ""}</span>`,
    item.requestIp || "",
    formatDateTime(item.createdAt),
    `<button class="ghost" data-device-request-action="approve" data-id="${item.id}">Duyệt</button><button class="danger" data-device-request-action="reject" data-id="${item.id}">Từ chối</button>`,
  ]));
}

function renderCompanyNetworks() {
  const panel = $("#companyNetworkPanel");
  if (!panel) return;
  const canManage = policy().canManageEmployees || hasSystemAdminRole();
  panel.hidden = !canManage;
  if (!canManage) return;
  const rows = state.data?.companyNetworks || [];
  renderTable("#companyNetworkTable", ["Tên WiFi", "Địa chỉ IP", "Thao tác"], rows.map((item) => [
    item.name || "",
    item.ip || "",
    `<button class="danger" data-network-delete="${item.id}">Xóa</button>`
  ]));
}

function hasSystemAdminRole() {
  return ["hr_admin", "hr_staff"].includes(state.role);
}

function renderDeviceRegistry() {
  const panel = $("#deviceRegistryPanel");
  if (!panel) return;
  const canManage = policy().canManageDevices;
  panel.hidden = !canManage;
  if (!canManage) return;
  const searchInput = $("#deviceRegistrySearch");
  if (searchInput && searchInput.value !== state.deviceSearch) searchInput.value = state.deviceSearch;
  const keyword = state.deviceSearch.trim().toLowerCase();
  const pendingRequests = (state.data.deviceRequests || []).filter((item) => item.status === "PENDING");
  const pendingByEmployee = new Map(pendingRequests.map((item) => [item.employeeId, item]));
  const employeeRows = activeEmployees(state.data.employees)
    .map((employee) => ({ type: "employee", employee, pendingRequest: pendingByEmployee.get(employee.id) }));
  const orphanPendingRows = pendingRequests
    .filter((request) => !state.data.employees.some((employee) => employee.id === request.employeeId))
    .map((request) => ({ type: "pending", pendingRequest: request }));
  const rows = [...orphanPendingRows, ...employeeRows]
    .filter(({ employee, pendingRequest }) => {
      const text = [
        employee?.code,
        employee?.fullName,
        employee?.departmentName,
        employee?.deviceFingerprint,
        pendingRequest?.employeeCode,
        pendingRequest?.employeeName,
        pendingRequest?.departmentName,
        pendingRequest?.deviceId || pendingRequest?.fingerprint,
        pendingRequest?.requestIp,
        pendingRequest?.userAgent,
      ].join(" ").toLowerCase();
      return !keyword || text.includes(keyword);
    })
    .sort((a, b) => {
      if (a.type !== b.type) return a.type === "pending" ? -1 : 1;
      return String(a.employee?.code || a.pendingRequest?.employeeCode || "").localeCompare(String(b.employee?.code || b.pendingRequest?.employeeCode || ""));
    });
  const registeredCount = rows.filter(({ employee }) => employee?.deviceFingerprint || employee?.deviceRegisteredAt).length;
  const pendingCount = pendingRequests.length;
  const page = pageRows("devices", rows, PAGE_SIZE);
  $("#deviceRegistryCount").textContent = `${registeredCount}/${rows.length} đã đăng ký · ${pendingCount} chờ duyệt`;
  renderPager("#deviceRegistryPager", "devices", page);
  renderTable("#deviceRegistryTable", ["Nhân viên", "Trạng thái", "Thiết bị", "Thời gian / IP", "Thao tác"], page.rows.map(({ employee: item, pendingRequest }) => {
    const registered = item?.deviceFingerprint || item?.deviceRegisteredAt;
    if (pendingRequest) {
      const deviceId = pendingRequest.deviceId || pendingRequest.fingerprint || "";
      return [
        `<strong>${item?.code || pendingRequest.employeeCode || ""} - ${item?.fullName || pendingRequest.employeeName || ""}</strong><br><span>${item?.departmentName || pendingRequest.departmentName || "Chưa phân phòng"}</span>`,
        badge("Chờ duyệt", "warn"),
        `${String(deviceId).slice(0, 24)}...<br><span>${pendingRequest.userAgent ? escapeText(pendingRequest.userAgent).slice(0, 80) : ""}</span>`,
        `${formatDateTime(pendingRequest.createdAt)}<br><span>${pendingRequest.requestIp || ""}</span>`,
        `<button class="ghost" data-device-request-action="approve" data-id="${pendingRequest.id}">Duyệt</button><button class="danger" data-device-request-action="reject" data-id="${pendingRequest.id}">Từ chối</button>`,
      ];
    }
    return [
      `<strong>${item.code} - ${item.fullName}</strong><br><span>${item.departmentName || "Chưa phân phòng"}</span>`,
      registered ? badge("Đã đăng ký", "ok") : badge("Chưa đăng ký", "warn"),
      item.deviceFingerprint ? `${String(item.deviceFingerprint).slice(0, 24)}...` : "Chưa có fingerprint",
      item.deviceRegisteredAt ? formatDateTime(item.deviceRegisteredAt) : "",
      registered
        ? `<button class="danger" data-device-reset="${item.id}">Reset thiết bị</button>`
        : `<span class="muted-text">Chờ nhân viên đăng ký</span>`,
    ];
  }));
}

function applyOvertimeFilters(rows) {
  const f = state.overtimeFilter || {};
  const keyword = (state.overtimeSearch || "").trim().toLowerCase();
  return rows.filter((item) => {
    if (keyword && ![item.employeeName, item.departmentName, item.reason, item.task].filter(Boolean).join(" ").toLowerCase().includes(keyword)) return false;
    if (f.dept) {
      const emp = (state.data?.employees || []).find((e) => e.id === item.employeeId);
      if (!emp || emp.departmentId !== f.dept) return false;
    }
    if (f.type && item.dayType !== f.type) return false;
    if (f.from && String(item.date || "") < f.from) return false;
    if (f.to && String(item.date || "") > f.to) return false;
    return true;
  });
}

function populateOvertimeDeptFilter() {
  const sel = $("#overtimeFilterDept");
  if (!sel) return;
  const employeeIds = scopedEmployeeIds();
  const inScope = (state.data?.employees || []).filter((e) => employeeIds.has(e.id));
  const deptIds = new Set(inScope.map((e) => e.departmentId).filter(Boolean));
  const depts = (state.data?.departments || []).filter((d) => deptIds.has(d.id));
  depts.sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "vi"));
  const current = sel.value || "";
  sel.innerHTML = `<option value="">Tất cả phòng ban</option>` + depts.map((d) => `<option value="${d.id}">${escapeHtml(d.name)}</option>`).join("");
  sel.value = current;
}

function overtimeBulkSelectables(rows) {
  // Đơn có thể bulk-duyệt bởi role hiện tại: SUBMITTED/PENDING/PENDING_MANAGER và có thao tác hiển thị
  if (!policy().canApproveOvertime) return [];
  if (!["manager", "deputy_manager", "director"].includes(state.role)) return [];
  return rows.filter((item) => {
    if (!["SUBMITTED", "PENDING", "PENDING_MANAGER"].includes(item.status)) return false;
    if (item.employeeId === state.actorId) return false;
    if (["manager", "deputy_manager"].includes(state.role) && item.managerId && item.managerId !== state.actorId) return false;
    return true;
  });
}

function updateOvertimeBulkBar(selectableRowsOnPage) {
  const bar = $("#overtimeBulkBar");
  const isHR = ["hr_admin", "hr_staff"].includes(state.role);
  if (!bar) return;
  if (isHR || !selectableRowsOnPage.length) { bar.style.display = "none"; return; }
  bar.style.display = "flex";
  const sel = state.overtimeSelected || new Set();
  const selCount = selectableRowsOnPage.filter((r) => sel.has(r.id)).length;
  const cntEl = $("#overtimeSelectedCount");
  if (cntEl) cntEl.textContent = `Đã chọn: ${selCount}/${selectableRowsOnPage.length} trang này`;
  const allBtn = $("#overtimeSelectAll");
  if (allBtn) allBtn.checked = selCount > 0 && selCount === selectableRowsOnPage.length;
  const canAct = selCount > 0;
  const btnA = $("#overtimeBulkApproveBtn");
  const btnR = $("#overtimeBulkRejectBtn");
  if (btnA) { btnA.disabled = !canAct; btnA.textContent = canAct ? `Duyệt ${selCount} đơn đã chọn` : "Duyệt đã chọn"; }
  if (btnR) { btnR.disabled = !canAct; btnR.textContent = canAct ? `Từ chối ${selCount} đơn đã chọn` : "Từ chối đã chọn"; }
}

function renderOvertime() {
  populateOvertimeDeptFilter();
  if (!state.overtimeSelected) state.overtimeSelected = new Set();
  const employeeIds = scopedEmployeeIds();
  let rows = state.data.overtimeRequests.filter((item) => employeeIds.has(item.employeeId));
  rows = applyOvertimeFilters(rows);
  const isManagerLike = ["manager", "deputy_manager"].includes(state.role);
  const isHR = ["hr_admin", "hr_staff"].includes(state.role);
  const groupByEmp = (state.overtimeFilter?.groupByEmp) && !["employee"].includes(state.role);

  // Hiện/ẩn filter bar (chỉ role có thể duyệt mới cần)
  const filterBar = $("#overtimeFilters");
  if (filterBar) filterBar.style.display = (policy().canApproveOvertime && state.role !== "employee") ? "flex" : "none";

  if (state.role === "employee") {
    const page = pageRows("overtime", rows, CARD_PAGE_SIZE);
    renderPager("#overtimePager", "overtime", page);
    renderTable("#overtimeTable", ["Ngày", "Thời gian", "Giờ", "Lý do", "Trạng thái", "Phản hồi"], page.rows.map((item) => [
      `${formatDate(item.date)}<br><span class="badge muted">${dayTypeLabel(item.dayType)}</span>`,
      `${item.startTime} - ${item.endTime}`,
      item.hours,
      item.reason || "",
      badge(overtimeStatusLabel(item.status), statusTone(item.status)),
      compactRequestNote(item) || overtimeStepLabel(item.status),
    ]));
    updateOvertimeBulkBar([]);
    return;
  }

  // GỘP THEO NV
  if (groupByEmp) {
    const groups = new Map();
    rows.forEach((item) => {
      const key = item.employeeId || item.employeeName || "unknown";
      if (!groups.has(key)) groups.set(key, { employeeId: item.employeeId, name: item.employeeName || "Nhân viên", dept: item.departmentName || "", items: [] });
      groups.get(key).items.push(item);
    });
    const groupRows = [...groups.values()].sort((a, b) => String(a.name).localeCompare(String(b.name), "vi"));
    const page = pageRows("overtime", groupRows, 30);
    renderPager("#overtimePager", "overtime", page);
    const header = isHR
      ? ["NV / Phòng ban", "Số đơn", "Tổng giờ", "Phân bố trạng thái"]
      : ["", "NV / Phòng ban", "Số đơn", "Tổng giờ", "Phân bố trạng thái", "Thao tác"];
    renderTable("#overtimeTable", header, page.rows.map((g) => {
      const totalH = g.items.reduce((s, it) => s + (Number(it.hours) || 0), 0);
      const stat = g.items.reduce((a, it) => { a[it.status] = (a[it.status] || 0) + 1; return a; }, {});
      const statBadges = Object.entries(stat).map(([k, v]) => `${badge(overtimeStatusLabel(k) + " ×" + v, statusTone(k))}`).join(" ");
      const pendingIds = g.items.filter((it) => ["SUBMITTED", "PENDING", "PENDING_MANAGER"].includes(it.status)).map((it) => it.id);
      const canBulkThisGroup = isManagerLike && pendingIds.length > 0;
      const row = [
        `<strong>${escapeHtml(g.name)}</strong><br><span>${escapeHtml(g.dept)}</span>`,
        g.items.length,
        totalH.toFixed(2) + " giờ",
        statBadges,
      ];
      if (!isHR) {
        row.unshift(""); // no checkbox for group row
        row.push(canBulkThisGroup
          ? `<button class="ghost" data-overtime-group-approve="${pendingIds.join(',')}">Duyệt ${pendingIds.length} đơn còn chờ</button>`
          : `<button class="ghost" data-overtime-expand="${escapeHtml(g.employeeId || '')}">Xem chi tiết</button>`);
      }
      return row;
    }));
    updateOvertimeBulkBar([]);
    return;
  }

  // BẢNG CHI TIẾT (compact)
  const page = pageRows("overtime", rows, 30);
  renderPager("#overtimePager", "overtime", page);
  const sel = state.overtimeSelected;
  const bulkable = overtimeBulkSelectables(page.rows);
  const bulkableIds = new Set(bulkable.map((r) => r.id));

  if (isHR) {
    // HR: không có cột thao tác, không checkbox
    renderTable("#overtimeTable", ["Nhân viên / Phòng", "Ngày / Loại", "Thời gian", "Giờ", "Trạng thái", "Lý do"], page.rows.map((item) => [
      `<strong>${escapeHtml(item.employeeName || "")}</strong><br><span>${escapeHtml(item.departmentName || "")}</span>`,
      `${formatDate(item.date)}<br><span class="badge muted">${dayTypeLabel(item.dayType)}</span>`,
      `${item.startTime || ""}–${item.endTime || ""}`,
      (Number(item.hours) || 0).toFixed(2),
      badge(overtimeStatusLabel(item.status), statusTone(item.status)),
      (item.reason || item.task || "") + (compactRequestNote(item) ? `<br><span class="muted-text">${compactRequestNote(item)}</span>` : ""),
    ]));
    updateOvertimeBulkBar([]);
    return;
  }

  // Manager/Director: thêm checkbox cột 1, thao tác cuối
  const headerCols = ["", "Nhân viên / Phòng", "Ngày / Loại", "Thời gian", "Giờ", "Trạng thái", "Lý do", "Thao tác"];
  renderTable("#overtimeTable", headerCols, page.rows.map((item) => {
    const checkable = bulkableIds.has(item.id);
    const checkbox = checkable
      ? `<input type="checkbox" class="ot-row-check" data-id="${item.id}" ${sel.has(item.id) ? "checked" : ""} />`
      : "";
    return [
      checkbox,
      `<strong>${escapeHtml(item.employeeName || "")}</strong><br><span>${escapeHtml(item.departmentName || "")}</span>`,
      `${formatDate(item.date)}<br><span class="badge muted">${dayTypeLabel(item.dayType)}</span>`,
      `${item.startTime || ""}–${item.endTime || ""}`,
      (Number(item.hours) || 0).toFixed(2),
      badge(overtimeStatusLabel(item.status), statusTone(item.status)),
      (item.reason || item.task || "") + (compactRequestNote(item) ? `<br><span class="muted-text">${compactRequestNote(item)}</span>` : ""),
      overtimeActions(item),
    ];
  }));
  updateOvertimeBulkBar(bulkable);
}

function escapeHtml(v) {
  return String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function renderNightShift() {
  const employeeIds = scopedEmployeeIds();
  let rows = (state.data.nightShiftRequests || []).filter((item) => employeeIds.has(item.employeeId));
  const tbody = $("#nightShiftTableBody");
  if (!tbody) return;
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;color:var(--muted)">Chưa có đơn trực đêm nào.</td></tr>`;
    return;
  }
  const p = policy();
  tbody.innerHTML = rows.map((item) => {
    const rawHours = item.hours || item.totalHours || "";
    const hours = rawHours !== "" ? Number(rawHours).toFixed(2) : "";
    const actions = nightShiftActions(item);
    return `<tr style="background: var(--card-bg, #ffffff); color: var(--ink, #21324a);">
      <td><strong style="color: var(--ink, #21324a);">${item.employeeName || ""}</strong><br><span style="color: var(--muted, #637083);">${item.departmentName || ""}</span></td>
      <td>${formatDate(item.date)}</td>
      <td>${item.startTime || ""} – ${item.endTime || ""}</td>
      <td>${hours ? hours + " giờ" : ""}</td>
      <td>${item.reason || item.task || ""}</td>
      <td>${badge(nightShiftStatusLabel(item.status), statusTone(item.status))}</td>
      <td>${actions}</td>
    </tr>`;
  }).join("");
}

function nightShiftStatusLabel(status) {
  return { SUBMITTED: "Chờ duyệt", PENDING: "Chờ duyệt", APPROVED: "Đã duyệt", MANAGER_APPROVED: "Trưởng phòng đã duyệt", HR_CONFIRMED: "HR xác nhận", REJECTED: "Từ chối", PAYROLL_READY: "Tính lương" }[status] || status || "";
}

function nightShiftActions(item) {
  if (!policy().canApproveOvertime) return "";
  const isOwnRequest = item.employeeId === state.actorId;
  const submitter = (state.data?.employees || []).find(e => e.id === item.employeeId);
  const isSubmitterManager = submitter?.systemRole === "manager";
  
  if (["SUBMITTED", "PENDING"].includes(item.status)) {
    // Không tự duyệt đơn của mình
    if (isOwnRequest) return "";

    // Nếu đơn của quản lý, chỉ giám đốc được duyệt
    if (isSubmitterManager && state.role !== "director") return "";
    
    // Nếu là trưởng phòng thì chỉ thấy nút duyệt cho nhân viên thuộc quyền quản lý của mình
    if (["manager", "deputy_manager"].includes(state.role) && item.managerId && item.managerId !== state.actorId) return "";

    return `<button class="ghost" data-nightshift-action="approve" data-id="${item.id}">Duyệt</button>
            <button class="danger" data-nightshift-action="reject" data-id="${item.id}">Từ chối</button>`;
  }
  if (item.status === "MANAGER_APPROVED" && ["hr_admin", "hr_staff"].includes(state.role)) {
    return `<button class="ghost" data-nightshift-action="confirm" data-id="${item.id}">HR xác nhận</button>
            <button class="danger" data-nightshift-action="reject" data-id="${item.id}">Từ chối</button>`;
  }
  return "";
}

function renderPayroll() {
  const employeeIds = state.role === "employee" && state.actorId ? new Set([state.actorId]) : scopedEmployeeIds();
  const monthInput = $("#payrollMonthFilter");
  if (monthInput && monthInput.value !== state.payrollMonth) monthInput.value = state.payrollMonth;
  renderPaidHolidayConfig();
  const rows = state.data.payrollRecords
    .filter((item) => employeeIds.has(item.employeeId))
    .filter((item) => {
      // Nhân viên và manager chỉ thấy bảng lương đã được HR gửi (không thấy bản Nháp)
      if (["employee", "manager", "deputy_manager"].includes(state.role)) {
        const s = (item.status || "");
        return s !== "Nháp" && s !== "Draft" && s !== "";
      }
      return true;
    })
    .filter((item) => !state.payrollMonth || item.month === state.payrollMonth)
    .filter((item) => {
      if (!state.payrollSearchQuery) return true;
      const q = state.payrollSearchQuery;
      return (item.employeeName || "").toLowerCase().includes(q) || 
             (item.departmentName || "").toLowerCase().includes(q) || 
             (item.employeeCode || "").toLowerCase().includes(q);
    });

  const bulkBtn = $("#bulkSendPayrollBtn");
  if (bulkBtn) {
    if (policy().canRunPayroll) {
      bulkBtn.style.display = "";
      const draftCount = rows.filter(item => item.status === "Nháp").length;
      bulkBtn.textContent = `Gửi hàng loạt cho nhân viên (${draftCount})`;
      bulkBtn.disabled = draftCount === 0;
    } else {
      bulkBtn.style.display = "none";
    }
  }
  const page = pageRows("payroll", rows);
  renderPager("#payrollPager", "payroll", page);
  renderPayrollQuickActions(rows);
  if (state.role === "employee" || ["manager", "deputy_manager"].includes(state.role)) {
    renderTable("#payrollTable", ["Tháng", "Lương", "Quy trình", "Thao tác", "Phản hồi"], page.rows.map((item) => {
      const additions = [
        item.overtimePay ? `OT ${money.format(item.overtimePay)}` : "",
        item.nightShiftPay ? `Trực đêm ${money.format(item.nightShiftPay)} (${Number(item.nightShiftHours || 0).toFixed(2)}h)` : "",
        item.bonus ? `Thưởng ${money.format(item.bonus)}` : "",
        item.commission ? `Hoa hồng ${money.format(item.commission)}` : "",
        item.allowance ? `Phụ cấp ${money.format(item.allowance)}` : ""
      ].filter(Boolean).join(" · ");
      return [
        item.month,
        `<strong>${money.format(item.net)}</strong><br><span>Gross ${money.format(item.gross)} · Khấu trừ ${money.format(Number(item.deduction || 0) + Number(item.insurance || 0) + Number(item.tax || 0))}</span><br><span>Công ${item.actualDays}/${item.workDays}${additions ? " · " + additions : ""}</span>`,
        payrollStatusBadge(item.status),
        payrollActions(item),
        payrollNotes(item),
      ];
    }));
    return;
  }
  if (state.role === "director") {
    renderTable("#payrollTable", ["Nhân viên", "Tháng", "Thực nhận", "Quy trình", "Thao tác", "Phản hồi"], page.rows.map((item) => [
      `<strong>${item.employeeName}</strong><br><span>${item.departmentName}</span>`,
      item.month,
      `<strong>${money.format(item.net)}</strong>`,
      payrollStatusBadge(item.status),
      payrollActions(item),
      payrollNotes(item),
    ]));
    return;
  }
  renderTable("#payrollTable", ["Nhân viên", "Tháng", "Công", "Các khoản cộng", "Các khoản trừ", "Thực nhận", "Quy trình", "Thao tác", "Phản hồi"], page.rows.map((item) => {
    const additions = [
      item.overtimePay ? `OT ${money.format(item.overtimePay)}` : "",
      item.bonus ? `Thưởng ${money.format(item.bonus)}` : "",
      item.commission ? `Hoa hồng ${money.format(item.commission)}` : "",
      item.allowance ? `Phụ cấp ${money.format(item.allowance)}` : ""
    ].filter(Boolean).join(" · ");
    return [
      `<strong>${item.employeeName}</strong><br><span>${item.departmentName}</span>`,
      item.month,
      `${item.actualDays}/${item.workDays}`,
      `<strong>${money.format(item.gross)}</strong><br><span>${additions || "Không có"}</span>`,
      money.format(Number(item.insurance || 0) + Number(item.tax || 0) + Number(item.deduction || 0)),
      `<strong>${money.format(item.net)}</strong>`,
      payrollStatusBadge(item.status),
      payrollActions(item),
      payrollNotes(item),
    ];
  }));
}

function paidHolidayItemsForMonth(month) {
  return (state.data?.paidHolidays || [])
    .filter((item) => String(item.date || "").startsWith(month))
    .sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));
}

function renderPaidHolidayConfig() {
  const form = $("#paidHolidayForm");
  if (!form || !policy().canRunPayroll) return;
  const month = state.payrollMonth || form.elements.month?.value || new Date().toISOString().slice(0, 7);
  if (form.elements.month && form.elements.month.value !== month) form.elements.month.value = month;
  const items = paidHolidayItemsForMonth(month);
  const textarea = form.elements.holidays;
  if (textarea && textarea.dataset.month !== month) {
    textarea.value = items.map((item) => `${item.date} | ${item.name || "Nghỉ lễ hưởng lương"}`).join("\n");
    textarea.dataset.month = month;
  }
  const preview = $("#paidHolidayPreview");
  if (preview) {
    preview.innerHTML = items.length
      ? items.map((item) => `<span>${formatDate(item.date)} · ${escapeText(item.name || "Nghỉ lễ hưởng lương")}</span>`).join("")
      : `<span>Chưa cấu hình ngày nghỉ hưởng lương cho tháng này.</span>`;
  }
}

function parsePaidHolidayLines(value, month) {
  return String(value || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line.split("|");
      const date = (parts.shift() || "").trim();
      const name = parts.join("|").trim() || "Nghỉ lễ hưởng lương";
      return { date, name, type: /bù|bu/i.test(name) ? "compensatory" : "holiday", paidUnits: 1 };
    })
    .filter((item) => /^\d{4}-\d{2}-\d{2}$/.test(item.date) && item.date.startsWith(month));
}

function payrollInlineInput(item, field, value, label, options = {}) {
  const disabled = item.status === "FINALIZED" ? "disabled" : "";
  const type = options.type || "text";
  const step = options.step ? ` step="${options.step}"` : "";
  const min = options.min !== undefined ? ` min="${options.min}"` : "";
  return `<label class="payroll-inline-field"><span>${label}</span><input type="${type}" value="${escapeText(value ?? 0)}" inputmode="numeric" data-payroll-id="${escapeText(item.id)}" data-payroll-field="${field}" ${step}${min} ${disabled}></label>`;
}

function payrollInlineMoney(item, field, value, label) {
  return payrollInlineInput(item, field, Math.round(Number(value || 0)), label);
}

function payrollInlineNumber(item, field, value, label) {
  return payrollInlineInput(item, field, value, label, { type: "number", step: "0.5", min: "0" });
}

function payrollDetailEditPanel(item) {
  const canEdit = (policy().canRunPayroll || policy().canResolvePayrollDispute) && item.status !== "FINALIZED";
  if (!canEdit) return "";
  return `
    <section class="detail-section payroll-inline-edit">
      <h3>HR chỉnh sửa phiếu lương</h3>
      <div class="payroll-detail-edit-grid">
        ${payrollInlineNumber(item, "actualDays", item.actualDays || 0, "Công tính")}
        ${payrollInlineNumber(item, "workDays", item.workDays || 0, "Công chuẩn")}
        ${payrollInlineMoney(item, "gross", item.gross || 0, "Gross")}
        ${payrollInlineMoney(item, "net", item.net || 0, "Net")}
        ${payrollInlineMoney(item, "kpiAmount", item.kpiAmount || 0, "KPI")}
        ${payrollInlineMoney(item, "allowance", item.allowance || 0, "Tổng phụ cấp")}
        ${payrollInlineMoney(item, "overtimePay", item.overtimePay || 0, "Tăng ca")}
        ${payrollInlineMoney(item, "bonus", item.bonus || 0, "Thưởng")}
        ${payrollInlineMoney(item, "commission", item.commission || 0, "Hoa hồng")}
        ${payrollInlineMoney(item, "insurance", item.insurance || 0, "BH NLĐ")}
        ${payrollInlineMoney(item, "employerInsurance", item.employerInsurance || 0, "BH DN")}
        ${payrollInlineMoney(item, "tax", item.tax || 0, "Thuế TNCN")}
        ${payrollInlineMoney(item, "advancePayment", item.advancePayment || 0, "Tạm ứng")}
        ${payrollInlineMoney(item, "otherDeduction", item.otherDeduction || 0, "Khấu trừ khác")}
        ${payrollInlineMoney(item, "deduction", item.deduction || 0, "Tổng khấu trừ nội bộ")}
      </div>
      <div class="payroll-detail-edit-actions">
        <input class="payroll-inline-reason" placeholder="Lý do sửa phiếu lương" data-payroll-id="${escapeText(item.id)}" data-payroll-reason>
        <button class="primary" type="button" data-payroll-save="${escapeText(item.id)}">Lưu chỉnh sửa và đưa về nháp</button>
      </div>
    </section>
  `;
}

function renderPayrollQuickActions(rows) {
  const container = $("#payrollQuickActions");
  if (!container) return;
  const pending = rows.filter((item) => item.employeeId === state.actorId && item.status === "PENDING_EMPLOYEE");
  if (state.role !== "employee" || !pending.length) {
    container.hidden = true;
    container.innerHTML = "";
    return;
  }
  container.hidden = false;
  container.innerHTML = pending.map((item) => `
    <article class="payroll-action-card">
      <div>
        <strong>Phiếu lương ${item.month} cần phản hồi</strong>
        <span>Thực nhận ${money.format(item.net)} · ${payrollStatusLabel(item.status)}</span>
      </div>
      <div class="payroll-action-buttons">
        <button class="ghost" data-payroll-action="confirm" data-id="${item.id}">Đúng</button>
        <button class="danger" data-payroll-action="complain" data-id="${item.id}">Khiếu nại</button>
      </div>
    </article>
  `).join("");
}

function payrollDetailValue(label, value) {
  return `<div class="detail-kv"><small>${label}:</small> <strong>${value ?? ""}</strong></div>`;
}

function payrollWarningList(item) {
  const warnings = Array.isArray(item.warnings) ? item.warnings : [];
  if (!warnings.length) return "";
  return `<section class="detail-section payroll-warning-section"><h3>Cảnh báo / cần kiểm tra</h3><ul>${warnings.map((warning) => `<li>${escapeText(warning)}</li>`).join("")}</ul></section>`;
}

function renderPayrollDetail() {
  const modal = $("#payrollDetailModal");
  if (!modal || modal.hidden) return;
  const item = (state.data.payrollRecords || []).find((row) => row.id === state.selectedPayrollId);
  if (!item) {
    closePayrollDetail();
    return;
  }
  $("#payrollDetailTitle").textContent = `Bảng lương ${item.month || ""}`;
  $("#payrollDetailMeta").textContent = `${item.employeeCode || ""} · ${item.employeeName || ""} · ${item.departmentName || ""}`;
  const totalDeduction = Number(item.insurance || 0) + Number(item.tax || 0) + Number(item.deduction || 0);
  const attendanceDeduction = Number(item.attendanceDeduction || 0);
  const advancePayment = Number(item.advancePayment || 0);
  const otherDeduction = Number(item.otherDeduction || Math.max(0, Number(item.deduction || 0) - attendanceDeduction - advancePayment));
  $("#payrollDetailBody").innerHTML = `
    <div class="employee-detail-grid payroll-detail-summary">
      ${payrollDetailValue("Thực nhận", money.format(item.net || 0))}
      ${payrollDetailValue("Gross", money.format(item.gross || 0))}
      ${payrollDetailValue("Tổng khấu trừ", money.format(totalDeduction))}
      ${payrollDetailValue("Trạng thái", payrollStatusLabel(item.status))}
    </div>
    <section class="detail-section">
      <h3>Ngày công</h3>
      <div class="employee-detail-grid">
        ${payrollDetailValue("Công chuẩn", item.workDays || 0)}
        ${payrollDetailValue("Công thực tế", item.actualDays || 0)}
        ${payrollDetailValue("Nghỉ lễ hưởng lương", item.paidHolidayDays || 0)}
        ${payrollDetailValue("Ngày thử việc", item.probationDays || 0)}
        ${payrollDetailValue("Ngày chính thức", item.officialDays || 0)}
        ${payrollDetailValue("% lương thử việc", item.probationSalaryPercent ? `${item.probationSalaryPercent}%` : "")}
        ${payrollDetailValue("Phép đã duyệt", item.approvedLeaveDays || 0)}
      </div>
    </section>
    <section class="detail-section">
      <h3>Các khoản cộng</h3>
      <div class="employee-detail-grid">
        ${payrollDetailValue("Lương theo công", money.format(item.baseEarned || 0))}
        ${payrollDetailValue("KPI", money.format(item.kpiAmount || 0))}
        ${payrollDetailValue("Phụ cấp chịu thuế", money.format(item.allowanceTaxable || 0))}
        ${payrollDetailValue("Phụ cấp không chịu thuế", money.format(item.allowanceNonTaxable || 0))}
        ${payrollDetailValue("Tổng phụ cấp", money.format(item.allowance || 0))}
        ${payrollDetailValue("Tăng ca", money.format(item.overtimePay || 0))}
        ${payrollDetailValue("Giờ OT thử việc", item.probationOvertimeHours || 0)}
        ${payrollDetailValue("Giờ OT chính thức", item.officialOvertimeHours || 0)}
        ${payrollDetailValue("Trực đêm", `${money.format(item.nightShiftPay || 0)} (${Number(item.nightShiftHours || 0).toFixed(2)} giờ)`)}
        ${payrollDetailValue("Thưởng", money.format(item.bonus || 0))}
        ${payrollDetailValue("Hoa hồng", money.format(item.commission || 0))}
      </div>
    </section>
    <section class="detail-section">
      <h3>Các khoản trừ</h3>
      <div class="employee-detail-grid">
        ${payrollDetailValue("BH NLĐ", money.format(item.insurance || 0))}
        ${payrollDetailValue("Thuế TNCN", money.format(item.tax || 0))}
        ${payrollDetailValue("Tạm ứng", money.format(advancePayment))}
        ${payrollDetailValue("Phạt công / chấm công", money.format(attendanceDeduction))}
        ${payrollDetailValue("Khấu trừ khác", money.format(otherDeduction))}
        ${payrollDetailValue("Tổng khấu trừ nội bộ", money.format(item.deduction || 0))}
        ${payrollDetailValue("Đi muộn", `${item.lateMinutes || 0} phút`)}
        ${payrollDetailValue("Về sớm", `${item.earlyLeaveMinutes || 0} phút`)}
      </div>
    </section>
    <section class="detail-section">
      <h3>Bảo hiểm & thuế</h3>
      <div class="employee-detail-grid">
        ${payrollDetailValue("Lương đóng BHXH", money.format(item.insuranceSalary || 0))}
        ${payrollDetailValue("Tỷ lệ BH", `${item.socialInsurancePercent || 0}% + ${item.healthInsurancePercent || 0}% + ${item.unemploymentInsurancePercent || 0}%`)}
        ${payrollDetailValue("BH doanh nghiệp", money.format(item.employerInsurance || 0))}
        ${payrollDetailValue("Người phụ thuộc", item.numberOfDependents || 0)}
        ${payrollDetailValue("Chế độ thuế TNCN", item.pitCalculationMode === "manual" ? "Nhập tay theo kỳ" : "Tự động")}
        ${item.pitCalculationMode === "manual" ? payrollDetailValue("Lý do nhập tay", escapeText(item.manualPitReason || "")) : ""}
        ${payrollDetailValue("Tổng chi phí công ty", money.format(item.companyTotalCost || 0))}
      </div>
    </section>
    ${payrollDetailEditPanel(item)}
    ${payrollWarningList(item)}
    <section class="detail-section">
      <h3>Phản hồi</h3>
      <p>${payrollNotes(item) || "Chưa có phản hồi."}</p>
    </section>
  `;
}

function openPayrollDetail(id) {
  state.selectedPayrollId = id;
  const modal = $("#payrollDetailModal");
  if (!modal) return;
  modal.hidden = false;
  document.body.classList.add("modal-open");
  renderPayrollDetail();
}

function closePayrollDetail() {
  const modal = $("#payrollDetailModal");
  if (!modal) return;
  modal.hidden = true;
  state.selectedPayrollId = "";
  document.body.classList.remove("modal-open");
}

function renderCandidates() {
  const page = pageRows("candidates", state.data.candidates);
  renderPager("#candidatePager", "candidates", page);
  renderTable("#candidateTable", ["Ứng viên", "Vị trí", "Liên hệ", "Pipeline", "Điểm", "Nhận xét"], page.rows.map((item) => [
    `<strong>${item.fullName}</strong>`,
    item.position,
    `${item.phone || ""}<br><span>${item.email || ""}</span>`,
    badge(item.stage, item.stage === "Offer" ? "ok" : item.stage === "Từ chối" ? "bad" : "warn"),
    item.score,
    item.note || "",
  ]));
}

function renderTraining() {
  const page = pageRows("training", state.data.trainings);
  renderPager("#trainingPager", "training", page);
  renderTable("#trainingTable", ["Khóa học", "Danh mục", "Phụ trách", "Thời lượng", "Điểm đạt"], page.rows.map((item) => [
    `<strong>${item.title}</strong>`,
    item.category || "",
    item.owner || "",
    `${item.durationHours || 0} giờ`,
    item.passScore || 0,
  ]));
}

function renderNotifications() {
  const notificationRows = visibleNotifications();
  const rows = notificationRows !== state.data.notifications ? notificationRows : state.data.notifications;
  const page = pageRows("notifications", rows);
  renderPager("#notificationPager", "notifications", page);
  if (notificationRows !== state.data.notifications) {
    renderTable("#notificationTable", ["Tiêu đề", "Người nhận", "Kênh", "Nội dung", "Ngày tạo"], page.rows.map((item) => [
      `<strong>${item.title}</strong>`,
      notificationAudienceLabel(item),
      item.channel,
      item.content,
      formatDateTime(item.createdAt),
    ]));
    return;
  }
  renderTable("#notificationTable", ["Tiêu đề", "Người nhận", "Kênh", "Nội dung", "Ngày tạo"], page.rows.map((item) => [
    `<strong>${item.title}</strong>`,
    item.audience,
    item.channel,
    item.content,
    formatDateTime(item.createdAt),
  ]));
}

function visibleNotifications() {
  const currentActor = actor();
  const isHr = state.role === "hr_admin" || state.role === "hr_staff";
  
  return state.data.notifications.filter((item) => {
    const isAnnouncement = isInternalAnnouncement(item);
    
    if (isAdminOnlyNotification(item)) return isHr;
    if (item.senderId === state.actorId) return true;
    
    if (isHr) {
      if (isAnnouncement) return true;
      if (["hr", "admin", "toàn công ty", "tất cả", "all"].includes(String(item.audience).toLowerCase())) return true;
      return false; // Hide direct system notifications for other employees
    }

    if (item.employeeId && item.employeeId === state.actorId) return true;
    if (Array.isArray(item.employeeIds) && item.employeeIds.includes(state.actorId)) return true;
    if (item.audience === currentActor?.code) return true;
    if (state.role === 'director' && ['ban giám đốc', 'ban giam doc', 'director'].includes(String(item.audience).toLowerCase())) return true;
    
    if (isAnnouncement && item.departmentId && item.departmentId === currentActor?.departmentId) return true;
    if (isAnnouncement && Array.isArray(item.departmentIds) && item.departmentIds.includes(currentActor?.departmentId)) return true;
    
    return isAnnouncement && !item.employeeId && !item.departmentId && ["Toàn công ty", "Tất cả", "All", "company"].includes(item.audience);
  });
}

function isAdminOnlyNotification(item) {
  const audience = String(item?.audience || "").trim().toLowerCase();
  const type = String(item?.notificationType || "").trim().toUpperCase();
  return item?.adminOnly === true
    || ["hr", "admin", "admin_hr", "internal", "internal_hr"].includes(audience)
    || type.startsWith("CONTRACT_");
}

function isInternalAnnouncement(item) {
  const type = String(item?.notificationType || "").trim().toUpperCase();
  return ["INTERNAL_ANNOUNCEMENT", "COMPANY_ANNOUNCEMENT"].includes(type) 
    || item?.channel === "Bảng tin" 
    || item?.channel === "Bảng tin nội bộ";
}

function notificationAudienceLabel(item) {
  if (item.employeeName) return item.employeeName;
  if (item.departmentName) return item.departmentName;
  return { company: "Toàn công ty", department: "Theo phòng ban", employee: "Cá nhân" }[item.audience] || item.audience;
}

function escapeText(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function renderTable(selector, headers, rows) {
  const table = $(selector);
  if (!rows.length) {
    table.innerHTML = `<thead><tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody><tr><td colspan="${headers.length}">Chưa có dữ liệu theo phân quyền hiện tại.</td></tr></tbody>`;
    return;
  }
  table.innerHTML = `
    <thead><tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead>
    <tbody>${rows.map((row) => `<tr>${row.map((cell, index) => `<td data-label="${headers[index]}" class="${headers[index] === "Thao tác" ? "actions" : ""}">${cell}</td>`).join("")}</tr>`).join("")}</tbody>
  `;
}

function pageRows(key, rows, pageSize = PAGE_SIZE) {
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const current = Math.min(Math.max(Number(state.pagination[key] || 1), 1), totalPages);
  state.pagination[key] = current;
  const start = (current - 1) * pageSize;
  return {
    rows: rows.slice(start, start + pageSize),
    current,
    totalPages,
    totalRows: rows.length,
    from: rows.length ? start + 1 : 0,
    to: Math.min(start + pageSize, rows.length),
    pageSize,
  };
}

function renderPager(selector, key, page) {
  const pager = $(selector);
  if (!pager) return;
  if (page.totalRows <= page.pageSize) {
    pager.innerHTML = "";
    return;
  }
  pager.innerHTML = `
    <span>${page.from}-${page.to} / ${page.totalRows}</span>
    <button class="ghost" type="button" data-page-key="${key}" data-page-delta="-1" ${page.current <= 1 ? "disabled" : ""}>Trước</button>
    <span>Trang ${page.current}/${page.totalPages}</span>
    <button class="ghost" type="button" data-page-key="${key}" data-page-delta="1" ${page.current >= page.totalPages ? "disabled" : ""}>Sau</button>
  `;
}

function badge(text, tone = "") {
  return `<span class="badge ${tone}">${text}</span>`;
}

function contractBadge(item) {
  const daysLeft = Number(item.daysUntilContractEnd);
  const warning = item.contractEndDate && daysLeft >= 0 && daysLeft <= 45;
  const expired = item.contractEndDate && daysLeft < 0;
  const tone = expired ? "bad" : warning ? "warn" : item.contractType === "indefinite" ? "ok" : "contract";
  return `<span class="badge ${tone}">${item.contractLabel || "Chưa phân loại"}</span>`;
}

function deviceCell(item) {
  const registered = item.deviceFingerprint || item.deviceRegisteredAt;
  const text = registered ? `Đã đăng ký<br><span>${String(item.deviceFingerprint || "").slice(0, 12)}...</span>` : "Chưa đăng ký";
  return `${text}<br><button class="ghost" data-device-reset="${item.id}">Reset</button>`;
}

function accountCell(item) {
  const active = item.accountStatus === "ACTIVE" || item.hasPassword || item.password;
  const status = active ? badge("Đã kích hoạt", "ok") : badge("Chưa kích hoạt", "warn");
  const actionText = active ? "Reset mật khẩu" : "Kích hoạt / đặt mật khẩu";
  return `${status}<br><button class="ghost" data-password-reset="${item.id}" data-employee-code="${item.code}">${actionText}</button>`;
}

function contractCell(item) {
  return `${contractBadge(item)}<br><button class="ghost" data-contract-create="${item.id}" data-employee-code="${item.code}">Làm hợp đồng</button>`;
}

function salaryTypeLabel(type) {
  return { monthly: "Lương tháng", hourly: "Theo giờ", shift: "Theo ca" }[type] || "Lương tháng";
}

function minutesFromTime(value) {
  const match = String(value || "").match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function attendanceEmployee(item) {
  return state.data?.employeeById?.[item.employeeId] || state.data?.employees?.find((employee) => employee.id === item.employeeId) || {};
}

function computedLateMinutes(item) {
  if (Number(item.lateMinutes || 0) > 0) return Number(item.lateMinutes || 0);
  const checkIn = minutesFromTime(item.checkIn);
  if (checkIn === null) return 0;
  const employee = attendanceEmployee(item);
  const shiftStart = minutesFromTime(item.shiftStart || employee.shiftStart || "08:00");
  if (shiftStart === null) return 0;
  return Math.max(0, checkIn - shiftStart);
}

function computedEarlyLeaveMinutes(item) {
  if (Number(item.earlyLeaveMinutes || 0) > 0) return Number(item.earlyLeaveMinutes || 0);
  const checkOut = minutesFromTime(item.checkOut);
  if (checkOut === null) return 0;
  const employee = attendanceEmployee(item);
  const shiftEnd = minutesFromTime(item.shiftEnd || employee.shiftEnd || "17:00");
  if (shiftEnd === null) return 0;
  return Math.max(0, shiftEnd - checkOut);
}

function attendanceSummary(item) {
  const parts = [];
  const lateMinutes = computedLateMinutes(item);
  const earlyLeaveMinutes = computedEarlyLeaveMinutes(item);
  if (item.totalHours) parts.push(`${Number(item.totalHours).toFixed(2)} giờ`);
  if (Number(item.overtimeHours || 0) > 0) parts.push(`OT ${Number(item.overtimeHours).toFixed(2)} giờ`);
  if (lateMinutes > 0) parts.push(`<span class="badge warn">Muộn ${lateMinutes}p</span>`);
  if (earlyLeaveMinutes > 0) parts.push(`<span class="badge warn">Về sớm ${earlyLeaveMinutes}p</span>`);
  return parts.length ? parts.join("<br>") : "<span>Đúng giờ</span>";
}

function employeeStatusActions(item) {
  return `
    <select class="inline-select" data-employee-status="${item.id}">
      ${["Đang làm", "Thử việc", "Nghỉ thai sản", "Tạm nghỉ", "Đã nghỉ việc"].map((status) => `<option value="${status}" ${item.status === status ? "selected" : ""}>${status}</option>`).join("")}
    </select>
  `;
}

function statusTone(status) {
  status = normalizePayrollStatus(status);
  if (["APPROVED", "EMPLOYEE_CONFIRMED", "FINALIZED", "PAYROLL_READY", "PAYROLL_LOCKED", "HR_CONFIRMED"].includes(status)) return "ok";
  if (["SUBMITTED", "MANAGER_APPROVED", "DIRECTOR_APPROVED", "PENDING_DIRECTOR", "PENDING_MANAGER", "PENDING"].includes(status)) return "warn";
  if (["REJECTED", "MANAGER_REJECTED", "REVOKED", "CANCELLED", "DISPUTED", "EMPLOYEE_COMPLAINED", "DIRECTOR_REJECTED"].includes(status)) return "bad";
  return "warn";
}
function dayTypeLabel(dayType) {
  const map = {
    weekday: "Ngày làm việc",
    weekly_day_off: "Nghỉ hằng tuần",
    public_holiday: "Ngày lễ/tết",
    paid_leave_day: "Nghỉ có lương",
  };
  return map[dayType || "weekday"] || map.weekday;
}

function overtimeStatusLabel(status) {
  return {
    SUBMITTED: "Chờ trưởng phòng duyệt",
    MANAGER_APPROVED: "Trưởng phòng đã duyệt - chờ BGĐ",
    DIRECTOR_APPROVED: "Đã duyệt - chờ nhân viên xác nhận",
    EMPLOYEE_CONFIRMED: "Đã duyệt - chờ HR xác nhận",
    HR_CONFIRMED: "HR đã xác nhận",
    PAYROLL_READY: "Sẵn sàng tính lương",
    PAYROLL_LOCKED: "Đã khóa vào kỳ lương",
    MANAGER_REJECTED: "Trưởng phòng từ chối",
    DIRECTOR_REJECTED: "BGĐ từ chối",
    PENDING: "Chờ trưởng phòng duyệt",
    PENDING_MANAGER: "Chờ trưởng phòng duyệt",
    PENDING_DIRECTOR: "Chờ Ban Giám đốc phê duyệt",
    APPROVED: "Đã duyệt cũ - cần HR xác nhận",
    REJECTED: "Đã từ chối",
  }[status] || status || "Chưa rõ";
}

function requestStatusLabel(status) {
  if (status === "APPROVED") return "Đã duyệt";
  if (["REJECTED", "REVOKED", "CANCELLED", "DIRECTOR_REJECTED"].includes(status)) return "Từ chối";
  return "Chờ";
}

function overtimeStepLabel(status) {
  return {
    SUBMITTED: "Bước 1/5: Trưởng phòng kiểm tra công việc và phạm vi nhân sự.",
    MANAGER_APPROVED: "Bước 2/5: Chờ Ban Giám đốc duyệt.",
    DIRECTOR_APPROVED: "Bước 3/5: Chờ nhân viên xác nhận đồng ý làm thêm.",
    EMPLOYEE_CONFIRMED: "Bước 4/5: Chờ HR xác nhận số giờ tính lương.",
    PAYROLL_READY: "Bước 5/5: Đã đủ điều kiện đưa vào bảng lương.",
    PAYROLL_LOCKED: "Đã khóa vào kỳ lương.",
    PENDING: "Chờ trưởng phòng duyệt",
    PENDING_MANAGER: "Chờ trưởng phòng duyệt",
    PENDING_DIRECTOR: "Đã báo cáo, chờ BGĐ duyệt",
  }[status] || "";
}

function compactRequestNote(item) {
  return item.approverNote || item.directorNote || item.managerEscalationNote || item.reason || "";
}

function overtimeApprovalNote(item) {
  if (item.approverNote || item.directorNote || item.managerEscalationNote) {
    return item.approverNote || item.directorNote || item.managerEscalationNote;
  }
  if (item.overMonthlyLimit || Number(item.monthlyHoursAfter || 0) > 40) {
    return `Tổng tháng: ${item.monthlyHoursAfter || ""} giờ. ${overtimeStepLabel(item.status)}`;
  }
  return overtimeStepLabel(item.status);
}

function payrollStatusLabel(status) {
  status = normalizePayrollStatus(status);
  return {
    "Nháp": "Nháp HR",
    PENDING_EMPLOYEE: "Chờ nhân viên kiểm tra",
    EMPLOYEE_CONFIRMED: "Nhân viên xác nhận đúng",
    EMPLOYEE_COMPLAINED: "Nhân viên khiếu nại",
    FINALIZED: "Đã chốt lương",
    DISPUTED: "Nhân viên khiếu nại",
    PENDING_DIRECTOR: "Chờ BGĐ duyệt",
    APPROVED: "Đã duyệt",
    DIRECTOR_REJECTED: "BGĐ yêu cầu kiểm tra lại",
  }[status] || status || "Chưa rõ";
}

function normalizePayrollStatus(status) {
  const raw = String(status || "");
  if (raw === "Nháp") return raw;
  if (raw.startsWith("Nh") && raw.endsWith("p") && raw.length <= 8) return "Nháp";
  return raw;
}

function payrollStatusBadge(status) {
  return badge(payrollStatusLabel(status), statusTone(status));
}

function payrollNotes(item) {
  const notes = [];
  if (item.employeeNote) notes.push(`<strong>Nhân viên:</strong> ${item.employeeNote}`);
  if (item.hrNote) notes.push(`<strong>HR:</strong> ${item.hrNote}`);
  if (item.directorNote) notes.push(`<strong>BGĐ:</strong> ${item.directorNote}`);
  return notes.length ? notes.join("<br>") : "<span>Chưa có phản hồi</span>";
}

function payrollActions(item) {
  const status = normalizePayrollStatus(item.status);
  const detailButton = `<button class="ghost" data-payroll-detail="${item.id}">Chi tiết</button>`;
  const exportable = ["EMPLOYEE_CONFIRMED", "FINALIZED"].includes(status);
  const exportButton = exportable ? `<button class="ghost" data-payroll-export="${item.id}">Xuất Excel</button>` : "";
  if (policy().canRunPayroll && status === "Nháp") {
    return `${detailButton}${exportButton}<button class="ghost" data-payroll-action="send-employee" data-id="${item.id}">Gửi nhân viên kiểm tra</button>`;
  }
  if (policy().canReviewOwnPayroll && item.employeeId === state.actorId && status === "PENDING_EMPLOYEE") {
    return `
      ${detailButton}
      ${exportButton}
      <button class="ghost" data-payroll-action="confirm" data-id="${item.id}">Đúng</button>
      <button class="danger" data-payroll-action="complain" data-id="${item.id}">Khiếu nại</button>
    `;
  }
  if (policy().canApprovePayroll && status === "PENDING_DIRECTOR") {
    return `
      ${detailButton}
      ${exportButton}
      <button class="ghost" data-payroll-action="approve" data-id="${item.id}">BGĐ duyệt</button>
      <button class="danger" data-payroll-action="reject" data-id="${item.id}">Yêu cầu kiểm tra</button>
    `;
  }
  if (policy().canResolvePayrollDispute && ["DISPUTED", "EMPLOYEE_COMPLAINED", "DIRECTOR_REJECTED"].includes(status)) {
    return `${detailButton}${exportButton}<button class="ghost" data-payroll-action="resend" data-id="${item.id}">Gửi lại nhân viên kiểm tra</button>`;
  }
  return `${detailButton}${exportButton}`;
}

function leaveActions(item) {
  const isOwnRequest = item.employeeId === state.actorId;
  const submitter = (state.data?.employees || []).find(e => e.id === item.employeeId);
  const isSubmitterManager = submitter?.systemRole === "manager";
  // Manager duyệt: phải là đơn của người khác, và managerId (nếu có) phải trùng với ID hiện tại
  const managerCanApprove = ["manager", "deputy_manager"].includes(state.role) && !isOwnRequest &&
    (!item.managerId || item.managerId === state.actorId) &&
    (["PENDING_MANAGER", "PENDING_L1"].includes(item.status) ||
     (item.status === "PENDING_HR" && item.managerId === state.actorId && !item.managerApprovedAt));
  const hrCanApprove = ["hr_admin", "hr_staff"].includes(state.role) && ["PENDING_HR", "PENDING_L2"].includes(item.status)
    && !(item.status === "PENDING_HR" && item.managerId && !item.managerApprovedAt); // chưa qua bước manager, để manager duyệt trước
  const directorCanApprove = state.role === "director" && (
    item.status === "PENDING_DIRECTOR" ||
    (item.status === "PENDING_MANAGER" && isSubmitterManager)
  );
  if (managerCanApprove || hrCanApprove || directorCanApprove) {
    const isLongLeave = managerCanApprove && Number(item.days) >= 3;
    return `
      <button class="ghost" data-leave-action="approve" data-id="${item.id}" data-days="${item.days}">${isLongLeave ? '✍️ Duyệt (cần ghi chú)' : 'Duyệt'}</button>
      <button class="danger" data-leave-action="reject" data-id="${item.id}">Từ chối</button>
    `;
  }
  if (state.role === "employee" && isOwnRequest && item.status.startsWith("PENDING")) {
    return `<button class="ghost" data-leave-action="cancel" data-id="${item.id}">Hủy đơn</button>`;
  }
  // Manager cũng có thể hủy đơn của chính mình khi đang chờ
  if (["manager", "deputy_manager"].includes(state.role) && isOwnRequest && item.status.startsWith("PENDING")) {
    return `<button class="ghost" data-leave-action="cancel" data-id="${item.id}">Hủy đơn</button>`;
  }
  // HR có thể thu hồi đơn đã duyệt
  if (["hr_admin", "hr_staff"].includes(state.role) && item.status === "APPROVED") {
    return `<button class="danger" data-leave-action="revoke" data-id="${item.id}">Thu hồi</button>`;
  }
  return "";
}

function overtimeReviewCell(item) {
  const detail = overtimeApprovalNote(item);
  const actions = overtimeActions(item);
  const showActions = actions.trim().length > 0;
  return `
    <div class="review-cell">
      ${badge(overtimeStatusLabel(item.status), statusTone(item.status))}
      ${detail ? `<span>${detail}</span>` : ""}
      ${showActions ? `<div class="review-actions">${actions}</div>` : ""}
    </div>
  `;
}

function overtimeActions(item) {
  const isOwnRequest = item.employeeId === state.actorId;
  // Nhân viên (hoặc manager) xác nhận làm thêm sau khi BGĐ đã duyệt
  if (item.status === "DIRECTOR_APPROVED" && isOwnRequest) {
    return `<button class="ghost" data-overtime-action="confirm" data-id="${item.id}">Xác nhận làm thêm</button>`;
  }
  if (!policy().canApproveOvertime) return "";
  // HR (hr_admin/hr_staff) chỉ XEM ở bước đầu — bước duyệt của TP, không hiện nút cho HR
  if (["SUBMITTED", "PENDING", "PENDING_MANAGER"].includes(item.status) && ["hr_admin", "hr_staff"].includes(state.role)) {
    return "";
  }
  // Manager/Deputy duyệt bước đầu – không được duyệt đơn của chính mình
  if (["SUBMITTED", "PENDING", "PENDING_MANAGER"].includes(item.status) && ["manager", "deputy_manager"].includes(state.role) && !isOwnRequest) {
    if (item.managerId && item.managerId !== state.actorId) {
      return ""; // Trưởng phòng khác không được duyệt nhầm
    }
    return `
      <button class="ghost" data-overtime-action="approve" data-id="${item.id}">Trưởng phòng duyệt</button>
      <button class="danger" data-overtime-action="reject" data-id="${item.id}">Từ chối</button>
    `;
  }
  // BGĐ duyệt bước 2 (hoặc bước đầu nếu người gửi là manager)
  const submitter = (state.data?.employees || []).find(e => e.id === item.employeeId);
  const isSubmitterManager = submitter?.systemRole === "manager";
  const directorCanApprove = state.role === "director" && (
    ["MANAGER_APPROVED", "PENDING_DIRECTOR"].includes(item.status) ||
    (["SUBMITTED", "PENDING", "PENDING_MANAGER"].includes(item.status) && isSubmitterManager)
  );

  if (directorCanApprove) {
    return `
      <button class="ghost" data-overtime-action="approve" data-id="${item.id}">BGĐ duyệt</button>
      <button class="danger" data-overtime-action="reject" data-id="${item.id}">Từ chối</button>
    `;
  }
  // HR xác nhận giờ lương
  if (item.status === "EMPLOYEE_CONFIRMED" && ["hr_admin", "hr_staff"].includes(state.role)) {
    return `
      <button class="ghost" data-overtime-action="hr-confirm" data-id="${item.id}">HR xác nhận giờ lương</button>
    `;
  }
  // HR khóa vào lương
  if (item.status === "PAYROLL_READY" && ["hr_admin", "hr_staff"].includes(state.role)) {
    return `
      <button class="ghost" data-overtime-action="payroll-lock" data-id="${item.id}">Khóa vào lương</button>
    `;
  }
  return "";
}

function hexToSoft(hex) {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, 0.12)`;
}

function formatDate(value) {
  if (!value) return "";
  return new Date(`${value}T00:00:00`).toLocaleDateString("vi-VN");
}

function enhancePickers() {
  document.addEventListener("focusin", (event) => {
    const input = event.target.closest("input[type='date'], input[type='time'], input[type='month']");
    if (input && typeof input.showPicker === "function") {
      try { input.showPicker(); } catch (_) {}
    }
  });
  document.addEventListener("click", (event) => {
    const pickerInput = event.target.closest("input[type='date'], input[type='time'], input[type='month']");
    if (pickerInput && typeof pickerInput.showPicker === "function") {
      try { pickerInput.showPicker(); } catch (_) {}
    }
  });
}

function initSearchableSelects() {
  document.querySelectorAll(".ss-wrap").forEach(w => {
    const sel = w.querySelector("select");
    if (sel) {
      sel.style.cssText = "";
      sel.removeAttribute("tabindex");
      sel.removeAttribute("aria-hidden");
      w.replaceWith(sel);
    }
  });
  document.querySelectorAll("select[data-options='employees']:not([multiple])").forEach(sel => {
    if (sel.closest(".ss-wrap")) return;
    const parentLabel = sel.closest("label");
    const wrap = document.createElement("div");
    wrap.className = "ss-wrap";
    sel.parentNode.insertBefore(wrap, sel);
    wrap.appendChild(sel);
    sel.style.cssText = "position:absolute;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden;";
    sel.setAttribute("tabindex", "-1");
    sel.setAttribute("aria-hidden", "true");

    const display = document.createElement("div");
    display.className = "ss-display";
    display.textContent = sel.options[sel.selectedIndex]?.textContent || "Chọn nhân viên...";
    wrap.appendChild(display);

    const dd = document.createElement("div");
    dd.className = "ss-dropdown";
    dd.innerHTML = '<div class="ss-search"><input type="text" placeholder="Tìm nhân viên..." autocomplete="off"></div><div class="ss-list"></div>';
    wrap.appendChild(dd);

    const searchInput = dd.querySelector("input");
    const listEl = dd.querySelector(".ss-list");

    if (parentLabel) {
      parentLabel.addEventListener("click", (e) => {
        if (e.target === parentLabel || e.target.tagName === "LABEL") return;
      });
    }

    wrap.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
    });

    function buildOptions() {
      listEl.innerHTML = "";
      Array.from(sel.options).forEach((opt, i) => {
        const div = document.createElement("div");
        div.className = "ss-option" + (i === sel.selectedIndex ? " selected" : "");
        div.textContent = opt.textContent;
        div.dataset.value = opt.value;
        div.addEventListener("mousedown", (e) => {
          e.preventDefault();
          e.stopPropagation();
          sel.value = opt.value;
          sel.dispatchEvent(new Event("change", { bubbles: true }));
          display.textContent = opt.textContent;
          dd.classList.remove("open");
          listEl.querySelectorAll(".selected").forEach(el => el.classList.remove("selected"));
          div.classList.add("selected");
        });
        listEl.appendChild(div);
      });
    }

    display.addEventListener("mousedown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      document.querySelectorAll(".ss-dropdown.open").forEach(d => { if (d !== dd) d.classList.remove("open"); });
      dd.classList.toggle("open");
      if (dd.classList.contains("open")) {
        buildOptions();
        searchInput.value = "";
        setTimeout(() => searchInput.focus(), 10);
      }
    });

    searchInput.addEventListener("input", () => {
      const q = searchInput.value.toLowerCase().trim();
      listEl.querySelectorAll(".ss-option").forEach(opt => {
        opt.classList.toggle("hidden", q && !opt.textContent.toLowerCase().includes(q));
      });
    });

    searchInput.addEventListener("mousedown", (e) => e.stopPropagation());
    searchInput.addEventListener("keydown", (e) => {
      if (e.key === "Escape") dd.classList.remove("open");
    });

    const observer = new MutationObserver(() => {
      display.textContent = sel.options[sel.selectedIndex]?.textContent || "Chọn nhân viên...";
    });
    observer.observe(sel, { childList: true, attributes: true });
  });
}

document.addEventListener("click", () => {
  document.querySelectorAll(".ss-dropdown.open").forEach(d => d.classList.remove("open"));
});

function formatDateTime(value) {
  if (!value) return "";
  return new Date(value).toLocaleString("vi-VN");
}

function formData(form) {
  const rteEditor = form.querySelector(".rte-editor");
  const rteSource = form.querySelector(".rte-source");
  const rteHidden = form.querySelector("input[name='content'][type='hidden']");
  if (rteEditor && rteHidden) {
    rteHidden.value = rteSource && rteSource.style.display !== "none" ? rteSource.value : rteEditor.innerHTML;
  }
  const data = Object.fromEntries(new FormData(form).entries());
  Object.keys(data).forEach((key) => {
    if (moneyFieldNames.has(key)) {
      data[key] = String(data[key] || "0").replace(/[^\d-]/g, "") || "0";
    }
  });
  $all("input[type=file]", form).forEach((input) => {
    delete data[input.name];
  });
  $all("select[multiple]", form).forEach((select) => {
    data[select.name] = $all("option", select).filter(opt => opt.selected).map(opt => opt.value);
  });
  $all("input[type=checkbox]", form).forEach((input) => {
    data[input.name] = input.checked;
  });
  if (state.role === "employee") data.employeeId = state.actorId;
  return data;
}

function wireForm(selector, endpoint, success, isAllowed) {
  $(selector).addEventListener("submit", async (event) => {
    event.preventDefault();
    if (isAllowed && !isAllowed()) {
      toast("Vai trò hiện tại không có quyền thực hiện thao tác này.");
      return;
    }
    const form = event.currentTarget;
    const submitButton = form.querySelector('button[type="submit"]');
    const originalButtonText = submitButton?.textContent || "";
    try {
      if (submitButton) {
        submitButton.disabled = true;
        submitButton.textContent = "Đang gửi...";
      }
      const editingEmployee = selector === "#employeeForm" && state.editingEmployeeId;
      const targetEndpoint = editingEmployee
        ? `/api/employees/${state.editingEmployeeId}`
        : endpoint;
      const targetMethod = editingEmployee ? "PUT" : "POST";
      const payload = formData(form);
      const saved = await api(targetEndpoint, { method: targetMethod, body: JSON.stringify(payload) });
      if (selector === "#employeeForm") {
        const pdfInput = form.elements.namedItem("contractScanPdf");
        const file = pdfInput?.files?.[0];
        const employeeId = editingEmployee ? state.editingEmployeeId : saved.id;
        if (file && employeeId) {
          const upload = new FormData();
          upload.append("contractScanPdf", file);
          await uploadApi(`/api/employees/${employeeId}/contract-scan`, upload);
        }
      }
      form.reset();
      await load();
      if (selector === "#employeeForm") closeEmployeeModal();
      if (selector === "#overtimeForm") {
        $("#overtimeTable")?.closest(".panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
        toast("Đã gửi tăng ca. Đơn mới đã được thêm vào danh sách bên trên.", 4200);
      } else if (selector === "#nightShiftForm") {
        renderNightShift();
        $("#nightShiftTable")?.closest(".panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
        toast("Đã gửi đơn trực đêm. Đơn mới đã được thêm vào danh sách bên trên.", 4200);
      } else {
        toast(editingEmployee ? "Đã cập nhật hồ sơ nhân viên." : success);
      }
    } catch (error) {
      toast(error.message);
    } finally {
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.textContent = originalButtonText;
      }
    }
  });
}

function notificationPayloads(form) {
  const data = formData(form);
  const currentActor = actor();
  const employees = scopedEmployees();
  const departments = state.data.departments || [];
  const baseChannel = data.channel || "In-app";
  const senderId = state.actorId;
  const senderName = currentActor?.fullName || user.fullName || policy().label;

  if (data.audience === "employee") {
    const ids = data.employeeIds || [];
    const idArray = Array.isArray(ids) ? ids : [ids].filter(Boolean);
    if (!idArray.length) throw new Error("Vui lòng chọn ít nhất một nhân viên nhận.");
    
    return idArray.map((id) => {
      const selectedEmployee = employees.find((item) => item.id === id);
      if (!selectedEmployee) throw new Error("Nhân viên nhận không hợp lệ.");
      return {
        title: data.title,
        content: data.content,
        channel: baseChannel,
        notificationType: "INTERNAL_ANNOUNCEMENT",
        senderId,
        senderName,
        audience: selectedEmployee.code,
        employeeId: selectedEmployee.id,
        employeeName: selectedEmployee.fullName,
      };
    });
  }

  if (data.audience === "department") {
    const ids = data.departmentIds || [];
    const idArray = Array.isArray(ids) ? ids : [ids].filter(Boolean);
    if (!idArray.length) throw new Error("Vui lòng chọn ít nhất một phòng ban nhận.");
    return idArray.map((id) => {
      const department = departments.find((item) => item.id === id);
      if (!department) throw new Error("Phòng ban nhận không hợp lệ.");
      return {
        title: data.title,
        content: data.content,
        channel: baseChannel,
        notificationType: "INTERNAL_ANNOUNCEMENT",
        senderId,
        senderName,
        employeeId: "",
        audience: "department",
        departmentId: department.id,
        departmentName: department.name,
      };
    });
  }

  const payload = {
    title: data.title,
    content: data.content,
    channel: baseChannel,
    notificationType: "INTERNAL_ANNOUNCEMENT",
    senderId,
    senderName,
    employeeId: "",
    departmentId: "",
    audience: "Toàn công ty",
  };
  return [payload];
}

function wireNotificationForm() {
  const form = $("#notificationForm");
  if (!form) return;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!policy().canBroadcast) {
      toast("Vai trò hiện tại không có quyền gửi thông báo.");
      return;
    }
    try {
      const payloads = notificationPayloads(form);
      for (const payload of payloads) {
        await api("/api/notifications", { method: "POST", body: JSON.stringify(payload) });
      }
      form.reset();
      await load();
      toast("Đã gửi thông báo nội bộ.");
    } catch (error) {
      toast(error.message);
    }
  });
}

function openEmployeeModal() {
  const modal = $("#employeeModal");
  if (!modal || !policy().canCreateEmployee) return;
  modal.hidden = false;
  document.body.classList.add("modal-open");
  if (!state.editingEmployeeId) {
    const title = $("#employeeFormTitle");
    const submitButton = $("#employeeSubmitButton");
    if (title) title.textContent = "Thêm hồ sơ nhân viên";
    if (submitButton) submitButton.textContent = "Lưu nhân viên";
  }
  syncEmployeeInsuranceFields();
  $("#employeeForm [name=fullName]")?.focus();
}

function closeEmployeeModal() {
  const modal = $("#employeeModal");
  if (!modal) return;
  modal.hidden = true;
  state.editingEmployeeId = "";
  const title = $("#employeeFormTitle");
  const submitButton = $("#employeeSubmitButton");
  if (title) title.textContent = "Thêm hồ sơ nhân viên";
  if (submitButton) submitButton.textContent = "Lưu nhân viên";
  $("#employeeForm")?.reset();
  document.body.classList.remove("modal-open");
}

function openEmployeeEdit(id) {
  if (!policy().canCreateEmployee) return;
  const form = $("#employeeForm");
  const employee = state.data?.employees.find((item) => item.id === id);
  if (!form || !employee) return;
  state.editingEmployeeId = id;
  Object.entries(employee).forEach(([key, value]) => {
    const field = form.elements.namedItem(key);
    if (!field || field instanceof RadioNodeList) return;
    if (field.type === "checkbox") {
      field.checked = Boolean(value);
      return;
    }
    if (field.type === "select-multiple") {
      Array.from(field.options).forEach(opt => {
        opt.selected = Array.isArray(value) && value.includes(opt.value);
      });
      return;
    }
    if (field.type === "file") {
      field.value = "";
      return;
    }
    field.value = value ?? "";
  });
  syncEmployeeInsuranceFields();
  if (typeof formatAllMoneyInputs === "function") formatAllMoneyInputs();
  const title = $("#employeeFormTitle");
  const submitButton = $("#employeeSubmitButton");
  if (title) title.textContent = "Chỉnh sửa hồ sơ nhân viên";
  if (submitButton) submitButton.textContent = "Cập nhật nhân viên";
  openEmployeeModal();
}

function wireEvents() {
  $all(".nav button").forEach((button) => button.addEventListener("click", () => switchView(button.dataset.view)));
  document.addEventListener("click", (event) => {
    const orgPageButton = event.target.closest("[data-org-page]");
    if (orgPageButton) {
      const departmentId = orgPageButton.dataset.orgPage;
      const delta = Number(orgPageButton.dataset.orgDelta || 0);
      state.orgPages[departmentId] = Math.max(1, Number(state.orgPages[departmentId] || 1) + delta);
      renderOrg();
      return;
    }
    const commsPageButton = event.target.closest("[data-comms-page]");
    if (commsPageButton) {
      switchCommsPage(commsPageButton.dataset.commsPage);
      return;
    }
    const pageButton = event.target.closest("[data-page-key]");
    if (pageButton) {
      const key = pageButton.dataset.pageKey;
      const delta = Number(pageButton.dataset.pageDelta || 0);
      state.pagination[key] = Math.max(1, Number(state.pagination[key] || 1) + delta);
      if (key === "employees") renderEmployees();
      if (key === "contracts") renderContracts();
      if (key === "devices") renderDeviceRegistry();
      if (key === "dashboardAlerts") renderDashboard();
      if (key === "dashboardLeaves") renderDashboard();
      if (key === "leave") renderLeaves();
      if (key === "overtime") renderOvertime();
      if (key === "attendance") renderAttendance();
      if (key === "payroll") renderPayroll();
      if (key === "candidates") renderCandidates();
      if (key === "training") renderTraining();
      if (key === "notifications") renderNotifications();
      return;
    }
    const salaryToggle = event.target.closest("[data-toggle-salary-fund]");
    if (salaryToggle) {
      event.preventDefault();
      event.stopPropagation();
      state.showSalaryFund = !state.showSalaryFund;
      renderDashboard();
      return;
    }
    const detailButton = event.target.closest("[data-employee-detail]");
    if (detailButton) {
      openEmployeeDetail(detailButton.dataset.employeeDetail);
      return;
    }
    const contractDetailButton = event.target.closest("[data-contract-detail]");
    if (contractDetailButton) {
      openContractDetail(contractDetailButton.dataset.contractDetail);
      return;
    }
    const contractPdfButton = event.target.closest("[data-contract-pdf]");
    if (contractPdfButton) {
      openContractPdf(contractPdfButton.dataset.contractPdf).catch((error) => toast(error.message));
      return;
    }
    const detailTab = event.target.closest("[data-employee-tab]");
    if (detailTab) {
      state.employeeDetailTab = detailTab.dataset.employeeTab;
      renderEmployeeDetail();
      return;
    }
    const quickUrl = event.target.closest("[data-quick-url]");
    if (quickUrl) {
      window.location.href = quickUrl.dataset.quickUrl;
      return;
    }
    const quick = event.target.closest("[data-quick-view]");
    if (!quick) return;
    switchView(quick.dataset.quickView);
    if (quick.dataset.scrollTarget) {
      requestAnimationFrame(() => document.getElementById(quick.dataset.scrollTarget)?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }
  });
  $("#employeeSearch").addEventListener("input", () => {
    state.pagination.employees = 1;
    renderEmployees();
  });
  $("#contractSearch")?.addEventListener("input", (event) => {
    state.contractSearch = event.target.value || "";
    state.pagination.contracts = 1;
    renderContracts();
  });
  $("#deviceRegistrySearch")?.addEventListener("input", (event) => {
    state.deviceSearch = event.target.value || "";
    state.pagination.devices = 1;
    renderDeviceRegistry();
  });
  $("#attendanceLogSearch")?.addEventListener("input", (event) => {
    state.attendanceSearch = event.target.value || "";
    state.pagination.attendance = 1;
    renderAttendance();
  });
  $("#attendanceExportBtn")?.addEventListener("click", () => exportAttendanceExcel());
  $("#evaluationExportBtn")?.addEventListener("click", () => exportEvaluationsExcel());
  $("#leaveSearch")?.addEventListener("input", (event) => {
    state.leaveSearch = event.target.value || "";
    state.pagination.leave = 1;
    renderLeaves();
  });
  $("#overtimeSearch")?.addEventListener("input", (event) => {
    state.overtimeSearch = event.target.value || "";
    state.pagination.overtime = 1;
    renderOvertime();
  });

  // Overtime filter + bulk handlers
  state.overtimeFilter = state.overtimeFilter || { dept: "", type: "", from: "", to: "", groupByEmp: false };
  state.overtimeSelected = state.overtimeSelected || new Set();
  const refreshOtFilter = () => { state.pagination.overtime = 1; renderOvertime(); };
  $("#overtimeFilterDept")?.addEventListener("change", (e) => { state.overtimeFilter.dept = e.target.value || ""; refreshOtFilter(); });
  $("#overtimeFilterType")?.addEventListener("change", (e) => { state.overtimeFilter.type = e.target.value || ""; refreshOtFilter(); });
  $("#overtimeFilterFrom")?.addEventListener("change", (e) => { state.overtimeFilter.from = e.target.value || ""; refreshOtFilter(); });
  $("#overtimeFilterTo")?.addEventListener("change", (e) => { state.overtimeFilter.to = e.target.value || ""; refreshOtFilter(); });
  $("#overtimeGroupByEmp")?.addEventListener("change", (e) => { state.overtimeFilter.groupByEmp = e.target.checked; state.overtimeSelected.clear(); refreshOtFilter(); });
  $("#overtimeFilterReset")?.addEventListener("click", () => {
    state.overtimeFilter = { dept: "", type: "", from: "", to: "", groupByEmp: false };
    state.overtimeSelected.clear();
    ["overtimeFilterDept", "overtimeFilterType", "overtimeFilterFrom", "overtimeFilterTo"].forEach((id) => { const el = $("#" + id); if (el) el.value = ""; });
    const gb = $("#overtimeGroupByEmp"); if (gb) gb.checked = false;
    refreshOtFilter();
  });

  // Checkbox toggle per row
  document.addEventListener("change", (e) => {
    const cb = e.target.closest(".ot-row-check");
    if (cb) {
      const id = cb.dataset.id;
      if (!id) return;
      if (cb.checked) state.overtimeSelected.add(id); else state.overtimeSelected.delete(id);
      renderOvertime();
    }
  });

  // Chọn tất cả trang hiện tại
  $("#overtimeSelectAll")?.addEventListener("change", (e) => {
    const employeeIds = scopedEmployeeIds();
    let rows = state.data.overtimeRequests.filter((it) => employeeIds.has(it.employeeId));
    rows = applyOvertimeFilters(rows);
    const page = pageRows("overtime", rows, 30);
    const bulkable = overtimeBulkSelectables(page.rows);
    if (e.target.checked) bulkable.forEach((r) => state.overtimeSelected.add(r.id));
    else bulkable.forEach((r) => state.overtimeSelected.delete(r.id));
    renderOvertime();
  });

  // Bulk approve / reject
  async function bulkOvertimeDecision(action) {
    const ids = [...state.overtimeSelected];
    if (!ids.length) return;
    const verb = action === "approve" ? "duyệt" : "từ chối";
    let note = "";
    if (action === "reject") {
      note = prompt(`Lý do từ chối ${ids.length} đơn (bắt buộc):`, "");
      if (!note || !note.trim()) return;
    } else {
      if (!confirm(`Xác nhận ${verb} ${ids.length} đơn tăng ca đã chọn?`)) return;
    }
    try {
      const res = await api("/api/overtime-requests/bulk", {
        method: "POST",
        body: JSON.stringify({ ids, action, note: note.trim ? note.trim() : "" }),
      });
      toast(`${action === "approve" ? "Đã duyệt" : "Đã từ chối"}: ${res.success} đơn. Bỏ qua: ${res.skipped || 0}`);
      state.overtimeSelected.clear();
      load().then(() => renderOvertime());
    } catch (err) {
      alert(err.message || "Có lỗi khi xử lý hàng loạt.");
    }
  }
  $("#overtimeBulkApproveBtn")?.addEventListener("click", () => bulkOvertimeDecision("approve"));
  $("#overtimeBulkRejectBtn")?.addEventListener("click", () => bulkOvertimeDecision("reject"));

  // Group-row quick approve (khi gộp theo NV)
  document.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-overtime-group-approve]");
    if (!btn) return;
    const ids = btn.dataset.overtimeGroupApprove.split(",").filter(Boolean);
    if (!ids.length) return;
    if (!confirm(`Duyệt ${ids.length} đơn còn chờ của NV này?`)) return;
    try {
      const res = await api("/api/overtime-requests/bulk", {
        method: "POST",
        body: JSON.stringify({ ids, action: "approve" }),
      });
      toast(`Đã duyệt ${res.success} đơn.`);
      load().then(() => renderOvertime());
    } catch (err) { alert(err.message || "Lỗi."); }
  });

  // Expand group → tắt gộp + lọc theo NV đó
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-overtime-expand]");
    if (!btn) return;
    const empId = btn.dataset.overtimeExpand;
    const emp = (state.data?.employees || []).find((x) => x.id === empId);
    const name = emp?.fullName || "";
    state.overtimeFilter.groupByEmp = false;
    const gb = $("#overtimeGroupByEmp"); if (gb) gb.checked = false;
    state.overtimeSearch = name;
    const search = $("#overtimeSearch"); if (search) search.value = name;
    state.pagination.overtime = 1;
    renderOvertime();
  });
  $("#payrollMonthFilter")?.addEventListener("input", (event) => {
    state.payrollMonth = event.target.value || "";
    state.pagination.payroll = 1;
    renderPayroll();
  });
  $("#payrollSearchInput")?.addEventListener("input", (event) => {
    state.payrollSearchQuery = event.target.value.toLowerCase();
    state.pagination.payroll = 1;
    renderPayroll();
  });
  $("#paidHolidayForm [name=month]")?.addEventListener("input", (event) => {
    state.payrollMonth = event.target.value || state.payrollMonth;
    const textarea = $("#paidHolidayForm [name=holidays]");
    if (textarea) textarea.dataset.month = "";
    renderPayroll();
  });
  $("#payrollMonthClear")?.addEventListener("click", () => {
    state.payrollMonth = "";
    state.pagination.payroll = 1;
    renderPayroll();
  });
  $("#paidHolidayForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!policy().canRunPayroll) {
      toast("Vai trò hiện tại không có quyền cấu hình ngày nghỉ hưởng lương.");
      return;
    }
    const form = event.currentTarget;
    const month = form.elements.month?.value || state.payrollMonth;
    if (!month) {
      toast("Vui lòng chọn tháng áp dụng.");
      return;
    }
    const holidays = parsePaidHolidayLines(form.elements.holidays?.value || "", month);
    try {
      await api("/api/payroll/paid-holidays", { method: "PUT", body: JSON.stringify({ month, holidays }) });
      state.payrollMonth = month;
      await load();
      toast("Đã lưu cấu hình nghỉ lễ/nghỉ bù hưởng lương.");
    } catch (error) {
      toast(error.message);
    }
  });
  $("#payrollMonthExport")?.addEventListener("click", async () => {
    if (!state.payrollMonth) {
      toast("Vui lòng chọn tháng lương cần xuất.");
      return;
    }
    try {
      await downloadFile(`/api/payroll/export-month?month=${encodeURIComponent(state.payrollMonth)}`);
      toast("Đã tải file Excel bảng lương đã xác nhận.");
    } catch (error) {
      toast(error.message);
    }
  });
  $("#payrollMonthFinalize")?.addEventListener("click", async () => {
    if (!state.payrollMonth) {
      toast("Vui lòng chọn tháng lương cần chốt.");
      return;
    }
    if (!confirm(`Chốt lương tháng ${state.payrollMonth}? Chỉ các phiếu nhân viên đã xác nhận đúng sẽ được chốt.`)) return;
    try {
      await api(`/api/payroll/finalize-month`, { method: "POST", body: JSON.stringify({ month: state.payrollMonth }) });
      await load();
      toast("Đã chốt lương tháng. Có thể xuất Excel tổng hợp để trình ký.");
    } catch (error) {
      toast(error.message);
    }
  });
  $("#openEmployeeModal")?.addEventListener("click", openEmployeeModal);
  $("#resetAnnualLeaveBtn")?.addEventListener("click", async () => {
    const confirmText = prompt("CẢNH BÁO NGUY HIỂM: Hành động này sẽ đặt lại phép năm về 12 ngày, XÓA TOÀN BỘ phép tồn và lịch sử đơn nghỉ phép cũ của TẤT CẢ nhân viên. Hành động này KHÔNG THỂ hoàn tác.\n\nNhập chữ RESET (viết hoa) để xác nhận:");
    if (confirmText !== "RESET") {
      toast("Đã hủy thao tác reset.");
      return;
    }
    try {
      const { message } = await api("/api/employees/reset-annual-leave", { method: "POST" });
      toast(message || "Đã reset phép năm.");
      await load();
    } catch (error) {
      toast(error.message);
    }
  });
  $("#closeEmployeeModal")?.addEventListener("click", closeEmployeeModal);
  $("#employeeForm")?.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && event.target?.tagName !== "TEXTAREA") {
      event.preventDefault();
    }
  });
  $("#employeeForm [name=contractType]")?.addEventListener("change", syncEmployeeInsuranceFields);
  $("#closeEmployeeDetail")?.addEventListener("click", closeEmployeeDetail);
  $("#closePayrollDetail")?.addEventListener("click", closePayrollDetail);
  $("#editEmployeeDetail")?.addEventListener("click", () => {
    const employeeId = state.selectedEmployeeId;
    if (!employeeId) return;
    closeEmployeeDetail();
    openEmployeeEdit(employeeId);
  });
  $("#closeContractDetail")?.addEventListener("click", closeContractDetail);
  $("#employeeModal")?.addEventListener("click", (event) => {
    if (event.target.id === "employeeModal") event.stopPropagation();
  });
  $("#employeeDetailModal")?.addEventListener("click", (event) => {
    if (event.target.id === "employeeDetailModal") closeEmployeeDetail();
  });
  $("#contractDetailModal")?.addEventListener("click", (event) => {
    if (event.target.id === "contractDetailModal") closeContractDetail();
  });
  $("#payrollDetailModal")?.addEventListener("click", (event) => {
    if (event.target.id === "payrollDetailModal") event.stopPropagation();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (!$("#payrollDetailModal")?.hidden) closePayrollDetail();
    if (!$("#contractDetailModal")?.hidden) closeContractDetail();
    if (!$("#employeeDetailModal")?.hidden) closeEmployeeDetail();
  });
  $("#leaveForm [name=employeeId]").addEventListener("change", renderBalance);
  document.addEventListener("change", async (event) => {
    if (event.target.closest("#notificationForm [name=audience]")) {
      setupNotificationForm();
      return;
    }
    if (event.target.closest("#employeeAttendanceMonth")) {
      state.employeeAttendanceMonth = event.target.value || "";
      renderEmployeeDetail();
      return;
    }
    const select = event.target.closest("[data-employee-status]");
    if (!select) return;
    if (!policy().canManageEmployeeStatus) {
      toast("Vai trò hiện tại không có quyền đổi trạng thái nhân viên.");
      return;
    }
    const reason = select.value === "Đã nghỉ việc" ? prompt("Nhập lý do/ngày hiệu lực nghỉ việc:") || "" : "";
    try {
      await api(`/api/employees/${select.dataset.employeeStatus}/status`, { method: "PUT", body: JSON.stringify({ status: select.value, reason }) });
      await load();
      toast("Đã cập nhật trạng thái nhân viên.");
    } catch (error) {
      toast(error.message);
    }
  });

  $("#logoutBtn")?.addEventListener("click", () => {
    localStorage.removeItem("hrmToken");
    localStorage.removeItem("hrmUser");
    window.location.href = "/login.html";
  });

  wireForm("#employeeForm", "/api/employees", "Đã lưu hồ sơ nhân viên.", () => policy().canCreateEmployee);
  wireForm("#leaveForm", "/api/leave/requests", "Đã gửi đơn nghỉ phép.", () => policy().canSubmitLeaveForAll || policy().canSubmitOwnLeave || ["manager", "deputy_manager"].includes(state.role));
  wireForm("#attendanceForm", "/api/attendance", "Đã lưu log chấm công.", () => policy().canEnterAttendance || policy().canSelfCheckin);
  wireForm("#companyNetworkForm", "/api/company-networks", "Đã thêm IP WiFi công ty.", () => hasSystemAdminRole());
  document.addEventListener("click", async (event) => {
    const delBtn = event.target.closest("[data-network-delete]");
    if (!delBtn) return;
    if (!confirm("Xóa IP này khỏi danh sách WiFi công ty?")) return;
    try {
      await api(`/api/company-networks/${delBtn.dataset.networkDelete}`, { method: "DELETE" });
      await load();
      toast("Đã xóa IP.");
    } catch (error) { toast(error.message); }
  });
  wireForm("#overtimeForm", "/api/overtime", "Đã gửi giờ tăng ca.", () => policy().canSubmitOvertime);
  wireForm("#nightShiftForm", "/api/night-shift", "Đã gửi đơn trực đêm.", () => policy().canSubmitOvertime);
  wireForm("#payrollAutoForm", "/api/payroll/calculate", "Đã chạy tính lương tự động. Công lấy từ log, tăng ca lấy từ đơn đã duyệt.", () => policy().canRunPayroll);
  wireForm("#candidateForm", "/api/candidates", "Đã lưu hồ sơ ứng viên.", () => policy().canRecruit);
  wireForm("#trainingForm", "/api/trainings", "Đã lưu khóa học.", () => policy().canManageTraining);
  wireNotificationForm();

  document.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-leave-action]");
    const overtimeButton = event.target.closest("[data-overtime-action]");
    const nightShiftButton = event.target.closest("[data-nightshift-action]");
    const alertButton = event.target.closest("[data-alert-action]");
    const payrollButton = event.target.closest("[data-payroll-action]");
    const deviceResetButton = event.target.closest("[data-device-reset]");
    const deviceRequestButton = event.target.closest("[data-device-request-action]");
    const passwordResetButton = event.target.closest("[data-password-reset]");
    const contractButton = event.target.closest("[data-contract-create]");
    const payrollExportButton = event.target.closest("[data-payroll-export]");
    const payrollDetailButton = event.target.closest("[data-payroll-detail]");
    const payrollSaveButton = event.target.closest("[data-payroll-save]");
    const bulkSendPayrollBtn = event.target.closest("#bulkSendPayrollBtn");
    
    if (bulkSendPayrollBtn) {
      if (!policy().canRunPayroll) return;
      const month = $("#payrollMonthFilter")?.value || state.payrollMonth;
      const records = state.data.payrollRecords.filter(item => (!month || item.month === month) && item.status === "Nháp");
      if (records.length === 0) {
        showToast("Không có bảng lương nháp nào để gửi.");
        return;
      }
      if (!confirm(`Bạn có chắc muốn gửi ${records.length} bảng lương nháp cho nhân viên kiểm tra?`)) return;
      
      bulkSendPayrollBtn.disabled = true;
      bulkSendPayrollBtn.textContent = "Đang gửi...";
      try {
        let successCount = 0;
        for (const record of records) {
          await putJson(`/api/payroll/${record.id}/send-employee`, {});
          successCount++;
        }
        showToast(`Đã gửi thành công ${successCount} bảng lương.`);
        await loadState();
        renderApp();
      } catch (err) {
        showToast(err.message, "danger");
      } finally {
        bulkSendPayrollBtn.disabled = false;
        bulkSendPayrollBtn.textContent = "Gửi hàng loạt cho nhân viên";
      }
      return;
    }

    if (!button && !overtimeButton && !nightShiftButton && !alertButton && !payrollButton && !deviceResetButton && !deviceRequestButton && !passwordResetButton && !contractButton && !payrollExportButton && !payrollDetailButton && !payrollSaveButton) return;
    if (payrollSaveButton) {
      if (!policy().canRunPayroll && !policy().canResolvePayrollDispute) {
        toast("Vai trò hiện tại không có quyền chỉnh phiếu lương.");
        return;
      }
      const payrollId = payrollSaveButton.dataset.payrollSave;
      const reasonInput = $all("[data-payroll-reason]").find((input) => input.dataset.payrollId === payrollId);
      const adjustmentReason = String(reasonInput?.value || "").trim();
      if (!adjustmentReason) {
        toast("Cần nhập lý do sửa trước khi lưu phiếu lương.");
        reasonInput?.focus();
        return;
      }
      const payload = { adjustmentReason, pitCalculationMode: "manual", manualPitReason: adjustmentReason };
      $all("[data-payroll-field]").filter((input) => input.dataset.payrollId === payrollId).forEach((input) => {
        payload[input.dataset.payrollField] = input.value;
      });
      const originalText = payrollSaveButton.textContent;
      try {
        payrollSaveButton.disabled = true;
        payrollSaveButton.textContent = "Đang lưu...";
        await api(`/api/payroll/${payrollId}`, { method: "PUT", body: JSON.stringify(payload) });
        await load();
        if (!$("#payrollDetailModal")?.hidden) renderPayrollDetail();
        toast("Đã lưu chỉnh sửa phiếu lương và đưa về nháp.");
      } catch (error) {
        toast(error.message);
      } finally {
        payrollSaveButton.disabled = false;
        payrollSaveButton.textContent = originalText;
      }
      return;
    }
    if (payrollDetailButton) {
      openPayrollDetail(payrollDetailButton.dataset.payrollDetail);
      return;
    }
    if (payrollExportButton) {
      try {
        await downloadFile(`/api/payroll/${payrollExportButton.dataset.payrollExport}/export`);
        toast("Đã tải file Excel bảng lương.");
      } catch (error) {
        toast(error.message);
      }
      return;
    }
    if (deviceRequestButton) {
      if (!policy().canManageDevices) {
        toast("Chỉ Admin HR được duyệt thiết bị chấm công.");
        return;
      }
      const action = deviceRequestButton.dataset.deviceRequestAction;
      await api(`/api/device-requests/${deviceRequestButton.dataset.id}/${action}`, { method: "PUT", body: JSON.stringify({}) });
      await load();
      toast(action === "approve" ? "Đã duyệt thiết bị chấm công." : "Đã từ chối yêu cầu thiết bị.");
      return;
    }
    if (contractButton) {
      if (!policy().canManageContracts) {
        toast("Vai trò hiện tại không có quyền làm hợp đồng cho nhân viên.");
        return;
      }
      await api(`/api/employees/${contractButton.dataset.contractCreate}/contract`, { method: "PUT", body: JSON.stringify({}) });
      await load();
      toast(`Đã làm hợp đồng và gửi sang tài khoản ${contractButton.dataset.employeeCode}.`);
      return;
    }
    if (passwordResetButton) {
      if (!policy().canManageEmployeeAccounts) {
        toast("Chỉ Admin HR được reset mật khẩu nhân viên.");
        return;
      }
      const code = passwordResetButton.dataset.employeeCode;
      if (!confirm(`Reset mật khẩu của ${code}?\n\nNhân viên sẽ được yêu cầu tự đặt mật khẩu cá nhân khi đăng nhập lại.`)) return;
      await api(`/api/employees/${passwordResetButton.dataset.passwordReset}/reset-password`, { method: "PUT", body: JSON.stringify({}) });
      await load();
      toast(`Đã reset mật khẩu. ${code} sẽ tự đặt mật khẩu khi đăng nhập lại.`);
      return;
    }
    if (deviceResetButton) {
      if (!policy().canManageDevices) {
        toast("Chỉ Admin HR được reset thiết bị chấm công.");
        return;
      }
      await api(`/api/employees/${deviceResetButton.dataset.deviceReset}/reset-device`, { method: "PUT", body: JSON.stringify({}) });
      await load();
      toast("Đã reset thiết bị. Lần chấm công WiFi tiếp theo sẽ đăng ký lại.");
      return;
    }
    if (payrollButton) {
      const action = payrollButton.dataset.payrollAction;
      if (["confirm", "complain"].includes(action) && !policy().canReviewOwnPayroll) {
        toast("Vai trò hiện tại không có quyền phản hồi phiếu lương.");
        return;
      }
      if (["approve", "reject"].includes(action) && !policy().canApprovePayroll) {
        toast("Vai trò hiện tại không có quyền duyệt phiếu lương.");
        return;
      }
      if (action === "send-employee" && !policy().canRunPayroll) {
        toast("Vai trò hiện tại không có quyền gửi phiếu lương cho nhân viên.");
        return;
      }
      if (action === "resend" && !policy().canResolvePayrollDispute) {
        toast("Vai trò hiện tại không có quyền xử lý khiếu nại lương.");
        return;
      }
      const note = ["complain", "reject", "resend"].includes(action) ? prompt("Nhập ghi chú xử lý phiếu lương:") || "" : "";
      await api(`/api/payroll/${payrollButton.dataset.id}/${action}`, { method: "PUT", body: JSON.stringify({ note }) });
      await load();
      toast(action === "send-employee" || action === "resend" ? "Đã gửi phiếu lương cho nhân viên kiểm tra." : "Đã cập nhật quy trình phiếu lương.");
      return;
    }
    if (overtimeButton) {
      const action = overtimeButton.dataset.overtimeAction;
      if (action !== "confirm" && !policy().canApproveOvertime) {
        toast("Vai trò hiện tại không có quyền duyệt tăng ca.");
        return;
      }
      const note = action === "reject"
        ? prompt("Nhập lý do từ chối tăng ca:") || ""
        : action === "hr-confirm"
          ? prompt("Nhập ghi chú HR xác nhận giờ tăng ca (nếu có):") || ""
          : "";
      if (action === "reject" && !note.trim()) {
        toast("Vui lòng nhập lý do để cập nhật đơn tăng ca.");
        return;
      }
      await api(`/api/overtime/${overtimeButton.dataset.id}/${action}`, { method: "PUT", body: JSON.stringify({ note }) });
      await load();
      toast(action === "confirm" ? "Đã xác nhận tăng ca. HR sẽ kiểm tra giờ tính lương." : "Đã cập nhật đơn tăng ca.");
      return;
    }
    if (nightShiftButton) {
      if (!policy().canApproveOvertime) {
        toast("Vai trò hiện tại không có quyền duyệt trực đêm.");
        return;
      }
      const nsAction = nightShiftButton.dataset.nightshiftAction;
      const nsNote = nsAction === "reject"
        ? prompt("Nhập lý do từ chối trực đêm:") || ""
        : "";
      if (nsAction === "reject" && !nsNote.trim()) {
        toast("Vui lòng nhập lý do từ chối đơn trực đêm.");
        return;
      }
      await api(`/api/night-shift/${nightShiftButton.dataset.id}/${nsAction}`, { method: "PUT", body: JSON.stringify({ note: nsNote }) });
      await load();
      renderNightShift();
      toast("Đã cập nhật đơn trực đêm.");
      return;
    }
    if (alertButton) {
      if (!policy().canSeeAlerts) {
        toast("Vai trò hiện tại không có quyền xử lý cảnh báo.");
        return;
      }
      await api(`/api/alerts/${alertButton.dataset.id}/${alertButton.dataset.alertAction}`, { method: "PUT", body: JSON.stringify({}) });
      await load();
      toast("Đã xử lý cảnh báo.");
      return;
    }
    const action = button.dataset.leaveAction;
    if (["approve", "reject", "revoke"].includes(action) && !policy().canApproveLeave) {
      toast("Vai trò hiện tại không có quyền duyệt đơn.");
      return;
    }
    let note = "";
    if (action === "reject") {
      note = prompt("Nhập lý do từ chối:") || "";
      if (!note.trim()) {
        toast("Vui lòng nhập lý do từ chối đơn nghỉ phép.");
        return;
      }
    } else if (action === "revoke") {
      note = prompt("Nhập lý do thu hồi đơn đã duyệt (bắt buộc):") || "";
      if (!note.trim()) {
        toast("Vui lòng nhập lý do thu hồi.");
        return;
      }
    } else if (action === "approve" && ["manager", "deputy_manager"].includes(state.role)) {
      const days = Number(button.dataset.days || 0);
      if (days >= 3) {
        note = prompt(`Đơn nghỉ ${days} ngày (dài hạn) — Trưởng phòng cần ghi rõ tình hình công việc và phương án xử lý để Giám đốc nắm:\n\nVí dụ: "${days <= 5 ? 'Bàn giao cho [tên] phụ trách, không ảnh hưởng tiến độ' : 'Đã sắp xếp bàn giao đầy đủ, dự án X có [tên] thay thế'}"`)
        || "";
        if (!note.trim()) {
          toast("Đơn nghỉ dài hạn (≥3 ngày) cần có ghi chú của trưởng phòng để Giám đốc duyệt.");
          return;
        }
      }
    }
    try {
      const originalText = button.textContent;
      if (action === "cancel") {
        button.disabled = true;
        button.textContent = "Đang hủy...";
      }
      if (action === "revoke") {
        button.disabled = true;
        button.textContent = "Đang thu hồi...";
      }
      await api(`/api/leave/requests/${button.dataset.id}/${action}`, { method: "PUT", body: JSON.stringify({ note }) });
      await load();
      if (action === "cancel") toast("Đã hủy đơn nghỉ phép. Phép đã được hoàn lại tự động.");
      else if (action === "revoke") toast("Đã thu hồi đơn phép. Phép đã được hoàn lại cho nhân viên.");
      else toast("Đã cập nhật trạng thái đơn nghỉ phép.");
    } catch (error) {
      button.disabled = false;
      if (action === "cancel") button.textContent = "Hủy đơn";
      if (action === "revoke") button.textContent = "Thu hồi";
      toast(error.message);
    }
  });
}

async function renderBalance() {
  const select = $("#leaveForm [name=employeeId]");
  const employeeId = state.role === "employee" ? state.actorId : select.value;
  if (!employeeId) return;
  if (state.role === "employee") select.value = state.actorId;
  const balance = await api(`/api/leave/balance/${employeeId}`);
  const year = balance.year || new Date().getFullYear();
  const annualLeave = balance.annualLeave ?? balance.entitled ?? 0;
  const carriedOver = balance.carriedOver ?? 0;
  const accrued = balance.accrued ?? annualLeave;
  const remaining = annualLeave + carriedOver - balance.used - balance.pending;
  $("#leaveBalanceBox").innerHTML = `
    Số dư phép năm ${year}: <strong>${remaining} ngày</strong>
    <div style="font-size: 0.9em; color: var(--text-muted, #64748b); margin-top: 4px;">
      Phép năm: ${annualLeave} · Đã dùng: ${balance.used} · Đang chờ: ${balance.pending}
    </div>
  `;
}

// Rich Text Editor
(function initRTE() {
  const editor = document.getElementById("rteEditor");
  const source = document.getElementById("rteSource");
  const hidden = document.getElementById("rteHiddenContent");
  const htmlToggle = document.getElementById("rteHtmlToggle");
  const blockSelect = document.getElementById("rteBlockType");
  if (!editor) return;

  let htmlMode = false;

  function syncHidden() {
    hidden.value = htmlMode ? source.value : editor.innerHTML;
  }

  document.querySelectorAll(".rte-toolbar button[data-cmd]").forEach(btn => {
    btn.addEventListener("click", () => {
      if (htmlMode) return;
      const cmd = btn.dataset.cmd;
      if (cmd === "createLink") {
        const url = prompt("Nhập URL:", "https://");
        if (url) document.execCommand("createLink", false, url);
      } else if (cmd === "insertTable") {
        const rows = parseInt(prompt("Số dòng:", "3"), 10) || 3;
        const cols = parseInt(prompt("Số cột:", "3"), 10) || 3;
        let html = "<table><thead><tr>";
        for (let c = 0; c < cols; c++) html += "<th>Tiêu đề</th>";
        html += "</tr></thead><tbody>";
        for (let r = 0; r < rows - 1; r++) {
          html += "<tr>";
          for (let c = 0; c < cols; c++) html += "<td>&nbsp;</td>";
          html += "</tr>";
        }
        html += "</tbody></table><p><br></p>";
        document.execCommand("insertHTML", false, html);
      } else {
        document.execCommand(cmd, false, null);
      }
      editor.focus();
      syncHidden();
    });
  });

  if (blockSelect) {
    blockSelect.addEventListener("change", () => {
      if (htmlMode) return;
      document.execCommand("formatBlock", false, blockSelect.value);
      editor.focus();
      syncHidden();
    });
  }

  if (htmlToggle) {
    htmlToggle.addEventListener("click", () => {
      htmlMode = !htmlMode;
      if (htmlMode) {
        source.value = editor.innerHTML;
        editor.style.display = "none";
        source.style.display = "block";
        htmlToggle.style.background = "var(--primary,#0ea5e9)";
        htmlToggle.style.color = "#fff";
      } else {
        editor.innerHTML = source.value;
        source.style.display = "none";
        editor.style.display = "block";
        htmlToggle.style.background = "";
        htmlToggle.style.color = "";
      }
      syncHidden();
    });
  }

  editor.addEventListener("input", syncHidden);
  source.addEventListener("input", syncHidden);

  const form = document.getElementById("notificationForm");
  if (form) {
    form.addEventListener("submit", (e) => {
      syncHidden();
      if (!hidden.value || hidden.value === "<br>" || hidden.value.replace(/<[^>]*>/g, "").trim() === "") {
        e.preventDefault();
        e.stopImmediatePropagation();
        toast("Vui lòng nhập nội dung thông báo.");
        editor.focus();
      }
    }, true);
    form.addEventListener("reset", () => {
      setTimeout(() => { editor.innerHTML = ""; source.value = ""; hidden.value = ""; }, 0);
    });
  }
})();

enhancePickers();
(function initMoneyFormat() {
  function fmt(v) {
    const n = String(v).replace(/[^\d]/g, "");
    return n.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  }
  window.formatAllMoneyInputs = function() {
    document.querySelectorAll("input").forEach(inp => {
      if (!moneyFieldNames.has(inp.name) || document.activeElement === inp) return;
      const raw = String(inp.value || "").replace(/[^\d]/g, "");
      if (raw) inp.value = fmt(raw);
    });
  };
  document.addEventListener("input", (e) => {
    const inp = e.target;
    if (inp.tagName !== "INPUT" || !moneyFieldNames.has(inp.name)) return;
    const raw = inp.value.replace(/[^\d]/g, "");
    const pos = inp.selectionStart;
    const dotsBefore = (inp.value.slice(0, pos).match(/\./g) || []).length;
    inp.value = fmt(raw);
    const dotsAfter = (inp.value.slice(0, pos).match(/\./g) || []).length;
    inp.setSelectionRange(pos + dotsAfter - dotsBefore, pos + dotsAfter - dotsBefore);
  });
  document.addEventListener("focusin", (e) => {
    const inp = e.target;
    if (inp.tagName !== "INPUT" || !moneyFieldNames.has(inp.name)) return;
    if (inp.value && !/\./.test(inp.value)) inp.value = fmt(inp.value);
  });
  document.addEventListener("focusout", (e) => {
    const inp = e.target;
    if (inp.tagName !== "INPUT" || !moneyFieldNames.has(inp.name)) return;
    const raw = inp.value.replace(/[^\d]/g, "");
    inp.value = raw ? fmt(raw) : "";
  });
})();
wireEvents();
load().catch((error) => toast(error.message));

window.editJobChecklist = function(id) {
  const emp = state.data.employees.find(e => e.id === id);
  if (!emp) return;
  const currentText = (emp.jobChecklist || []).map(t => `${t.task}|${t.weight}`).join("\n");
  const input = prompt(`Nhập checklist công việc cho ${emp.fullName}.\nMỗi dòng 1 công việc theo định dạng: Tên công việc|Trọng số (%)\nVí dụ:\nLập trình Frontend|40\nLập trình Backend|60`, currentText);
  if (input === null) return;
  
  const oldChecklist = emp.jobChecklist || [];
  const newChecklist = input.split("\n").map(line => line.trim()).filter(Boolean).map(line => {
    const parts = line.split("|");
    const task = parts[0].trim();
    // Giữ nguyên id của công việc cũ (trùng tên) để điểm đã chấm không bị mất khi đồng bộ phiếu đánh giá
    const existing = oldChecklist.find(t => String(t.task || "").trim() === task);
    return { id: existing?.id || ("CHK" + Math.random().toString(36).substr(2, 6)), task, weight: Number(parts[1]) || 0 };
  });
  
  const total = newChecklist.reduce((sum, t) => sum + t.weight, 0);
  if (total !== 100 && newChecklist.length > 0) {
    if (!confirm(`Tổng trọng số là ${total}%, không phải 100%. Bạn có chắc chắn muốn lưu không?`)) return;
  }
  
  api(`/api/employees/${id}`, { method: "PUT", body: JSON.stringify({ jobChecklist: newChecklist }) }).then(res => {
    const synced = Number(res?.syncedEvaluations) || 0;
    toast(synced > 0
      ? `Cập nhật checklist thành công. Đã cập nhật ${synced} phiếu đánh giá chưa hoàn thành theo checklist mới.`
      : "Cập nhật checklist thành công");
    load().then(() => {
       renderEmployeeDetail(state.data.employees.find(e => e.id === id));
    });
  }).catch(err => alert(err.message));
};
function canManageEmployee(targetEmployeeId) {
  const role = state.role || user.systemRole || "employee";
  const isHR = ["hr_admin", "hr_staff", "director"].includes(role);
  if (isHR) return true;  // HR/Director always can manage
  if (!state.actorId) return false;
  if (role === "manager" || role === "deputy_manager") {
    const actor = (state.data?.employees || []).find(e => e.id === state.actorId);
    if (!actor) return false;
    const depts = [actor.departmentId, ...(Array.isArray(actor.secondaryDepartmentIds) ? actor.secondaryDepartmentIds : [])].filter(Boolean);
    const target = (state.data?.employees || []).find(e => e.id === targetEmployeeId);
    if (!target) return false;
    
    // Ngăn phó phòng quản lý trưởng phòng/giám đốc/HR
    if (role === "deputy_manager" && ["manager", "director", "hr_admin", "hr_staff"].includes(target.systemRole)) return false;
    // Ngăn trưởng phòng quản lý giám đốc/HR
    if (role === "manager" && ["director", "hr_admin", "hr_staff"].includes(target.systemRole)) return false;
    
    return depts.includes(target.departmentId);
  }
  return state.actorId === targetEmployeeId;
}


function renderEvaluations() {
  const evalSection = document.getElementById("evaluations");
  const isHR = ["hr_admin", "hr_staff", "director"].includes(state.role);
  const isManager = state.role === "manager" || state.role === "deputy_manager";
  const canCreateEval = isHR; // Chỉ HR/Director mới được tạo đợt đánh giá
  const canTrackEval = isHR || isManager; // HR + Trưởng/Phó phòng đều xem và chấm điểm
  // Hiện/ẩn nút tạo phiếu (chỉ HR)
  if (evalSection) evalSection.classList.toggle("eval-hr-visible", canCreateEval);

  const allEvals = state.data.performanceEvaluations || [];
  const myActorId = state.actorId;

  // "Phiếu của tôi" = evaluations belonging to the current logged-in employee
  const myEval = allEvals.filter(e => e.employeeId === myActorId);

  // "Phiếu cần theo dõi" = for HR → all; for manager → subordinates only (not self)
  let trackingEval = [];
  if (isHR) {
    trackingEval = allEvals.filter(e => e.employeeId !== myActorId);
  } else if (isManager) {
    trackingEval = allEvals.filter(e => canManageEmployee(e.employeeId) && e.employeeId !== myActorId);
  }

  // Ô tìm kiếm + Xuất Excel: chỉ cho HR / Trưởng-Phó phòng
  const evalSearchEl = document.getElementById("evaluationSearch");
  const evalExportEl = document.getElementById("evaluationExportBtn");
  if (evalSearchEl) evalSearchEl.style.display = canTrackEval ? "" : "none";
  if (evalExportEl) evalExportEl.style.display = canTrackEval ? "" : "none";
  trackingEval = filterEvaluationsBySearch(trackingEval, state.evaluationSearch);
  state.evaluationExportRows = trackingEval;

  // Render "Phiếu đánh giá của tôi" - only show if actor has an employee record
  const mySection = document.getElementById("myEvaluationsTable");
  if (mySection) {
    const hideMyEvals = ["hr_admin", "hr_staff", "director", "manager"].includes(state.role);
    if (hideMyEvals) {
      // HR / Manager không cần làm tự đánh giá
      mySection.closest(".panel").style.display = "none";
    } else {
      mySection.closest(".panel").style.display = "";
      mySection.innerHTML = `
        <thead><tr><th>Tháng</th><th>Trạng thái</th><th>Điểm NV</th><th>Điểm QL</th><th>Kết quả</th><th>Thao tác</th></tr></thead>
        <tbody>
          ${myEval.length ? myEval.map(e => `
            <tr>
              <td>${e.month}</td>
              <td>${evalStatusBadge(e.status)}</td>
              <td>${e.employeeTotalScore ? e.employeeTotalScore.toFixed(1) : ''}</td>
              <td>${e.managerTotalScore ? e.managerTotalScore.toFixed(1) : ''}</td>
              <td>${e.finalScore ? `<strong>${e.finalScore.toFixed(1)}</strong> (${e.systemRemark})` : ''}</td>
              <td><button class="ghost" onclick="openEvaluationModal('${e.id}')">${e.status === "PENDING_EMPLOYEE" ? "Tự đánh giá" : "Xem"}</button></td>
            </tr>
          `).join("") : '<tr><td colspan="6">Không có đợt đánh giá nào.</td></tr>'}
        </tbody>
      `;
    }
  }

  // Render tracking panel (HR + Trưởng/Phó phòng đều xem được)
  const managerSection = document.getElementById("managerEvaluationsSection");
  if (managerSection) {
    if (canTrackEval) {
      managerSection.style.display = "block";
      const titleEl = managerSection.querySelector("h2");
      if (titleEl) titleEl.textContent = isHR ? "Tất cả phiếu đánh giá nhân viên" : "Phiếu đánh giá nhân viên phòng";
      document.getElementById("managerEvaluationsTable").innerHTML = `
        <thead><tr><th>Nhân viên</th><th>Tháng</th><th>Trạng thái</th><th>Điểm NV</th><th>Điểm QL</th><th>Thao tác</th></tr></thead>
        <tbody>
          ${trackingEval.length ? trackingEval.map(e => {
            const emp = (state.data.employees || []).find(em => em.id === e.employeeId);
            return `
            <tr>
              <td>${emp ? emp.fullName : e.employeeId}</td>
              <td>${e.month}</td>
              <td>${evalStatusBadge(e.status)}</td>
              <td>${e.employeeTotalScore ? e.employeeTotalScore.toFixed(1) : '—'}</td>
              <td>${e.managerTotalScore ? e.managerTotalScore.toFixed(1) : '—'}</td>
              <td><button class="ghost" onclick="openEvaluationModal('${e.id}')">${e.status === 'PENDING_EMPLOYEE' ? 'Xem' : 'Chấm điểm'}</button></td>
            </tr>`;
          }).join("") : `<tr><td colspan="6">${(state.evaluationSearch || "").trim() ? "Không tìm thấy phiếu đánh giá phù hợp." : "Chưa có phiếu đánh giá nào trong phòng."}</td></tr>`}
        </tbody>
      `;
    } else {
      managerSection.style.display = "none";
    }
  }
}

const EVAL_STATUS_LABEL = { PENDING_EMPLOYEE: "Chờ tự đánh giá", PENDING_MANAGER: "Chờ QL duyệt", COMPLETED: "Hoàn tất" };

function evaluationEmployeeInfo(evaluation) {
  const emp = (state.data.employees || []).find(em => em.id === evaluation.employeeId) || {};
  const dept = (state.data.departments || []).find(d => d.id === emp.departmentId);
  return { code: emp.code || "", name: emp.fullName || evaluation.employeeId || "", department: dept?.name || emp.departmentName || "" };
}

function normalizeSearchText(value) {
  return String(value || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
}

// Tìm theo tên, mã NV, phòng ban, tháng, trạng thái, xếp loại (không phân biệt dấu)
function filterEvaluationsBySearch(list, keyword) {
  const q = normalizeSearchText(keyword).trim();
  if (!q) return list;
  return list.filter(e => {
    const info = evaluationEmployeeInfo(e);
    const haystack = normalizeSearchText([info.code, info.name, info.department, e.month, EVAL_STATUS_LABEL[e.status] || e.status, e.systemRemark].join(" "));
    return q.split(/\s+/).every(word => haystack.includes(word));
  });
}

function exportEvaluationsExcel() {
  const rows = state.evaluationExportRows || [];
  if (!rows.length) return toast("Không có phiếu đánh giá nào để xuất.");
  const esc = (v) => String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const num = (v) => (Number(v) ? Number(v).toFixed(1) : "");
  const headers = ["STT", "Mã NV", "Họ tên", "Phòng ban", "Tháng", "Trạng thái", "Điểm NV (30%)", "Điểm QL (70%)", "Điểm tổng", "Xếp loại", "Chi tiết công việc (trọng số: NV / QL)"];
  const sorted = [...rows].sort((a, b) => String(b.month).localeCompare(String(a.month)) || String(evaluationEmployeeInfo(a).code).localeCompare(String(evaluationEmployeeInfo(b).code), "vi", { numeric: true }));
  const bodyHtml = sorted.map((e, i) => {
    const info = evaluationEmployeeInfo(e);
    const detail = (e.checklistScores || []).map(t => `${t.taskName} (${t.weight}%): ${t.employeeScore || "-"} / ${t.managerScore || "-"}`).join("; ");
    const cells = [i + 1, info.code, info.name, info.department, e.month, EVAL_STATUS_LABEL[e.status] || e.status, num(e.employeeTotalScore), num(e.managerTotalScore), num(e.finalScore), e.systemRemark || "", detail];
    return `<tr>${cells.map((c, idx) => `<td style="${[1, 4].includes(idx) ? "mso-number-format:'@'" : ""}">${esc(c)}</td>`).join("")}</tr>`;
  }).join("");
  const sheetName = "DanhGiaNangLuc";
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="UTF-8"><!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>${sheetName}</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]--></head>
<body><table border="1" style="border-collapse:collapse"><thead><tr>${headers.map(h => `<th style="background:#0A3D3A;color:#fff;font-weight:bold">${esc(h)}</th>`).join("")}</tr></thead><tbody>${bodyHtml}</tbody></table></body></html>`;
  const blob = new Blob(["﻿" + html], { type: "application/vnd.ms-excel;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `DanhGiaNangLuc_${new Date().toISOString().slice(0, 10)}.xls`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

$("#evaluationSearch") && $("#evaluationSearch").addEventListener("input", (event) => {
  state.evaluationSearch = event.target.value || "";
  renderEvaluations();
});
$("#evaluationExportBtn") && $("#evaluationExportBtn").addEventListener("click", () => exportEvaluationsExcel());

function evalStatusBadge(status) {
  if (status === "PENDING_EMPLOYEE") return badge("Chờ tự đánh giá", "warn");
  if (status === "PENDING_MANAGER") return badge("Chờ QL duyệt", "warn");
  if (status === "COMPLETED") return badge("Hoàn tất", "ok");
  return badge(status, "neutral");
}

window.openEvaluationModal = function(id) {
  const evaluation = (state.data.performanceEvaluations || []).find(e => e.id === id);
  if (!evaluation) return;
  const isSelf = evaluation.employeeId === (state.actorId || user.id);
  const canEvaluate = (isSelf && evaluation.status === "PENDING_EMPLOYEE") || (!isSelf && evaluation.status === "PENDING_MANAGER" && canManageEmployee(evaluation.employeeId));
  const isCompleted = evaluation.status === "COMPLETED";
  
  $("#evaluationIdInput").value = evaluation.id;
  const emp = state.data.employees.find(e => e.id === evaluation.employeeId);
  $("#evaluationModalTitle").textContent = `Đánh giá Năng lực - ${evaluation.month}`;
  $("#evaluationModalMeta").textContent = emp ? emp.fullName : "";
  
  let html = `<table class="table">
    <thead><tr>
      <th>Công việc</th>
      <th style="width:80px; text-align:center;">Trọng số</th>
      <th style="width:100px; text-align:center;">Điểm NV (1-10)</th>
      <th style="width:100px; text-align:center;">Điểm QL (1-10)</th>
    </tr></thead>
    <tbody>
  `;
  
  evaluation.checklistScores.forEach((item, index) => {
    html += `<tr>
      <td>${item.taskName}</td>
      <td style="text-align:center;">${item.weight}%</td>
      <td style="text-align:center;">
        ${(isSelf && canEvaluate) ? `<input type="number" name="empScore_${item.taskId}" min="1" max="10" step="0.5" value="${item.employeeScore || ''}" required style="width: 70px;">` : (item.employeeScore || '-')}
      </td>
      <td style="text-align:center;">
        ${(!isSelf && canEvaluate) ? `<input type="number" name="mgrScore_${item.taskId}" min="1" max="10" step="0.5" value="${item.managerScore || ''}" required style="width: 70px;">` : (item.managerScore || '-')}
      </td>
    </tr>`;
  });
  
  html += `</tbody></table>`;
  $("#evaluationChecklistContainer").innerHTML = html;
  
  if (isCompleted || (!isSelf && evaluation.status === "PENDING_MANAGER")) {
    $("#evaluationResultSection").style.display = "block";
    $("#evalResEmp").textContent = evaluation.employeeTotalScore ? evaluation.employeeTotalScore.toFixed(1) : '0';
    $("#evalResMgr").textContent = evaluation.managerTotalScore ? evaluation.managerTotalScore.toFixed(1) : '0';
    $("#evalResFinal").textContent = evaluation.finalScore ? evaluation.finalScore.toFixed(1) : '0';
    $("#evalResRemark").textContent = evaluation.systemRemark || 'Chưa đánh giá';
  } else {
    $("#evaluationResultSection").style.display = "none";
  }
  
  $("#submitEvaluationBtn").style.display = canEvaluate ? "inline-block" : "none";

  // HR/Director được làm mới phiếu theo checklist mới (khi phiếu chưa COMPLETED)
  const refreshBtn = $("#refreshEvaluationChecklistBtn");
  if (refreshBtn) {
    const isHRRole = ["hr_admin", "hr_staff", "director"].includes(state.role);
    const canRefresh = isHRRole && evaluation.status !== "COMPLETED";
    refreshBtn.style.display = canRefresh ? "inline-block" : "none";
    refreshBtn.dataset.evalId = evaluation.id;
  }

  $("#evaluationModal").hidden = false;
};

$("#refreshEvaluationChecklistBtn") && $("#refreshEvaluationChecklistBtn").addEventListener("click", () => {
  const evaluationId = $("#refreshEvaluationChecklistBtn").dataset.evalId;
  if (!evaluationId) return;
  if (!confirm("Làm mới phiếu đánh giá theo checklist công việc mới nhất của nhân viên?\n\n⚠️ Điểm NV & QL đã chấm sẽ bị xóa, phiếu quay lại trạng thái 'Chờ tự đánh giá'.")) return;
  api("/api/performance-evaluations/refresh-checklist", {
    method: "POST",
    body: JSON.stringify({ evaluationId })
  }).then(() => {
    toast("Đã làm mới phiếu theo checklist mới");
    $("#evaluationModal").hidden = true;
    load().then(() => renderEvaluations());
  }).catch(err => alert(err.message));
});

$("#closeEvaluationModal") && $("#closeEvaluationModal").addEventListener("click", () => {
  $("#evaluationModal").hidden = true;
});

$("#evaluationForm") && $("#evaluationForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const evaluationId = $("#evaluationIdInput").value;
  const evaluation = (state.data.performanceEvaluations || []).find(ev => ev.id === evaluationId);
  const isSelf = evaluation.employeeId === (state.actorId || user.id);
  const endpoint = isSelf ? "/api/performance-evaluations/self" : "/api/performance-evaluations/manager";
  const prefix = isSelf ? "empScore_" : "mgrScore_";
  
  const scores = [];
  const formData = new FormData(e.target);
  for (let [key, value] of formData.entries()) {
    if (key.startsWith(prefix)) {
      scores.push({ taskId: key.replace(prefix, ""), score: Number(value) });
    }
  }
  
  api(endpoint, { method: "POST", body: JSON.stringify({ evaluationId, scores }) }).then(res => {
    toast("Nộp đánh giá thành công");
    $("#evaluationModal").hidden = true;
    load().then(() => renderEvaluations());
  }).catch(err => alert(err.message));
});


$("#btnCreateSingleEvaluation") && $("#btnCreateSingleEvaluation").addEventListener("click", () => {
  const code = prompt("Nhập mã nhân viên (VD: NV001) để tạo phiếu đánh giá riêng:");
  if (!code) return;
  const emp = state.data.employees.find(e => e.code.toUpperCase() === code.toUpperCase());
  if (!emp) return alert("Không tìm thấy mã nhân viên này!");
  if (!confirm(`Tạo phiếu đánh giá năng lực cho ${emp.fullName} trong tháng này?`)) return;
  
  const createSingle = (replace) => api("/api/evaluation-single", { method: "POST", body: JSON.stringify({ employeeId: emp.id, replace }) });
  const statusLabel = { PENDING_EMPLOYEE: "Chờ NV tự đánh giá", PENDING_MANAGER: "Chờ QL chấm", COMPLETED: "Hoàn tất" };
  createSingle(false).catch(err => {
    if (err.data?.code !== "EVALUATION_EXISTS") throw err;
    const st = statusLabel[err.data.existingStatus] || err.data.existingStatus || "";
    const ok = confirm(`${emp.fullName} đã có phiếu đánh giá tháng ${err.data.month} (trạng thái: ${st}).\n\nTạo lại phiếu mới theo checklist hiện tại?\nToàn bộ điểm NV và QL của phiếu cũ sẽ bị xóa, nhân viên phải tự đánh giá lại.`);
    if (!ok) return null;
    return createSingle(true).then(r => (r.replaced = true, r));
  }).then(r => {
    if (!r) return;
    toast(r.replaced ? "Đã tạo lại phiếu đánh giá theo checklist mới" : "Đã tạo phiếu đánh giá");
    load().then(() => renderEvaluations());
  }).catch(err => alert(err.message));
});

$("#btnCreateEvaluationCycle") && $("#btnCreateEvaluationCycle").addEventListener("click", () => {
  if (!confirm("Tạo / bổ sung đợt đánh giá năng lực cho tháng này?\n\n(Nếu tháng này đã có đợt, hệ thống sẽ bổ sung phiếu cho những NV còn thiếu, không tạo đợt trùng.)")) return;
  api("/api/evaluation-cycles", { method: "POST", body: JSON.stringify({}) }).then((r) => {
    const created = r?.created ?? 0;
    const alreadyHad = r?.alreadyHad ?? 0;
    const skipped = r?.skipped ?? 0;
    const skippedList = r?.skippedEmployees || [];
    const isNew = r?.isNewCycle;
    let msg = isNew
      ? `Đã tạo đợt đánh giá mới: ${created} phiếu.`
      : `Đợt tháng này đã có sẵn. Bổ sung: ${created} phiếu mới (${alreadyHad} NV đã có phiếu trước đó).`;
    if (skipped > 0) {
      msg += `\n\n⚠️ ${skipped} nhân viên bị bỏ qua vì chưa có checklist công việc:\n\n`;
      msg += skippedList.slice(0, 40).map(e => `• ${e.code} — ${e.fullName}`).join("\n");
      if (skippedList.length > 40) msg += `\n... và ${skippedList.length - 40} người khác`;
      msg += `\n\nVui lòng vào tab Nhân viên → Chỉnh sửa → Checklist công việc để bổ sung, rồi bấm lại nút này.`;
      alert(msg);
    } else {
      toast(msg);
    }
    load().then(() => renderEvaluations());
  }).catch(err => alert(err.message));
});
