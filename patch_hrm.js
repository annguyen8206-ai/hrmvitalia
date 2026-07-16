const fs = require('fs');
const path = require('path');

const serverFile = path.join(__dirname, 'server.js');
let serverJs = fs.readFileSync(serverFile, 'utf8');

// Update allowedRoles
serverJs = serverJs.replace(
  /const allowedRoles = new Set\(\["employee", "manager", "hr_staff", "hr_admin", "director"\]\);/g,
  'const allowedRoles = new Set(["employee", "manager", "deputy_manager", "hr_staff", "hr_admin", "director"]);'
);

// Update managerIds for dropdowns
serverJs = serverJs.replace(
  /\["manager", "director", "hr_admin", "hr_staff"\]\.includes\(item\.systemRole\)/g,
  '["manager", "deputy_manager", "director", "hr_admin", "hr_staff"].includes(item.systemRole)'
);

// Update canBroadcast
serverJs = serverJs.replace(
  /return hasRole\(tokenUser, \["hr_admin", "hr_staff", "director", "manager"\]\);/g,
  'return hasRole(tokenUser, ["hr_admin", "hr_staff", "director", "manager", "deputy_manager"]);'
);

// Update canAccessEmployee
serverJs = serverJs.replace(
  /if \(tokenUser\.role === "manager"\) return isInManagedDepartment\(actor, employee\);/g,
  'if (["manager", "deputy_manager"].includes(tokenUser.role)) return isInManagedDepartment(actor, employee);'
);

// Update directApprover and leave request manager finder
serverJs = serverJs.replace(
  /\["manager", "director"\]\.includes\((entry|item)\.systemRole\)/g,
  '["manager", "deputy_manager", "director"].includes($1.systemRole)'
);

// Update canApproveForEmployee
serverJs = serverJs.replace(
  /return Boolean\(actor && employee && tokenUser\.role === "manager" && isInManagedDepartment\(actor, employee\)\);/g,
  'return Boolean(actor && employee && ["manager", "deputy_manager"].includes(tokenUser.role) && isInManagedDepartment(actor, employee));'
);

// Update canSubmitOvertimeForEmployee
serverJs = serverJs.replace(
  /if \(tokenUser\?\.role === "manager"\) return employee\.id === actor\.id \|\| isInManagedDepartment\(actor, employee\);/g,
  'if (["manager", "deputy_manager"].includes(tokenUser?.role)) return employee.id === actor.id || isInManagedDepartment(actor, employee);'
);

// Update canEnterManualAttendanceForEmployee
serverJs = serverJs.replace(
  /return Boolean\(actor && employee && tokenUser\?\.role === "manager" && employee\.id !== actor\.id && isInManagedDepartment\(actor, employee\)\);/g,
  'return Boolean(actor && employee && ["manager", "deputy_manager"].includes(tokenUser?.role) && employee.id !== actor.id && isInManagedDepartment(actor, employee));'
);

// Update scopedEmployeeIdsForToken
serverJs = serverJs.replace(
  /if \(tokenUser\.role === "manager"\) \{/g,
  'if (["manager", "deputy_manager"].includes(tokenUser.role)) {'
);

// Update scopedBootstrap leave/overtime filtering
serverJs = serverJs.replace(
  /leaveRequests: view\.leaveRequests\.filter\(\(item\) => employeeIds\.has\(item\.employeeId\)\),/g,
  'leaveRequests: view.leaveRequests.filter((item) => employeeIds.has(item.employeeId) || (actor && item.managerId === actor.id)),'
);
serverJs = serverJs.replace(
  /overtimeRequests: view\.overtimeRequests\.filter\(\(item\) => employeeIds\.has\(item\.employeeId\)\),/g,
  'overtimeRequests: view.overtimeRequests.filter((item) => employeeIds.has(item.employeeId) || (actor && item.managerId === actor.id)),'
);

// In leave requests
serverJs = serverJs.replace(
  /const isManagerStepFallback = item\.status === "PENDING_HR" && item\.managerId && item\.managerId === tokenEmployee\(db, tokenUser\)\?\.id && !item\.managerApprovedAt;/g,
  'const isManagerStepFallback = item.status === "PENDING_HR" && item.managerId && item.managerId === tokenEmployee(db, tokenUser)?.id && !item.managerApprovedAt;\n    if ((action === "approve" || action === "reject") && tokenUser.id === item.employeeId) return send(res, 403, { error: "Bạn không thể tự duyệt/từ chối đơn của chính mình." });'
);
// In overtime requests
serverJs = serverJs.replace(
  /const canManagerHandle = tokenUser\?\.role === "manager" && item\.employeeId !== overtimeActorId && hasManagerPermission;/g,
  'const canManagerHandle = ["manager", "deputy_manager"].includes(tokenUser?.role) && item.employeeId !== overtimeActorId && hasManagerPermission;\n    if ((action === "approve" || action === "reject") && tokenUser.id === item.employeeId) return send(res, 403, { error: "Bạn không thể tự duyệt/từ chối đơn của chính mình." });'
);

// In leave requests, also update role check for rejection
serverJs = serverJs.replace(
  /const canManagerReject = \(\["PENDING_MANAGER", "PENDING_L1"\]\.includes\(item\.status\) \|\| isManagerStepFallback\) && tokenUser\?\.role === "manager" && hasManagerPermission;/g,
  'const canManagerReject = (["PENDING_MANAGER", "PENDING_L1"].includes(item.status) || isManagerStepFallback) && ["manager", "deputy_manager"].includes(tokenUser?.role) && hasManagerPermission;'
);

// Update tokenUser?.role === "manager" in isManagerStep / approval block in leave requests
serverJs = serverJs.replace(
  /if \(\(isManagerStep \|\| isManagerStepFallback\) && tokenUser\?\.role === "manager" && hasManagerPermission\) \{/g,
  'if ((isManagerStep || isManagerStepFallback) && ["manager", "deputy_manager"].includes(tokenUser?.role) && hasManagerPermission) {'
);

fs.writeFileSync(serverFile, serverJs, 'utf8');

// Patch app.js
const appFile = path.join(__dirname, 'public', 'app.js');
let appJs = fs.readFileSync(appFile, 'utf8');

appJs = appJs.replace(/state\.role === "manager"/g, '["manager", "deputy_manager"].includes(state.role)');
appJs = appJs.replace(/\["manager", "director", "hr_admin"\]\.includes\(item\.systemRole\)/g, '["manager", "deputy_manager", "director", "hr_admin"].includes(item.systemRole)');
appJs = appJs.replace(/\["director", "manager", "hr_admin", "hr_staff"\]\.includes\(state\.role\)/g, '["director", "manager", "deputy_manager", "hr_admin", "hr_staff"].includes(state.role)');
appJs = appJs.replace(/\["employee", "manager"\]\.includes\(state\.role\)/g, '["employee", "manager", "deputy_manager"].includes(state.role)');
appJs = appJs.replace(/\["manager", "hr_admin", "hr_staff"\]\.includes\(state\.role\)/g, '["manager", "deputy_manager", "hr_admin", "hr_staff"].includes(state.role)');

appJs = appJs.replace(
  /const isManager = m\.systemRole === "manager";/g,
  'const isManager = m.systemRole === "manager";\n    const isDeputy = m.systemRole === "deputy_manager";'
);
appJs = appJs.replace(
  /return `<li class="\$\{isManager \? "manager" : ""\}">\$\{isManager \? `<span class="org-star">⭐<\/span>` : ""\}\$\{item\.fullName \|\| "Chưa cập nhật"\}<\/li>`;/g,
  'return `<li class="${isManager ? "manager" : isDeputy ? "deputy" : ""}">${isManager ? `<span class="org-star">⭐</span>` : isDeputy ? `<span class="org-star" style="color: #64b5f6;">✨</span>` : ""}${item.fullName || "Chưa cập nhật"}</li>`;'
);

const indexFile = path.join(__dirname, 'public', 'index.html');
if (fs.existsSync(indexFile)) {
  let indexHtml = fs.readFileSync(indexFile, 'utf8');
  indexHtml = indexHtml.replace(
    /<option value="manager">Trưởng phòng<\/option>/g,
    '<option value="manager">Trưởng phòng</option>\n            <option value="deputy_manager">Phó phòng</option>'
  );
  fs.writeFileSync(indexFile, indexHtml, 'utf8');
}

fs.writeFileSync(appFile, appJs, 'utf8');
console.log("Patch applied successfully.");
