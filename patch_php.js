const fs = require('fs');
const path = require('path');

const appPhpFile = path.join(__dirname, 'public', 'api', 'app.php');
if (!fs.existsSync(appPhpFile)) {
    console.log("app.php not found");
    process.exit(1);
}
let appPhp = fs.readFileSync(appPhpFile, 'utf8');

// Update allowed_roles if it exists
appPhp = appPhp.replace(
    /\['employee', 'manager', 'hr_staff', 'hr_admin', 'director'\]/g,
    "['employee', 'manager', 'deputy_manager', 'hr_staff', 'hr_admin', 'director']"
);

// Update managerIds
appPhp = appPhp.replace(
    /\['manager', 'director', 'hr_admin', 'hr_staff'\]/g,
    "['manager', 'deputy_manager', 'director', 'hr_admin', 'hr_staff']"
);

// Update has_role checks for manager
appPhp = appPhp.replace(
    /\['hr_admin',\s*'hr_staff',\s*'director',\s*'manager'\]/g,
    "['hr_admin', 'hr_staff', 'director', 'manager', 'deputy_manager']"
);
appPhp = appPhp.replace(
    /\['hr_admin',\s*'hr_staff',\s*'director',\s*'manager',\s*'system_admin'\]/g,
    "['hr_admin', 'hr_staff', 'director', 'manager', 'deputy_manager', 'system_admin']"
);
appPhp = appPhp.replace(
    /\['hr_admin',\s*'hr_staff',\s*'manager',\s*'employee'\]/g,
    "['hr_admin', 'hr_staff', 'manager', 'deputy_manager', 'employee']"
);
appPhp = appPhp.replace(
    /\['employee',\s*'manager'\]/g,
    "['employee', 'manager', 'deputy_manager']"
);

// Update manager condition checks
appPhp = appPhp.replace(
    /\(\$user\['role'\] \?\? ''\) === 'manager'/g,
    "in_array($user['role'] ?? '', ['manager', 'deputy_manager'], true)"
);
appPhp = appPhp.replace(
    /\(\$user\['role'\] \?\? ''\) !== 'manager'/g,
    "!in_array($user['role'] ?? '', ['manager', 'deputy_manager'], true)"
);

// direct approver check
appPhp = appPhp.replace(
    /in_array\(\$candidate\['systemRole'\] \?\? '', \['manager', 'director'\], true\)/g,
    "in_array($candidate['systemRole'] ?? '', ['manager', 'deputy_manager', 'director'], true)"
);

// For cross-department visibility in PHP
// leaveRequests & overtimeRequests filtering
appPhp = appPhp.replace(
    /\$view\['leaveRequests'\] = \$byEmployee\(\$view\['leaveRequests'\]\);/g,
    "\$view['leaveRequests'] = array_values(array_filter(\$view['leaveRequests'], function(\$item) use (\$employeeIds, \$actor) { return in_array(\$item['employeeId'], \$employeeIds, true) || (\$actor && (\$item['managerId'] ?? '') === \$actor['id']); }));"
);
appPhp = appPhp.replace(
    /\$view\['overtimeRequests'\] = \$byEmployee\(\$view\['overtimeRequests'\]\);/g,
    "\$view['overtimeRequests'] = array_values(array_filter(\$view['overtimeRequests'], function(\$item) use (\$employeeIds, \$actor) { return in_array(\$item['employeeId'], \$employeeIds, true) || (\$actor && (\$item['managerId'] ?? '') === \$actor['id']); }));"
);

// Self-approve prevention in PHP
appPhp = appPhp.replace(
    /(\$hasManagerPermission = .*;)/g,
    "$1\n            if ((\$action === 'approve' || \$action === 'reject') && (\$user['id'] ?? '') === (\$request['employeeId'] ?? '')) respond(403, ['error' => 'Bạn không thể tự duyệt/từ chối đơn của chính mình.']);"
);

// has_role($user, ['manager'])
appPhp = appPhp.replace(
    /has_role\(\$user, \['manager'\]\)/g,
    "has_role($user, ['manager', 'deputy_manager'])"
);

fs.writeFileSync(appPhpFile, appPhp, 'utf8');
console.log("PHP Patch applied successfully.");
