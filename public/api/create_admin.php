<?php
/**
 * Tạo tài khoản admin mặc định
 * Chạy script này một lần để tạo tài khoản admin
 */

require_once __DIR__ . '/config.php';
require_once __DIR__ . '/app.php';

// Sử dụng config đã load
$config = load_config();
$pdo = pdo_conn($config);
$table = $config['state_table'] ?? 'hrm_state';

// Đọc state hiện tại
$pdo->exec("CREATE TABLE IF NOT EXISTS `$table` (id VARCHAR(64) NOT NULL PRIMARY KEY, data LONGTEXT NOT NULL, updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
$stmt = $pdo->query("SELECT data FROM `$table` WHERE id = 'main' LIMIT 1");
$row = $stmt->fetch();

if (!$row) {
    echo "Chưa có dữ liệu HRM. Cần import dữ liệu ban đầu trước.\n";
    exit(1);
}

$db = json_decode((string)$row['data'], true);
if (!is_array($db)) {
    echo "Dữ liệu không hợp lệ.\n";
    exit(1);
}

// Khởi tạo adminAccounts nếu chưa có
if (!isset($db['adminAccounts']) || !is_array($db['adminAccounts'])) {
    $db['adminAccounts'] = [];
}

// Kiểm tra xem đã có admin chưa
$hasAdmin = false;
foreach ($db['adminAccounts'] as $admin) {
    if (($admin['username'] ?? '') === 'admin') {
        $hasAdmin = true;
        break;
    }
}

if ($hasAdmin) {
    echo "Tài khoản admin đã tồn tại.\n";
    echo "Username: admin\n";
    echo "Mật khẩu: (giữ nguyên mật khẩu cũ)\n";
    exit(0);
}

// Hash mật khẩu mặc định: admin@123
$salt = bin2hex(random_bytes(16));
$hash = hash_pbkdf2('sha256', 'admin@123', $salt, 120000, 64, false);
$passwordHash = "pbkdf2\$sha256\$120000\$$salt\$$hash";

// Tạo admin ID
$adminId = 'ADM' . strtoupper(bin2hex(random_bytes(4)));

$db['adminAccounts'][] = [
    'id' => $adminId,
    'username' => 'admin',
    'passwordHash' => $passwordHash,
    'fullName' => 'Quản trị viên',
    'systemRole' => 'hr_admin',
    'status' => 'ACTIVE',
    'createdAt' => date(DATE_ATOM),
];

// Ghi lại state
$stmt = $pdo->prepare("INSERT INTO `$table` (id, data) VALUES ('main', :data) ON DUPLICATE KEY UPDATE data = VALUES(data)");
$stmt->execute([':data' => json_encode($db, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)]);

echo "=== TẠO TÀI KHOẢN ADMIN THÀNH CÔNG ===\n";
echo "Username: admin\n";
echo "Mật khẩu: admin@123\n";
echo "\n";
echo "Vui lòng đổi mật khẩu sau khi đăng nhập lần đầu!\n";
