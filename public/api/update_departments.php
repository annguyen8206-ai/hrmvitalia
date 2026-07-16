<?php
function load_config(): array {
    $configPath = __DIR__ . '/config.php';
    $fallbackPath = __DIR__ . '/config.example.php';
    $config = file_exists($configPath) ? require $configPath : require $fallbackPath;
    return $config;
}

function pdo_conn(array $config): PDO {
    $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $config['db_host'], (int)$config['db_port'], $config['db_name']);
    return new PDO($dsn, $config['db_user'], $config['db_password'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
}

function id_for(string $prefix): string {
    return $prefix . strtoupper(bin2hex(random_bytes(4)));
}

$config = load_config();
$pdo = pdo_conn($config);
$table = $config['state_table'] ?? 'hrm_state';

$stmt = $pdo->query("SELECT data FROM `$table` WHERE id = 'main' LIMIT 1");
$row = $stmt->fetch();
if (!$row) die('No data found in database.');

$db = json_decode((string)$row['data'], true);
$updated = 0;

foreach ($db['departments'] as &$dept) {
    $nameLower = mb_strtolower(trim($dept['name']), 'UTF-8');
    if ($nameLower === mb_strtolower('Phòng Tổng hợp VIT', 'UTF-8')) {
        $dept['name'] = 'Phòng Tổng hợp';
        $updated++;
    } elseif ($nameLower === mb_strtolower('PKĐK Duy Khang - Phòng Sản Phụ Khoa', 'UTF-8') || $nameLower === mb_strtolower('PKĐK Duy Khang - Phòng Sản Phụ khoa', 'UTF-8')) {
        $dept['name'] = 'PKĐK Duy Khang - Q7';
        $updated++;
    } elseif ($nameLower === mb_strtolower('Phòng Kế toán VIT', 'UTF-8')) {
        $dept['name'] = 'Phòng Kế toán';
        $updated++;
    }
}
unset($dept);

$existingNames = array_map(function($d) { return trim($d['name']); }, $db['departments']);

if (!in_array('Phòng Kinh doanh', $existingNames)) {
    $db['departments'][] = [
        'id' => id_for('D'),
        'name' => 'Phòng Kinh doanh',
        'parentId' => 'D001',
        'type' => 'department'
    ];
    $updated++;
}

if (!in_array('Phòng IT - Phòng Kỹ thuật', $existingNames)) {
    $db['departments'][] = [
        'id' => id_for('D'),
        'name' => 'Phòng IT - Phòng Kỹ thuật',
        'parentId' => 'D001',
        'type' => 'department'
    ];
    $updated++;
}

if ($updated > 0) {
    $stmt = $pdo->prepare("INSERT INTO `$table` (id, data) VALUES ('main', :data) ON DUPLICATE KEY UPDATE data = VALUES(data)");
    $stmt->execute([':data' => json_encode($db, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)]);
    echo "Thành công! Đã đổi tên và thêm phòng ban mới. (Tổng cộng $updated thay đổi). Bạn có thể xóa file này.";
} else {
    echo "Không có thay đổi nào được thực hiện (có thể đã được chạy rồi). Bạn có thể xóa file này.";
}
