const fs = require('fs');
const db = JSON.parse(fs.readFileSync('data/hrm-db.json', 'utf8'));

// Escape for MySQL string literal
const escaped = JSON.stringify(db, null, 0)
  .replace(/\\/g, '\\\\')
  .replace(/'/g, "\\'");

const sql = `-- Khôi phục dữ liệu HRM sạch (cấu trúc phòng ban mới)
-- Chạy file này trên phpMyAdmin > tab SQL

UPDATE hrm_state SET data = '${escaped}', updated_at = NOW() WHERE id = 'main';

-- Nếu chưa có dòng main, dùng câu lệnh sau thay thế:
-- INSERT INTO hrm_state (id, data) VALUES ('main', '${escaped}')
-- ON DUPLICATE KEY UPDATE data = VALUES(data);
`;

fs.writeFileSync('restore_mysql.sql', sql, 'utf8');
console.log('Đã tạo restore_mysql.sql - size:', fs.statSync('restore_mysql.sql').size, 'bytes');
