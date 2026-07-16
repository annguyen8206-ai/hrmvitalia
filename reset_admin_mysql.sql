-- ============================================================
-- Script reset mật khẩu Admin HRM Vitalia trên MySQL
-- Chạy trong phpMyAdmin > database: vnlmxujrhosting_hrm
-- ============================================================

-- Bước 1: Xem dữ liệu hiện tại trong bảng hrm_state
SELECT id, LEFT(data, 500) as data_preview, updated_at FROM `hrm_state`;

-- ============================================================
-- Bước 2: Chạy đoạn SQL bên dưới để reset mật khẩu admin
-- Mật khẩu mới sẽ là: vitaliahmd2026
-- ============================================================

UPDATE `hrm_state`
SET `data` = JSON_SET(
  `data`,
  '$.adminAccounts[0].passwordHash',
  'pbkdf2$sha256$120000$6d8825192603e8bdea05e8e6969974fb$f3ad3b494b7ee01459d310526231ed3f811c3d2d81b2eaa7ee6361aa09af404c',
  '$.adminAccounts[0].status',
  'ACTIVE',
  '$.sessions',
  JSON_ARRAY()
)
WHERE id = 'main';

-- Kiểm tra kết quả
SELECT 
  JSON_EXTRACT(data, '$.adminAccounts[0].username') as username,
  JSON_EXTRACT(data, '$.adminAccounts[0].status') as status,
  CHAR_LENGTH(JSON_UNQUOTE(JSON_EXTRACT(data, '$.adminAccounts[0].passwordHash'))) as hash_length
FROM `hrm_state`
WHERE id = 'main';
