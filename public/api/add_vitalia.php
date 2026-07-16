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

try {
    $config = load_config();
    $pdo = pdo_conn($config);
    $table = $config['state_table'] ?? 'hrm_state';

    $stmt = $pdo->query("SELECT data FROM `$table` WHERE id = 'main' LIMIT 1");
    $row = $stmt->fetch();
    if (!$row) die('No data found in database.');

    $db = json_decode((string)$row['data'], true);
    
    $existingNames = array_map(function($d) { return trim(mb_strtolower($d['name'], 'UTF-8')); }, $db['departments'] ?? []);
    
    if (!in_array(mb_strtolower('Vitalia', 'UTF-8'), $existingNames)) {
        $db['departments'][] = [
            'id' => id_for('D'),
            'name' => 'Vitalia',
            'parentId' => 'D001',
            'type' => 'department'
        ];
        
        $stmt = $pdo->prepare("UPDATE `$table` SET data = :data WHERE id = 'main'");
        $stmt->execute([':data' => json_encode($db, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)]);
        echo "Thành công! Đã thêm phòng ban 'Vitalia' vào hệ thống. Bạn có thể xóa file add_vitalia.php này đi để bảo mật.";
    } else {
        echo "Phòng ban 'Vitalia' đã tồn tại trong hệ thống rồi! Bạn có thể xóa file add_vitalia.php này đi.";
    }
} catch (Exception $e) {
    echo "Lỗi: " . $e->getMessage();
}
