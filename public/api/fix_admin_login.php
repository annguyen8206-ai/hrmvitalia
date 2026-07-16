<?php
/**
 * Fix Admin Login - Sửa lỗi đăng nhập admin
 * Upload lên hosting và truy cập để chạy
 * 
 * Script này:
 * 1. Kiểm tra adminAccounts
 * 2. Nếu có admin nhưng passwordHash sai format -> reset password
 * 3. Nếu không có admin nào -> tạo mới
 * 4. Không xóa dữ liệu khác
 */

require_once __DIR__ . '/config.php';

function pdo_conn(array $config): PDO {
    $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', 
        $config['db_host'], (int)$config['db_port'], $config['db_name']);
    return new PDO($dsn, $config['db_user'], $config['db_password'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
}

function hash_password(string $password): string {
    $salt = bin2hex(random_bytes(16));
    $hash = hash_pbkdf2('sha256', $password, $salt, 120000, 64, false);
    return "pbkdf2\$sha256\$120000\$$salt\$$hash";
}

function verify_password(string $password, ?string $stored): bool {
    if (!$stored) return false;
    $parts = explode('$', $stored);
    if (count($parts) !== 5 || $parts[0] !== 'pbkdf2') return false;
    [, $algo, $rounds, $salt, $expected] = $parts;
    $actual = hash_pbkdf2($algo, $password, $salt, (int)$rounds, 64, false);
    return hash_equals($expected, $actual);
}

header('Content-Type: application/json; charset=utf-8');

try {
    $config = require __DIR__ . '/config.php';
    $pdo = pdo_conn($config);
    $table = $config['state_table'] ?? 'hrm_state';

    // Đọc state hiện tại
    $pdo->exec("CREATE TABLE IF NOT EXISTS `$table` (id VARCHAR(64) NOT NULL PRIMARY KEY, data LONGTEXT NOT NULL, updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
    $stmt = $pdo->query("SELECT data FROM `$table` WHERE id = 'main' LIMIT 1");
    $row = $stmt->fetch();

    if (!$row) {
        echo json_encode(['error' => 'Chưa có dữ liệu HRM'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $db = json_decode((string)$row['data'], true);
    if (!is_array($db)) {
        echo json_encode(['error' => 'Dữ liệu không hợp lệ'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $changes = [];
    
    // Đảm bảo adminAccounts tồn tại
    if (!isset($db['adminAccounts']) || !is_array($db['adminAccounts'])) {
        $db['adminAccounts'] = [];
        $changes[] = 'Khởi tạo adminAccounts array';
    }

    // Tìm admin username 'admin'
    $adminIndex = -1;
    foreach ($db['adminAccounts'] as $i => $admin) {
        if (($admin['username'] ?? '') === 'admin') {
            $adminIndex = $i;
            break;
        }
    }

    $defaultPassword = 'vitaliahmd2026'; // Mật khẩu mặc định
    $newHash = hash_password($defaultPassword);

    if ($adminIndex >= 0) {
        // Đã có admin 'admin' - kiểm tra password
        $oldHash = $db['adminAccounts'][$adminIndex]['passwordHash'] ?? '';
        $canVerify = verify_password($defaultPassword, $oldHash);
        
        if (!$canVerify || empty($oldHash)) {
            // Reset password
            $db['adminAccounts'][$adminIndex]['passwordHash'] = $newHash;
            $db['adminAccounts'][$adminIndex]['status'] = 'ACTIVE';
            $changes[] = "Reset password cho admin 'admin' (hash cũ: " . substr($oldHash, 0, 20) . "...)";
        } else {
            $changes[] = "Admin 'admin' đã có password hợp lệ, không thay đổi";
        }
    } else {
        // Tạo admin mới
        $adminId = 'ADM' . strtoupper(bin2hex(random_bytes(4)));
        $db['adminAccounts'][] = [
            'id' => $adminId,
            'username' => 'admin',
            'passwordHash' => $newHash,
            'fullName' => 'Quản trị viên',
            'systemRole' => 'hr_admin',
            'status' => 'ACTIVE',
            'createdAt' => date(DATE_ATOM),
        ];
        $changes[] = "Tạo admin mới: $adminId";
    }

    // Kiểm tra employees có tài khoản admin/manager không có password
    if (isset($db['employees'])) {
        foreach ($db['employees'] as $i => $emp) {
            if (in_array($emp['systemRole'] ?? '', ['hr_admin', 'hr_staff', 'director', 'manager', 'deputy_manager']) && empty($emp['passwordHash'])) {
                // Tài khoản quản lý chưa có password - set mặc định
                $db['employees'][$i]['passwordHash'] = $newHash;
                $db['employees'][$i]['accountStatus'] = 'ACTIVE';
                $db['employees'][$i]['passwordSetAt'] = date(DATE_ATOM);
                $changes[] = "Set password mặc định cho employee {$emp['code']} ({$emp['systemRole']})";
            }
        }
    }

    // Ghi lại nếu có thay đổi
    if (!empty($changes)) {
        $stmt = $pdo->prepare("INSERT INTO `$table` (id, data) VALUES ('main', :data) ON DUPLICATE KEY UPDATE data = VALUES(data)");
        $stmt->execute([':data' => json_encode($db, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)]);
    }

    echo json_encode([
        'success' => true,
        'message' => 'Hoàn tất kiểm tra/sửa lỗi đăng nhập',
        'changes' => $changes,
        'login_info' => [
            'username' => 'admin',
            'password' => $defaultPassword,
            'note' => 'Đăng nhập ngay và đổi mật khẩu!'
        ],
        'admin_count' => count($db['adminAccounts']),
        'employee_count' => count($db['employees'] ?? [])
    ], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);

} catch (Exception $e) {
    echo json_encode([
        'error' => $e->getMessage(),
        'file' => $e->getFile(),
        'line' => $e->getLine()
    ], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
}
