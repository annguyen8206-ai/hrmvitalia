<?php
/**
 * diagnose_login.php
 * Script chẩn đoán và fix lỗi hash mật khẩu không khớp giữa Node.js và PHP.
 *
 * Node.js dùng: pbkdf2Sync(pass, salt, 120000, 32, 'sha256') → hex 64 ký tự
 * PHP dùng:     hash_pbkdf2('sha256', pass, salt, 120000, 64)  → hex 128 ký tự
 *
 * Nếu nhân viên đặt mật khẩu qua Node.js, hash có 64 ký tự hex → PHP verify fail.
 *
 * Script này:
 * 1. Đọc DB từ MySQL
 * 2. In ra tất cả nhân viên có hash, độ dài hash, và kết quả verify thử
 * 3. (Tùy chọn) Reset mật khẩu cho nhân viên bị lỗi
 *
 * CẢNH BÁO: Xóa file này khỏi hosting sau khi dùng xong!
 */
declare(strict_types=1);
date_default_timezone_set('Asia/Ho_Chi_Minh');
header('Content-Type: text/plain; charset=utf-8');

// Bảo vệ bằng secret key (thay đổi giá trị này trước khi upload)
$SECRET = 'vitalia_diagnose_2026';
if (($_GET['key'] ?? '') !== $SECRET) {
    http_response_code(403);
    die("Forbidden. Thêm ?key=vitalia_diagnose_2026 vào URL.");
}

$config = require __DIR__ . '/config.php';
$table = $config['state_table'] ?? 'hrm_state';
$dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4',
    $config['db_host'] ?? 'localhost',
    (int)($config['db_port'] ?? 3306),
    $config['db_name'] ?? ''
);

try {
    $pdo = new PDO($dsn, $config['db_user'] ?? '', $config['db_password'] ?? '', [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
    $stmt = $pdo->query("SELECT data FROM `$table` WHERE id = 'main' LIMIT 1");
    $row = $stmt->fetch();
    if (!$row) die("Không tìm thấy dữ liệu 'main'.");
    $db = json_decode($row['data'], true);
} catch (Exception $e) {
    die("Lỗi DB: " . $e->getMessage());
}

// ============================================================
// Hàm verify tự động detect byteLen từ độ dài hash
// ============================================================
function verify_auto(string $password, string $stored): string {
    $parts = explode('$', $stored);
    if (count($parts) !== 5) return "INVALID_FORMAT";
    [, $algo, $rounds, $salt, $expected] = $parts;
    $hexLen = strlen($expected);
    $byteLen = (int)($hexLen / 2);
    if ($byteLen < 16) return "INVALID_HASH_TOO_SHORT";
    $actual = hash_pbkdf2($algo, $password, $salt, (int)$rounds, $byteLen, false);
    return hash_equals($expected, $actual) ? "OK" : "FAIL";
}

// ============================================================
// Mode: LIST — hiển thị trạng thái hash của tất cả nhân viên
// ============================================================
$mode = $_GET['mode'] ?? 'list';

echo "=== VITALIA HRM - Chẩn đoán đăng nhập ===\n";
echo "Thời gian: " . date('Y-m-d H:i:s') . "\n\n";

$employees = $db['employees'] ?? [];
$admins = $db['adminAccounts'] ?? [];

echo "--- ADMIN ACCOUNTS ---\n";
foreach ($admins as $admin) {
    $hash = $admin['passwordHash'] ?? '';
    $parts = explode('$', $hash);
    $hexLen = strlen($parts[4] ?? '');
    $origin = $hexLen === 64 ? 'Node.js (32 bytes)' : ($hexLen === 128 ? 'PHP (64 bytes)' : "UNKNOWN ({$hexLen} chars)");
    echo sprintf("%-15s | hash hexlen: %-3d | origin: %s | status: %s\n",
        $admin['username'] ?? '?', $hexLen, $origin, $admin['status'] ?? 'N/A');
}

echo "\n--- EMPLOYEES WITH PASSWORD HASH ---\n";
$problematic = [];
foreach ($employees as $emp) {
    $hash = $emp['passwordHash'] ?? '';
    if (!$hash) continue;
    $parts = explode('$', $hash);
    $hexLen = strlen($parts[4] ?? '');
    $origin = $hexLen === 64 ? 'Node.js' : ($hexLen === 128 ? 'PHP' : "UNKNOWN({$hexLen})");
    $needsFix = $hexLen === 64; // hash ngắn = tạo từ Node.js → PHP sẽ fail
    if ($needsFix) $problematic[] = $emp;
    echo sprintf("%-10s | %-20s | hexlen: %-3d | origin: %-8s | %s\n",
        $emp['code'] ?? '?',
        mb_substr($emp['fullName'] ?? '?', 0, 20),
        $hexLen, $origin,
        $needsFix ? '*** CẦN FIX ***' : 'OK');
}

echo "\n";
echo "Tổng nhân viên có hash: " . count(array_filter($employees, fn($e) => !empty($e['passwordHash']))) . "\n";
echo "Cần fix (hash Node.js 64 ký tự): " . count($problematic) . "\n\n";

// ============================================================
// Mode: RESET — reset mật khẩu tạm cho nhân viên bị lỗi
// ============================================================
if ($mode === 'reset' && !empty($problematic)) {
    $tempPassword = $_GET['temp_pass'] ?? '';
    if (strlen($tempPassword) < 6) {
        echo "=== ĐỂ RESET MẬT KHẨU TẠM ===\n";
        echo "Thêm &mode=reset&temp_pass=MatKhauTam123 vào URL.\n";
        echo "Mật khẩu tạm phải ít nhất 6 ký tự.\n";
        exit;
    }

    // Tạo hash mới bằng PHP (128 ký tự)
    function hash_password_php(string $password): string {
        $salt = bin2hex(random_bytes(16));
        $hash = hash_pbkdf2('sha256', $password, $salt, 120000, 64, false);
        return "pbkdf2\$sha256\$120000\$$salt\$$hash";
    }

    $fixed = 0;
    foreach ($db['employees'] as &$emp) {
        $hash = $emp['passwordHash'] ?? '';
        $parts = explode('$', $hash);
        $hexLen = strlen($parts[4] ?? '');
        if ($hexLen === 64) {
            $emp['passwordHash'] = hash_password_php($tempPassword);
            $emp['accountStatus'] = 'ACTIVE';
            echo "RESET: " . ($emp['code'] ?? '?') . " (" . ($emp['fullName'] ?? '?') . ") → mật khẩu tạm đặt.\n";
            $fixed++;
        }
    }
    unset($emp);

    if ($fixed > 0) {
        $newData = json_encode($db, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        $pdo->prepare("UPDATE `$table` SET data = :data WHERE id = 'main'")->execute(['data' => $newData]);
        echo "\n✅ Đã reset $fixed nhân viên với mật khẩu tạm: \"$tempPassword\"\n";
        echo "Thông báo cho nhân viên đổi mật khẩu ngay sau khi đăng nhập.\n";
    } else {
        echo "Không có nhân viên nào cần reset.\n";
    }
} else if ($mode === 'reset') {
    echo "Không có nhân viên nào cần fix.\n";
} else {
    if (!empty($problematic)) {
        echo "=== HƯỚNG DẪN FIX ===\n";
        echo "Thêm &mode=reset&temp_pass=MatKhauTam123 vào URL để reset mật khẩu tạm.\n";
        echo "Ví dụ: .../diagnose_login.php?key=$SECRET&mode=reset&temp_pass=Vitalia@2026\n";
    }
}

echo "\n=== KẾT THÚC ===\n";
echo "XÓA FILE NÀY SAU KHI DÙNG XONG!\n";
