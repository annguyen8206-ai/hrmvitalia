const fs = require('fs');
const data = fs.readFileSync('data/hrm-db.json', 'utf8');
const escaped = data.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
const sql = `UPDATE hrm_state SET data = '${escaped}' WHERE id = 'main';`;
fs.writeFileSync('update_mysql.sql', sql);
console.log('Created update_mysql.sql');
