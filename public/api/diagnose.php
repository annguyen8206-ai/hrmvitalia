<?php
/**
 * Diagnostic script - Chỉ đọc dữ liệu, KHÔNG SỬA ĐỔI
 * Upload lên hosting và truy cập qua browser để xem trạng thái database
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

try {
    $config = require __DIR__ . '/config.php';
    $pdo = pdo_conn($config);
    $table = $config['state_table'] ?? 'hrm_state';

    $pdo->exec("CREATE TABLE IF NOT EXISTS `$table` (id VARCHAR(64) NOT NULL PRIMARY KEY, data LONGTEXT NOT NULL, updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
    $stmt = $pdo->query("SELECT data, updated_at FROM `$table` WHERE id = 'main' LIMIT 1");
    $row = $stmt->fetch();

    if (!$row) {
        echo json_encode(['error' => 'Chưa có dữ liệu HRM trong database'], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
        exit;
    }

    $db = json_decode((string)$row['data'], true);
    
    // Kiểm tra các array quan trọng
    $report = [
        'db_updated_at' => $row['updated_at'],
        'tables_found' => array_keys($db),
        'adminAccounts' => [
            'count' => count($db['adminAccounts'] ?? []),
            'accounts' => array_map(function($a) {
                return [
                    'id' => $a['id'] ?? '',
                    'username' => $a['username'] ?? '',
                    'fullName' => $a['fullName'] ?? '',
                    'systemRole' => $a['systemRole'] ?? '',
                    'status' => $a['status'] ?? '',
                    'hasPassword' => !empty($a['passwordHash']),
                    'createdAt' => $a['createdAt'] ?? ''
                ];
            }, $db['adminAccounts'] ?? [])
        ],
        'employees' => [
            'count' => count($db['employees'] ?? []),
            'with_password' => 0,
            'pending_activation' => 0,
            'sample' => []
        ],
        'sessions' => [
            'count' => count($db['sessions'] ?? [])
        ]
    ];

    // Kiểm tra employees
    if (isset($db['employees'])) {
        foreach ($db['employees'] as $emp) {
            if (!empty($emp['passwordHash'])) $report['employees']['with_password']++;
            if (($emp['accountStatus'] ?? '') === 'PENDING_ACTIVATION') $report['employees']['pending_activation']++;
            
            if (count($report['employees']['sample']) < 5) {
                $report['employees']['sample'][] = [
                    'id' => $emp['id'] ?? '',
                    'code' => $emp['code'] ?? '',
                    'fullName' => $emp['fullName'] ?? '',
                    'systemRole' => $emp['systemRole'] ?? '',
                    'status' => $emp['status'] ?? '',
                    'accountStatus' => $emp['accountStatus'] ?? '',
                    'hasPassword' => !empty($emp['passwordHash'])
                ];
            }
        }
    }

    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($report, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);

} catch (Exception $e) {
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode([
        'error' => $e->getMessage(),
        'file' => $e->getFile(),
        'line' => $e->getLine()
    ], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
}
