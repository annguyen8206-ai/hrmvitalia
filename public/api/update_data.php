<?php
declare(strict_types=1);

require __DIR__ . '/config.php';
$config = is_array(include __DIR__ . '/config.php') ? include __DIR__ . '/config.php' : (include __DIR__ . '/config.example.php');

$table = $config['state_table'] ?? 'hrm_state';
$dsn = sprintf(
    'mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4',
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
    if (!$row) {
        die("Không tìm thấy dữ liệu 'main' trong bảng '$table'.");
    }

    $db = json_decode($row['data'], true);
    if (!is_array($db)) {
        die("Lỗi parse JSON.");
    }

    $updated = 0;
    foreach ($db['payrollRecords'] ?? [] as &$record) {
        // Recalculate attendanceDayCount based on logs
        $employeeId = $record['employeeId'];
        $month = $record['month'];
        $attendanceDayCount = 0;
        
        $employeeLogs = array_filter($db['attendanceLogs'] ?? [], function($log) use ($employeeId, $month) {
            return $log['employeeId'] === $employeeId && str_starts_with($log['date'] ?? '', $month);
        });

        $uniqueDates = [];
        foreach ($employeeLogs as $log) {
            $date = $log['date'];
            if (!isset($uniqueDates[$date])) {
                $uniqueDates[$date] = ['checkIn' => false, 'checkOut' => false];
            }
            if (!empty($log['checkIn'])) $uniqueDates[$date]['checkIn'] = true;
            if (!empty($log['checkOut'])) $uniqueDates[$date]['checkOut'] = true;
        }

        foreach ($uniqueDates as $date => $status) {
            if ($status['checkIn'] && $status['checkOut']) {
                $attendanceDayCount += 1.0;
            } else if ($status['checkIn'] || $status['checkOut']) {
                $attendanceDayCount += 0.5;
            }
        }

        if (isset($record['attendanceDays']) && $record['attendanceDays'] != $attendanceDayCount) {
            $diff = $attendanceDayCount - $record['attendanceDays'];
            $record['attendanceDays'] = $attendanceDayCount;
            $record['payrollPaidDays'] = ($record['payrollPaidDays'] ?? 0) + $diff;
            $record['actualDays'] = $record['payrollPaidDays'];
            $updated++;
        }
    }

    if ($updated > 0) {
        $newData = json_encode($db, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        $updateStmt = $pdo->prepare("UPDATE `$table` SET data = :data WHERE id = 'main'");
        $updateStmt->execute(['data' => $newData]);
        echo "Cập nhật thành công $updated bản ghi bảng lương với số ngày công mới nhất (đã tính 0.5 ngày cho các log thiếu check-in/check-out).";
    } else {
        echo "Không có bản ghi nào cần cập nhật. Dữ liệu đã là mới nhất.";
    }

} catch (Exception $e) {
    echo "Lỗi: " . $e->getMessage();
}
