<?php
/**
 * Export toàn bộ dữ liệu HRM từ MySQL hosting cũ ra JSON.
 *
 * Cách dùng:
 *   1. Upload file này lên hosting cũ cạnh api/config.php
 *   2. Mở trình duyệt: https://hrm.vitaliahmd.com/api/export-data.php?token=YOUR_TOKEN
 *   3. Tải file JSON về
 *   4. Xóa file này khỏi hosting ngay sau khi dùng xong!
 *
 * Đổi token bên dưới trước khi upload.
 */

$EXPORT_TOKEN = '88f547e4fff456c3f8425c8753baaaf1';

if (($_GET['token'] ?? '') !== $EXPORT_TOKEN) {
    http_response_code(403);
    die(json_encode(['error' => 'Invalid token']));
}

$config = require __DIR__ . '/config.php';

$dsn = sprintf(
    'mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4',
    $config['db_host'],
    (int)($config['db_port'] ?? 3306),
    $config['db_name']
);

try {
    $pdo = new PDO($dsn, $config['db_user'], $config['db_password'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    ]);

    $table = $config['state_table'] ?? 'hrm_state';
    $stmt = $pdo->query("SELECT data FROM `{$table}` WHERE id = 'main' LIMIT 1");
    $row = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$row) {
        http_response_code(404);
        die(json_encode(['error' => 'No data found in hrm_state']));
    }

    $data = json_decode($row['data'], true);
    if ($data === null) {
        http_response_code(500);
        die(json_encode(['error' => 'Failed to parse JSON data']));
    }

    // Thêm metadata export
    $export = [
        '_export_meta' => [
            'exported_at' => date('c'),
            'source' => 'php-hosting',
            'source_url' => 'hrm.vitaliahmd.com',
            'php_version' => PHP_VERSION,
            'collections' => array_keys($data),
            'record_counts' => [],
        ],
        'data' => $data,
    ];

    foreach ($data as $key => $value) {
        if (is_array($value)) {
            $export['_export_meta']['record_counts'][$key] = count($value);
        }
    }

    header('Content-Type: application/json; charset=utf-8');
    header('Content-Disposition: attachment; filename="hrm-export-' . date('Ymd-His') . '.json"');
    echo json_encode($export, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);

} catch (PDOException $e) {
    http_response_code(500);
    die(json_encode(['error' => 'Database error: ' . $e->getMessage()]));
}
