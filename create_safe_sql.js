const fs = require('fs');
const db = JSON.parse(fs.readFileSync('data/hrm-db.json', 'utf8'));
const deps = db.departments;
const escapedDeps = JSON.stringify(deps).replace(/'/g, "''");
const sql = `UPDATE hrm_state SET data = JSON_SET(data, '$.departments', JSON_EXTRACT('${escapedDeps}', '$')) WHERE id = 'main';`;
fs.writeFileSync('safe_update_departments.sql', sql);
console.log('Created safe_update_departments.sql');
