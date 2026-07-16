const fs = require('fs');
const path = require('path');

const serverFile = path.join(__dirname, 'server.js');
let serverJs = fs.readFileSync(serverFile, 'utf8');

// Insert getEmployeeDepartmentIds
const getEmployeeDepts = `
function getEmployeeDepartmentIds(employee) {
  if (!employee) return [];
  const primary = employee.departmentId ? [employee.departmentId] : [];
  const secondary = Array.isArray(employee.secondaryDepartmentIds) ? employee.secondaryDepartmentIds : [];
  return [...new Set([...primary, ...secondary])].filter(Boolean);
}
`;
serverJs = serverJs.replace(
  /function isInManagedDepartment\(actor, employee\) {/g,
  `${getEmployeeDepts}\nfunction isInManagedDepartment(actor, employee) {`
);

// Update isInManagedDepartment logic
serverJs = serverJs.replace(
  /return Boolean\(actor\?\.departmentId && employee\?\.departmentId && actor\.departmentId === employee\.departmentId\);/g,
  'const actorDepts = getEmployeeDepartmentIds(actor);\n  const empDepts = getEmployeeDepartmentIds(employee);\n  return actorDepts.some(id => empDepts.includes(id));'
);

// Update notificationVisibleTo
serverJs = serverJs.replace(
  /\(item\.departmentId && item\.departmentId === actor\.departmentId\)/g,
  '(item.departmentId && getEmployeeDepartmentIds(actor).includes(item.departmentId))'
);

fs.writeFileSync(serverFile, serverJs, 'utf8');

// Update app.php
const appPhpFile = path.join(__dirname, 'public', 'api', 'app.php');
if (fs.existsSync(appPhpFile)) {
    let appPhp = fs.readFileSync(appPhpFile, 'utf8');
    
    const getPhpEmployeeDepts = `
function get_employee_department_ids(\$employee) {
    if (!\$employee) return [];
    \$primary = !empty(\$employee['departmentId']) ? [\$employee['departmentId']] : [];
    \$secondary = isset(\$employee['secondaryDepartmentIds']) && is_array(\$employee['secondaryDepartmentIds']) ? \$employee['secondaryDepartmentIds'] : [];
    return array_values(array_unique(array_filter(array_merge(\$primary, \$secondary))));
}
`;
    appPhp = appPhp.replace(
        /function manager_same_department/g,
        `${getPhpEmployeeDepts}\nfunction manager_same_department`
    );

    // Update manager_same_department
    appPhp = appPhp.replace(
        /&& \(\$manager\['departmentId'\] \?\? ''\) !== '' && \(\$manager\['departmentId'\] \?\? ''\) === \(\$employee\['departmentId'\] \?\? ''\)/g,
        '&& !empty(array_intersect(get_employee_department_ids($manager), get_employee_department_ids($employee)))'
    );

    // Update can_access_employee
    appPhp = appPhp.replace(
        /&& \(\$actor\['departmentId'\] \?\? ''\) !== '' && \(\$actor\['departmentId'\] \?\? ''\) === \(\$employee\['departmentId'\] \?\? ''\)/g,
        '&& !empty(array_intersect(get_employee_department_ids($actor), get_employee_department_ids($employee)))'
    );

    // Update can_submit_overtime_for_employee
    appPhp = appPhp.replace(
        /&& \(\$actor\['departmentId'\] \?\? ''\) !== '' && \(\$actor\['departmentId'\] \?\? ''\) === \(\$employee\['departmentId'\] \?\? ''\)/g,
        '&& !empty(array_intersect(get_employee_department_ids($actor), get_employee_department_ids($employee)))'
    );

    // Update scoped_employee_ids
    appPhp = appPhp.replace(
        /\|\| \(\(\$e\['departmentId'\] \?\? ''\) === \(\$actor\['departmentId'\] \?\? ''\)\)/g,
        '|| !empty(array_intersect(get_employee_department_ids($actor), get_employee_department_ids($e)))'
    );

    fs.writeFileSync(appPhpFile, appPhp, 'utf8');
}


// Update app.js
const appFile = path.join(__dirname, 'public', 'app.js');
let appJs = fs.readFileSync(appFile, 'utf8');

// Update openEmployeeEdit to handle select-multiple
appJs = appJs.replace(
  /if \(field\.type === "file"\) \{/g,
  `if (field.type === "select-multiple") {\n      Array.from(field.options).forEach(opt => {\n        opt.selected = Array.isArray(value) && value.includes(opt.value);\n      });\n      return;\n    }\n    if (field.type === "file") {`
);

fs.writeFileSync(appFile, appJs, 'utf8');

// Update index.html
const indexFile = path.join(__dirname, 'public', 'index.html');
let indexHtml = fs.readFileSync(indexFile, 'utf8');

indexHtml = indexHtml.replace(
  /<label>Phòng ban <select name="departmentId" data-options="departments"><\/select><\/label>/g,
  '<label>Phòng ban chính <select name="departmentId" data-options="departments"></select></label>\n              <label>Phòng kiêm nhiệm <select multiple name="secondaryDepartmentIds" data-options="departments" size="2" style="height: auto;"></select></label>'
);

fs.writeFileSync(indexFile, indexHtml, 'utf8');

console.log("Patch applied for concurrent departments.");
