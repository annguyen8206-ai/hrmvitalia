<?php
declare(strict_types=1);

date_default_timezone_set('Asia/Ho_Chi_Minh');

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function hrm_api_respond(int $status, array $data): void {
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function hrm_api_path(): string {
    $path = $_GET['path'] ?? '';
    if ($path !== '') return $path; // path already includes /api prefix from .htaccess
    $uriPath = parse_url($_SERVER['REQUEST_URI'] ?? '/api', PHP_URL_PATH) ?: '/api';
    if ($uriPath === '/hrm') return '/api';
    if (strpos($uriPath, '/hrm/') === 0) {
        return '/api/' . substr($uriPath, 5);
    }
    return $uriPath;
}

function hrm_api_config(): array {
    $configPath = __DIR__ . '/config.php';
    $fallbackPath = __DIR__ . '/config.example.php';
    $config = file_exists($configPath) ? require $configPath : require $fallbackPath;
    if (!is_array($config)) {
        hrm_api_respond(500, ['ok' => false, 'error' => 'api/config.php phải return một mảng cấu hình.']);
    }
    return $config;
}

function hrm_api_pdo(array $config): PDO {
    $dsn = sprintf(
        'mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4',
        $config['db_host'] ?? 'localhost',
        (int)($config['db_port'] ?? 3306),
        $config['db_name'] ?? ''
    );
    return new PDO($dsn, $config['db_user'] ?? '', $config['db_password'] ?? '', [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
}

try {
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    $path = hrm_api_path();

    if (($method === 'GET' || $method === 'HEAD') && $path === '/api/health') {
        hrm_api_respond(200, [
            'ok' => true,
            'service' => 'vitalia-hrm-php',
            'entry' => 'bootstrap',
            'php' => PHP_VERSION,
            'time' => date(DATE_ATOM),
        ]);
    }

    if (($method === 'GET' || $method === 'HEAD') && $path === '/api/db-health') {
        $config = hrm_api_config();
        $table = $config['state_table'] ?? 'hrm_state';
        $pdo = hrm_api_pdo($config);
        $pdo->exec("CREATE TABLE IF NOT EXISTS `$table` (id VARCHAR(64) NOT NULL PRIMARY KEY, data LONGTEXT NOT NULL, updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
        $stmt = $pdo->query("SELECT id, updated_at, CHAR_LENGTH(data) AS data_length FROM `$table` WHERE id = 'main' LIMIT 1");
        $row = $stmt->fetch();
        hrm_api_respond(200, [
            'ok' => true,
            'database' => 'mysql',
            'stateTable' => $table,
            'hasMainState' => (bool)$row,
            'mainState' => $row ?: null,
            'time' => date(DATE_ATOM),
        ]);
    }

    require __DIR__ . '/app.php';
} catch (Throwable $e) {
    hrm_api_respond(500, [
        'ok' => false,
        'error' => $e->getMessage(),
        'file' => basename($e->getFile()),
        'line' => $e->getLine(),
    ]);
}
