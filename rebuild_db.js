const fs = require('fs');
const path = require('path');

// Đọc defaultDb từ server.js
const serverContent = fs.readFileSync('server.js', 'utf8');

// Tìm đoạn defaultDb
const match = serverContent.match(/const defaultDb\s*=\s*(\{[\s\S]+?\n\}\s*;)/);
if (!match) {
  console.error('Không tìm thấy defaultDb trong server.js');
  process.exit(1);
}

// Eval the object
let defaultDb;
try {
  defaultDb = eval('(' + match[1].replace(/;$/, '') + ')');
} catch(e) {
  console.error('Lỗi parse defaultDb:', e.message);
  process.exit(1);
}

console.log('departments:', defaultDb.departments.map(d => d.name).join(', '));
console.log('adminAccounts:', defaultDb.adminAccounts ? defaultDb.adminAccounts.length : 0);

fs.mkdirSync('data', { recursive: true });
fs.writeFileSync('data/hrm-db.json', JSON.stringify(defaultDb, null, 2), 'utf8');
console.log('Đã tạo lại data/hrm-db.json thành công!');
