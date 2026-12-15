<?php
declare(strict_types=1);

date_default_timezone_set('Asia/Ho_Chi_Minh');

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

ini_set('display_errors', '0');
error_reporting(E_ALL);

register_shutdown_function(function (): void {
    $error = error_get_last();
    if (!$error || !in_array($error['type'], [E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR], true)) {
        return;
    }
    if (!headers_sent()) {
        http_response_code(500);
        header('Content-Type: application/json; charset=utf-8');
    }
    echo json_encode([
        'error' => 'PHP fatal error',
        'message' => $error['message'] ?? '',
        'file' => basename((string)($error['file'] ?? '')),
        'line' => $error['line'] ?? 0,
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
});

if (!function_exists('str_starts_with')) {
    function str_starts_with(string $haystack, string $needle): bool {
        return $needle === '' || strpos($haystack, $needle) === 0;
    }
}

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

function load_config(): array {
    $configPath = __DIR__ . '/config.php';
    $fallbackPath = __DIR__ . '/config.example.php';
    $config = file_exists($configPath) ? require $configPath : require $fallbackPath;
    if (!is_array($config)) {
        throw new RuntimeException('api/config.php phải return một mảng cấu hình.');
    }
    return $config;
}

function respond(int $status, $data): void {
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function request_path(): string {
    $path = $_GET['path'] ?? '';
    if ($path !== '') return $path; // path already includes /api prefix from .htaccess
    $uriPath = parse_url($_SERVER['REQUEST_URI'] ?? '/api', PHP_URL_PATH) ?: '/api';
    if ($uriPath === '/hrm') return '/api';
    if (str_starts_with($uriPath, '/hrm/')) return '/api/' . substr($uriPath, 5);
    return $uriPath;
}

function body_json(): array {
    $raw = file_get_contents('php://input') ?: '';
    if ($raw === '') return [];
    $data = json_decode($raw, true);
    return is_array($data) ? $data : [];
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

function read_state(PDO $pdo, string $table): array {
    $pdo->exec("CREATE TABLE IF NOT EXISTS `$table` (id VARCHAR(64) NOT NULL PRIMARY KEY, data LONGTEXT NOT NULL, updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
    $stmt = $pdo->query("SELECT data FROM `$table` WHERE id = 'main' LIMIT 1");
    $row = $stmt->fetch();
    if (!$row) respond(500, ['error' => 'Chưa có dữ liệu HRM trong bảng hrm_state. Cần import dữ liệu ban đầu trước khi chạy PHP.']);
    $db = json_decode((string)$row['data'], true);
    if (!is_array($db)) respond(500, ['error' => 'Dữ liệu HRM trong MySQL không hợp lệ.']);
    foreach (['adminAccounts','sessions','departments','employees','leaveTypes','leaveRequests','attendanceLogs','urgentAlerts','overtimeRequests','nightShiftRequests','salaryAdjustments','payrollRecords','employeeContracts','candidates','trainings','notifications','auditLogs','deviceRequests','companyNetworks','allowanceTypes','insurancePolicies','paidHolidays','evaluationCycles','performanceEvaluations'] as $key) {
        if (!isset($db[$key]) || !is_array($db[$key])) $db[$key] = [];
    }
    if (!isset($db['systemJobs']) || !is_array($db['systemJobs'])) $db['systemJobs'] = [];
    if (!count($db['insurancePolicies'])) $db['insurancePolicies'] = default_insurance_policies();
    return $db;
}

function write_state(PDO $pdo, string $table, array $db): void {
    $stmt = $pdo->prepare("INSERT INTO `$table` (id, data) VALUES ('main', :data) ON DUPLICATE KEY UPDATE data = VALUES(data)");
    $stmt->execute([':data' => json_encode($db, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)]);
}

function verify_password(string $password, ?string $stored): bool {
    if (!$stored) return false;
    $parts = explode('$', $stored);
    if (count($parts) !== 5 || $parts[0] !== 'pbkdf2') return false;
    [, $algo, $rounds, $salt, $expected] = $parts;
    // Infer output byte length from stored hash length (hex string = 2 chars per byte)
    // Node.js uses 32 bytes (64 hex chars), PHP uses 64 bytes (128 hex chars)
    $hexLen = strlen($expected);
    $byteLen = (int)($hexLen / 2);
    if ($byteLen < 16) return false; // sanity check
    $actual = hash_pbkdf2($algo, $password, $salt, (int)$rounds, $byteLen, false);
    return hash_equals($expected, $actual);
}

function hash_password(string $password): string {
    $salt = bin2hex(random_bytes(16));
    $hash = hash_pbkdf2('sha256', $password, $salt, 120000, 64, false);
    return "pbkdf2\$sha256\$120000\$$salt\$$hash";
}

function issue_session(array &$db, array $account): string {
    $sid = id_for('S');
    $db['sessions'][] = [
        'id' => $sid,
        'userId' => $account['id'],
        'role' => $account['role'],
        'accountType' => $account['accountType'],
        'expiresAt' => (new DateTimeImmutable('+720 hours'))->format(DateTimeInterface::ATOM),
        'createdAt' => date(DATE_ATOM),
    ];
    return base64_encode(json_encode(['sid' => $sid], JSON_UNESCAPED_SLASHES));
}

function auth_header(): string {
    $auth = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if (!$auth && function_exists('apache_request_headers')) {
        $headers = apache_request_headers();
        foreach ($headers as $key => $value) {
            if (strtolower((string)$key) === 'authorization') return (string)$value;
        }
    }
    return (string)$auth;
}

function token_user(array $db): ?array {
    $auth = auth_header();
    if (!str_starts_with($auth, 'Bearer ')) return null;
    $payload = json_decode(base64_decode(substr($auth, 7)) ?: '', true);
    if (!is_array($payload) || empty($payload['sid'])) return null;
    foreach ($db['sessions'] as $session) {
        if (($session['id'] ?? '') !== $payload['sid']) continue;
        if (!empty($session['expiresAt']) && strtotime((string)$session['expiresAt']) < time()) return null;
        return ['id' => $session['userId'] ?? '', 'role' => $session['role'] ?? 'employee', 'accountType' => $session['accountType'] ?? 'employee'];
    }
    return null;
}

function has_role(?array $user, array $roles): bool {
    return $user && in_array($user['role'] ?? '', $roles, true);
}

function is_hr(?array $user): bool {
    return has_role($user, ['hr_admin', 'hr_staff']);
}

function can_run_payroll(?array $user): bool {
    return has_role($user, ['hr_admin', 'hr_staff', 'payroll_admin', 'system_admin']);
}

function can_edit_payroll(?array $user): bool {
    return can_run_payroll($user);
}

function is_admin_only_notification(array $notification): bool {
    $audience = strtolower(trim((string)($notification['audience'] ?? '')));
    $type = strtoupper(trim((string)($notification['notificationType'] ?? '')));
    if (($notification['adminOnly'] ?? false) === true) return true;
    if (in_array($audience, ['hr', 'admin', 'admin_hr', 'internal', 'internal_hr'], true)) return true;
    if ($type !== '' && str_starts_with($type, 'CONTRACT_')) return true;
    return false;
}

function is_internal_announcement(array $notification): bool {
    $type = strtoupper(trim((string)($notification['notificationType'] ?? '')));
    return in_array($type, ['INTERNAL_ANNOUNCEMENT', 'COMPANY_ANNOUNCEMENT'], true);
}

function can_manual_pit(?array $user): bool {
    return has_role($user, ['hr_admin', 'payroll_admin']);
}

function cron_token_valid(array $config): bool {
    $expected = trim((string)($config['contract_cron_token'] ?? ''));
    if ($expected === '') $expected = trim((string)(getenv('CONTRACT_CRON_TOKEN') ?: ''));
    if ($expected === '') return false;
    $provided = trim((string)($_SERVER['HTTP_X_CRON_TOKEN'] ?? $_SERVER['HTTP_X_CONTRACT_CRON_TOKEN'] ?? ''));
    if ($provided === '') {
        $auth = auth_header();
        if (preg_match('/^Bearer\s+(.+)$/i', $auth, $matches)) $provided = trim($matches[1]);
    }
    return $provided !== '' && hash_equals($expected, $provided);
}

function app_today(): string {
    return date('Y-m-d');
}

function can_see_compensation(?array $user, array $employee): bool {
    return has_role($user, ['hr_admin', 'payroll_admin', 'system_admin']) || (($user['id'] ?? '') !== '' && ($user['id'] ?? '') === ($employee['id'] ?? ''));
}

function sanitize_employee_for_user(array $employee, ?array $user): array {
    if (can_see_compensation($user, $employee)) return $employee;
    foreach (['salaryGross','baseSalary','salaryType','nightShiftRate','overtimeRateWeekday','overtimeRateWeeklyDayOff','overtimeRatePublicHoliday','overtimeRatePaidLeaveDay','lateDeductPerMin','absentDeduct','allowanceMeal','allowancePhone','allowanceResponsibility','allowanceOther','allowanceNote','insuranceSalary','socialInsurancePercent','healthInsurancePercent','unemploymentInsurancePercent','numberOfDependents','pitCommitmentAvailable'] as $field) {
        unset($employee[$field]);
    }
    return $employee;
}

function client_ip(array $config = []): string {
    $keys = ($config['trust_proxy'] ?? false)
        ? ['HTTP_CF_CONNECTING_IP', 'HTTP_X_REAL_IP', 'HTTP_X_FORWARDED_FOR', 'REMOTE_ADDR']
        : ['REMOTE_ADDR'];
    foreach ($keys as $key) {
        $value = $_SERVER[$key] ?? '';
        if (!$value) continue;
        $first = trim(explode(',', (string)$value)[0]);
        if ($first !== '') return $first;
    }
    return '';
}

function is_local_ip(string $ip): bool {
    return in_array($ip, ['127.0.0.1', '::1'], true) || str_starts_with($ip, '192.168.') || str_starts_with($ip, '10.');
}

function request_is_mobile(): bool {
    $ua = strtolower((string)($_SERVER['HTTP_USER_AGENT'] ?? ''));
    return str_contains($ua, 'mobile') || str_contains($ua, 'android') || str_contains($ua, 'iphone') || str_contains($ua, 'ipad');
}

function office_ip_allowed(array $config, string $ip): bool {
    $officeIps = $config['office_ips'] ?? [];
    if (is_string($officeIps)) $officeIps = array_filter(array_map('trim', explode(',', $officeIps)));
    if (($config['allow_local_ips'] ?? false) && is_local_ip($ip)) return true;
    foreach ($officeIps as $rule) {
        if (ip_rule_matches((string)$rule, $ip)) return true;
    }
    return false;
}

function ip_to_long_safe(string $ip): ?int {
    if (!filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4)) return null;
    $value = ip2long($ip);
    return $value === false ? null : (int)sprintf('%u', $value);
}

function ip_rule_matches(string $rule, string $ip): bool {
    $rule = trim($rule);
    if ($rule === '' || $ip === '') return false;
    if ($rule === $ip) return true;
    $target = ip_to_long_safe($ip);
    if ($target === null) return false;
    if (str_contains($rule, '/')) {
        [$base, $bits] = explode('/', $rule, 2);
        $baseLong = ip_to_long_safe($base);
        $bits = (int)$bits;
        if ($baseLong === null || $bits < 0 || $bits > 32) return false;
        $mask = $bits === 0 ? 0 : ((0xffffffff << (32 - $bits)) & 0xffffffff);
        return (($target & $mask) === ($baseLong & $mask));
    }
    if (str_contains($rule, '-')) {
        [$from, $to] = array_map('trim', explode('-', $rule, 2));
        $fromLong = ip_to_long_safe($from);
        $toLong = ip_to_long_safe($to);
        return $fromLong !== null && $toLong !== null && $target >= min($fromLong, $toLong) && $target <= max($fromLong, $toLong);
    }
    return false;
}

function employee_by_id(array $db, string $id): ?array {
    foreach ($db['employees'] as $employee) if (($employee['id'] ?? '') === $id) return $employee;
    return null;
}

function next_employee_code(array $db): string {
    $max = 0;
    foreach ($db['employees'] ?? [] as $employee) {
        $code = (string)($employee['code'] ?? '');
        if (preg_match('/^(?:VIT|VT-)(\d{4})$/i', $code, $m)) $max = max($max, (int)$m[1]);
    }
    return 'VIT' . str_pad((string)($max + 1), 4, '0', STR_PAD_LEFT);
}

function find_index(array $rows, string $id): int {
    foreach ($rows as $i => $row) if (($row['id'] ?? '') === $id) return $i;
    return -1;
}

function actor(array $db, ?array $user): ?array {
    if (!$user || ($user['accountType'] ?? '') === 'admin') return null;
    return employee_by_id($db, $user['id'] ?? '');
}

function department_by_id(array $db): array {
    $out = [];
    foreach ($db['departments'] as $d) $out[$d['id']] = $d;
    return $out;
}

function employee_map(array $db): array {
    $out = [];
    foreach ($db['employees'] as $e) $out[$e['id']] = $e;
    return $out;
}

function can_access_employee(array $db, ?array $user, string $employeeId): bool {
    if (has_role($user, ['hr_admin','hr_staff','director'])) return true;
    $actor = actor($db, $user);
    $employee = employee_by_id($db, $employeeId);
    if (!$actor || !$employee) return false;
    if (($actor['id'] ?? '') === $employeeId) return true;
    return in_array($user['role'] ?? '', ['manager', 'deputy_manager'], true) && !empty(array_intersect(get_employee_department_ids($actor), get_employee_department_ids($employee)));
}

function can_submit_overtime_for_employee(array $db, ?array $user, string $employeeId): bool {
    $actor = actor($db, $user);
    $employee = employee_by_id($db, $employeeId);
    if (!$actor || !$employee) return false;
    if (($actor['id'] ?? '') === $employeeId) return true;
    return in_array($user['role'] ?? '', ['manager', 'deputy_manager'], true) && !empty(array_intersect(get_employee_department_ids($actor), get_employee_department_ids($employee)));
}


function get_employee_department_ids($employee) {
    if (!$employee) return [];
    $primary = !empty($employee['departmentId']) ? [$employee['departmentId']] : [];
    $secondary = isset($employee['secondaryDepartmentIds']) && is_array($employee['secondaryDepartmentIds']) ? $employee['secondaryDepartmentIds'] : [];
    return array_values(array_unique(array_filter(array_merge($primary, $secondary))));
}

function manager_same_department(array $db, ?array $user, string $employeeId): bool {
    if (!in_array($user['role'] ?? '', ['manager', 'deputy_manager'], true)) return false;
    $manager = actor($db, $user);
    $employee = employee_by_id($db, $employeeId);
    return $manager && $employee && ($manager['id'] ?? '') !== $employeeId && !empty(array_intersect(get_employee_department_ids($manager), get_employee_department_ids($employee)));
}

function scoped_employee_ids(array $db, ?array $user): array {
    if (has_role($user, ['hr_admin','hr_staff','director'])) return array_values(array_map(fn($e) => $e['id'], $db['employees']));
    $actor = actor($db, $user);
    if (!$actor) return [];
    if (in_array($user['role'] ?? '', ['manager', 'deputy_manager'], true)) {
        return array_values(array_map(fn($e) => $e['id'], array_filter($db['employees'], fn($e) => ($e['id'] ?? '') === ($actor['id'] ?? '') || !empty(array_intersect(get_employee_department_ids($actor), get_employee_department_ids($e))))));
    }
    // employee: trả về chính mình + toàn bộ đồng nghiệp cùng phòng (để hiển thị sơ đồ tổ chức)
    $dept_ids = array_filter(array_unique(array_merge(
        isset($actor['departmentId']) ? [$actor['departmentId']] : [],
        is_array($actor['secondaryDepartmentIds'] ?? null) ? $actor['secondaryDepartmentIds'] : []
    )));
    if (empty($dept_ids)) return [$actor['id']];
    $colleague_ids = array_values(array_map(fn($e) => $e['id'], array_filter($db['employees'], function($e) use ($actor, $dept_ids) {
        if (($e['status'] ?? '') === 'Đã nghỉ việc') return false;
        if (in_array($e['departmentId'] ?? '', $dept_ids, true)) return true;
        if (is_array($e['secondaryDepartmentIds'] ?? null) && array_intersect($e['secondaryDepartmentIds'], $dept_ids)) return true;
        return false;
    })));
    return array_values(array_unique(array_merge([$actor['id']], $colleague_ids)));
}

function business_days(string $start, string $end, bool $halfStart = false, bool $halfEnd = false): float {
    if (!$start || !$end) return 0;
    $from = new DateTimeImmutable($start);
    $to = new DateTimeImmutable($end);
    if ($to < $from) return 0;
    $days = 0.0;
    for ($d = $from; $d <= $to; $d = $d->modify('+1 day')) {
        if ((int)$d->format('N') <= 6) $days += 1;
    }
    if ($days > 0 && $halfStart) $days -= 0.5;
    if ($days > 0 && $halfEnd) $days -= 0.5;
    return max(0, $days);
}

function month_of(?string $date): string {
    return $date ? substr($date, 0, 7) : date('Y-m');
}

function minutes_from_time(?string $value): ?int {
    if (!$value || !preg_match('/^(\d{1,2}):(\d{2})/', $value, $m)) return null;
    return ((int)$m[1] * 60) + (int)$m[2];
}

function hours_between(?string $start, ?string $end): float {
    $startMin = minutes_from_time($start);
    $endMin = minutes_from_time($end);
    if ($startMin === null || $endMin === null) return 0.0;
    if ($endMin < $startMin) $endMin += 1440;
    return round(($endMin - $startMin) / 60, 2);
}

function attendance_dates_in_month(array $db, string $employeeId, string $month): array {
    $days = [];
    foreach ($db['attendanceLogs'] ?? [] as $log) {
        if (($log['employeeId'] ?? '') !== $employeeId) continue;
        $date = (string)($log['date'] ?? '');
        if ($date === '' || !str_starts_with($date, $month)) continue;
        if (empty($log['checkIn']) && empty($log['checkOut'])) continue;
        $days[$date] = true;
    }
    $dates = array_keys($days);
    sort($dates);
    return $dates;
}

function attendance_work_units_in_month(array $db, array $employee, string $month): array {
    $employeeId = (string)($employee['id'] ?? '');
    $normalHours = money_value($employee, 'normalHoursPerDay', 8);
    if ($normalHours <= 0) $normalHours = 8;
    $units = [];
    foreach ($db['attendanceLogs'] ?? [] as $log) {
        if (($log['employeeId'] ?? '') !== $employeeId) continue;
        $date = (string)($log['date'] ?? '');
        if ($date === '' || !str_starts_with($date, $month)) continue;
        $checkIn = trim((string)($log['checkIn'] ?? ''));
        $checkOut = trim((string)($log['checkOut'] ?? ''));
        if ($checkIn === '' && $checkOut === '') continue;
        $unit = ($checkIn !== '' && $checkOut !== '') ? 1.0 : 0.5;
        $units[$date] = max((float)($units[$date] ?? 0), $unit);
    }
    ksort($units);
    return $units;
}

function attendance_days_in_month(array $db, string $employeeId, string $month): int {
    return count(attendance_dates_in_month($db, $employeeId, $month));
}

function valid_date_string($value): string {
    $date = substr((string)$value, 0, 10);
    $parsed = DateTimeImmutable::createFromFormat('Y-m-d', $date);
    return $parsed ? $date : '';
}

function employee_is_employed_on_date(array $employee, string $date): bool {
    if ($date === '') return false;
    $start = valid_date_string($employee['startDate'] ?? '');
    if ($start !== '' && $date < $start) return false;
    $end = valid_date_string($employee['terminationDate'] ?? $employee['resignationDate'] ?? $employee['lastWorkingDate'] ?? '');
    if ($end !== '' && $date > $end) return false;
    return !in_array((string)($employee['status'] ?? ''), ['Đã nghỉ việc', 'Nghỉ việc', 'inactive', 'resigned'], true);
}

function paid_holiday_items_for_month(array $db, string $month): array {
    $items = [];
    foreach (($db['paidHolidays'] ?? []) as $item) {
        $date = valid_date_string($item['date'] ?? '');
        if ($date === '' || !str_starts_with($date, $month)) continue;
        $items[$date] = [
            'date' => $date,
            'name' => trim((string)($item['name'] ?? 'Nghỉ lễ hưởng lương')) ?: 'Nghỉ lễ hưởng lương',
            'type' => in_array(($item['type'] ?? ''), ['holiday', 'compensatory'], true) ? $item['type'] : 'holiday',
            'paidUnits' => max(0.0, min(1.0, (float)($item['paidUnits'] ?? 1))),
        ];
    }
    ksort($items);
    return array_values($items);
}

function paid_holiday_summary_in_month(array $db, array $employee, string $month, array $attendanceDateUnits = []): array {
    $days = 0.0;
    $dates = [];
    foreach (paid_holiday_items_for_month($db, $month) as $item) {
        $date = (string)$item['date'];
        if (!employee_is_employed_on_date($employee, $date)) continue;
        if ((float)($attendanceDateUnits[$date] ?? 0) > 0) continue;
        $unit = max(0.0, min(1.0, (float)($item['paidUnits'] ?? 1)));
        if ($unit <= 0) continue;
        $days += $unit;
        $dates[] = $date;
    }
    return ['days' => $days, 'dates' => $dates, 'items' => paid_holiday_items_for_month($db, $month)];
}

function employee_standard_work_days(array $employee): float {
    foreach (['standardWorkDays', 'payrollWorkDays', 'monthlyWorkDays'] as $key) {
        if (isset($employee[$key]) && is_numeric($employee[$key]) && (float)$employee[$key] > 0) {
            return (float)$employee[$key];
        }
    }
    return 26.0;
}

function business_days_for_employee(string $start, string $end, array $employee, bool $halfStart = false, bool $halfEnd = false): float {
    if (!$start || !$end) return 0;
    $from = new DateTimeImmutable($start);
    $to = new DateTimeImmutable($end);
    if ($to < $from) return 0;
    $workDays = employee_work_days_array($employee);
    $days = 0.0;
    for ($d = $from; $d <= $to; $d = $d->modify('+1 day')) {
        if (in_array((int)$d->format('w'), $workDays, true)) $days += 1;
    }
    if ($start === $end) {
        if (($halfStart && !$halfEnd) || (!$halfStart && $halfEnd)) {
            if ($days > 0) $days -= 0.5;
        }
    } else {
        if ($halfStart && in_array((int)$from->format('w'), $workDays, true)) $days -= 0.5;
        if ($halfEnd && in_array((int)$to->format('w'), $workDays, true)) $days -= 0.5;
    }
    return max(0, $days);
}

function employee_work_days_array(array $employee): array {
    $raw = $employee['workDays'] ?? [1,2,3,4,5];
    if (is_array($raw)) return array_map('intval', $raw);
    return array_values(array_filter(array_map('intval', explode(',', (string)$raw)), fn($day) => $day >= 0 && $day <= 6));
}

function leave_type_by_id(array $db): array {
    $out = [];
    foreach ($db['leaveTypes'] ?? [] as $type) $out[$type['id'] ?? ''] = $type;
    return $out;
}

function approved_leave_summary_in_month(array $db, array $employee, string $month): array {
    $employeeId = (string)($employee['id'] ?? '');
    if ($employeeId === '') return ['days' => 0.0, 'paidDays' => 0.0, 'unpaidDays' => 0.0, 'bhxhSickLeaveDays' => 0.0, 'bhxhSickLeaveBenefit' => 0.0, 'revokedDays' => 0.0];
    $monthParts = array_map('intval', explode('-', $month));
    $year = $monthParts[0] ?? (int)date('Y');
    $mon = $monthParts[1] ?? (int)date('n');
    $workDays = employee_work_days_array($employee);
    $types = leave_type_by_id($db);
    $days = 0.0;
    $paidDays = 0.0;
    $unpaidDays = 0.0;
    $bhxhSickLeaveDays = 0.0;
    $revokedDays = 0.0;
    foreach ($db['leaveRequests'] ?? [] as $request) {
        $status = $request['status'] ?? '';
        if (($request['employeeId'] ?? '') !== $employeeId || !in_array($status, ['APPROVED', 'REVOKED'], true)) continue;
        $type = $types[$request['leaveTypeId'] ?? ''] ?? [];
        $from = new DateTime((string)($request['startDate'] ?? ''));
        $to = new DateTime((string)($request['endDate'] ?? ''));
        for ($date = clone $from; $date <= $to; $date->modify('+1 day')) {
            if ((int)$date->format('Y') !== $year || (int)$date->format('n') !== $mon) continue;
            if (!in_array((int)$date->format('w'), $workDays, true)) continue;
            $dayUnit = 1.0;
            if ($date->format('Y-m-d') === $from->format('Y-m-d') && !empty($request['halfStart'])) $dayUnit -= 0.5;
            if ($date->format('Y-m-d') === $to->format('Y-m-d') && !empty($request['halfEnd'])) $dayUnit -= 0.5;
            $dayUnit = max(0.0, $dayUnit);
            if ($dayUnit <= 0) continue;
            $days += $dayUnit;
            $isBhxhSick = (($type['salarySource'] ?? '') === 'social_insurance') || (($type['code'] ?? '') === 'SICK_LEAVE_BHXH') || (($request['leaveTypeId'] ?? '') === 'SICK_LEAVE_BHXH');
            if ($status === 'REVOKED') {
                $revokedDays += $dayUnit;
            } elseif ($isBhxhSick) {
                $bhxhSickLeaveDays += $dayUnit;
                $unpaidDays += $dayUnit;
            } elseif (($type['paid'] ?? false) === true && ($type['countAsWorkingDay'] ?? true) !== false) {
                $paidDays += $dayUnit * (((float)($type['paidRate'] ?? 100)) / 100);
            } else {
                $unpaidDays += $dayUnit;
            }
        }
    }
    $insuranceSalary = money_value($employee, 'insuranceSalary', money_value($employee, 'baseSalary', money_value($employee, 'salaryGross')));
    return [
        'days' => $days,
        'paidDays' => $paidDays,
        'unpaidDays' => $unpaidDays,
        'bhxhSickLeaveDays' => $bhxhSickLeaveDays,
        'bhxhSickLeaveBenefit' => $insuranceSalary / 24 * 0.75 * $bhxhSickLeaveDays,
        'revokedDays' => $revokedDays,
    ];
}

function money_value(array $source, string $key, float $default = 0): float {
    return isset($source[$key]) && is_numeric($source[$key]) ? (float)$source[$key] : $default;
}

function employee_allowance_total(array $employee): float {
    $keys = ['allowanceTransport', 'allowanceMeal', 'allowancePhone', 'allowanceUniform', 'allowanceHazard', 'allowanceResponsibility', 'allowanceOther'];
    $total = 0.0;
    foreach ($keys as $key) $total += money_value($employee, $key);
    return $total;
}

function payroll_allowance_parts(array $employee, array $record = [], float $workDays = 0, float $actualDays = 0): array {
    $itemized = employee_allowance_total($employee);
    if ($workDays > 0) {
        $ratio = min(1.0, $actualDays / $workDays);
        $itemized = round($itemized * $ratio);
    }
    $hasRecordAllowance = array_key_exists('allowance', $record);
    $recordAllowance = money_value($record, 'allowance');
    
    $nonTaxable = $hasRecordAllowance ? $recordAllowance : $itemized;
    $taxable = 0.0;
    
    return ['taxable' => $taxable, 'nonTaxable' => $nonTaxable, 'total' => $taxable + $nonTaxable, 'unclassified' => false];
}

function normalized_contract_type(array $employee): string {
    $type = $employee['contractType'] ?? $employee['contract_type'] ?? '';
    if (in_array($type, ['probation', 'probation_contract'], true)) return 'probation_contract';
    if (in_array($type, ['labor_contract', '12m', '24m', 'indefinite'], true)) return 'labor_contract';
    return $type ?: 'labor_contract';
}

function is_probation_contract(array $employee): bool {
    return normalized_contract_type($employee) === 'probation_contract';
}

function policy_for_month(array $policies, string $month): array {
    $month = $month !== '' ? $month : date('Y-m');
    $eligible = array_values(array_filter($policies, fn($p) => empty($p['effectiveFrom']) || strcmp((string)$p['effectiveFrom'], $month) <= 0));
    usort($eligible, fn($a, $b) => strcmp((string)($b['effectiveFrom'] ?? ''), (string)($a['effectiveFrom'] ?? '')));
    return $eligible[0] ?? ($policies[0] ?? []);
}

function tax_policies(): array {
    return [[
        'code' => 'PIT_2026',
        'effectiveFrom' => '2026-01',
        'personalDeduction' => 15500000,
        'dependentDeduction' => 6200000,
        'progressiveBrackets' => [
            ['from' => 0, 'to' => 10000000, 'rate' => 0.05],
            ['from' => 10000000, 'to' => 30000000, 'rate' => 0.10],
            ['from' => 30000000, 'to' => 60000000, 'rate' => 0.20],
            ['from' => 60000000, 'to' => 100000000, 'rate' => 0.30],
            ['from' => 100000000, 'to' => null, 'rate' => 0.35],
        ],
    ]];
}

function default_insurance_policies(): array {
    return [[
        'code' => 'BH_2026',
        'effectiveFrom' => '2026-01',
        'effectiveTo' => '',
        'regionalMinimumWage' => ['I' => 5310000, 'II' => 4730000, 'III' => 4140000, 'IV' => 3700000],
        'bhxhMaxBase' => 46800000,
        'bhytMaxBase' => 46800000,
        'bhtnMaxBaseByRegion' => ['I' => 106200000, 'II' => 94600000, 'III' => 82800000, 'IV' => 74000000],
        'employeeRates' => ['bhxh' => 0.08, 'bhyt' => 0.015, 'bhtn' => 0.01],
        'employerRates' => ['bhxh' => 0.175, 'bhyt' => 0.03, 'bhtn' => 0.01],
        'needMinMaxBaseByRegion' => false,
    ]];
}

function insurance_policies(array $db = []): array {
    $policies = $db['insurancePolicies'] ?? [];
    return (is_array($policies) && count($policies)) ? $policies : default_insurance_policies();
}

function payroll_insurance(array $employee, array $record = [], array $insurancePolicies = []): array {
    $insuranceApplicable = $employee['insuranceApplicable'] ?? true;
    if ($insuranceApplicable === false || $insuranceApplicable === 'false' || is_probation_contract($employee)) {
        return ['employeeInsurance' => 0.0, 'employerInsurance' => 0.0, 'employeeRate' => 0.0, 'employerRate' => 0.0, 'warnings' => []];
    }
    $policy = policy_for_month($insurancePolicies ?: default_insurance_policies(), (string)($record['month'] ?? ''));
    $base = money_value($record, 'insuranceSalary', money_value($employee, 'insuranceSalary', money_value($employee, 'baseSalary')));
    $employeeRate = money_value($record, 'socialInsurancePercent', money_value($employee, 'socialInsurancePercent', ($policy['employeeRates']['bhxh'] ?? 0) * 100))
        + money_value($record, 'healthInsurancePercent', money_value($employee, 'healthInsurancePercent', ($policy['employeeRates']['bhyt'] ?? 0) * 100))
        + money_value($record, 'unemploymentInsurancePercent', money_value($employee, 'unemploymentInsurancePercent', ($policy['employeeRates']['bhtn'] ?? 0) * 100));
    $employerRate = money_value($record, 'employerSocialInsurancePercent', money_value($employee, 'employerSocialInsurancePercent', ($policy['employerRates']['bhxh'] ?? 0) * 100))
        + money_value($record, 'employerHealthInsurancePercent', money_value($employee, 'employerHealthInsurancePercent', ($policy['employerRates']['bhyt'] ?? 0) * 100))
        + money_value($record, 'employerUnemploymentInsurancePercent', money_value($employee, 'employerUnemploymentInsurancePercent', ($policy['employerRates']['bhtn'] ?? 0) * 100));
    $warnings = !empty($policy['needMinMaxBaseByRegion']) ? ['BHXH đang dùng mức lương đóng BH đã nhập; cần cấu hình trần/sàn theo vùng trước khi chốt lương thật.'] : [];
    return [
        'employeeInsurance' => $base * $employeeRate / 100,
        'employerInsurance' => $base * $employerRate / 100,
        'employeeRate' => $employeeRate,
        'employerRate' => $employerRate,
        'policyCode' => $policy['code'] ?? '',
        'warnings' => $warnings,
    ];
}

function personal_income_tax_official(float $taxableAfterDeduction, array $policy): float {
    $remaining = max(0, $taxableAfterDeduction);
    $tax = 0.0;
    foreach (($policy['progressiveBrackets'] ?? []) as $bracket) {
        if ($remaining <= 0) break;
        $from = (float)($bracket['from'] ?? 0);
        $to = $bracket['to'] === null ? INF : (float)$bracket['to'];
        $size = max(0, $to - $from);
        $rate = (float)($bracket['rate'] ?? 0);
        $amount = min($remaining, $size);
        $tax += $amount * $rate;
        $remaining -= $amount;
    }
    return $tax;
}

function calculate_payroll_tax(array $employee, float $gross, float $nonTaxableAllowance, float $employeeInsurance, array $record = []): float {
    if (($record['pitCalculationMode'] ?? 'auto') === 'manual') return max(0.0, money_value($record, 'manualPitAmount'));
    $policy = policy_for_month(tax_policies(), (string)($record['month'] ?? ''));
    $taxableIncome = max(0, $gross - $nonTaxableAllowance);
    $commitment = ($employee['pitCommitmentAvailable'] ?? false) === true || ($employee['pitCommitmentAvailable'] ?? '') === 'true' || ($employee['pit_commitment_available'] ?? '') === 'yes';
    if (is_probation_contract($employee)) {
        return ($taxableIncome >= 2000000 && !$commitment) ? $taxableIncome * 0.1 : 0;
    }
    $dependentDeduction = money_value($employee, 'numberOfDependents') * (float)($policy['dependentDeduction'] ?? 0);
    return personal_income_tax_official($taxableIncome - $employeeInsurance - (float)($policy['personalDeduction'] ?? 0) - $dependentDeduction, $policy);
}

function minimum_wage_for_region(string $region): float {
    return ['I' => 5310000, 'II' => 4730000, 'III' => 4140000, 'IV' => 3700000][$region] ?? 5310000;
}

function employee_work_region(array $employee): string {
    $region = strtoupper(trim((string)($employee['workRegion'] ?? $employee['minimumWageRegion'] ?? $employee['insuranceRegion'] ?? '')));
    return in_array($region, ['I', 'II', 'III', 'IV'], true) ? $region : '';
}

function payroll_warnings(array $employee, array $record, array $allowanceParts): array {
    $warnings = [];
    if (probation_percent($employee) < 85) $warnings[] = 'Lương thử việc thấp hơn 85% lương chính thức.';
    $base = money_value($employee, 'baseSalary');
    if ($base > 0 && $base < minimum_wage_for_region((string)($employee['minimumWageRegion'] ?? 'I'))) $warnings[] = 'Lương chính thức thấp hơn lương tối thiểu vùng.';
    if (money_value($record, 'workDays') <= 0 || money_value($record, 'payrollPaidDays', money_value($record, 'actualDays')) <= 0) $warnings[] = 'Thiếu hoặc chưa có ngày công để tính lương chính xác.';
    $insuranceApplicable = $employee['insuranceApplicable'] ?? true;
    if ($insuranceApplicable !== false && $insuranceApplicable !== 'false' && !is_probation_contract($employee) && money_value($employee, 'insuranceSalary') <= 0) $warnings[] = 'Có đóng bảo hiểm nhưng chưa cấu hình mức lương đóng BHXH.';
    if (($allowanceParts['unclassified'] ?? false) === true) $warnings[] = 'Phụ cấp chưa phân loại chịu thuế/không chịu thuế, hệ thống tạm tính là chịu thuế.';
    if (isset($record['insuranceParts']['warnings']) && is_array($record['insuranceParts']['warnings'])) $warnings = array_merge($warnings, $record['insuranceParts']['warnings']);
    return $warnings;
}

function probation_percent(array $employee): float {
    $percent = money_value($employee, 'probationSalaryPercent', 85);
    if ($percent <= 0) return 85.0;
    return min($percent, 100.0);
}

function valid_date_value(?string $value): ?DateTimeImmutable {
    if (!$value) return null;
    $date = DateTimeImmutable::createFromFormat('Y-m-d', substr($value, 0, 10));
    return $date ?: null;
}

function is_probation_date(string $dateValue, array $employee): bool {
    $date = valid_date_value($dateValue);
    $start = valid_date_value($employee['probationStartDate'] ?? $employee['probation_start_date'] ?? '');
    $end = valid_date_value($employee['probationEndDate'] ?? $employee['probation_end_date'] ?? '');
    if (!$date) return false;
    if ($start && $end) return $date >= $start && $date <= $end;
    $status = strtolower((string)($employee['employmentStatus'] ?? $employee['employment_status'] ?? $employee['status'] ?? ''));
    return in_array($status, ['probation', 'thu viec', 'thử việc'], true);
}

function month_probation_ratio(string $month, array $employee): float {
    $parts = explode('-', $month);
    if (count($parts) !== 2) return 0.0;
    $year = (int)$parts[0];
    $mon = (int)$parts[1];
    if ($year <= 0 || $mon <= 0) return 0.0;
    $start = valid_date_value($employee['probationStartDate'] ?? $employee['probation_start_date'] ?? '');
    $end = valid_date_value($employee['probationEndDate'] ?? $employee['probation_end_date'] ?? '');
    if (!$start || !$end) return 0.0;
    $monthStart = new DateTimeImmutable(sprintf('%04d-%02d-01', $year, $mon));
    $monthEnd = $monthStart->modify('last day of this month');
    $overlapStart = $start > $monthStart ? $start : $monthStart;
    $overlapEnd = $end < $monthEnd ? $end : $monthEnd;
    if ($overlapStart > $overlapEnd) return 0.0;
    $overlapDays = (int)$overlapEnd->diff($overlapStart)->format('%a') + 1;
    return $overlapDays / (float)$monthEnd->format('j');
}

function probation_base_breakdown(array $employee, float $baseSalary, float $workDays, float $paidDays, array $attendanceDates = [], string $month = '', array $attendanceDateUnits = []): array {
    $cappedDays = min(max($paidDays, 0), max($workDays, 1));
    $uniqueDates = array_values(array_unique(array_filter(array_map(fn($date) => substr((string)$date, 0, 10), $attendanceDates))));
    $probationDays = 0.0;
    if (count($attendanceDateUnits)) {
        foreach ($attendanceDateUnits as $date => $unit) {
            if (is_probation_date((string)$date, $employee)) $probationDays += (float)$unit;
        }
    } else {
        foreach ($uniqueDates as $date) {
            if (is_probation_date($date, $employee)) $probationDays += 1.0;
        }
    }
    $attendanceUnitTotal = count($attendanceDateUnits) ? array_sum(array_map('floatval', $attendanceDateUnits)) : count($uniqueDates);
    $officialDays = max(0.0, $attendanceUnitTotal - $probationDays);
    $unknownDays = max(0.0, $cappedDays - $attendanceUnitTotal);
    if ($unknownDays > 0) {
        $probationDays += min($unknownDays, round($unknownDays * month_probation_ratio($month, $employee)));
        $officialDays = max(0.0, $cappedDays - $probationDays);
    }
    if (!count($uniqueDates) && $unknownDays == 0) $officialDays = $cappedDays;
    $dayRate = $baseSalary / max($workDays, 1);
    $rate = probation_percent($employee) / 100;
    return [
        'baseEarned' => $dayRate * ($officialDays + $probationDays * $rate),
        'probationDays' => $probationDays,
        'officialDays' => $officialDays,
        'probationSalaryPercent' => probation_percent($employee),
    ];
}

function salary_base_for_date(array $employee, string $dateValue): float {
    $baseSalary = money_value($employee, 'baseSalary', money_value($employee, 'salaryGross'));
    return is_probation_date($dateValue, $employee) ? $baseSalary * probation_percent($employee) / 100 : $baseSalary;
}

function overtime_day_rate(array $row, array $employee = []): float {
    $rates = ['weekday' => 1.5, 'weekly_day_off' => 2.0, 'public_holiday' => 3.0, 'paid_leave_day' => 3.0];
    $dayType = $row['dayType'] ?? ($row['day_type'] ?? 'weekday');
    if (!empty($employee)) {
        if ($dayType === 'weekday' && !empty($employee['overtimeRateWeekday'])) return (float)$employee['overtimeRateWeekday'];
        if ($dayType === 'weekly_day_off' && !empty($employee['overtimeRateWeeklyDayOff'])) return (float)$employee['overtimeRateWeeklyDayOff'];
        if ($dayType === 'public_holiday' && !empty($employee['overtimeRatePublicHoliday'])) return (float)$employee['overtimeRatePublicHoliday'];
        if ($dayType === 'paid_leave_day' && !empty($employee['overtimeRatePaidLeaveDay'])) return (float)$employee['overtimeRatePaidLeaveDay'];
    }
    return $rates[$dayType] ?? 1.5;
}

function minutes_from_time_value(string $value): int {
    $parts = array_map('intval', explode(':', $value ?: '00:00'));
    return ($parts[0] ?? 0) * 60 + ($parts[1] ?? 0);
}

function night_overlap_hours_php(string $startValue, string $endValue): float {
    $start = minutes_from_time_value($startValue);
    $end = minutes_from_time_value($endValue);
    if ($end <= $start) $end += 1440;
    $windows = [[0, 360], [1320, 1800]];
    $minutes = 0;
    foreach ($windows as $window) {
        $minutes += max(0, min($end, $window[1]) - max($start, $window[0]));
    }
    return $minutes / 60;
}

function overtime_payable_hours(array $row): float {
    return (float)($row['payableOvertimeHours'] ?? ($row['hrConfirmedHours'] ?? ($row['actualOvertimeHours'] ?? ($row['hours'] ?? 0))));
}

function is_payroll_ready_overtime(array $row): bool {
    $statuses = ['HR_CONFIRMED', 'PAYROLL_READY', 'PAYROLL_LOCKED'];
    $managerApproved = (($row['managerApprovalStatus'] ?? '') === 'approved') || !empty($row['managerApprovedAt']);
    $directorApproved = (($row['directorApprovalStatus'] ?? '') === 'approved') || !empty($row['directorApprovedAt']);
    $hrConfirmed = (($row['hrConfirmationStatus'] ?? '') === 'confirmed') || !empty($row['hrConfirmedAt']);
    return in_array((string)($row['status'] ?? ''), $statuses, true)
        && (($row['employeeConsent'] ?? false) === true)
        && $managerApproved
        && $directorApproved
        && $hrConfirmed
        && overtime_payable_hours($row) > 0;
}

function normalize_payroll_status($status): string {
    $value = (string)($status ?? '');
    $map = [
        'Nháp' => 'Nháp',
        'Nháºp' => 'Nháp',
        'Nhạp' => 'Nháp',
        'Nhâp' => 'Nháp',
    ];
    return $map[$value] ?? ($value === '' ? 'Nháp' : $value);
}


function approved_night_shift_breakdown_in_month(array $db, array $employee, string $month): array {
    $hours = 0;
    foreach ($db['nightShiftRequests'] as $r) {
        if (($r['employeeId'] ?? '') === $employee['id'] && ($r['month'] ?? '') === $month) {
            $st = $r['status'] ?? '';
            if (in_array($st, ['APPROVED','HR_CONFIRMED','PAYROLL_READY','PAYROLL_LOCKED'])) {
                $hours += (float)($r['hours'] ?? 0);
            }
        }
    }
    $pay = $hours * (float)($employee['nightShiftRate'] ?? 0);
    return ['nightShiftHours' => $hours, 'nightShiftPay' => $pay];
}

function approved_overtime_breakdown_in_month(array $db, array $employee, string $month, float $workDays, float $normalHoursPerDay = 8): array {
    $out = ['overtimeHours' => 0.0, 'probationOvertimeHours' => 0.0, 'officialOvertimeHours' => 0.0, 'overtimePay' => 0.0];
    $employeeId = (string)($employee['id'] ?? '');
    foreach ($db['overtimeRequests'] as $row) {
        $date = (string)($row['date'] ?? '');
        if (($row['employeeId'] ?? '') !== $employeeId || !is_payroll_ready_overtime($row) || !str_starts_with($date, $month)) continue;
        $hours = overtime_payable_hours($row);
        $base = salary_base_for_date($employee, $date);
        $salaryType = $employee['salaryType'] ?? $employee['salary_type'] ?? 'monthly';
        if ($salaryType === 'hourly') {
            $hourly = $base;
        } elseif ($salaryType === 'shift') {
            $hourly = $base / max($normalHoursPerDay, 1);
        } else {
            $hourly = $base / max($workDays, 1) / max($normalHoursPerDay, 1);
        }
        $rate = overtime_day_rate($row, $employee);
        $nightHours = !empty($row['isNightOvertime']) ? min($hours, night_overlap_hours_php((string)($row['startTime'] ?? ''), (string)($row['endTime'] ?? ''))) : 0;
        $out['overtimeHours'] += $hours;
        if (is_probation_date($date, $employee)) $out['probationOvertimeHours'] += $hours;
        else $out['officialOvertimeHours'] += $hours;
        $out['overtimePay'] += ($hours * $hourly * $rate) + ($nightHours * $hourly * 0.3) + ($nightHours * $hourly * 0.2);
    }
    return $out;
}

function enrich_payroll_record(array $record, array $employee = [], array $insurancePolicies = []): array {
    $baseSalary = (float)($employee['baseSalary'] ?? $employee['salaryGross'] ?? 0);
    $overtimeHours = (float)($record['overtimeHours'] ?? 0);
    $overtimeRate = (float)($employee['overtimeRate'] ?? 1.5);
    $configuredWorkDays = employee_standard_work_days($employee);
    $hourlyRate = $baseSalary > 0 ? $baseSalary / max($configuredWorkDays, 1) / 8 : 0;
    $kpi = money_value($record, 'kpiAmount', money_value($employee, 'kpiAmount'));
    $workDays = max(1, (float)($record['workDays'] ?? $configuredWorkDays));
    $attendanceDays = max(0, (float)($record['attendanceDays'] ?? (isset($record['attendanceDates']) && is_array($record['attendanceDates']) ? count(array_unique($record['attendanceDates'])) : ($record['actualDays'] ?? 0))));
    $paidLeaveDays = max(0, (float)($record['paidLeaveDays'] ?? 0));
    $paidHolidayDays = max(0, (float)($record['paidHolidayDays'] ?? 0));
    $payrollPaidDays = max(0, (float)($record['payrollPaidDays'] ?? ($attendanceDays + $paidLeaveDays + $paidHolidayDays)));
    $actualDays = $payrollPaidDays;
    $allowanceParts = payroll_allowance_parts($employee, $record, $workDays, $actualDays);
    $recordAllowance = array_key_exists('allowance', $record) ? money_value($record, 'allowance', 0) : $allowanceParts['total'];
    $hasClassifiedAllowance = array_key_exists('allowanceTaxable', $record) || array_key_exists('allowanceNonTaxable', $record);
    $allowance = ($hasClassifiedAllowance && $allowanceParts['total'] > 0) ? $allowanceParts['total'] : $recordAllowance;
    $bonus = money_value($record, 'bonus', money_value($employee, 'bonusAmount'));
    $commission = money_value($record, 'commission', money_value($employee, 'commissionAmount'));
    $manualDeduction = money_value($record, 'deduction');
    $insuranceSalary = money_value($record, 'insuranceSalary', money_value($employee, 'insuranceSalary', $baseSalary));
    $socialInsurancePercent = money_value($record, 'socialInsurancePercent', money_value($employee, 'socialInsurancePercent', 8));
    $healthInsurancePercent = money_value($record, 'healthInsurancePercent', money_value($employee, 'healthInsurancePercent', 1.5));
    $unemploymentInsurancePercent = money_value($record, 'unemploymentInsurancePercent', money_value($employee, 'unemploymentInsurancePercent', 1));
    $otherDeduction = money_value($record, 'otherDeduction', money_value($employee, 'otherDeduction'));
    $overtimePay = array_key_exists('overtimePay', $record) ? (float)$record['overtimePay'] : round($overtimeHours * $hourlyRate * $overtimeRate);
    $attendanceDates = (isset($record['attendanceDates']) && is_array($record['attendanceDates'])) ? $record['attendanceDates'] : [];
    $attendanceDateUnits = (isset($record['attendanceDateUnits']) && is_array($record['attendanceDateUnits'])) ? $record['attendanceDateUnits'] : [];
    $baseBreakdown = probation_base_breakdown($employee, $baseSalary, $workDays, $actualDays, $attendanceDates, (string)($record['month'] ?? ''), $attendanceDateUnits);
    $baseEarned = round($baseBreakdown['baseEarned']);

    // Night shift pay (use passed values from record or calculate if not present)
    $nightShiftHours = (float)($record['nightShiftHours'] ?? 0);
    $nightShiftPay = (float)($record['nightShiftPay'] ?? 0);

    // Unpaid approved leave days deduction
    $unpaidApprovedLeaveDays = (float)($record['unpaidApprovedLeaveDays'] ?? 0);
    $absentDeductPerDay = money_value($employee, 'absentDeduct', 0);

    $gross = array_key_exists('gross', $record) ? (float)$record['gross'] : round($baseEarned + $kpi + $allowance + $bonus + $commission + $overtimePay + $nightShiftPay);
    $insuranceParts = payroll_insurance($employee, $record, $insurancePolicies);
    $insurance = array_key_exists('insurance', $record) ? (float)$record['insurance'] : round($insuranceParts['employeeInsurance']);
    $employerInsurance = array_key_exists('employerInsurance', $record) ? (float)$record['employerInsurance'] : round($insuranceParts['employerInsurance']);
    $tax = array_key_exists('tax', $record) ? (float)$record['tax'] : round(calculate_payroll_tax($employee, $gross, $allowanceParts['nonTaxable'], $insurance, $record));
    $advancePayment = money_value($record, 'advancePayment', money_value($employee, 'advancePayment'));
    $hasComputedDeduction = array_key_exists('deduction', $record) && (array_key_exists('baseEarned', $record) || array_key_exists('gross', $record) || array_key_exists('net', $record));
    // Add unpaid leave deduction
    $unpaidLeaveDeduction = $unpaidApprovedLeaveDays * $absentDeductPerDay;
    $deduction = $hasComputedDeduction ? money_value($record, 'deduction') : ($manualDeduction + $otherDeduction + $advancePayment + $unpaidLeaveDeduction);
    $net = array_key_exists('net', $record) ? (float)$record['net'] : round($gross - $deduction - $insurance - $tax);
    $warnings = $record['warnings'] ?? payroll_warnings($employee, ['workDays' => $workDays, 'actualDays' => $actualDays, 'payrollPaidDays' => $payrollPaidDays, 'insuranceParts' => $insuranceParts], $allowanceParts);
    return array_merge($record, [
        'status' => normalize_payroll_status($record['status'] ?? 'Nháp'),
        'attendanceDays' => $attendanceDays,
        'attendanceDateUnits' => $attendanceDateUnits,
        'paidLeaveDays' => $paidLeaveDays,
        'paidHolidayDays' => $paidHolidayDays,
        'payrollPaidDays' => $payrollPaidDays,
        'actualDays' => $actualDays,
        'baseSalary' => $baseSalary,
        'baseEarned' => $baseEarned,
        'probationDays' => $record['probationDays'] ?? $baseBreakdown['probationDays'],
        'officialDays' => $record['officialDays'] ?? $baseBreakdown['officialDays'],
        'probationSalaryPercent' => $record['probationSalaryPercent'] ?? $baseBreakdown['probationSalaryPercent'],
        'kpiAmount' => $kpi,
        'allowanceTaxable' => $record['allowanceTaxable'] ?? $allowanceParts['taxable'],
        'allowanceNonTaxable' => $record['allowanceNonTaxable'] ?? $allowanceParts['nonTaxable'],
        'allowance' => $allowance,
        'bonus' => $bonus,
        'commission' => $commission,
        'overtimePay' => $overtimePay,
        'nightShiftHours' => $nightShiftHours,
        'nightShiftPay' => $nightShiftPay,
        'gross' => $gross,
        'disableInsuranceCheckbox' => is_probation_contract($employee),
        'insuranceSalary' => $insuranceSalary,
        'socialInsurancePercent' => $socialInsurancePercent,
        'healthInsurancePercent' => $healthInsurancePercent,
        'unemploymentInsurancePercent' => $unemploymentInsurancePercent,
        'insurance' => $insurance,
        'employerInsurance' => $employerInsurance,
        'tax' => $tax,
        'pitCalculationMode' => $record['pitCalculationMode'] ?? 'auto',
        'numberOfDependents' => $employee['numberOfDependents'] ?? 0,
        'pitCommitmentAvailable' => $employee['pitCommitmentAvailable'] ?? false,
        'minimumWageRegion' => $employee['minimumWageRegion'] ?? 'I',
        'advancePayment' => $advancePayment,
        'otherDeduction' => $otherDeduction,
        'deduction' => $deduction,
        'net' => $net,
        'companyTotalCost' => round($gross + $employerInsurance),
        'revokedLeaveDays' => (float)($record['revokedLeaveDays'] ?? 0),
        'warnings' => $warnings,
    ]);
}

function days_until(?string $dateValue): ?int {
    if (!$dateValue) return null;
    $start = new DateTimeImmutable(app_today());
    $end = DateTimeImmutable::createFromFormat('Y-m-d', $dateValue);
    if (!$end) return null;
    return (int)ceil(($end->getTimestamp() - $start->getTimestamp()) / 86400);
}

function contract_label(?string $type): string {
    return [
        'probation' => 'Thử việc',
        'probation_contract' => 'Hợp đồng thử việc',
        'fixed_term_labor_contract' => 'HĐLĐ xác định thời hạn',
        'labor_contract' => 'HĐLĐ',
        '12m' => 'HĐ 12 tháng',
        '24m' => 'HĐ 24 tháng',
        'indefinite' => 'Không xác định hạn',
        'indefinite_labor_contract' => 'HĐLĐ không xác định thời hạn',
        'seasonal' => 'Thời vụ',
        'seasonal_or_specific_contract' => 'Hợp đồng thời vụ/theo công việc',
    ][$type ?? ''] ?? ($type ?: 'Chưa phân loại');
}

function normalize_contract_type_value(string $type): string {
    if (in_array($type, ['probation', 'probation_contract'], true)) return 'probation_contract';
    if (in_array($type, ['12m', '24m', 'labor_contract', 'fixed_term', 'fixed_term_labor_contract'], true)) return 'fixed_term_labor_contract';
    if (in_array($type, ['indefinite', 'indefinite_labor_contract'], true)) return 'indefinite_labor_contract';
    if (in_array($type, ['seasonal', 'seasonal_or_specific_contract'], true)) return 'seasonal_or_specific_contract';
    return $type !== '' ? $type : 'fixed_term_labor_contract';
}

function contract_alert_severity(int $daysUntilExpiry, int $daysAfterExpiry): string {
    if ($daysAfterExpiry > 0) return 'CRITICAL';
    if ($daysUntilExpiry <= 7) return 'HIGH';
    if ($daysUntilExpiry <= 30) return 'MEDIUM';
    return 'LOW';
}

function contract_warnings(array $db): array {
    $out = [];
    foreach ($db['employees'] as $employee) {
        if (($employee['status'] ?? '') === 'Đã nghỉ việc') continue;
        $contracts = array_values(array_filter($db['employeeContracts'] ?? [], fn($c) => ($c['employeeId'] ?? '') === ($employee['id'] ?? '') && !in_array($c['status'] ?? '', ['ended','cancelled','renewed','SUPERSEDED'], true)));
        usort($contracts, fn($a, $b) => strcmp((string)($b['startDate'] ?? $b['createdAt'] ?? ''), (string)($a['startDate'] ?? $a['createdAt'] ?? '')));
        $contract = null;
        foreach ($contracts as $candidate) {
            if (($candidate['isLatest'] ?? false) === true) { $contract = $candidate; break; }
        }
        $contract = $contract ?? ($contracts[0] ?? []);
        if (!empty($contract['renewalDecision']) && $contract['renewalDecision'] !== 'need_more_review') continue;
        $contractType = normalize_contract_type_value((string)($contract['contractType'] ?? ($employee['contractType'] ?? '')));
        if ($contractType === 'indefinite_labor_contract') continue;
        $endDate = (string)($contract['endDate'] ?? ($employee['contractEndDate'] ?? ''));
        $daysLeft = days_until($endDate);
        if ($daysLeft === null) {
            $out[] = [
                'id' => 'CONTRACT_MISSING_END_' . ($contract['id'] ?? ($employee['id'] ?? '')),
                'type' => 'CONTRACT_MISSING_END_DATE',
                'severity' => 'CRITICAL',
                'employeeId' => $employee['id'] ?? '',
                'contractId' => $contract['id'] ?? '',
                'title' => 'Hợp đồng của ' . ($employee['fullName'] ?? '') . ' thiếu ngày kết thúc',
                'detail' => 'Hợp đồng có thời hạn nhưng chưa có ngày kết thúc.',
                'status' => 'OPEN',
                'createdAt' => date(DATE_ATOM),
                'daysLeft' => null,
                'recommendedAction' => 'update_contract_end_date',
            ];
            continue;
        }
        $daysAfterExpiry = $daysLeft < 0 ? abs($daysLeft) : 0;
        if ($daysLeft > 60 && $daysAfterExpiry === 0) continue;
        $conversionRequired = $daysAfterExpiry >= 30;
        $out[] = [
            'id' => ($daysAfterExpiry > 0 ? 'CONTRACT_EXPIRED_' : 'CONTRACT_EXPIRING_') . ($contract['id'] ?? ($employee['id'] ?? '')),
            'type' => $conversionRequired ? 'CONTRACT_CONVERSION_REQUIRED' : ($daysAfterExpiry > 0 ? 'CONTRACT_EXPIRED' : 'CONTRACT_EXPIRING'),
            'severity' => contract_alert_severity($daysLeft, $daysAfterExpiry),
            'employeeId' => $employee['id'] ?? '',
            'contractId' => $contract['id'] ?? '',
            'contractNo' => $contract['contractNo'] ?? '',
            'contractType' => $contractType,
            'contractTypeLabel' => contract_label($contractType),
            'startDate' => $contract['startDate'] ?? ($employee['startDate'] ?? ''),
            'endDate' => $endDate,
            'title' => $daysAfterExpiry > 0 ? (($employee['fullName'] ?? '') . " đã hết hạn hợp đồng $daysAfterExpiry ngày") : (($employee['fullName'] ?? '') . ' sắp hết hạn hợp đồng'),
            'detail' => $daysAfterExpiry > 0 ? (contract_label($contractType) . " đã hết hạn ngày $endDate ($daysAfterExpiry ngày).") : (contract_label($contractType) . " hết hạn ngày $endDate ($daysLeft ngày nữa)."),
            'status' => 'OPEN',
            'createdAt' => date(DATE_ATOM),
            'daysLeft' => $daysLeft,
            'daysUntilExpiry' => $daysLeft,
            'daysAfterExpiry' => $daysAfterExpiry,
            'actionRequired' => $conversionRequired ? 'convert_to_indefinite_or_create_legal_review' : '',
            'recommendedAction' => $conversionRequired ? 'convert_to_indefinite' : 'review_for_renewal',
        ];
    }
    usort($out, fn($a, $b) => ($a['daysLeft'] ?? 999) <=> ($b['daysLeft'] ?? 999));
    return $out;
}

function contract_notification_type(array $alert): string {
    if (($alert['type'] ?? '') === 'CONTRACT_MISSING_END_DATE') return 'CONTRACT_MISSING_END_DATE';
    if (($alert['type'] ?? '') === 'CONTRACT_CONVERSION_REQUIRED') return 'CONTRACT_CONVERSION_REQUIRED';
    if (($alert['daysAfterExpiry'] ?? 0) > 0) return 'CONTRACT_EXPIRED';
    if (($alert['daysUntilExpiry'] ?? 0) === 0) return 'CONTRACT_EXPIRES_TODAY';
    return 'CONTRACT_EXPIRING';
}

function notification_exists_today(array $db, string $dedupeKey, ?string $today = null): bool {
    $today = $today ?: app_today();
    foreach ($db['notifications'] ?? [] as $item) {
        if (($item['dedupeKey'] ?? '') === $dedupeKey && substr((string)($item['createdAt'] ?? ''), 0, 10) === $today) return true;
    }
    return false;
}

function create_contract_expiry_notifications(array &$db, ?array $user): array {
    if (!isset($db['systemJobs']) || !is_array($db['systemJobs'])) $db['systemJobs'] = [];
    if (!isset($db['systemJobs']['contractExpiryCheck']) || !is_array($db['systemJobs']['contractExpiryCheck'])) $db['systemJobs']['contractExpiryCheck'] = [];
    $today = app_today();
    $alerts = contract_warnings($db);
    if (($db['systemJobs']['contractExpiryCheck']['lastRunDate'] ?? '') === $today) {
        return [
            'alerts' => $alerts,
            'created' => [],
            'skipped' => true,
            'runDate' => $today,
            'timezone' => date_default_timezone_get(),
        ];
    }
    $created = [];
    $empById = employee_map($db);
    $deptById = department_by_id($db);
    foreach ($alerts as $alert) {
        $daysUntil = (int)($alert['daysUntilExpiry'] ?? 9999);
        $daysAfter = (int)($alert['daysAfterExpiry'] ?? 0);
        $allowed = $daysAfter > 0 ? (in_array($daysAfter, [1,7,15,30], true) || $daysAfter >= 30) : (in_array($daysUntil, [60,30,15,7,3,1], true) || $daysUntil === 0 || ($alert['type'] ?? '') === 'CONTRACT_MISSING_END_DATE');
        if (!$allowed) continue;
        $type = contract_notification_type($alert);
        $dedupeKey = ($alert['employeeId'] ?? '') . '|' . ($alert['contractId'] ?? '') . '|' . $type . '|' . $today;
        if (notification_exists_today($db, $dedupeKey, $today)) continue;
        $employee = $empById[$alert['employeeId'] ?? ''] ?? [];
        $department = $deptById[$employee['departmentId'] ?? ''] ?? [];
        $content = implode("\n", [
            'Nhân viên: ' . ($employee['fullName'] ?? '') . ' - ' . ($employee['code'] ?? ''),
            'Phòng ban: ' . ($department['name'] ?? ''),
            'Chức danh: ' . ($employee['position'] ?? ''),
            'Loại hợp đồng: ' . ($alert['contractTypeLabel'] ?? ''),
            'Số hợp đồng: ' . ($alert['contractNo'] ?? ''),
            'Ngày bắt đầu: ' . ($alert['startDate'] ?? ''),
            'Ngày hết hạn: ' . ($alert['endDate'] ?? ''),
            $daysAfter > 0 ? ('Đã quá hạn: ' . $daysAfter . ' ngày') : ('Số ngày còn lại: ' . $daysUntil),
            'Hành động đề xuất: ' . ($alert['recommendedAction'] ?? 'review_for_renewal'),
        ]);
        $notification = [
            'id' => id_for('N'),
            'audience' => 'HR',
            'title' => $alert['title'] ?? '',
            'channel' => 'In-app',
            'content' => $content,
            'employeeId' => $alert['employeeId'] ?? '',
            'departmentId' => $employee['departmentId'] ?? '',
            'notificationType' => $type,
            'adminOnly' => true,
            'severity' => $alert['severity'] ?? '',
            'dedupeKey' => $dedupeKey,
            'createdAt' => date(DATE_ATOM),
        ];
        array_unshift($db['notifications'], $notification);
        array_unshift($db['auditLogs'], [
            'id' => id_for('LOG'),
            'action' => $type === 'CONTRACT_CONVERSION_REQUIRED' ? 'CONTRACT_CONVERSION_REQUIRED_ALERT' : $type . '_NOTIFICATION_CREATED',
            'entity' => 'employeeContracts',
            'entityId' => $alert['contractId'] ?? '',
            'actorId' => $user['id'] ?? 'SYSTEM',
            'actorRole' => $user['role'] ?? 'SYSTEM',
            'beforeValue' => null,
            'afterValue' => ['notificationType' => $type, 'daysUntilExpiry' => $alert['daysUntilExpiry'] ?? null, 'daysAfterExpiry' => $alert['daysAfterExpiry'] ?? null],
            'reason' => 'Daily contract expiry job',
            'createdAt' => date(DATE_ATOM),
        ]);
        $created[] = $notification;
    }
    $db['systemJobs']['contractExpiryCheck'] = [
        'lastRunDate' => $today,
        'lastRunAt' => date(DATE_ATOM),
        'lastCreated' => count($created),
        'lastActorId' => $user['id'] ?? 'SYSTEM_CRON',
        'lastActorRole' => $user['role'] ?? 'SYSTEM',
    ];
    return [
        'alerts' => $alerts,
        'created' => $created,
        'skipped' => false,
        'runDate' => $today,
        'timezone' => date_default_timezone_get(),
    ];
}

function payroll_contract_warnings(array $db, array $employee): array {
    if (($employee['id'] ?? '') === '' || ($employee['status'] ?? '') === 'Đã nghỉ việc') return [];
    foreach (contract_warnings($db) as $alert) {
        if (($alert['employeeId'] ?? '') === ($employee['id'] ?? '') && (int)($alert['daysAfterExpiry'] ?? 0) > 0) {
            $warnings = ['Nhân viên đang active nhưng hợp đồng đã hết hạn ' . (int)$alert['daysAfterExpiry'] . ' ngày/chưa gia hạn.'];
            if ((int)$alert['daysAfterExpiry'] >= 30) $warnings[] = 'CRITICAL: Hợp đồng quá hạn từ 30 ngày, cần HR review trước khi chốt lương.';
            return $warnings;
        }
    }
    return [];
}

function decorate(array $db): array {
    $deptById = department_by_id($db);
    $empById = employee_map($db);
    $leaveTypeById = [];
    foreach ($db['leaveTypes'] as $lt) $leaveTypeById[$lt['id']] = $lt;

    $employees = array_map(function($e) use ($deptById) {
        $dept = $deptById[$e['departmentId'] ?? ''] ?? [];
        $e['departmentName'] = $dept['name'] ?? '';
        $e['deviceRegistered'] = !empty($e['deviceFingerprint']) || !empty($e['deviceRegisteredAt']);
        $e['shiftLabel'] = ($e['shiftStart'] ?? '08:00') . ' - ' . ($e['shiftEnd'] ?? '17:00');
        $e['workDaysLabel'] = is_array($e['workDays'] ?? null) ? implode(', ', $e['workDays']) : ($e['workDays'] ?? '');
        $e['password'] = !empty($e['passwordHash']);
        $e['hasPassword'] = !empty($e['passwordHash']);
        $e['accountStatus'] = $e['accountStatus'] ?? (!empty($e['passwordHash']) ? 'ACTIVE' : 'PENDING_ACTIVATION');
        return $e;
    }, $db['employees']);
    $empById = [];
    foreach ($employees as $e) $empById[$e['id']] = $e;

    $addEmployee = function($r) use ($empById, $deptById) {
        $emp = $empById[$r['employeeId'] ?? ''] ?? [];
        $dept = $deptById[$emp['departmentId'] ?? ''] ?? [];
        return $r + [
            'employeeName' => $emp['fullName'] ?? '',
            'employeeCode' => $emp['code'] ?? '',
            'employeeEmail' => $emp['email'] ?? '',
            'departmentName' => $dept['name'] ?? '',
        ];
    };

    $leaveRequests = array_map(function($r) use ($addEmployee, $leaveTypeById) {
        $type = $leaveTypeById[$r['leaveTypeId'] ?? ''] ?? [];
        return $addEmployee($r) + [
            'leaveTypeName' => $type['name'] ?? 'Nghỉ phép',
            'leaveColor' => $type['color'] ?? '#2563eb',
        ];
    }, $db['leaveRequests']);
    $attendanceLogs = array_map($addEmployee, $db['attendanceLogs']);
    $overtimeRequests = array_map($addEmployee, $db['overtimeRequests']);
    $nightShiftRequests = array_map($addEmployee, $db['nightShiftRequests'] ?? []);
    $payrollRecords = array_map(function($r) use ($addEmployee, $empById, $db) {
        return enrich_payroll_record($addEmployee($r), $empById[$r['employeeId'] ?? ''] ?? [], insurance_policies($db));
    }, $db['payrollRecords']);
    $salaryAdjustments = array_map($addEmployee, $db['salaryAdjustments']);
    $urgentAlerts = array_map($addEmployee, $db['urgentAlerts']);
    $deviceRequests = array_map($addEmployee, $db['deviceRequests']);
    $employeeContracts = array_map(function($c) use ($addEmployee, $empById) {
        $emp = $empById[$c['employeeId'] ?? ''] ?? [];
        return $addEmployee($c) + [
            'position' => $c['position'] ?? ($emp['position'] ?? ''),
            'contractLabel' => $c['contractLabel'] ?? contract_label($c['contractType'] ?? ($emp['contractType'] ?? '')),
            'statusLabel' => $c['statusLabel'] ?? 'Đã gửi nhân viên',
        ];
    }, $db['employeeContracts']);

    $view = $db;
    $view['employees'] = $employees;
    $view['leaveRequests'] = $leaveRequests;
    $view['attendanceLogs'] = $attendanceLogs;
    $view['overtimeRequests'] = $overtimeRequests;
    $view['nightShiftRequests'] = $nightShiftRequests;
    $view['payrollRecords'] = $payrollRecords;
    $view['salaryAdjustments'] = $salaryAdjustments;
    $view['urgentAlerts'] = $urgentAlerts;
    $view['deviceRequests'] = $deviceRequests;
    $view['employeeContracts'] = $employeeContracts;
    $view['employeeById'] = $empById;
    $view['departmentById'] = $deptById;
    $view['contractDueAlerts'] = contract_warnings($view);
    return $view;
}

function scoped_bootstrap(array $db, ?array $user): array {
    $view = decorate($db);
    $actor = actor($db, $user);
    $ids = array_flip(scoped_employee_ids($db, $user));
    
    // Luôn include managers/directors/hr để dropdown "Trưởng phòng duyệt" không rỗng
    foreach ($db['employees'] ?? [] as $item) {
        $role = $item['systemRole'] ?? '';
        $status = $item['status'] ?? '';
        if (in_array($role, ['manager', 'deputy_manager', 'director', 'hr_admin', 'hr_staff'], true) && $status !== 'Đã nghỉ việc') {
            $ids[$item['id']] = true;
        }
    }

    $employeeIds = array_keys($ids);
    $byEmployee = fn($rows) => array_values(array_filter($rows, fn($r) => isset($ids[$r['employeeId'] ?? ''])));
    $view['employees'] = array_values(array_map(fn($e) => sanitize_employee_for_user($e, $user), array_filter($view['employees'], fn($e) => isset($ids[$e['id'] ?? '']))));
    $view['employeeById'] = [];
    foreach ($view['employees'] as $employee) $view['employeeById'][$employee['id']] = $employee;
    $view['leaveRequests'] = array_values(array_filter($view['leaveRequests'], function($item) use ($employeeIds, $actor) { return in_array($item['employeeId'], $employeeIds, true) || ($actor && ($item['managerId'] ?? '') === $actor['id']); }));
    $view['overtimeRequests'] = array_values(array_filter($view['overtimeRequests'], function($item) use ($employeeIds, $actor) { return in_array($item['employeeId'], $employeeIds, true) || ($actor && ($item['managerId'] ?? '') === $actor['id']); }));
    $view['nightShiftRequests'] = array_values(array_filter($view['nightShiftRequests'], function($item) use ($employeeIds, $actor) { return in_array($item['employeeId'], $employeeIds, true) || ($actor && ($item['managerId'] ?? '') === $actor['id']); }));
    $view['employeeContracts'] = $byEmployee($view['employeeContracts']);
    $view['contractDueAlerts'] = $byEmployee($view['contractDueAlerts']);
    $view['urgentAlerts'] = has_role($user, ['hr_admin','hr_staff','director']) ? $byEmployee($view['urgentAlerts']) : [];
    $view['attendanceLogs'] = has_role($user, ['hr_admin', 'hr_staff', 'manager', 'deputy_manager', 'employee']) ? $byEmployee($view['attendanceLogs']) : [];
    if (is_hr($user)) {
        $view['payrollRecords'] = $byEmployee($view['payrollRecords']);
    } elseif (in_array($user['role'] ?? '', ['manager', 'deputy_manager'], true) && $actor) {
        $view['payrollRecords'] = $byEmployee($view['payrollRecords']);
    } elseif (($user['role'] ?? '') === 'employee' && $actor) {
        $ownId = $actor['id'] ?? '';
        $view['payrollRecords'] = array_values(array_filter($view['payrollRecords'], fn($r) => ($r['employeeId'] ?? '') === $ownId));
    } else {
        $view['payrollRecords'] = [];
    }
    $view['salaryAdjustments'] = is_hr($user) ? $byEmployee($view['salaryAdjustments']) : [];
    $view['deviceRequests'] = is_hr($user) ? $byEmployee($view['deviceRequests']) : [];

    $view['notifications'] = array_values(array_filter($view['notifications'], function($n) use ($user, $actor) {
        if (is_hr($user)) return true;
        if (!$actor) return false;
        if (is_admin_only_notification($n)) return false;
        $audience = $n['audience'] ?? '';
        $employeeIds = $n['employeeIds'] ?? [];
        $departmentIds = $n['departmentIds'] ?? [];
        $isAnnouncement = is_internal_announcement($n);
        return ($n['senderId'] ?? '') === ($actor['id'] ?? '')
            || ($n['employeeId'] ?? '') === ($actor['id'] ?? '')
            || ($isAnnouncement && $audience === 'company')
            || ($isAnnouncement && $audience === 'Toàn công ty')
            || (is_array($employeeIds) && in_array($actor['id'] ?? '', $employeeIds, true))
            || ($isAnnouncement && is_array($departmentIds) && in_array($actor['departmentId'] ?? '', $departmentIds, true))
            || ($isAnnouncement && !empty($n['departmentId']) && ($n['departmentId'] ?? '') === ($actor['departmentId'] ?? ''));
    }));

    $actorId = $actor['id'] ?? '';

    // Filter performanceEvaluations by role:
    // - employee: only sees their own
    // - manager/deputy_manager: sees their own + subordinates
    // - hr_admin/hr_staff/director: sees all
    $allEvals = $db['performanceEvaluations'] ?? [];
    if (has_role($user, ['hr_admin', 'hr_staff', 'director'])) {
        $view['performanceEvaluations'] = $allEvals;
    } elseif (has_role($user, ['manager', 'deputy_manager'])) {
        $scopedForManager = array_flip(scoped_employee_ids($db, $user));
        $view['performanceEvaluations'] = array_values(array_filter($allEvals, function($e) use ($actorId, $scopedForManager) {
            return ($e['employeeId'] ?? '') === $actorId || isset($scopedForManager[$e['employeeId'] ?? '']);
        }));
    } else {
        // employee / other roles: only own evaluations
        $view['performanceEvaluations'] = array_values(array_filter($allEvals, fn($e) => ($e['employeeId'] ?? '') === $actorId));
    }
    $view['evaluationCycles'] = $db['evaluationCycles'] ?? [];

    $view['dashboard'] = [
        'employees' => count($view['employees']),
        'pendingLeaves' => count(array_filter($view['leaveRequests'], fn($r) => str_starts_with((string)($r['status'] ?? ''), 'PENDING'))),
        'pendingOvertime' => count(array_filter($view['overtimeRequests'], fn($r) => in_array($r['status'] ?? '', ['PENDING','PENDING_MANAGER','PENDING_DIRECTOR'], true))),
    ];
    return $view;
}

function add_audit_log(array &$db, string $action, string $entity, string $entityId, ?array $user, string $reason, array $meta = [], ?string $dedupeKey = null): void {
    if (!isset($db['auditLogs']) || !is_array($db['auditLogs'])) $db['auditLogs'] = [];
    if ($dedupeKey) {
        foreach ($db['auditLogs'] as $item) {
            if (($item['dedupeKey'] ?? '') === $dedupeKey) return;
        }
    }
    array_unshift($db['auditLogs'], [
        'id' => id_for('LOG'),
        'action' => $action,
        'entity' => $entity,
        'entityId' => $entityId,
        'actorId' => $user['id'] ?? 'SYSTEM',
        'actorRole' => $user['role'] ?? 'SYSTEM',
        'beforeValue' => null,
        'afterValue' => $meta,
        'reason' => $reason,
        'dedupeKey' => $dedupeKey,
        'createdAt' => date(DATE_ATOM),
    ]);
}

function log_sensitive_access(array &$db, ?array $user, string $entity, string $entityId, string $reason, array $meta = []): void {
    $hourBucket = date('Y-m-d-H');
    $dedupeKey = 'SENSITIVE|' . ($user['id'] ?? 'SYSTEM') . '|' . $entity . '|' . $entityId . '|' . $hourBucket;
    add_audit_log($db, 'SENSITIVE_DATA_ACCESSED', $entity, $entityId, $user, $reason, $meta + ['clientIp' => client_ip([])], $dedupeKey);
}

function safety_risk(string $severity, string $code, string $title, string $impact, string $fix, array $meta = []): array {
    return [
        'severity' => $severity,
        'code' => $code,
        'title' => $title,
        'impact' => $impact,
        'fix' => $fix,
        'meta' => $meta,
    ];
}

function days_since(?string $dateValue): ?int {
    if (!$dateValue) return null;
    $date = DateTimeImmutable::createFromFormat('Y-m-d', substr($dateValue, 0, 10));
    if (!$date) return null;
    $today = new DateTimeImmutable(app_today());
    return (int)$date->diff($today)->format('%r%a');
}

function is_active_employee(array $employee): bool {
    return !in_array((string)($employee['status'] ?? ''), ['Đã nghỉ việc', 'Nghỉ việc', 'inactive', 'resigned'], true);
}

function payroll_warning_details(array $payrollRecords): array {
    $items = [];
    foreach ($payrollRecords as $record) {
        $warnings = is_array($record['warnings'] ?? null) ? $record['warnings'] : [];
        foreach ($warnings as $warning) {
            $message = (string)$warning;
            $code = 'PAYROLL_WARNING';
            $related = 'payroll';
            $fix = 'Mở chi tiết phiếu lương, kiểm tra dữ liệu nguồn rồi tính lại kỳ lương.';
            if (stripos($message, 'CRITICAL') !== false) {
                $severity = 'CRITICAL';
            } else {
                $severity = 'HIGH';
            }
            if (stripos($message, 'ngày công') !== false || stripos($message, 'chấm công') !== false) {
                $code = 'PAYROLL_ATTENDANCE_WARNING';
                $related = 'attendance';
                $fix = 'Kiểm tra log chấm công, ngày phép đã duyệt và ngày công chuẩn của nhân viên.';
            } elseif (stripos($message, 'bảo hiểm') !== false || stripos($message, 'BHXH') !== false) {
                $code = 'PAYROLL_INSURANCE_WARNING';
                $related = 'insurance';
                $fix = 'Cấu hình mức lương đóng BHXH, vùng làm việc và policy BH theo hiệu lực.';
            } elseif (stripos($message, 'phụ cấp') !== false) {
                $code = 'PAYROLL_ALLOWANCE_WARNING';
                $related = 'allowance';
                $fix = 'Phân loại phụ cấp chịu thuế/không chịu thuế hoặc nhập phụ cấp = 0 nếu không có.';
            } elseif (stripos($message, 'hợp đồng') !== false) {
                $code = 'PAYROLL_CONTRACT_WARNING';
                $related = 'contract';
                $fix = 'Cập nhật hoặc tạo hợp đồng active cho nhân viên trước khi chốt lương.';
            } elseif (stripos($message, 'thuế') !== false || stripos($message, 'TNCN') !== false) {
                $code = 'PAYROLL_PIT_WARNING';
                $related = 'pit';
                $fix = 'Kiểm tra chế độ tính thuế tự động/thủ công và audit lý do nhập tay.';
            }
            $items[] = [
                'employeeId' => $record['employeeId'] ?? '',
                'employeeCode' => $record['employeeCode'] ?? '',
                'employeeName' => $record['employeeName'] ?? '',
                'department' => $record['departmentName'] ?? '',
                'payrollMonth' => $record['month'] ?? '',
                'payrollRecordId' => $record['id'] ?? '',
                'payrollStatus' => $record['status'] ?? '',
                'warningCode' => $code,
                'warningMessage' => $message,
                'severity' => $severity,
                'relatedModule' => $related,
                'suggestedFix' => $fix,
            ];
        }
    }
    return $items;
}

function contract_warning_details(array $db, array $alerts): array {
    $empById = employee_map($db);
    $deptById = department_by_id($db);
    return array_values(array_map(function($alert) use ($empById, $deptById) {
        $employee = $empById[$alert['employeeId'] ?? ''] ?? [];
        $department = $deptById[$employee['departmentId'] ?? ''] ?? [];
        return [
            'employeeId' => $alert['employeeId'] ?? '',
            'employeeCode' => $employee['code'] ?? '',
            'employeeName' => $employee['fullName'] ?? '',
            'department' => $department['name'] ?? '',
            'position' => $employee['position'] ?? '',
            'contractId' => $alert['contractId'] ?? '',
            'contractNo' => $alert['contractNo'] ?? '',
            'contractType' => $alert['contractType'] ?? '',
            'contractTypeLabel' => $alert['contractTypeLabel'] ?? '',
            'startDate' => $alert['startDate'] ?? '',
            'endDate' => $alert['endDate'] ?? '',
            'severity' => $alert['severity'] ?? '',
            'warningCode' => $alert['type'] ?? '',
            'warningMessage' => $alert['detail'] ?? ($alert['title'] ?? ''),
            'suggestedAction' => $alert['recommendedAction'] ?? 'review_for_renewal',
        ];
    }, $alerts));
}

function active_employee_no_contract_details(array $db): array {
    $deptById = department_by_id($db);
    $items = [];
    foreach ($db['employees'] ?? [] as $employee) {
        if (!is_active_employee($employee)) continue;
        $contracts = array_values(array_filter($db['employeeContracts'] ?? [], fn($c) => ($c['employeeId'] ?? '') === ($employee['id'] ?? '')));
        $active = array_values(array_filter($contracts, fn($c) => !in_array($c['status'] ?? '', ['ended','cancelled','renewed','SUPERSEDED'], true)));
        if (count($active)) continue;
        usort($contracts, fn($a, $b) => strcmp((string)($b['startDate'] ?? $b['createdAt'] ?? ''), (string)($a['startDate'] ?? $a['createdAt'] ?? '')));
        $latest = $contracts[0] ?? [];
        $department = $deptById[$employee['departmentId'] ?? ''] ?? [];
        $items[] = [
            'employeeId' => $employee['id'] ?? '',
            'employeeCode' => $employee['code'] ?? '',
            'employeeName' => $employee['fullName'] ?? '',
            'department' => $department['name'] ?? '',
            'position' => $employee['position'] ?? '',
            'employeeStatus' => $employee['status'] ?? '',
            'latestContractId' => $latest['id'] ?? '',
            'latestContractStatus' => $latest['status'] ?? '',
            'latestContractEndDate' => $latest['endDate'] ?? '',
            'suggestedAction' => count($contracts) ? 'create_new_contract_or_mark_employee_inactive' : 'import_or_create_contract',
        ];
    }
    return $items;
}

function insurance_policy_gaps(array $db, string $month): array {
    $gaps = [];
    $policy = policy_for_month(insurance_policies($db), $month);
    $requiredMaps = ['regionalMinimumWage', 'bhtnMaxBaseByRegion'];
    foreach (['effectiveFrom', 'employeeRates', 'employerRates', 'bhxhMaxBase', 'bhytMaxBase'] as $key) {
        if (empty($policy[$key])) $gaps[] = 'policy_missing_' . $key;
    }
    foreach ($requiredMaps as $mapKey) {
        foreach (['I','II','III','IV'] as $region) {
            if (empty($policy[$mapKey][$region])) $gaps[] = $mapKey . '_missing_region_' . $region;
        }
    }
    foreach ($db['employees'] ?? [] as $employee) {
        if (is_active_employee($employee) && employee_work_region($employee) === '') {
            $gaps[] = 'employee_missing_work_region:' . ($employee['code'] ?? $employee['id'] ?? '');
        }
    }
    return array_values(array_unique($gaps));
}

function backup_policy_status(array $config, array $db): array {
    $job = $db['systemJobs']['backupPolicy'] ?? [];
    $confirmed = (bool)($config['backup_policy_confirmed'] ?? false) || (bool)($job['confirmed'] ?? false);
    $lastRunAt = (string)(($config['backup_last_run_at'] ?? '') ?: ($job['lastRunAt'] ?? ''));
    $lastRestoreTestAt = (string)(($config['backup_last_restore_test_at'] ?? '') ?: ($job['lastRestoreTestAt'] ?? ''));
    $location = (string)(($config['backup_location'] ?? '') ?: ($job['location'] ?? ''));
    $retentionDays = (int)(($config['backup_retention_days'] ?? 0) ?: ($job['retentionDays'] ?? 0));
    $lastRunAge = days_since($lastRunAt);
    $lastRestoreAge = days_since($lastRestoreTestAt);
    $ok = $confirmed && $lastRunAt !== '' && $lastRestoreTestAt !== '' && $location !== '' && $retentionDays > 0 && ($lastRunAge === null || $lastRunAge <= 2) && ($lastRestoreAge === null || $lastRestoreAge <= 90);
    return [
        'ok' => $ok,
        'confirmed' => $confirmed,
        'lastRunAt' => $lastRunAt,
        'lastRestoreTestAt' => $lastRestoreTestAt,
        'location' => $location,
        'retentionDays' => $retentionDays,
        'lastRunAgeDays' => $lastRunAge,
        'lastRestoreTestAgeDays' => $lastRestoreAge,
    ];
}

/**
 * Đồng bộ checklist mới của nhân viên vào các phiếu đánh giá chưa hoàn thành.
 * - Giữ lại điểm đã nhập nếu công việc trùng (theo taskId, rồi theo tên).
 * - Phiếu đang chờ quản lý chấm sẽ quay về "chờ NV tự đánh giá" vì điểm cũ chấm trên checklist sai.
 * - Phiếu COMPLETED không bị đụng tới.
 */
function sync_pending_evaluations(array &$db, string $employeeId, array $checklist): int {
    $synced = 0;
    foreach ($db['performanceEvaluations'] ?? [] as $idx => $ev) {
        if (($ev['employeeId'] ?? '') !== $employeeId) continue;
        $status = $ev['status'] ?? '';
        if ($status !== 'PENDING_EMPLOYEE' && $status !== 'PENDING_MANAGER') continue;
        $byId = [];
        $byName = [];
        foreach ($ev['checklistScores'] ?? [] as $old) {
            if (isset($old['taskId'])) $byId[$old['taskId']] = $old;
            $byName[trim((string)($old['taskName'] ?? ''))] = $old;
        }
        $scores = [];
        foreach ($checklist as $t) {
            $old = $byId[$t['id'] ?? ''] ?? $byName[trim((string)($t['task'] ?? ''))] ?? null;
            $scores[] = [
                'taskId' => $t['id'] ?? id_for('CHK'),
                'taskName' => $t['task'] ?? '',
                'weight' => (float)($t['weight'] ?? 0),
                'employeeScore' => (float)($old['employeeScore'] ?? 0),
                'managerScore' => 0,
            ];
        }
        $db['performanceEvaluations'][$idx]['checklistScores'] = $scores;
        $db['performanceEvaluations'][$idx]['status'] = 'PENDING_EMPLOYEE';
        $db['performanceEvaluations'][$idx]['employeeTotalScore'] = 0;
        $db['performanceEvaluations'][$idx]['managerTotalScore'] = 0;
        $db['performanceEvaluations'][$idx]['finalScore'] = 0;
        $db['performanceEvaluations'][$idx]['systemRemark'] = '';
        $db['performanceEvaluations'][$idx]['updatedAt'] = date('c');
        $synced++;
    }
    return $synced;
}

function safety_checklist(array $db, array $config): array {
    $risks = [];
    $token = trim((string)($config['contract_cron_token'] ?? ''));
    if ($token === '') {
        $risks[] = safety_risk('CRITICAL', 'CRON_TOKEN_EMPTY', 'Cron hợp đồng chưa có token', 'Ai có endpoint cũng không chạy được cron hợp lệ, hoặc HR phải chạy tay nên dễ bỏ sót hợp đồng hết hạn.', 'Điền contract_cron_token trong public/api/config.php và dùng header X-Cron-Token trong cPanel Cron.');
    } elseif (strlen($token) < 32) {
        $risks[] = safety_risk('HIGH', 'CRON_TOKEN_WEAK', 'Cron token quá ngắn', 'Token yếu dễ bị đoán/bruteforce nếu URL bị lộ.', 'Dùng token ngẫu nhiên ít nhất 32 ký tự, ưu tiên 64 ký tự hex.');
    }
    if (empty($config['office_ips']) || !is_array($config['office_ips'])) {
        $risks[] = safety_risk('CRITICAL', 'OFFICE_IP_EMPTY', 'Chưa cấu hình IP văn phòng', 'Nhân viên có thể không chấm công được hoặc quy trình xác thực IP không có ý nghĩa.', 'Cấu hình office_ips bằng IP tĩnh hoặc CIDR hợp lệ của từng cơ sở.');
    }
    if (($config['allow_local_ips'] ?? false) === true) {
        $risks[] = safety_risk('HIGH', 'LOCAL_IP_ALLOWED', 'Đang cho phép IP local', 'Chế độ test có thể làm sai kiểm soát chấm công khi đưa lên thật.', 'Tắt allow_local_ips trên hosting production.');
    }
    if (($config['auto_register_devices'] ?? false) === true) {
        $risks[] = safety_risk('HIGH', 'AUTO_DEVICE_REGISTER', 'Thiết bị đang tự đăng ký', 'Nhân viên có thể đổi thiết bị mà HR chưa duyệt.', 'Đặt auto_register_devices=false và duyệt thiết bị qua log thiết bị.');
    }
    $cronJob = $db['systemJobs']['contractExpiryCheck'] ?? [];
    if (empty($cronJob['lastRunDate'])) {
        $risks[] = safety_risk('HIGH', 'CONTRACT_CRON_NEVER_RUN', 'Cron hợp đồng chưa có dấu vết chạy', 'Cảnh báo hợp đồng sắp hết hạn có thể không tự sinh.', 'Tạo cPanel Cron gọi POST /api/contracts/check-expiry mỗi ngày và kiểm tra response skipped/created.');
    } else {
        $days = days_since((string)$cronJob['lastRunDate']);
        if ($days !== null && $days > 1) {
            $risks[] = safety_risk('HIGH', 'CONTRACT_CRON_STALE', 'Cron hợp đồng đã quá 1 ngày chưa chạy', 'Hợp đồng hết hạn có thể không được cảnh báo đúng ngày.', 'Kiểm tra cPanel Cron Jobs, token và log HTTP của endpoint.', ['lastRunDate' => $cronJob['lastRunDate'], 'daysSince' => $days]);
        }
    }
    if (!count(insurance_policies($db))) {
        $risks[] = safety_risk('CRITICAL', 'INSURANCE_POLICY_MISSING', 'Thiếu policy BHXH theo hiệu lực', 'Tính BHXH có thể sai toàn bộ kỳ lương.', 'Cấu hình insurancePolicies với effectiveFrom, employeeRates và employerRates.');
    }
    $currentPayrollMonth = date('Y-m');
    $insuranceGaps = insurance_policy_gaps($db, $currentPayrollMonth);
    if (count($insuranceGaps)) {
        $risks[] = safety_risk('MEDIUM', 'INSURANCE_MIN_MAX_PENDING', 'Chưa cấu hình đủ trần/sàn BHXH theo vùng', 'Khi chốt lương thật, mức đóng BH có thể sai nếu thiếu policy vùng hoặc nhân viên thiếu workRegion.', 'Bổ sung insurancePolicies đầy đủ theo tháng hiệu lực và gán workRegion I/II/III/IV cho từng nhân viên active.', ['month' => $currentPayrollMonth, 'items' => $insuranceGaps]);
    }
    foreach (insurance_policies($db) as $policy) {
        if (empty($policy['effectiveFrom'])) {
            $risks[] = safety_risk('HIGH', 'INSURANCE_EFFECTIVE_MISSING', 'Policy BHXH thiếu tháng hiệu lực', 'Khi đổi chính sách theo tháng, hệ thống có thể chọn sai tỷ lệ.', 'Bổ sung effectiveFrom dạng YYYY-MM cho mọi policy BH.', ['policyCode' => $policy['code'] ?? '']);
        }
        if (!empty($policy['needMinMaxBaseByRegion']) && !count($insuranceGaps)) {
            $risks[] = safety_risk('MEDIUM', 'INSURANCE_MIN_MAX_PENDING', 'Chưa cấu hình trần/sàn BHXH theo vùng', 'Khi chốt lương thật, mức đóng BH có thể cần kiểm tra thủ công.', 'Bổ sung policy trần/sàn lương đóng BH theo vùng hoặc xác nhận dùng mức nhập tay.');
        }
    }
    $decorated = decorate($db);
    $finalizedWithWarnings = array_values(array_filter($decorated['payrollRecords'] ?? [], fn($r) => ($r['status'] ?? '') === 'FINALIZED' && !empty($r['warnings'])));
    if (count($finalizedWithWarnings)) {
        $risks[] = safety_risk('CRITICAL', 'FINALIZED_PAYROLL_WITH_WARNINGS', 'Có bảng lương đã chốt nhưng còn cảnh báo', 'Có nguy cơ chi lương sai hoặc thiếu căn cứ duyệt.', 'Mở từng phiếu lương, xử lý warning rồi mới xuất bảng tổng hợp.', ['count' => count($finalizedWithWarnings)]);
    }
    $pendingPayrollWarnings = array_values(array_filter($decorated['payrollRecords'] ?? [], fn($r) => !empty($r['warnings']) && ($r['status'] ?? '') !== 'FINALIZED'));
    if (count($pendingPayrollWarnings)) {
        $risks[] = safety_risk('HIGH', 'PAYROLL_WARNINGS_OPEN', 'Có phiếu lương còn cảnh báo', 'HR cần xử lý trước khi gửi nhân viên kiểm tra/chốt lương.', 'Rà bảng lương: ngày công, BHXH, phụ cấp, hợp đồng, thuế TNCN.', ['count' => count($pendingPayrollWarnings)]);
    }
    $manualPitNoAudit = array_values(array_filter($db['payrollRecords'] ?? [], fn($r) => (($r['pitCalculationMode'] ?? 'auto') === 'manual') && (empty($r['manualPitReason']) || empty($r['manualPitUpdatedBy']) || empty($r['manualPitUpdatedAt']))));
    if (count($manualPitNoAudit)) {
        $risks[] = safety_risk('HIGH', 'MANUAL_PIT_MISSING_AUDIT', 'Thuế TNCN nhập tay thiếu audit', 'Không truy vết được lý do điều chỉnh thuế.', 'Bắt buộc có manualPitReason, manualPitUpdatedBy, manualPitUpdatedAt cho từng kỳ lương.', ['count' => count($manualPitNoAudit)]);
    }
    $badSickLeave = array_values(array_filter($db['leaveTypes'] ?? [], fn($lt) => stripos((string)($lt['code'] ?? $lt['name'] ?? ''), 'SICK') !== false && (($lt['code'] ?? '') !== 'SICK_LEAVE_COMPANY_PAID') && (float)($lt['paidRate'] ?? 0) >= 100));
    if (count($badSickLeave)) {
        $risks[] = safety_risk('HIGH', 'SICK_LEAVE_PAID_AMBIGUOUS', 'Phép bệnh có thể đang mặc định hưởng 100%', 'Payroll có thể cộng lương công ty cho nghỉ bệnh BHXH.', 'Tách SICK_LEAVE_BHXH paidRate=0 và SICK_LEAVE_COMPANY_PAID paidRate=100 nếu có chính sách riêng.', ['count' => count($badSickLeave)]);
    }
    $badOvertime = array_values(array_filter($db['overtimeRequests'] ?? [], fn($r) => in_array((string)($r['status'] ?? ''), ['PAYROLL_READY','PAYROLL_LOCKED'], true) && (empty($r['employeeConsent']) || (($r['managerApprovalStatus'] ?? '') !== 'approved' && empty($r['managerApprovedAt'])) || (($r['directorApprovalStatus'] ?? '') !== 'approved' && empty($r['directorApprovedAt'])) || (($r['hrConfirmationStatus'] ?? '') !== 'confirmed' && empty($r['hrConfirmedAt'])))));
    if (count($badOvertime)) {
        $risks[] = safety_risk('CRITICAL', 'OVERTIME_PAYROLL_READY_MISSING_APPROVAL', 'Tăng ca vào lương nhưng thiếu đủ bước duyệt', 'Tiền tăng ca có thể được trả khi chưa đủ xác nhận.', 'Đưa các đơn này ra khỏi payroll hoặc bổ sung đủ manager/director/HR/employee confirmation.', ['count' => count($badOvertime)]);
    }
    $contractAlerts = contract_warnings($decorated);
    $criticalContracts = array_values(array_filter($contractAlerts, fn($a) => ($a['severity'] ?? '') === 'CRITICAL'));
    if (count($criticalContracts)) {
        $risks[] = safety_risk('HIGH', 'CONTRACT_CRITICAL_ALERTS', 'Có hợp đồng hết hạn/thiếu ngày kết thúc', 'Payroll và pháp lý lao động có thể bị sai trạng thái.', 'Cập nhật hợp đồng trước khi chốt lương thật.', ['count' => count($criticalContracts)]);
    }
    $activeNoContract = array_values(array_filter($db['employees'] ?? [], function($e) use ($db) {
        if (($e['status'] ?? '') === 'Đã nghỉ việc') return false;
        foreach ($db['employeeContracts'] ?? [] as $c) if (($c['employeeId'] ?? '') === ($e['id'] ?? '') && !in_array($c['status'] ?? '', ['ended','cancelled','renewed','SUPERSEDED'], true)) return false;
        return true;
    }));
    if (count($activeNoContract)) {
        $risks[] = safety_risk('HIGH', 'ACTIVE_EMPLOYEE_NO_CONTRACT', 'Nhân viên đang làm nhưng chưa có hợp đồng active', 'Cảnh báo hợp đồng/payroll không đủ căn cứ.', 'Tạo hoặc import hợp đồng cho nhân viên active.', ['count' => count($activeNoContract)]);
    }
    $recentSensitiveLogs = array_values(array_filter($db['auditLogs'] ?? [], fn($l) => ($l['action'] ?? '') === 'SENSITIVE_DATA_ACCESSED' && strtotime((string)($l['createdAt'] ?? '')) >= strtotime('-30 days')));
    if (!count($recentSensitiveLogs)) {
        $risks[] = safety_risk('MEDIUM', 'SENSITIVE_ACCESS_LOG_EMPTY', 'Chưa có log truy cập dữ liệu nhạy cảm gần đây', 'Khó truy vết ai đã xem/xuất dữ liệu lương/hồ sơ nhạy cảm.', 'Đã bổ sung logging; sau khi upload, kiểm tra auditLogs khi HR mở dashboard hoặc xuất lương.');
    }
    if (empty($config['backup_policy_confirmed'])) {
        $risks[] = safety_risk('HIGH', 'BACKUP_POLICY_NOT_CONFIRMED', 'Chưa xác nhận chính sách backup production', 'Nếu MySQL/hosting lỗi, dữ liệu lương và chấm công có thể mất.', 'Thiết lập backup MySQL tự động hằng ngày và tải bản backup định kỳ ra ngoài hosting; thêm backup_policy_confirmed=true khi đã xong.');
    }
    $rank = ['CRITICAL' => 4, 'HIGH' => 3, 'MEDIUM' => 2, 'LOW' => 1];
    usort($risks, fn($a, $b) => ($rank[$b['severity']] ?? 0) <=> ($rank[$a['severity']] ?? 0));
    $summary = ['critical' => 0, 'high' => 0, 'medium' => 0, 'low' => 0];
    foreach ($risks as $risk) $summary[strtolower($risk['severity'])] = ($summary[strtolower($risk['severity'])] ?? 0) + 1;
    return [
        'ok' => $summary['critical'] === 0 && $summary['high'] === 0,
        'generatedAt' => date(DATE_ATOM),
        'timezone' => date_default_timezone_get(),
        'summary' => $summary,
        'risks' => $risks,
        'checks' => [
            'payroll',
            'insurance_policy_by_effective_month',
            'pit_manual_audit',
            'leave_sick_policy',
            'overtime_approval_integrity',
            'contract_expiry_cron',
            'api_permissions',
            'sensitive_access_log',
            'backup_policy',
        ],
    ];
}

function safety_checklist_v2(array $db, array $config): array {
    $risks = [];
    $token = trim((string)($config['contract_cron_token'] ?? ''));
    if ($token === '') {
        $risks[] = safety_risk('CRITICAL', 'CRON_TOKEN_EMPTY', 'Cron hop dong chua co token', 'Cron khong the chay hop le, canh bao hop dong co the bi bo sot.', 'Dien contract_cron_token trong public/api/config.php va goi cron bang header X-Cron-Token.');
    } elseif (strlen($token) < 32) {
        $risks[] = safety_risk('HIGH', 'CRON_TOKEN_WEAK', 'Cron token qua ngan', 'Token yeu de bi doan neu URL bi lo.', 'Dung token ngau nhien it nhat 32 ky tu.');
    }
    if (empty($config['office_ips']) || !is_array($config['office_ips'])) {
        $risks[] = safety_risk('CRITICAL', 'OFFICE_IP_EMPTY', 'Chua cau hinh IP van phong', 'Nhan vien co the khong cham cong duoc hoac xac thuc IP khong co y nghia.', 'Cau hinh office_ips bang IP tinh hoac CIDR hop le cua tung co so.');
    }
    if (($config['allow_local_ips'] ?? false) === true) {
        $risks[] = safety_risk('HIGH', 'LOCAL_IP_ALLOWED', 'Dang cho phep IP local', 'Che do test co the lam sai kiem soat cham cong khi dua len that.', 'Tat allow_local_ips tren hosting production.');
    }
    if (($config['auto_register_devices'] ?? false) === true) {
        $risks[] = safety_risk('HIGH', 'AUTO_DEVICE_REGISTER', 'Thiet bi dang tu dang ky', 'Nhan vien co the doi thiet bi ma HR chua duyet.', 'Dat auto_register_devices=false va duyet thiet bi qua log thiet bi.');
    }

    $cronJob = $db['systemJobs']['contractExpiryCheck'] ?? [];
    if (empty($cronJob['lastRunDate'])) {
        $risks[] = safety_risk('HIGH', 'CONTRACT_CRON_NEVER_RUN', 'Cron hop dong chua co dau vet chay', 'Canh bao hop dong sap het han co the khong tu sinh.', 'Tao cPanel Cron goi POST /api/contracts/check-expiry moi ngay va kiem tra response skipped/created.', ['cronEndpoint' => '/api/contracts/check-expiry']);
    } else {
        $days = days_since((string)$cronJob['lastRunDate']);
        if ($days !== null && $days > 0) {
            $risks[] = safety_risk('HIGH', 'CONTRACT_CRON_STALE', 'Cron hop dong chua chay trong ngay hien tai', 'Hop dong het han co the khong duoc canh bao dung ngay.', 'Kiem tra cPanel Cron Jobs, token va log HTTP cua endpoint.', ['lastRunDate' => $cronJob['lastRunDate'], 'daysSince' => $days]);
        }
    }

    $decorated = decorate($db);
    $payrollWarningRecords = array_values(array_filter($decorated['payrollRecords'] ?? [], fn($r) => !empty($r['warnings'])));
    $payrollWarningItems = payroll_warning_details($payrollWarningRecords);
    $finalizedWarningItems = array_values(array_filter($payrollWarningItems, fn($i) => ($i['payrollStatus'] ?? '') === 'FINALIZED'));
    $openWarningItems = array_values(array_filter($payrollWarningItems, fn($i) => ($i['payrollStatus'] ?? '') !== 'FINALIZED'));
    if (count($finalizedWarningItems)) {
        $risks[] = safety_risk('CRITICAL', 'FINALIZED_PAYROLL_WITH_WARNINGS', 'Co bang luong da chot nhung con canh bao', 'Co nguy co chi luong sai hoac thieu can cu duyet.', 'Mo tung phieu luong, xu ly warning roi moi xuat bang tong hop.', ['count' => count($finalizedWarningItems), 'items' => $finalizedWarningItems]);
    }
    if (count($openWarningItems)) {
        $risks[] = safety_risk('HIGH', 'PAYROLL_WARNINGS_OPEN', 'Co phieu luong con canh bao', 'HR can xu ly truoc khi gui nhan vien kiem tra hoac chot luong.', 'Ra bang luong: ngay cong, BHXH, phu cap, hop dong, thue TNCN.', ['count' => count($openWarningItems), 'items' => $openWarningItems]);
    }

    $manualPitNoAudit = array_values(array_filter($db['payrollRecords'] ?? [], fn($r) => (($r['pitCalculationMode'] ?? 'auto') === 'manual') && (empty($r['manualPitReason']) || empty($r['manualPitUpdatedBy']) || empty($r['manualPitUpdatedAt']))));
    if (count($manualPitNoAudit)) {
        $risks[] = safety_risk('HIGH', 'MANUAL_PIT_MISSING_AUDIT', 'Thue TNCN nhap tay thieu audit', 'Khong truy vet duoc ly do dieu chinh thue.', 'Bat buoc co manualPitReason, manualPitUpdatedBy, manualPitUpdatedAt cho tung ky luong.', ['count' => count($manualPitNoAudit)]);
    }

    $contractAlerts = contract_warnings($decorated);
    $contractBlocking = array_values(array_filter($contractAlerts, fn($a) => in_array(($a['severity'] ?? ''), ['CRITICAL','HIGH'], true)));
    if (count($contractBlocking)) {
        $risks[] = safety_risk('HIGH', 'CONTRACT_CRITICAL_ALERTS', 'Co hop dong het han hoac thieu ngay ket thuc', 'Payroll va phap ly lao dong co the bi sai trang thai.', 'Cap nhat hop dong truoc khi chot luong that.', ['count' => count($contractBlocking), 'items' => contract_warning_details($decorated, $contractBlocking)]);
    }

    $activeNoContract = active_employee_no_contract_details($decorated);
    if (count($activeNoContract)) {
        $risks[] = safety_risk('HIGH', 'ACTIVE_EMPLOYEE_NO_CONTRACT', 'Nhan vien dang lam nhung chua co hop dong active', 'Canh bao hop dong/payroll khong du can cu.', 'Tao hoac import hop dong cho nhan vien active.', ['count' => count($activeNoContract), 'items' => $activeNoContract]);
    }

    $insuranceGaps = insurance_policy_gaps($db, date('Y-m'));
    if (count($insuranceGaps)) {
        $risks[] = safety_risk('MEDIUM', 'INSURANCE_MIN_MAX_PENDING', 'Chua cau hinh du tran/san BHXH theo vung', 'Khi chot luong that, muc dong BH co the sai neu thieu policy vung hoac nhan vien thieu workRegion.', 'Bo sung insurancePolicies day du theo thang hieu luc va gan workRegion I/II/III/IV cho tung nhan vien active.', ['month' => date('Y-m'), 'items' => $insuranceGaps]);
    }

    $badSickLeave = array_values(array_filter($db['leaveTypes'] ?? [], fn($lt) => stripos((string)($lt['code'] ?? $lt['name'] ?? ''), 'SICK') !== false && (($lt['code'] ?? '') !== 'SICK_LEAVE_COMPANY_PAID') && (float)($lt['paidRate'] ?? 0) >= 100));
    if (count($badSickLeave)) {
        $risks[] = safety_risk('HIGH', 'SICK_LEAVE_PAID_AMBIGUOUS', 'Phep benh co the dang mac dinh huong 100%', 'Payroll co the cong luong cong ty cho nghi benh BHXH.', 'Tach SICK_LEAVE_BHXH paidRate=0 va SICK_LEAVE_COMPANY_PAID paidRate=100 neu co chinh sach rieng.', ['count' => count($badSickLeave)]);
    }

    $badOvertime = array_values(array_filter($db['overtimeRequests'] ?? [], fn($r) => in_array((string)($r['status'] ?? ''), ['PAYROLL_READY','PAYROLL_LOCKED'], true) && (empty($r['employeeConsent']) || (($r['managerApprovalStatus'] ?? '') !== 'approved' && empty($r['managerApprovedAt'])) || (($r['directorApprovalStatus'] ?? '') !== 'approved' && empty($r['directorApprovedAt'])) || (($r['hrConfirmationStatus'] ?? '') !== 'confirmed' && empty($r['hrConfirmedAt'])))));
    if (count($badOvertime)) {
        $risks[] = safety_risk('CRITICAL', 'OVERTIME_PAYROLL_READY_MISSING_APPROVAL', 'Tang ca vao luong nhung thieu du buoc duyet', 'Tien tang ca co the duoc tra khi chua du xac nhan.', 'Dua cac don nay ra khoi payroll hoac bo sung du manager/director/HR/employee confirmation.', ['count' => count($badOvertime)]);
    }

    $recentSensitiveLogs = array_values(array_filter($db['auditLogs'] ?? [], fn($l) => ($l['action'] ?? '') === 'SENSITIVE_DATA_ACCESSED' && strtotime((string)($l['createdAt'] ?? '')) >= strtotime('-30 days')));
    if (!count($recentSensitiveLogs)) {
        $risks[] = safety_risk('MEDIUM', 'SENSITIVE_ACCESS_LOG_EMPTY', 'Chua co log truy cap du lieu nhay cam gan day', 'Kho truy vet ai da xem/xuat du lieu luong/ho so nhay cam.', 'Sau khi upload, kiem tra auditLogs khi HR mo dashboard hoac xuat luong.');
    }

    $backupStatus = backup_policy_status($config, $db);
    if (!$backupStatus['ok']) {
        $risks[] = safety_risk('HIGH', 'BACKUP_POLICY_NOT_CONFIRMED', 'Chua xac nhan chinh sach backup production', 'Neu MySQL/hosting loi, du lieu luong va cham cong co the mat.', 'Thiet lap backup MySQL tu dong, luu ngoai hosting, test restore va cau hinh backup_last_run_at/backup_last_restore_test_at.', $backupStatus);
    }

    $rank = ['CRITICAL' => 4, 'HIGH' => 3, 'MEDIUM' => 2, 'LOW' => 1];
    usort($risks, fn($a, $b) => ($rank[$b['severity']] ?? 0) <=> ($rank[$a['severity']] ?? 0));
    $summary = ['critical' => 0, 'high' => 0, 'medium' => 0, 'low' => 0];
    foreach ($risks as $risk) $summary[strtolower($risk['severity'])] = ($summary[strtolower($risk['severity'])] ?? 0) + 1;
    return [
        'ok' => $summary['critical'] === 0 && $summary['high'] === 0,
        'generatedAt' => date(DATE_ATOM),
        'timezone' => date_default_timezone_get(),
        'summary' => $summary,
        'risks' => $risks,
        'checks' => [
            'payroll_warning_details',
            'payroll_finalize_blocking',
            'insurance_policy_by_effective_month',
            'work_region_required',
            'pit_manual_audit',
            'leave_sick_policy',
            'overtime_approval_integrity',
            'contract_expiry_cron',
            'contract_warning_details',
            'api_permissions',
            'sensitive_access_log',
            'backup_policy_with_restore_test',
        ],
    ];
}

function add_item(array &$db, string $name, string $prefix, array $body): array {
    $item = ['id' => id_for($prefix), 'createdAt' => date(DATE_ATOM)] + $body;
    array_unshift($db[$name], $item);
    $db['auditLogs'][] = ['id' => id_for('LOG'), 'action' => 'CREATE_' . $name, 'targetId' => $item['id'], 'createdAt' => date(DATE_ATOM)];
    return $item;
}

function csv_download(string $filename, array $rows): void {
    header_remove('Content-Type');
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="' . $filename . '"');
    echo "\xEF\xBB\xBF";
    $out = fopen('php://output', 'w');
    foreach ($rows as $row) fputcsv($out, $row);
    fclose($out);
    exit;
}

function excel_download(string $filename, array $headers, array $rows, string $title): void {
    header('Content-Type: application/vnd.ms-excel; charset=utf-8');
    header('Content-Disposition: attachment; filename="' . $filename . '"');
    header('Cache-Control: no-store');
    echo "\xEF\xBB\xBF";
    echo '<html><head><meta charset="UTF-8"><style>';
    echo 'table{border-collapse:collapse;font-family:Arial,sans-serif;font-size:11pt}';
    echo 'th{background:#12395a;color:#fff;font-weight:bold;text-align:center}';
    echo 'td,th{border:1px solid #8aa0b8;padding:7px;vertical-align:middle}';
    echo '.num{text-align:right}.center{text-align:center}.title{font-size:16pt;font-weight:bold;color:#12395a}';
    echo '.sign td{height:82px;text-align:center;font-weight:bold}';
    echo '</style></head><body>';
    echo '<div class="title">' . htmlspecialchars($title, ENT_QUOTES, 'UTF-8') . '</div><br>';
    echo '<table><thead><tr>';
    foreach ($headers as $h) echo '<th>' . htmlspecialchars((string)$h, ENT_QUOTES, 'UTF-8') . '</th>';
    echo '</tr></thead><tbody>';
    foreach ($rows as $row) {
        echo '<tr>';
        foreach ($row as $cell) {
            $class = is_numeric($cell) ? ' class="num"' : '';
            echo '<td' . $class . '>' . htmlspecialchars((string)$cell, ENT_QUOTES, 'UTF-8') . '</td>';
        }
        echo '</tr>';
    }
    echo '</tbody></table><br><table class="sign"><tr><td>Người lập bảng</td><td>Kế toán</td><td>Giám đốc duyệt</td></tr><tr><td></td><td></td><td></td></tr></table>';
    echo '</body></html>';
    exit;
}

function payroll_excel_headers(): array {
    return [
        'STT',
        'Mã NV',
        'Họ tên',
        'Email',
        'Phòng ban',
        'Chức vụ',
        'Tháng',
        'Công chuẩn',
        'Công chấm công',
        'Công phép hưởng lương',
        'Ngày lễ hưởng lương',
        'Công tính lương',
        'Ngày thử việc',
        'Ngày chính thức',
        '% lương thử việc',
        'Lương chính thức',
        'Lương theo công',
        'KPI',
        'Giờ OT tổng',
        'Giờ OT thử việc',
        'Giờ OT chính thức',
        'Tiền tăng ca',
        'Phụ cấp chịu thuế',
        'Phụ cấp không chịu thuế',
        'Tổng phụ cấp',
        'Thưởng',
        'Hoa hồng',
        'Gross',
        'Lương đóng BHXH',
        '% BHXH',
        '% BHYT',
        '% BHTN',
        'BH NLĐ',
        'BH doanh nghiệp',
        'Thuế TNCN',
        'Chế độ thuế',
        'Người phụ thuộc',
        'Tạm ứng',
        'Khấu trừ khác',
        'Phạt công/chấm công',
        'Tổng khấu trừ nội bộ',
        'Thực nhận',
        'Tổng chi phí công ty',
        'Trạng thái',
        'Ghi chú nhân viên',
        'Ghi chú HR/GĐ',
        'Cảnh báo',
        'Phép đã thu hồi',
        'Ngày tạo',
        'Ngày chốt',
    ];
}

function payroll_excel_row(array $record, int $index): array {
    $warnings = is_array($record['warnings'] ?? null) ? implode('; ', $record['warnings']) : '';
    $hrNote = trim((string)($record['directorNote'] ?? ''));
    if ($hrNote === '') $hrNote = trim((string)($record['hrNote'] ?? ''));
    return [
        $index,
        $record['employeeCode'] ?? '',
        $record['employeeName'] ?? '',
        $record['employeeEmail'] ?? '',
        $record['departmentName'] ?? '',
        $record['position'] ?? $record['title'] ?? '',
        $record['month'] ?? '',
        $record['workDays'] ?? '',
        $record['attendanceDays'] ?? '',
        $record['paidLeaveDays'] ?? '',
        $record['paidHolidayDays'] ?? '',
        $record['payrollPaidDays'] ?? ($record['actualDays'] ?? ''),
        $record['probationDays'] ?? 0,
        $record['officialDays'] ?? 0,
        $record['probationSalaryPercent'] ?? '',
        $record['baseSalary'] ?? 0,
        $record['baseEarned'] ?? 0,
        $record['kpiAmount'] ?? 0,
        $record['overtimeHours'] ?? 0,
        $record['probationOvertimeHours'] ?? 0,
        $record['officialOvertimeHours'] ?? 0,
        $record['overtimePay'] ?? 0,
        $record['allowanceTaxable'] ?? 0,
        $record['allowanceNonTaxable'] ?? 0,
        $record['allowance'] ?? 0,
        $record['bonus'] ?? 0,
        $record['commission'] ?? 0,
        $record['gross'] ?? 0,
        $record['insuranceSalary'] ?? 0,
        $record['socialInsurancePercent'] ?? 0,
        $record['healthInsurancePercent'] ?? 0,
        $record['unemploymentInsurancePercent'] ?? 0,
        $record['insurance'] ?? 0,
        $record['employerInsurance'] ?? 0,
        $record['tax'] ?? 0,
        (($record['pitCalculationMode'] ?? 'auto') === 'manual') ? 'Nhập tay' : 'Tự động',
        $record['numberOfDependents'] ?? 0,
        $record['advancePayment'] ?? 0,
        $record['otherDeduction'] ?? 0,
        $record['attendanceDeduction'] ?? 0,
        $record['deduction'] ?? 0,
        $record['net'] ?? 0,
        $record['companyTotalCost'] ?? 0,
        $record['status'] ?? '',
        $record['employeeNote'] ?? '',
        $hrNote,
        $warnings,
        $record['revokedLeaveDays'] ?? 0,
        $record['createdAt'] ?? '',
        $record['finalizedAt'] ?? '',
    ];
}

function safe_file_part(string $value): string {
    $value = preg_replace('/[^A-Za-z0-9_-]+/', '-', $value);
    return trim((string)$value, '-') ?: 'item';
}

function save_attendance_selfie(array $body, array $employee, string $action): ?string {
    $dataUrl = (string)($body['selfieDataUrl'] ?? '');
    if ($dataUrl === '') return null;
    if (!preg_match('#^data:image/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$#', $dataUrl, $matches)) {
        respond(422, ['error' => 'Ảnh selfie không đúng định dạng.']);
    }
    $binary = base64_decode($matches[2], true);
    if ($binary === false || strlen($binary) < 1024) respond(422, ['error' => 'Ảnh selfie không hợp lệ.']);
    if (strlen($binary) > 1600000) respond(413, ['error' => 'Ảnh selfie quá lớn. Vui lòng chụp lại.']);
    $dir = dirname(__DIR__) . '/uploads/attendance';
    if (!is_dir($dir) && !mkdir($dir, 0755, true)) respond(500, ['error' => 'Không tạo được thư mục lưu ảnh chấm công.']);
    $code = safe_file_part((string)($employee['code'] ?? $employee['id'] ?? 'employee'));
    $filename = $code . '-' . safe_file_part($action) . '-' . date('Ymd-His') . '-' . bin2hex(random_bytes(4)) . '.jpg';
    $path = $dir . '/' . $filename;
    if (file_put_contents($path, $binary) === false) respond(500, ['error' => 'Không lưu được ảnh selfie chấm công.']);
    return '/uploads/attendance/' . $filename;
}

try {
    $path = request_path();
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

    if (($method === 'GET' || $method === 'HEAD') && $path === '/api/health') {
        respond(200, ['ok' => true, 'service' => 'vitalia-hrm-php', 'php' => PHP_VERSION, 'time' => date(DATE_ATOM)]);
    }

    $config = load_config();
    $pdo = pdo_conn($config);
    $table = $config['state_table'] ?? 'hrm_state';

    if (($method === 'GET' || $method === 'HEAD') && $path === '/api/db-health') {
        $pdo->exec("CREATE TABLE IF NOT EXISTS `$table` (id VARCHAR(64) NOT NULL PRIMARY KEY, data LONGTEXT NOT NULL, updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
        $stmt = $pdo->query("SELECT id, updated_at, CHAR_LENGTH(data) AS data_length FROM `$table` WHERE id = 'main' LIMIT 1");
        $row = $stmt->fetch();
        respond(200, ['ok' => true, 'database' => 'mysql', 'stateTable' => $table, 'hasMainState' => (bool)$row, 'mainState' => $row ?: null, 'time' => date(DATE_ATOM)]);
    }

    $db = read_state($pdo, $table);
    $user = token_user($db);
    $body = body_json();
    $cronAuthorized = $method === 'POST' && $path === '/api/contracts/check-expiry' && cron_token_valid($config);

    if ($method === 'POST' && $path === '/api/employees/activation-status') {
        $code = trim((string)($body['code'] ?? ''));
        $needsActivation = false;
        $found = false;
        if ($code !== '') {
            foreach ($db['employees'] as $employee) {
                if (strcasecmp((string)($employee['code'] ?? ''), $code) !== 0) continue;
                $found = true;
                $accountStatus = $employee['accountStatus'] ?? '';
                // needsActivation nếu: accountStatus là PENDING_ACTIVATION, hoặc không có passwordHash
                $needsActivation = $accountStatus === 'PENDING_ACTIVATION'
                    || (!$accountStatus && empty($employee['passwordHash']))
                    || ($accountStatus === 'PENDING' && empty($employee['passwordHash']));
                break;
            }
        }
        respond(200, ['found' => $found, 'needsActivation' => $needsActivation]);
    }

    if ($method === 'POST' && $path === '/api/employees/first-password') {
        $code = trim((string)($body['code'] ?? ''));
        $password = (string)($body['password'] ?? '');
        if ($code === '') respond(422, ['error' => 'Vui lòng nhập mã nhân viên.']);
        if (strlen($password) < 6) respond(422, ['error' => 'Mật khẩu phải có ít nhất 6 ký tự.']);
        foreach ($db['employees'] as $idx => $employee) {
            if (strcasecmp((string)($employee['code'] ?? ''), $code) !== 0) continue;
            if (($employee['status'] ?? '') === 'Đã nghỉ việc') respond(403, ['error' => 'Tài khoản nhân viên đã nghỉ việc không được kích hoạt.']);
            $isPendingActivation = (($employee['accountStatus'] ?? '') === 'PENDING_ACTIVATION');
            if (!empty($employee['passwordHash']) && !$isPendingActivation) respond(409, ['error' => 'Tài khoản đã có mật khẩu. Vui lòng đăng nhập hoặc liên hệ HR để reset.']);
            $db['employees'][$idx]['passwordHash'] = hash_password($password);
            $db['employees'][$idx]['accountStatus'] = 'ACTIVE';
            $db['employees'][$idx]['passwordSetAt'] = date(DATE_ATOM);
            add_audit_log($db, 'EMPLOYEE_FIRST_PASSWORD_SET', 'employees', (string)($employee['id'] ?? $code), null, 'Employee activated account with first password.', ['employeeCode' => $code]);
            write_state($pdo, $table, $db);
            respond(200, ['success' => true, 'message' => 'Đã kích hoạt tài khoản. Bạn có thể đăng nhập bằng mật khẩu vừa tạo.']);
        }
        respond(404, ['error' => 'Không tìm thấy mã nhân viên.']);
    }

    
    if ($method === 'POST' && $path === '/api/evaluation-cycles') {
        if (!has_role($user, ['hr_admin', 'hr_staff', 'director'])) respond(403, ['error' => 'Chỉ HR mới có quyền tạo đợt đánh giá.']);
        $month = $body['month'] ?? date('Y-m');
        $isManager = has_role($user, ['manager']) && !has_role($user, ['hr_admin', 'hr_staff', 'director']);
        $scopedIds = $isManager ? array_flip(scoped_employee_ids($db, $user)) : [];
        
        $cycle = null;
        foreach ($db['evaluationCycles'] ?? [] as $c) {
            if ($c['month'] === $month) {
                $cycle = $c;
                break;
            }
        }
        
        if (!$cycle) {
            $cycle = ['id' => id_for('EVC'), 'month' => $month, 'status' => 'OPEN', 'createdAt' => date('c')];
            if (!isset($db['evaluationCycles'])) $db['evaluationCycles'] = [];
            array_unshift($db['evaluationCycles'], $cycle);
        }

        if (!isset($db['performanceEvaluations'])) $db['performanceEvaluations'] = [];
        $existingEvals = [];
        foreach ($db['performanceEvaluations'] as $e) {
            if ($e['cycleId'] === $cycle['id']) {
                $existingEvals[$e['employeeId']] = true;
            }
        }
        
        foreach ($db['employees'] as $emp) {
            if (($emp['status'] ?? '') === 'Đã nghỉ việc') continue;
            if ($isManager && !isset($scopedIds[$emp['id']])) continue;
            if (isset($existingEvals[$emp['id']])) continue;
            
            $checklist = $emp['jobChecklist'] ?? [];
            if (empty($checklist)) continue;
            
            $checklistScores = [];
            foreach ($checklist as $t) {
                $checklistScores[] = ['taskId' => $t['id'], 'taskName' => $t['task'], 'weight' => (float)($t['weight'] ?? 0), 'employeeScore' => 0, 'managerScore' => 0];
            }
            
            $eval = [
                'id' => id_for('PEV'),
                'employeeId' => $emp['id'],
                'cycleId' => $cycle['id'],
                'month' => $cycle['month'],
                'status' => 'PENDING_EMPLOYEE',
                'checklistScores' => $checklistScores,
                'employeeTotalScore' => 0,
                'managerTotalScore' => 0,
                'finalScore' => 0,
                'systemRemark' => '',
                'managerId' => null,
                'createdAt' => date('c')
            ];
            if (!isset($db['performanceEvaluations'])) $db['performanceEvaluations'] = [];
            array_unshift($db['performanceEvaluations'], $eval);
        }
        
        array_unshift($db['auditLogs'], ['id' => id_for('LOG'), 'action' => 'EVALUATION_CYCLE_CREATED', 'actorId' => $user['id'] ?? '', 'actorRole' => $user['role'] ?? '', 'createdAt' => date('c')]);
        write_state($pdo, $table, $db);
        respond(200, ['success' => true, 'cycle' => $cycle]);
    }

    
    if ($method === 'POST' && $path === '/api/evaluation-single') {
        if (!has_role($user, ['hr_admin', 'hr_staff', 'director'])) respond(403, ['error' => 'Chỉ HR mới có quyền tạo phiếu đánh giá.']);
        $isManager = has_role($user, ['manager']) && !has_role($user, ['hr_admin', 'hr_staff', 'director']);
        $month = $body['month'] ?? date('Y-m');
        $employeeId = $body['employeeId'] ?? '';
        if (!$employeeId) respond(400, ['error' => 'Chưa chọn nhân viên.']);
        
        $empIndex = -1;
        foreach ($db['employees'] as $i => $e) {
            if ($e['id'] === $employeeId) { $empIndex = $i; break; }
        }
        if ($empIndex === -1) respond(404, ['error' => 'Không tìm thấy nhân viên.']);
        $emp = $db['employees'][$empIndex];
        
        if (($emp['status'] ?? '') === 'Đã nghỉ việc') respond(400, ['error' => 'Nhân viên đã nghỉ việc.']);
        $checklist = $emp['jobChecklist'] ?? [];
        if (empty($checklist)) respond(400, ['error' => 'Nhân viên này chưa được thiết lập checklist công việc.']);
        
        $cycle = null;
        foreach ($db['evaluationCycles'] ?? [] as $c) {
            if ($c['month'] === $month) { $cycle = $c; break; }
        }
        if (!$cycle) {
            $cycle = ['id' => id_for('EVC'), 'month' => $month, 'status' => 'OPEN', 'createdAt' => date('c')];
            if (!isset($db['evaluationCycles'])) $db['evaluationCycles'] = [];
            if (!isset($db['evaluationCycles'])) $db['evaluationCycles'] = [];
        array_unshift($db['evaluationCycles'], $cycle);
        }
        
        foreach ($db['performanceEvaluations'] ?? [] as $idx => $e) {
            if ($e['employeeId'] === $employeeId && $e['month'] === $month) {
                if (empty($body['replace'])) {
                    respond(409, ['error' => 'Nhân viên này đã có phiếu đánh giá trong tháng ' . $month, 'code' => 'EVALUATION_EXISTS', 'existingStatus' => $e['status'] ?? '', 'month' => $month]);
                }
                // HR xác nhận tạo lại: bỏ phiếu cũ (lưu bản sao vào audit log) và tạo phiếu mới theo checklist hiện tại
                array_unshift($db['auditLogs'], ['id' => id_for('LOG'), 'action' => 'EVALUATION_REPLACED', 'targetId' => $employeeId, 'actorId' => $user['id'] ?? '', 'actorRole' => $user['role'] ?? '', 'previousEvaluation' => $e, 'createdAt' => date('c')]);
                unset($db['performanceEvaluations'][$idx]);
            }
        }
        if (isset($db['performanceEvaluations'])) $db['performanceEvaluations'] = array_values($db['performanceEvaluations']);
        
        $checklistScores = [];
        foreach ($checklist as $t) {
            $checklistScores[] = ['taskId' => $t['id'], 'taskName' => $t['task'], 'weight' => (float)($t['weight'] ?? 0), 'employeeScore' => 0, 'managerScore' => 0];
        }
        
        $eval = [
            'id' => id_for('PEV'),
            'employeeId' => $emp['id'],
            'cycleId' => $cycle['id'],
            'month' => $cycle['month'],
            'status' => 'PENDING_EMPLOYEE',
            'checklistScores' => $checklistScores,
            'employeeTotalScore' => 0,
            'managerTotalScore' => 0,
            'finalScore' => 0,
            'systemRemark' => '',
            'managerId' => null,
            'createdAt' => date('c')
        ];
        if (!isset($db['performanceEvaluations'])) $db['performanceEvaluations'] = [];
            array_unshift($db['performanceEvaluations'], $eval);
        
        array_unshift($db['auditLogs'], ['id' => id_for('LOG'), 'action' => 'EVALUATION_SINGLE_CREATED', 'targetId' => $emp['id'], 'actorId' => $user['id'] ?? '', 'actorRole' => $user['role'] ?? '', 'createdAt' => date('c')]);
        write_state($pdo, $table, $db);
        respond(200, ['success' => true]);
    }

    if ($method === 'POST' && $path === '/api/performance-evaluations/self') {
        $evaluationId = $body['evaluationId'] ?? '';
        $scores = $body['scores'] ?? [];
        $evalIndex = -1;
        foreach ($db['performanceEvaluations'] as $i => $e) {
            if ($e['id'] === $evaluationId) { $evalIndex = $i; break; }
        }
        if ($evalIndex === -1) respond(404, ['error' => 'Không tìm thấy phiếu đánh giá.']);
        $evaluation = &$db['performanceEvaluations'][$evalIndex];
        
        if ($evaluation['employeeId'] !== ($user['id'] ?? '')) respond(403, ['error' => 'Chỉ nhân viên mới được tự đánh giá.']);
        if ($evaluation['status'] !== 'PENDING_EMPLOYEE') respond(400, ['error' => 'Phiếu này không ở trạng thái chờ tự đánh giá.']);
        
        $totalWeight = 0;
        $totalScore = 0;
        $hasWeight = false;
        
        foreach ($evaluation['checklistScores'] as &$item) {
            foreach ($scores as $s) {
                if (($s['taskId'] ?? '') === $item['taskId']) {
                    $item['employeeScore'] = (float)($s['score'] ?? 0);
                }
            }
            $w = (float)($item['weight'] ?? 0);
            $totalWeight += $w;
            $totalScore += ($item['employeeScore'] * $w);
            if ($w > 0) $hasWeight = true;
        }
        unset($item);
        
        if (!$hasWeight && count($evaluation['checklistScores']) > 0) {
            $sum = 0;
            foreach ($evaluation['checklistScores'] as $item) $sum += $item['employeeScore'];
            $evaluation['employeeTotalScore'] = $sum / count($evaluation['checklistScores']);
        } else {
            $evaluation['employeeTotalScore'] = $totalWeight > 0 ? ($totalScore / $totalWeight) : 0;
        }
        
        $evaluation['status'] = 'PENDING_MANAGER';
        $evaluation['updatedAt'] = date('c');
        write_state($pdo, $table, $db);
        respond(200, ['success' => true, 'evaluation' => $evaluation]);
    }

    if ($method === 'POST' && $path === '/api/performance-evaluations/manager') {
        $evaluationId = $body['evaluationId'] ?? '';
        $scores = $body['scores'] ?? [];
        $evalIndex = -1;
        foreach ($db['performanceEvaluations'] as $i => $e) {
            if ($e['id'] === $evaluationId) { $evalIndex = $i; break; }
        }
        if ($evalIndex === -1) respond(404, ['error' => 'Không tìm thấy phiếu đánh giá.']);
        $evaluation = &$db['performanceEvaluations'][$evalIndex];
        
        if (!has_role($user, ['hr_admin', 'hr_staff', 'manager', 'deputy_manager', 'director'])) respond(403, ['error' => 'Bạn không có quyền chấm điểm.']);
        
        $totalWeight = 0;
        $managerScoreTotal = 0;
        $hasWeight = false;
        
        foreach ($evaluation['checklistScores'] as &$item) {
            foreach ($scores as $s) {
                if (($s['taskId'] ?? '') === $item['taskId']) {
                    $item['managerScore'] = (float)($s['score'] ?? 0);
                }
            }
            $w = (float)($item['weight'] ?? 0);
            $totalWeight += $w;
            $managerScoreTotal += ($item['managerScore'] * $w);
            if ($w > 0) $hasWeight = true;
        }
        unset($item);
        
        if (!$hasWeight && count($evaluation['checklistScores']) > 0) {
            $sum = 0;
            foreach ($evaluation['checklistScores'] as $item) $sum += $item['managerScore'];
            $evaluation['managerTotalScore'] = $sum / count($evaluation['checklistScores']);
        } else {
            $evaluation['managerTotalScore'] = $totalWeight > 0 ? ($managerScoreTotal / $totalWeight) : 0;
        }
        
        $evaluation['finalScore'] = ($evaluation['managerTotalScore'] * 0.7) + (($evaluation['employeeTotalScore'] ?? 0) * 0.3);
        
        if ($evaluation['finalScore'] >= 9) $evaluation['systemRemark'] = 'Xuất sắc';
        elseif ($evaluation['finalScore'] >= 7) $evaluation['systemRemark'] = 'Tốt';
        elseif ($evaluation['finalScore'] >= 5) $evaluation['systemRemark'] = 'Đạt';
        else $evaluation['systemRemark'] = 'Cần cải thiện';
        
        $evaluation['managerId'] = $user['id'] ?? '';
        $evaluation['status'] = 'COMPLETED';
        $evaluation['updatedAt'] = date('c');
        write_state($pdo, $table, $db);
        respond(200, ['success' => true, 'evaluation' => $evaluation]);
    }

    if ($method === 'POST' && $path === '/api/login') {
        foreach ($db['adminAccounts'] as $admin) {
            if (($admin['username'] ?? '') === ($body['code'] ?? '') && verify_password((string)($body['password'] ?? ''), $admin['passwordHash'] ?? '') && ($admin['status'] ?? '') !== 'DISABLED') {
                $role = $admin['systemRole'] ?? 'hr_admin';
                $token = issue_session($db, ['id' => $admin['id'], 'role' => $role, 'accountType' => 'admin']);
                write_state($pdo, $table, $db);
                respond(200, ['token' => $token, 'user' => ['id' => $admin['id'], 'code' => $admin['username'], 'fullName' => $admin['fullName'], 'systemRole' => $role, 'accountType' => 'admin', 'departmentId' => '']]);
            }
        }
        foreach ($db['employees'] as $employee) {
            if (strcasecmp((string)($employee['code'] ?? ''), (string)($body['code'] ?? '')) !== 0) continue;
            if (!verify_password((string)($body['password'] ?? ''), $employee['passwordHash'] ?? '')) continue;
            if (($employee['status'] ?? '') === 'Đã nghỉ việc') respond(403, ['error' => 'Tài khoản nhân viên đã nghỉ việc không được đăng nhập.']);
            $role = $employee['systemRole'] ?? 'employee';
            $token = issue_session($db, ['id' => $employee['id'], 'role' => $role, 'accountType' => 'employee']);
            write_state($pdo, $table, $db);
            respond(200, ['token' => $token, 'user' => ['id' => $employee['id'], 'code' => $employee['code'], 'fullName' => $employee['fullName'], 'systemRole' => $role, 'accountType' => 'employee', 'departmentId' => $employee['departmentId'] ?? '']]);
        }
        respond(401, ['error' => 'Mã nhân viên hoặc mật khẩu không đúng.']);
    }

    if (!$user && !$cronAuthorized) respond(401, ['error' => 'Vui lòng đăng nhập để sử dụng hệ thống.']);

    if ($method === 'GET' && $path === '/api/client-info') {
        respond(200, ['clientIp' => client_ip($config), 'serverTime' => date(DATE_ATOM)]);
    }

    if ($method === 'GET' && $path === '/api/contracts/expiring') {
        if (!has_role($user, ['hr_admin', 'hr_staff', 'director', 'manager', 'deputy_manager', 'system_admin'])) respond(403, ['error' => 'Bạn không có quyền xem cảnh báo hợp đồng.']);
        $days = isset($_GET['days']) ? (int)$_GET['days'] : 60;
        $ids = array_flip(scoped_employee_ids($db, $user));
        $view = decorate($db);
        $items = array_values(array_filter(contract_warnings($view), fn($item) => isset($ids[$item['employeeId'] ?? ''])));
        respond(200, ['items' => $items]);
    }

    if ($method === 'GET' && $path === '/api/bootstrap') {
        if (has_role($user, ['hr_admin','hr_staff','payroll_admin','system_admin'])) {
            log_sensitive_access($db, $user, 'bootstrap', 'scoped_hr_data', 'Loaded scoped HR/payroll data in application bootstrap.');
            write_state($pdo, $table, $db);
        }
        respond(200, scoped_bootstrap($db, $user));
    }

    if ($method === 'GET' && $path === '/api/safety/checklist') {
        if (!has_role($user, ['system_admin'])) respond(403, ['error' => 'Chỉ System Admin được xem checklist an toàn vận hành.']);
        log_sensitive_access($db, $user, 'safety', 'checklist', 'Viewed production safety checklist.');
        write_state($pdo, $table, $db);
        respond(200, safety_checklist_v2($db, $config));
    }

    if ($method === 'PUT' && $path === '/api/payroll/paid-holidays') {
        if (!has_role($user, ['hr_admin','payroll_admin','system_admin'])) respond(403, ['error' => 'Bạn không có quyền cấu hình ngày nghỉ lễ hưởng lương.']);
        $month = trim((string)($body['month'] ?? ''));
        if (!preg_match('/^\d{4}-\d{2}$/', $month)) respond(422, ['error' => 'Tháng cấu hình không hợp lệ.']);
        $items = [];
        foreach (($body['holidays'] ?? []) as $item) {
            $date = valid_date_string($item['date'] ?? '');
            if ($date === '' || !str_starts_with($date, $month)) continue;
            $items[$date] = [
                'date' => $date,
                'name' => trim((string)($item['name'] ?? 'Nghỉ lễ hưởng lương')) ?: 'Nghỉ lễ hưởng lương',
                'type' => in_array(($item['type'] ?? ''), ['holiday', 'compensatory'], true) ? $item['type'] : 'holiday',
                'paidUnits' => max(0.0, min(1.0, (float)($item['paidUnits'] ?? 1))),
                'updatedAt' => date(DATE_ATOM),
            ];
        }
        ksort($items);
        $db['paidHolidays'] = array_values(array_filter($db['paidHolidays'] ?? [], fn($item) => !str_starts_with((string)($item['date'] ?? ''), $month)));
        $db['paidHolidays'] = array_values(array_merge($db['paidHolidays'], array_values($items)));
        add_audit_log($db, 'PAID_HOLIDAYS_UPDATED', 'paidHolidays', $month, $user, 'Updated paid holiday payroll configuration.', ['count' => count($items)]);
        write_state($pdo, $table, $db);
        respond(200, ['month' => $month, 'items' => paid_holiday_items_for_month($db, $month)]);
    }

    if ($method === 'GET' && $path === '/api/payroll/warnings') {
        if (!has_role($user, ['hr_admin','hr_staff','payroll_admin','system_admin'])) respond(403, ['error' => 'Bạn không có quyền xem cảnh báo lương.']);
        $view = decorate($db);
        $records = array_values(array_filter($view['payrollRecords'] ?? [], fn($r) => !empty($r['warnings'])));
        respond(200, ['items' => payroll_warning_details($records)]);
    }

    if ($method === 'POST' && $path === '/api/contracts/check-expiry') {
        if (!$cronAuthorized && !has_role($user, ['hr_admin','system_admin'])) respond(403, ['error' => 'Chỉ HR Admin, System Admin hoặc cron token hợp lệ được chạy kiểm tra hạn hợp đồng.']);
        $actor = $user ?: ['id' => 'SYSTEM_CRON', 'role' => 'SYSTEM'];
        $result = create_contract_expiry_notifications($db, $actor);
        write_state($pdo, $table, $db);
        respond(200, ['alerts' => $result['alerts'], 'created' => count($result['created']), 'skipped' => $result['skipped'] ?? false, 'runDate' => $result['runDate'] ?? app_today(), 'timezone' => $result['timezone'] ?? date_default_timezone_get()]);
    }

    if ($method === 'POST' && preg_match('#^/api/contracts/([^/]+)/renewal-decision$#', $path, $m)) {
        $idx = find_index($db['employeeContracts'], $m[1]);
        if ($idx < 0) respond(404, ['error' => 'Không tìm thấy hợp đồng.']);
        $contract = $db['employeeContracts'][$idx];
        if (($user['id'] ?? '') === ($contract['employeeId'] ?? '')) respond(403, ['error' => 'Không được tự duyệt/gia hạn hợp đồng của chính mình.']);
        if (!has_role($user, ['hr_admin', 'hr_staff', 'director', 'manager', 'deputy_manager'])) respond(403, ['error' => 'Bạn không có quyền xử lý gia hạn hợp đồng.']);
        $reason = trim((string)($body['reason'] ?? ''));
        if ($reason === '') respond(422, ['error' => 'Cần nhập lý do xử lý hợp đồng.']);
        $decision = trim((string)($body['decision'] ?? ''));
        if (!in_array($decision, ['renew','convert_to_indefinite','no_renewal','need_more_review'], true)) respond(422, ['error' => 'Quyết định gia hạn không hợp lệ.']);
        $nextType = normalize_contract_type_value((string)($body['nextContractType'] ?? ''));
        if ($decision === 'renew' && $nextType === 'fixed_term_labor_contract' && empty($body['isExceptionMultipleFixedTermAllowed'])) {
            $fixedCount = count(array_filter($db['employeeContracts'], fn($item) => ($item['employeeId'] ?? '') === ($contract['employeeId'] ?? '') && normalize_contract_type_value((string)($item['contractType'] ?? '')) === 'fixed_term_labor_contract'));
            if ($fixedCount >= 2) respond(422, ['error' => 'Nhân viên đã có đủ số lần HĐLĐ xác định thời hạn. Cần chuyển sang HĐLĐ không xác định thời hạn hoặc đánh dấu ngoại lệ hợp lệ.']);
        }
        $before = $contract;
        $db['employeeContracts'][$idx]['renewalDecisionStatus'] = in_array($user['role'] ?? '', ['manager', 'deputy_manager'], true) ? 'manager_recommended_renewal' : ($decision === 'convert_to_indefinite' ? 'approved_for_indefinite_contract' : ($decision === 'no_renewal' ? 'approved_for_no_renewal' : 'hr_review_pending'));
        $db['employeeContracts'][$idx]['renewalDecision'] = $decision;
        $db['employeeContracts'][$idx]['renewalDecisionReason'] = $reason;
        $db['employeeContracts'][$idx]['renewalDecisionBy'] = $user['id'] ?? '';
        $db['employeeContracts'][$idx]['renewalDecisionAt'] = date(DATE_ATOM);
        $db['employeeContracts'][$idx]['nextContractType'] = $body['nextContractType'] ?? '';
        $db['employeeContracts'][$idx]['nextStartDate'] = $body['nextStartDate'] ?? '';
        $db['employeeContracts'][$idx]['nextEndDate'] = $body['nextEndDate'] ?? '';
        $db['employeeContracts'][$idx]['updatedAt'] = date(DATE_ATOM);
        array_unshift($db['auditLogs'], ['id' => id_for('LOG'), 'action' => 'CONTRACT_RENEWAL_DECISION_CREATED', 'entity' => 'employeeContracts', 'entityId' => $m[1], 'actorId' => $user['id'] ?? '', 'actorRole' => $user['role'] ?? '', 'beforeValue' => $before, 'afterValue' => $db['employeeContracts'][$idx], 'reason' => $reason, 'createdAt' => date(DATE_ATOM)]);
        write_state($pdo, $table, $db);
        respond(200, $db['employeeContracts'][$idx]);
    }

    if ($method === 'GET' && preg_match('#^/api/leave/balance/([^/]+)$#', $path, $m)) {
        $employeeId = $m[1];
        if (!can_access_employee($db, $user, $employeeId)) respond(403, ['error' => 'Bạn không có quyền xem số dư phép của nhân viên này.']);
        $year = (string)($_GET['year'] ?? date('Y'));
        $month = max(1, min(12, (int)($_GET['month'] ?? date('n'))));
        $emp = employee_by_id($db, $employeeId) ?? [];
        $annualLeave = (float)($emp['annualLeave'] ?? 12);
        $carriedOver = (float)($emp['leaveCarriedOver'] ?? 0);
        $monthlyAccrual = (float)($emp['leaveAccrualPerMonth'] ?? ($annualLeave / 12));
        $accrued = $annualLeave; // Cấp full phép năm từ đầu năm
        $entitled = round($carriedOver + $accrued, 2);
        $used = 0.0; $pending = 0.0;
        foreach ($db['leaveRequests'] as $r) {
            if (($r['employeeId'] ?? '') !== $employeeId || !str_starts_with((string)($r['startDate'] ?? ''), $year)) continue;
            if (($r['status'] ?? '') === 'APPROVED') $used += (float)($r['days'] ?? 0);
            if (str_starts_with((string)($r['status'] ?? ''), 'PENDING')) $pending += (float)($r['days'] ?? 0);
        }
        respond(200, ['year' => $year, 'month' => $month, 'annualLeave' => $annualLeave, 'carriedOver' => $carriedOver, 'monthlyAccrual' => $monthlyAccrual, 'accrued' => $accrued, 'entitled' => $entitled, 'used' => $used, 'pending' => $pending, 'remaining' => round(max(0, $entitled - $used - $pending), 2)]);
    }

    if ($method === 'GET' && preg_match('#^/api/payroll/([^/]+)/export$#', $path, $m)) {
        $record = null;
        foreach (decorate($db)['payrollRecords'] as $r) if (($r['id'] ?? '') === $m[1]) $record = $r;
        if (!$record) respond(404, ['error' => 'Không tìm thấy bảng lương.']);
        if (!can_run_payroll($user) && (($user['id'] ?? '') !== ($record['employeeId'] ?? ''))) respond(403, ['error' => 'Bạn không có quyền xuất bảng lương này.']);
        if (!in_array(($record['status'] ?? ''), ['EMPLOYEE_CONFIRMED', 'FINALIZED'], true)) respond(422, ['error' => 'Chỉ xuất Excel khi phiếu lương đã được nhân viên xác nhận đúng hoặc đã chốt.']);
        log_sensitive_access($db, $user, 'payrollRecords', (string)($record['id'] ?? $m[1]), 'Exported employee payroll CSV.', ['employeeId' => $record['employeeId'] ?? '', 'month' => $record['month'] ?? '']);
        write_state($pdo, $table, $db);
        $filename = 'bang-luong-' . safe_file_part((string)($record['employeeCode'] ?? 'nv')) . '-' . safe_file_part((string)($record['month'] ?? date('Y-m'))) . '.xls';
        excel_download($filename, payroll_excel_headers(), [payroll_excel_row($record, 1)], 'PHIẾU LƯƠNG CHI TIẾT ' . ($record['month'] ?? date('Y-m')));
        csv_download('bang-luong-' . ($record['employeeCode'] ?? 'nv') . '-' . ($record['month'] ?? date('Y-m')) . '.csv', [
            ['Mã nhân viên','Họ tên','Email','Phòng ban','Tháng','Công chuẩn','Công thực tế','Ngày thử việc','Ngày chính thức','% lương thử việc','Lương cơ bản hưởng','KPI','Tiền tăng ca','Phụ cấp chịu thuế','Phụ cấp không chịu thuế','Phụ cấp','Thưởng','Hoa hồng','Gross','BH NLĐ','BH doanh nghiệp','Thuế TNCN','Tạm ứng/khấu trừ','Thực nhận','Tổng chi phí công ty','Trạng thái','Cảnh báo'],
            [$record['employeeCode'] ?? '', $record['employeeName'] ?? '', $record['employeeEmail'] ?? '', $record['departmentName'] ?? '', $record['month'] ?? '', $record['workDays'] ?? '', $record['actualDays'] ?? '', $record['probationDays'] ?? 0, $record['officialDays'] ?? 0, $record['probationSalaryPercent'] ?? '', $record['baseEarned'] ?? 0, $record['kpiAmount'] ?? 0, $record['overtimePay'] ?? 0, $record['allowanceTaxable'] ?? 0, $record['allowanceNonTaxable'] ?? 0, $record['allowance'] ?? 0, $record['bonus'] ?? 0, $record['commission'] ?? 0, $record['gross'] ?? 0, $record['insurance'] ?? 0, $record['employerInsurance'] ?? 0, $record['tax'] ?? 0, ($record['deduction'] ?? 0), $record['net'] ?? 0, $record['companyTotalCost'] ?? 0, $record['status'] ?? '', is_array($record['warnings'] ?? null) ? implode('; ', $record['warnings']) : ''],
        ]);
    }

    if ($method === 'GET' && $path === '/api/payroll/export-month') {
        if (!can_run_payroll($user)) respond(403, ['error' => 'Bạn không có quyền xuất bảng lương hàng loạt.']);
        $month = (string)($_GET['month'] ?? date('Y-m'));
        $exportableStatuses = ['EMPLOYEE_CONFIRMED', 'FINALIZED'];
        $records = array_values(array_filter(decorate($db)['payrollRecords'], fn($r) => ($r['month'] ?? '') === $month && in_array(($r['status'] ?? ''), $exportableStatuses, true)));
        if (!count($records)) respond(422, ['error' => 'Chưa có phiếu lương nào đã được nhân viên xác nhận hoặc đã chốt trong tháng này. Không xuất file nháp/khiếu nại.']);
        log_sensitive_access($db, $user, 'payrollRecords', 'month-' . $month, 'Exported monthly payroll Excel.', ['month' => $month, 'recordCount' => count($records)]);
        write_state($pdo, $table, $db);
        $fullRows = [];
        $totalNet = 0;
        foreach ($records as $idx => $r) {
            $totalNet += (float)($r['net'] ?? 0);
            $fullRows[] = payroll_excel_row($r, $idx + 1);
        }
        $totalRow = array_fill(0, count(payroll_excel_headers()), '');
        $totalRow[2] = 'TỔNG CỘNG';
        $totalRow[41] = $totalNet;
        $fullRows[] = $totalRow;
        excel_download('bang-luong-chot-' . safe_file_part($month) . '.xls', payroll_excel_headers(), $fullRows, 'BẢNG LƯƠNG TỔNG HỢP THÁNG ' . $month);
        $headers = ['STT','Mã NV','Họ tên','Email','Phòng ban','Tháng','Công chuẩn','Công thực tế','Ngày thử việc','Ngày chính thức','% lương thử việc','Lương cơ bản hưởng','KPI','Giờ tăng ca','Tiền tăng ca','Phụ cấp chịu thuế','Phụ cấp không chịu thuế','Phụ cấp','Thưởng','Hoa hồng','Gross','BH NLĐ','BH doanh nghiệp','Thuế TNCN','Tạm ứng/khấu trừ','Thực nhận','Tổng chi phí công ty','Trạng thái','Ghi chú NV','Cảnh báo'];
        $excelRows = [];
        $totalNet = 0;
        foreach ($records as $idx => $r) {
            $net = (float)($r['net'] ?? 0);
            $totalNet += $net;
            $excelRows[] = [$idx + 1, $r['employeeCode'] ?? '', $r['employeeName'] ?? '', $r['employeeEmail'] ?? '', $r['departmentName'] ?? '', $r['month'] ?? '', $r['workDays'] ?? '', $r['actualDays'] ?? '', $r['probationDays'] ?? 0, $r['officialDays'] ?? 0, $r['probationSalaryPercent'] ?? '', $r['baseEarned'] ?? 0, $r['kpiAmount'] ?? 0, $r['overtimeHours'] ?? '', $r['overtimePay'] ?? 0, $r['allowanceTaxable'] ?? 0, $r['allowanceNonTaxable'] ?? 0, $r['allowance'] ?? 0, $r['bonus'] ?? 0, $r['commission'] ?? 0, $r['gross'] ?? 0, $r['insurance'] ?? 0, $r['employerInsurance'] ?? 0, $r['tax'] ?? 0, $r['deduction'] ?? 0, $net, $r['companyTotalCost'] ?? 0, $r['status'] ?? '', $r['employeeNote'] ?? '', is_array($r['warnings'] ?? null) ? implode('; ', $r['warnings']) : ''];
        }
        $excelRows[] = ['', '', 'TỔNG CỘNG', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', $totalNet, '', '', '', ''];
        excel_download('bang-luong-chot-' . $month . '.xls', $headers, $excelRows, 'BẢNG LƯƠNG TỔNG HỢP THÁNG ' . $month);
        $rows = [['Mã nhân viên','Họ tên','Email','Phòng ban','Tháng','Ngày công','Ngày thực tế','Tăng ca','Phụ cấp','Thưởng','Khấu trừ','Trạng thái']];
        foreach ($records as $r) $rows[] = [$r['employeeCode'] ?? '', $r['employeeName'] ?? '', $r['employeeEmail'] ?? '', $r['departmentName'] ?? '', $r['month'] ?? '', $r['workDays'] ?? '', $r['actualDays'] ?? '', $r['overtimeHours'] ?? '', $r['allowance'] ?? 0, $r['bonus'] ?? 0, $r['deduction'] ?? 0, $r['status'] ?? ''];
        csv_download('bang-luong-thang-' . $month . '.csv', $rows);
    }

    if ($method === 'POST' && $path === '/api/employees/reset-annual-leave') {
        if (!is_hr($user)) respond(403, ['error' => 'Bạn không có quyền reset phép năm.']);
        $count = 0;
        foreach ($db['employees'] as &$emp) {
            if (in_array($emp['status'] ?? '', ['Đang làm', 'Thử việc', 'Nghỉ thai sản', 'Tạm nghỉ'], true)) {
                $emp['annualLeave'] = 12;
                $emp['leaveCarriedOver'] = 0;
                $count++;
            }
        }
        unset($emp);
        $currentYear = (int)date('Y');
        $originalCount = count($db['leaveRequests']);
        $db['leaveRequests'] = array_values(array_filter($db['leaveRequests'], function($req) use ($currentYear) {
            $parts = explode('-', $req['startDate'] ?? '');
            return (int)($parts[0] ?? 0) >= $currentYear;
        }));
        $deletedCount = $originalCount - count($db['leaveRequests']);
        
        array_unshift($db['auditLogs'], [
            'id' => id_for('LOG'),
            'action' => 'RESET_ANNUAL_LEAVE',
            'targetId' => 'ALL',
            'createdAt' => gmdate('Y-m-d\TH:i:s.000\Z')
        ]);
        save_db($db);
        respond(200, ['message' => "Đã reset phép năm (12 ngày) cho $count nhân viên và xóa $deletedCount đơn phép cũ."]);
    }

    if ($method === 'POST' && $path === '/api/employees') {
        if (!is_hr($user)) respond(403, ['error' => 'Bạn không có quyền tạo hồ sơ nhân viên.']);
        $code = trim((string)($body['code'] ?? ''));
        if ($code === '') $code = next_employee_code($db);
        unset($body['password']);
        unset($body['passwordHash']);
        $item = add_item($db, 'employees', 'E', $body + ['code' => $code, 'status' => 'Đang làm', 'systemRole' => 'employee', 'annualLeave' => 12, 'accountStatus' => 'PENDING_ACTIVATION']);
        $contractType = normalize_contract_type_value((string)($item['contractType'] ?? ($item['status'] === 'Thử việc' ? 'probation_contract' : 'fixed_term_labor_contract')));
        add_item($db, 'employeeContracts', 'CT', [
            'employeeId' => $item['id'],
            'contractNo' => 'HDLD-' . ($item['code'] ?? $item['id']) . '-' . date('Y'),
            'title' => 'Hợp đồng lao động - ' . ($item['fullName'] ?? ''),
            'contractType' => $contractType,
            'startDate' => $item['contractStartDate'] ?? ($item['startDate'] ?? ''),
            'endDate' => $contractType === 'indefinite_labor_contract' ? '' : ($item['contractEndDate'] ?? ($item['probationEndDate'] ?? '')),
            'renewalCount' => 0,
            'previousContractId' => null,
            'nextContractId' => null,
            'isLatest' => true,
            'isExceptionMultipleFixedTermAllowed' => false,
            'renewalDecisionStatus' => 'not_started',
            'status' => 'active',
            'sentAt' => date(DATE_ATOM),
            'updatedAt' => date(DATE_ATOM),
            'contentHtml' => '<p>Hợp đồng lao động đã được cấp vào tài khoản nhân viên.</p>',
        ]);
        write_state($pdo, $table, $db);
        respond(201, $item);
    }

    if ($method === 'POST' && $path === '/api/candidates') {
        if (!is_hr($user)) respond(403, ['error' => 'Bạn không có quyền tạo hồ sơ ứng viên.']);
        $item = add_item($db, 'candidates', 'C', ['stage' => 'Nộp hồ sơ', 'score' => 0] + $body);
        write_state($pdo, $table, $db);
        respond(201, $item);
    }

    if ($method === 'POST' && $path === '/api/trainings') {
        if (!is_hr($user)) respond(403, ['error' => 'Bạn không có quyền tạo khóa đào tạo.']);
        $item = add_item($db, 'trainings', 'T', $body);
        write_state($pdo, $table, $db);
        respond(201, $item);
    }

    if ($method === 'POST' && $path === '/api/notifications') {
        if (!has_role($user, ['hr_admin', 'hr_staff', 'director', 'manager', 'deputy_manager'])) respond(403, ['error' => 'Nhân viên không có quyền gửi thông báo.']);
        if (empty($body['notificationType'])) $body['notificationType'] = 'INTERNAL_ANNOUNCEMENT';
        $item = add_item($db, 'notifications', 'N', ['senderId' => $user['id'], 'senderRole' => $user['role']] + $body);
        write_state($pdo, $table, $db);
        respond(201, $item);
    }

    if ($method === 'POST' && $path === '/api/leave/requests') {
        $employeeId = $body['employeeId'] ?? ($user['id'] ?? '');
        if (!can_access_employee($db, $user, $employeeId)) respond(403, ['error' => 'Bạn không có quyền gửi đơn nghỉ phép cho nhân viên này.']);
        $employee = employee_by_id($db, $employeeId) ?? [];
        $days = business_days_for_employee((string)($body['startDate'] ?? ''), (string)($body['endDate'] ?? ''), $employee, !empty($body['halfStart']), !empty($body['halfEnd']));
        if ($days <= 0) respond(422, ['error' => 'Ngày nghỉ không hợp lệ hoặc không có ngày làm việc.']);
        $manager = null;
        $managerId = $body['managerId'] ?? '';
        foreach ($db['employees'] as $candidate) {
            if (($candidate['id'] ?? '') === $managerId && in_array($candidate['systemRole'] ?? '', ['manager', 'deputy_manager', 'director'], true) && ($candidate['status'] ?? '') !== 'Đã nghỉ việc') {
                $manager = $candidate;
                break;
            }
        }
        if (!$manager) respond(422, ['error' => 'Vui lòng chọn trưởng phòng duyệt hợp lệ.']);
        $isManagerEmployee = ($employee['systemRole'] ?? '') === 'manager';
        if ($isManagerEmployee) {
            $status = 'PENDING_DIRECTOR';
        } else {
            $status = 'PENDING_MANAGER';
        }
        $item = add_item($db, 'leaveRequests', 'LR', array_merge($body, [
            'employeeId' => $employeeId,
            'days' => $days,
            'status' => $status,
            'managerId' => $manager['id'],
            'managerName' => $manager['fullName'] ?? '',
            'approverNote' => ''
        ]));
        write_state($pdo, $table, $db);
        respond(201, $item);
    }

    
    if ($method === 'POST' && $path === '/api/night-shift') {
        $employeeId = $body['employeeId'] ?? ($user['id'] ?? '');
        $employee = employee_by_id($db, $employeeId) ?? [];
        if (!$employee) respond(404, ['error' => 'Khong tim thay nhan vien.']);
        $reason = trim((string)($body['reason'] ?? ''));
        $task = trim((string)($body['task'] ?? ''));
        $location = trim((string)($body['location'] ?? ''));
        if (!$reason || !$task || !$location) respond(422, ['error' => 'Vui long nhap ly do, cong viec va dia diem.']);
        
        $managerId = $body['managerId'] ?? '';
        $manager = employee_by_id($db, $managerId) ?? [];
        if (!$manager || !in_array($manager['systemRole'] ?? '', ['manager','deputy_manager','director'])) {
            respond(422, ['error' => 'Vui long chon truong phong duyet hop le.']);
        }
        
        $start = minutes_from_time($body['startTime'] ?? '00:00');
        $end = minutes_from_time($body['endTime'] ?? '00:00');
        if ($end <= $start) $end += 24 * 60;
        $hours = max(($end - $start) / 60, 0);
        if (!$hours) respond(422, ['error' => 'Gio truc khong hop le.']);
        
        $month = substr($body['date'] ?? gmdate('Y-m-d'), 0, 7);
        $isManagerEmployee = ($employee['systemRole'] ?? '') === 'manager';
        $initialStatus = $isManagerEmployee ? 'PENDING_DIRECTOR' : 'PENDING_MANAGER';
        $item = array_merge($body, [
            'id' => id_for('NS'),
            'reason' => $reason,
            'task' => $task,
            'location' => $location,
            'hours' => $hours,
            'month' => $month,
            'managerId' => $manager['id'],
            'managerName' => $manager['fullName'] ?? '',
            'status' => $initialStatus,
            'managerApprovalStatus' => 'pending',
            'directorApprovalStatus' => $isManagerEmployee ? 'pending' : 'skipped',
            'hrConfirmationStatus' => 'pending',
            'createdAt' => gmdate('Y-m-d\TH:i:s\Z')
        ]);
        
        array_unshift($db['nightShiftRequests'], $item);
        
        array_unshift($db['notifications'], [
            'id' => id_for('N'),
            'audience' => $manager['id'],
            'title' => ($employee['fullName'] ?? '').' gui don truc dem',
            'channel' => 'In-app',
            'content' => ($employee['fullName'] ?? '').' vua tao don truc dem. Vui long vao kiem tra va phe duyet.',
            'employeeId' => $employee['id'],
            'createdAt' => gmdate('Y-m-d\TH:i:s\Z')
        ]);
        
        write_state($pdo, $table, $db);
        respond(201, $item);
    }
  
    if ($method === 'POST' && $path === '/api/overtime') {
        $employeeId = $body['employeeId'] ?? ($user['id'] ?? '');
        if (!can_submit_overtime_for_employee($db, $user, $employeeId)) respond(403, ['error' => 'Chỉ nhân viên hoặc trưởng phòng cùng phòng ban được đăng ký tăng ca.']);
        $employee = employee_by_id($db, $employeeId) ?? [];
        if (!$employee) respond(404, ['error' => 'Không tìm thấy nhân viên đăng ký tăng ca.']);
        $reason = trim((string)($body['reason'] ?? ''));
        $overtimeTask = trim((string)($body['overtimeTask'] ?? ($body['task'] ?? '')));
        $overtimeLocation = trim((string)($body['overtimeLocation'] ?? ($body['location'] ?? '')));
        if ($reason === '' || $overtimeTask === '' || $overtimeLocation === '') respond(422, ['error' => 'Vui lòng nhập đủ lý do, công việc và địa điểm tăng ca.']);
        $start = strtotime('1970-01-01 ' . ($body['startTime'] ?? '00:00'));
        $end = strtotime('1970-01-01 ' . ($body['endTime'] ?? '00:00'));
        if ($end <= $start) $end += 86400;
        $grossHours = round(($end - $start) / 3600, 2);
        $breakMinutes = max(0.0, (float)($body['breakMinutes'] ?? 0));
        $hours = round(max(0, $grossHours - $breakMinutes / 60), 2);
        if ($grossHours <= 0 || $hours <= 0) respond(422, ['error' => 'Giờ tăng ca không hợp lệ sau khi trừ thời gian nghỉ giữa giờ.']);
        $month = month_of($body['date'] ?? '');
        $monthlyHoursBefore = 0.0;
        foreach ($db['overtimeRequests'] as $row) {
            if (($row['employeeId'] ?? '') === $employeeId && str_starts_with((string)($row['date'] ?? ''), $month) && !in_array($row['status'] ?? '', ['REJECTED','REVOKED'], true)) {
                $monthlyHoursBefore += (float)($row['hours'] ?? 0);
            }
        }
        $monthlyHoursAfter = $monthlyHoursBefore + $hours;
        $validDayTypes = ['weekday', 'weekly_day_off', 'public_holiday', 'paid_leave_day'];
        $dayType = in_array(($body['dayType'] ?? ''), $validDayTypes, true) ? $body['dayType'] : 'weekday';
        $manager = null;
        $managerId = $body['managerId'] ?? '';
        foreach ($db['employees'] as $candidate) {
            if (($candidate['id'] ?? '') === $managerId && in_array($candidate['systemRole'] ?? '', ['manager', 'deputy_manager', 'director'], true) && ($candidate['status'] ?? '') !== 'Đã nghỉ việc') {
                $manager = $candidate;
                break;
            }
        }
        if (!$manager) respond(422, ['error' => 'Vui lòng chọn trưởng phòng duyệt hợp lệ.']);
        $item = add_item($db, 'overtimeRequests', 'OT', array_merge($body, [
            'employeeId' => $employeeId,
            'reason' => $reason,
            'overtimeTask' => $overtimeTask,
            'overtimeLocation' => $overtimeLocation,
            'dayType' => $dayType,
            'isNightOvertime' => night_overlap_hours_php((string)($body['startTime'] ?? ''), (string)($body['endTime'] ?? '')) > 0,
            'breakMinutes' => $breakMinutes,
            'grossOvertimeHours' => $grossHours,
            'actualOvertimeHours' => $hours,
            'hours' => $hours,
            'requestedHours' => $grossHours,
            'month' => $month,
            'status' => 'SUBMITTED',
            'approverNote' => '',
            'managerApprovalStatus' => 'pending',
            'directorApprovalStatus' => 'pending',
            'hrConfirmationStatus' => 'pending',
            'employeeConsent' => false,
            'payableOvertimeHours' => 0,
            'monthlyHoursBefore' => $monthlyHoursBefore,
            'monthlyHoursAfter' => $monthlyHoursAfter,
            'overMonthlyLimit' => $monthlyHoursAfter > 40,
            'managerId' => $manager['id'] ?? '',
            'managerName' => $manager['fullName'] ?? ''
        ]));
        $isManagerEmployee = ($employee['systemRole'] ?? '') === 'manager';
        $audience = $isManagerEmployee ? 'Ban Giám đốc' : (($manager['code'] ?? '') ?: 'Trưởng phòng');
        $title = $isManagerEmployee ? 'Đơn tăng ca của Trưởng phòng chờ duyệt' : 'Đơn tăng ca mới chờ duyệt';
        $content = (($employee['fullName'] ?? '') ?: 'Nhân viên') . ' đăng ký tăng ca ngày ' . ($item['date'] ?? '') . '. Vui lòng xem và duyệt đơn.';
        array_unshift($db['notifications'], [
            'id' => id_for('N'),
            'audience' => $audience,
            'title' => $title,
            'channel' => 'In-app',
            'content' => $content,
            'departmentId' => $employee['departmentId'] ?? '',
            'createdAt' => date(DATE_ATOM)
        ]);
        write_state($pdo, $table, $db);
        respond(201, $item);
    }

    if ($method === 'POST' && $path === '/api/attendance/preflight') {
        $employeeId = ($body['source'] ?? '') === 'wifi_portal' ? ($user['id'] ?? '') : ($body['employeeId'] ?? '');
        if (!$employeeId) respond(422, ['error' => 'Thiếu nhân viên chấm công.']);
        if (!can_access_employee($db, $user, $employeeId)) respond(403, ['error' => 'Bạn không có quyền ghi nhận chấm công cho nhân viên này.']);
        $employee = employee_by_id($db, $employeeId) ?? [];
        if (!$employee) respond(404, ['error' => 'Không tìm thấy hồ sơ nhân viên để chấm công.']);
        $wifiPortal = ($body['source'] ?? '') === 'wifi_portal';
        $clientIp = client_ip($config);
        $deviceId = (string)($body['deviceId'] ?? ($body['fingerprint'] ?? ''));
        $action = $body['action'] ?? 'checkin';
        $today = $body['date'] ?? date('Y-m-d');
        if (!$wifiPortal) respond(400, ['error' => 'Preflight chỉ dùng cho chấm công WiFi.']);
        if (($config['require_mobile_device'] ?? true) && !request_is_mobile()) respond(403, ['error' => 'Chỉ chấm công bằng điện thoại.']);
        if (!office_ip_allowed($config, $clientIp)) {
            $officeIps = $config['office_ips'] ?? [];
            if (is_string($officeIps)) $officeIps = array_filter(array_map('trim', explode(',', $officeIps)));
            $message = empty($officeIps)
                ? 'Chưa cấu hình IP văn phòng hợp lệ trong api/config.php.'
                : "Chỉ chấm công khi kết nối WiFi công ty. IP hiện tại: $clientIp";
            respond(403, ['error' => $message]);
        }
        if ($deviceId === '') respond(422, ['error' => 'Không nhận diện được thiết bị chấm công.']);
        foreach ($db['employees'] as $other) {
            if (($other['id'] ?? '') !== $employeeId && !empty($other['deviceFingerprint']) && ($other['deviceFingerprint'] ?? '') === $deviceId) {
                respond(403, ['error' => 'Thiết bị này đã được đăng ký cho nhân viên khác.']);
            }
        }
        $registeredDevice = $employee['deviceFingerprint'] ?? '';
        if (!$registeredDevice && !($config['auto_register_devices'] ?? false)) {
            $hasPending = false;
            foreach ($db['deviceRequests'] as $request) {
                $requestDeviceId = $request['deviceId'] ?? ($request['fingerprint'] ?? '');
                if (($request['employeeId'] ?? '') === $employeeId && $requestDeviceId === $deviceId && ($request['status'] ?? '') === 'PENDING') $hasPending = true;
            }
            if (!$hasPending) {
                $deptById = department_by_id($db);
                $dept = $deptById[$employee['departmentId'] ?? ''] ?? [];
                add_item($db, 'deviceRequests', 'DR', [
                    'employeeId' => $employeeId,
                    'employeeCode' => $employee['code'] ?? '',
                    'employeeName' => $employee['fullName'] ?? '',
                    'departmentName' => $dept['name'] ?? '',
                    'deviceId' => $deviceId,
                    'fingerprint' => $deviceId,
                    'requestIp' => $clientIp,
                    'userAgent' => $_SERVER['HTTP_USER_AGENT'] ?? '',
                    'status' => 'PENDING',
                ]);
                write_state($pdo, $table, $db);
            }
            respond(403, ['error' => 'Thiết bị chưa được đăng ký. Hệ thống đã gửi yêu cầu chờ HR duyệt thiết bị này.']);
        }
        // Nếu fingerprint không khớp (do cập nhật OS/trình duyệt làm đổi fingerprint cũ),
        // tự động cập nhật lại. An toàn vì nhân viên đã xác thực đúng WiFi + tài khoản.
        if ($registeredDevice && $registeredDevice !== $deviceId) {
            $employeeIndex = find_index($db['employees'], $employeeId);
            if ($employeeIndex >= 0) {
                $db['employees'][$employeeIndex]['deviceFingerprint'] = $deviceId;
                $db['employees'][$employeeIndex]['deviceRegisteredAt'] = date(DATE_ATOM);
                write_state($pdo, $table, $db);
                $registeredDevice = $deviceId;
            }
        }
        $canCheckout = false;
        foreach ($db['attendanceLogs'] as $log) {
            if (($log['date'] ?? '') !== $today) continue;
            if (($log['deviceId'] ?? '') === $deviceId && ($log['employeeId'] ?? '') !== $employeeId) {
                respond(403, ['error' => 'Thiết bị này đã được dùng để chấm công cho nhân viên khác trong ngày hôm nay.']);
            }
            if (($log['employeeId'] ?? '') !== $employeeId) continue;
            if ($action === 'checkin' && !empty($log['checkIn'])) respond(409, ['error' => 'Hôm nay đã check-in rồi.']);
            if ($action === 'checkout') {
                if (empty($log['checkIn'])) respond(400, ['error' => 'Bạn chưa check-in hôm nay.']);
                if (!empty($log['checkOut'])) respond(409, ['error' => 'Hôm nay đã check-out rồi.']);
                $canCheckout = true;
            }
        }
        if ($action === 'checkout' && !$canCheckout) respond(400, ['error' => 'Bạn chưa check-in hôm nay.']);
        respond(200, ['ok' => true, 'clientIp' => $clientIp, 'serverTime' => date(DATE_ATOM)]);
    }

    if ($method === 'POST' && $path === '/api/attendance') {
        $employeeId = ($body['source'] ?? '') === 'wifi_portal' ? ($user['id'] ?? '') : ($body['employeeId'] ?? '');
        if (!$employeeId) respond(422, ['error' => 'Thiếu nhân viên chấm công.']);
        if (!can_access_employee($db, $user, $employeeId)) respond(403, ['error' => 'Bạn không có quyền ghi nhận chấm công cho nhân viên này.']);
        $employee = employee_by_id($db, $employeeId) ?? [];
        if (!$employee) respond(404, ['error' => 'Không tìm thấy hồ sơ nhân viên để chấm công.']);
        $shiftStart = $employee['shiftStart'] ?? '08:00';
        $shiftEnd = $employee['shiftEnd'] ?? '17:00';
        $wifiPortal = ($body['source'] ?? '') === 'wifi_portal';
        $clientIp = client_ip($config);
        $deviceId = (string)($body['deviceId'] ?? ($body['fingerprint'] ?? ''));
        if ($wifiPortal) {
            if (($config['require_mobile_device'] ?? true) && !request_is_mobile()) {
                respond(403, ['error' => 'Chỉ chấm công bằng điện thoại.']);
            }
            if (!office_ip_allowed($config, $clientIp)) {
                $officeIps = $config['office_ips'] ?? [];
                if (is_string($officeIps)) $officeIps = array_filter(array_map('trim', explode(',', $officeIps)));
                $message = empty($officeIps)
                    ? 'Chưa cấu hình IP văn phòng hợp lệ trong api/config.php.'
                    : "Chỉ chấm công khi kết nối WiFi công ty. IP hiện tại: $clientIp";
                respond(403, ['error' => $message]);
            }
            if ($deviceId === '') respond(422, ['error' => 'Không nhận diện được thiết bị chấm công.']);
            foreach ($db['employees'] as $other) {
                if (($other['id'] ?? '') !== $employeeId && !empty($other['deviceFingerprint']) && ($other['deviceFingerprint'] ?? '') === $deviceId) {
                    respond(403, ['error' => 'Thiết bị này đã được đăng ký cho nhân viên khác.']);
                }
            }
            $registeredDevice = $employee['deviceFingerprint'] ?? '';
            if (!$registeredDevice && !($config['auto_register_devices'] ?? false)) {
                $hasPending = false;
                foreach ($db['deviceRequests'] as $request) {
                    $requestDeviceId = $request['deviceId'] ?? ($request['fingerprint'] ?? '');
                    if (($request['employeeId'] ?? '') === $employeeId && $requestDeviceId === $deviceId && ($request['status'] ?? '') === 'PENDING') $hasPending = true;
                }
                if (!$hasPending) {
                    $deptById = department_by_id($db);
                    $dept = $deptById[$employee['departmentId'] ?? ''] ?? [];
                    add_item($db, 'deviceRequests', 'DR', [
                        'employeeId' => $employeeId,
                        'employeeCode' => $employee['code'] ?? '',
                        'employeeName' => $employee['fullName'] ?? '',
                        'departmentName' => $dept['name'] ?? '',
                        'deviceId' => $deviceId,
                        'fingerprint' => $deviceId,
                        'requestIp' => $clientIp,
                        'userAgent' => $_SERVER['HTTP_USER_AGENT'] ?? '',
                        'status' => 'PENDING',
                    ]);
                    write_state($pdo, $table, $db);
                }
                respond(403, ['error' => 'Thiết bị chưa được đăng ký. Hệ thống đã gửi yêu cầu chờ HR duyệt thiết bị này.']);
            }
            // Nếu fingerprint không khớp (do cập nhật OS/trình duyệt), tự động cập nhật lại.
            // An toàn vì nhân viên đã xác thực đúng WiFi + tài khoản.
            if ($registeredDevice && $registeredDevice !== $deviceId) {
                $employeeIndex = find_index($db['employees'], $employeeId);
                if ($employeeIndex >= 0) {
                    $db['employees'][$employeeIndex]['deviceFingerprint'] = $deviceId;
                    $db['employees'][$employeeIndex]['deviceRegisteredAt'] = date(DATE_ATOM);
                    $registeredDevice = $deviceId;
                }
            }
            if (!$registeredDevice && ($config['auto_register_devices'] ?? false)) {
                $employeeIndex = find_index($db['employees'], $employeeId);
                if ($employeeIndex >= 0) {
                    $db['employees'][$employeeIndex]['deviceFingerprint'] = $deviceId;
                    $db['employees'][$employeeIndex]['deviceRegisteredAt'] = date(DATE_ATOM);
                }
            }
            if (empty($body['selfieDataUrl'])) respond(422, ['error' => 'Vui lòng chụp ảnh selfie để chấm công.']);
        } else {
            if (!in_array($user['role'] ?? '', ['manager', 'deputy_manager'], true)) respond(403, ['error' => 'Chỉ trưởng phòng được ghi nhận chấm công thủ công.']);
            $manager = actor($db, $user);
            if (!$manager || (($manager['departmentId'] ?? '') !== ($employee['departmentId'] ?? ''))) {
                respond(403, ['error' => 'Trưởng phòng chỉ được ghi nhận chấm công thủ công cho nhân viên cùng phòng ban.']);
            }
            $today = $body['date'] ?? date('Y-m-d');
            $manualCheckIn = trim((string)($body['checkIn'] ?? ''));
            $manualCheckOut = trim((string)($body['checkOut'] ?? ''));
            if ($manualCheckIn === '' && $manualCheckOut === '') respond(422, ['error' => 'Vui lòng nhập ít nhất Check-in hoặc Check-out.']);
            $shiftStartMinutes = minutes_from_time($shiftStart);
            $shiftEndMinutes = minutes_from_time($shiftEnd);
            foreach ($db['attendanceLogs'] as &$log) {
                if (($log['employeeId'] ?? '') !== $employeeId || ($log['date'] ?? '') !== $today) continue;
                if ($manualCheckIn !== '') $log['checkIn'] = $manualCheckIn;
                if ($manualCheckOut !== '') $log['checkOut'] = $manualCheckOut;
                $log['mode'] = $body['mode'] ?? ($log['mode'] ?? 'Trưởng phòng nhập thủ công');
                $log['note'] = $body['note'] ?? ($log['note'] ?? '');
                $log['clientIp'] = $clientIp;
                $log['deviceId'] = $deviceId ?: ($log['deviceId'] ?? '');
                $log['manualEntry'] = true;
                $log['manualBy'] = $user['id'] ?? '';
                $log['manualAt'] = date(DATE_ATOM);
                $log['shiftStart'] = $shiftStart;
                $log['shiftEnd'] = $shiftEnd;
                $checkinMinutes = minutes_from_time($log['checkIn'] ?? '');
                $checkoutMinutes = minutes_from_time($log['checkOut'] ?? '');
                $log['lateMinutes'] = ($checkinMinutes !== null && $shiftStartMinutes !== null) ? max(0, $checkinMinutes - $shiftStartMinutes) : 0;
                $log['isLate'] = ($log['lateMinutes'] ?? 0) > 0;
                $log['earlyLeaveMinutes'] = ($checkoutMinutes !== null && $shiftEndMinutes !== null) ? max(0, $shiftEndMinutes - $checkoutMinutes) : 0;
                $log['isEarlyLeave'] = ($log['earlyLeaveMinutes'] ?? 0) > 0;
                $log['totalHours'] = (!empty($log['checkIn']) && !empty($log['checkOut'])) ? hours_between($log['checkIn'], $log['checkOut']) : 0;
                $log['overtimeHours'] = (!empty($log['checkIn']) && !empty($log['checkOut'])) ? max(0, round((float)($log['totalHours'] ?? 0) - hours_between($shiftStart, $shiftEnd), 2)) : 0;
                write_state($pdo, $table, $db);
                respond(200, $log + ['success' => true, 'manualEntry' => true]);
            }
            unset($log);
            $attendanceBody = $body;
            unset($attendanceBody['selfieDataUrl']);
            add_item($db, 'attendanceLogs', 'A', array_merge($attendanceBody, [
                'employeeId' => $employeeId,
                'date' => $today,
                'checkIn' => $manualCheckIn,
                'checkOut' => $manualCheckOut,
                'mode' => $body['mode'] ?? 'Trưởng phòng nhập thủ công',
                'clientIp' => $clientIp,
                'deviceId' => $deviceId,
                'manualEntry' => true,
                'manualBy' => $user['id'] ?? '',
                'manualAt' => date(DATE_ATOM),
                'shiftStart' => $shiftStart,
                'shiftEnd' => $shiftEnd,
            ]));
            $checkinMinutes = minutes_from_time($manualCheckIn);
            $checkoutMinutes = minutes_from_time($manualCheckOut);
            $db['attendanceLogs'][0]['lateMinutes'] = ($checkinMinutes !== null && $shiftStartMinutes !== null) ? max(0, $checkinMinutes - $shiftStartMinutes) : 0;
            $db['attendanceLogs'][0]['isLate'] = ($db['attendanceLogs'][0]['lateMinutes'] ?? 0) > 0;
            $db['attendanceLogs'][0]['earlyLeaveMinutes'] = ($checkoutMinutes !== null && $shiftEndMinutes !== null) ? max(0, $shiftEndMinutes - $checkoutMinutes) : 0;
            $db['attendanceLogs'][0]['isEarlyLeave'] = ($db['attendanceLogs'][0]['earlyLeaveMinutes'] ?? 0) > 0;
            $db['attendanceLogs'][0]['totalHours'] = ($manualCheckIn !== '' && $manualCheckOut !== '') ? hours_between($manualCheckIn, $manualCheckOut) : 0;
            $db['attendanceLogs'][0]['overtimeHours'] = ($manualCheckIn !== '' && $manualCheckOut !== '') ? max(0, round((float)($db['attendanceLogs'][0]['totalHours'] ?? 0) - hours_between($shiftStart, $shiftEnd), 2)) : 0;
            $item = $db['attendanceLogs'][0];
            write_state($pdo, $table, $db);
            respond(201, $item + ['success' => true, 'manualEntry' => true]);
        }
        $action = $body['action'] ?? 'checkin';
        $today = $body['date'] ?? date('Y-m-d');
        $time = $action === 'checkout' ? ($body['checkOut'] ?? date('H:i')) : ($body['checkIn'] ?? date('H:i'));
        foreach ($db['attendanceLogs'] as &$log) {
            if (($log['employeeId'] ?? '') === $employeeId && ($log['date'] ?? '') === $today) {
                if ($action === 'checkin' && !empty($log['checkIn'])) respond(409, ['error' => 'Hôm nay đã check-in rồi.']);
                if ($action === 'checkout') {
                    if (empty($log['checkIn'])) respond(400, ['error' => 'Bạn chưa check-in hôm nay.']);
                    if (!empty($log['checkOut'])) respond(409, ['error' => 'Hôm nay đã check-out rồi.']);
                    $selfieUrl = $wifiPortal ? save_attendance_selfie($body, $employee, 'checkout') : null;
                    $log['checkOut'] = $time;
                    $log['deviceId'] = $deviceId ?: ($log['deviceId'] ?? '');
                    $log['shiftStart'] = $log['shiftStart'] ?? $shiftStart;
                    $log['shiftEnd'] = $log['shiftEnd'] ?? $shiftEnd;
                    $log['totalHours'] = hours_between($log['checkIn'] ?? '', $log['checkOut'] ?? '');
                    $log['overtimeHours'] = max(0, round((float)($log['totalHours'] ?? 0) - hours_between($shiftStart, $shiftEnd), 2));
                    $checkoutMinutes = minutes_from_time($log['checkOut'] ?? '');
                    $shiftEndMinutes = minutes_from_time($shiftEnd);
                    $log['earlyLeaveMinutes'] = ($checkoutMinutes !== null && $shiftEndMinutes !== null) ? max(0, $shiftEndMinutes - $checkoutMinutes) : 0;
                    $log['isEarlyLeave'] = ($log['earlyLeaveMinutes'] ?? 0) > 0;
                    if ($selfieUrl) {
                        $log['checkOutSelfieUrl'] = $selfieUrl;
                        $log['checkOutSelfieAt'] = date(DATE_ATOM);
                        $log['checkOutSelfieIp'] = $clientIp;
                    }
                    write_state($pdo, $table, $db);
                    respond(200, $log + ['success' => true, 'time' => $time]);
                }
            }
        }
        unset($log);
        $checkinMinutes = minutes_from_time($time);
        $shiftStartMinutes = minutes_from_time($shiftStart);
        $lateMinutes = ($checkinMinutes !== null && $shiftStartMinutes !== null) ? max(0, $checkinMinutes - $shiftStartMinutes) : 0;
        $selfieUrl = $wifiPortal ? save_attendance_selfie($body, $employee, 'checkin') : null;
        $attendanceBody = $body;
        unset($attendanceBody['selfieDataUrl']);
        $item = add_item($db, 'attendanceLogs', 'A', array_merge($attendanceBody, ['employeeId' => $employeeId, 'date' => $today, 'checkIn' => $time, 'checkOut' => '', 'mode' => $body['mode'] ?? 'Chấm công Wifi', 'clientIp' => $clientIp, 'deviceId' => $deviceId]));
        $db['attendanceLogs'][0]['lateMinutes'] = $lateMinutes;
        $db['attendanceLogs'][0]['isLate'] = $lateMinutes > 0;
        $db['attendanceLogs'][0]['earlyLeaveMinutes'] = 0;
        $db['attendanceLogs'][0]['isEarlyLeave'] = false;
        $db['attendanceLogs'][0]['shiftStart'] = $shiftStart;
        $db['attendanceLogs'][0]['shiftEnd'] = $shiftEnd;
        if ($selfieUrl) {
            $db['attendanceLogs'][0]['checkInSelfieUrl'] = $selfieUrl;
            $db['attendanceLogs'][0]['checkInSelfieAt'] = date(DATE_ATOM);
            $db['attendanceLogs'][0]['checkInSelfieIp'] = $clientIp;
        }
        $item = $db['attendanceLogs'][0];
        write_state($pdo, $table, $db);
        respond(201, $item + ['success' => true, 'time' => $time]);
    }

    if ($method === 'POST' && $path === '/api/payroll/calculate') {
        if (!can_run_payroll($user)) respond(403, ['error' => 'Bạn không có quyền chạy tính lương.']);
        $month = $body['month'] ?? date('Y-m');
        $results = [];
        $targetEmployeeId = (string)($body['employeeId'] ?? '');
        foreach ($db['employees'] as $employee) {
            if (($employee['status'] ?? '') === 'Đã nghỉ việc') continue;
            $employeeId = $employee['id'];
            if ($targetEmployeeId !== '' && $employeeId !== $targetEmployeeId) continue;
            $attendanceDateUnits = attendance_work_units_in_month($db, $employee, $month);
            $attendanceDates = array_keys($attendanceDateUnits);
            $leaveSummary = approved_leave_summary_in_month($db, $employee, $month);
            $holidaySummary = paid_holiday_summary_in_month($db, $employee, $month, $attendanceDateUnits);
            $attendanceDays = array_sum(array_map('floatval', $attendanceDateUnits));
            $paidLeaveDays = (float)($leaveSummary['paidDays'] ?? 0);
            $paidHolidayDays = (float)($holidaySummary['days'] ?? 0);
            $payrollPaidDays = $attendanceDays + $paidLeaveDays + $paidHolidayDays;
            $actualDays = $payrollPaidDays;
            $standardWorkDays = employee_standard_work_days($employee);
            $ot = approved_overtime_breakdown_in_month($db, $employee, $month, $standardWorkDays, 8);
            // Night shift breakdown
            $nightShift = approved_night_shift_breakdown_in_month($db, $employee, $month);
            $record = enrich_payroll_record(['employeeId' => $employeeId, 'month' => $month, 'workDays' => $standardWorkDays, 'attendanceDays' => $attendanceDays, 'paidLeaveDays' => $paidLeaveDays, 'paidHolidayDays' => $paidHolidayDays, 'paidHolidayDates' => $holidaySummary['dates'] ?? [], 'payrollPaidDays' => $payrollPaidDays, 'actualDays' => $actualDays, 'attendanceDates' => $attendanceDates, 'attendanceDateUnits' => $attendanceDateUnits, 'approvedLeaveDays' => $leaveSummary['days'] ?? 0, 'unpaidApprovedLeaveDays' => $leaveSummary['unpaidDays'] ?? 0, 'revokedLeaveDays' => $leaveSummary['revokedDays'] ?? 0, 'bhxhSickLeaveDays' => $leaveSummary['bhxhSickLeaveDays'] ?? 0, 'bhxhSickLeaveBenefit' => round($leaveSummary['bhxhSickLeaveBenefit'] ?? 0), 'overtimeHours' => $ot['overtimeHours'], 'probationOvertimeHours' => $ot['probationOvertimeHours'], 'officialOvertimeHours' => $ot['officialOvertimeHours'], 'overtimePay' => round($ot['overtimePay']), 'nightShiftHours' => $nightShift['nightShiftHours'], 'nightShiftPay' => round($nightShift['nightShiftPay']), 'bonus' => 0, 'deduction' => 0, 'pitCalculationMode' => 'auto', 'status' => 'Nháp'], $employee, insurance_policies($db));
            $record['warnings'] = array_values(array_unique(array_merge($record['warnings'] ?? [], payroll_contract_warnings($db, $employee))));
            $existingIndex = -1;
            foreach ($db['payrollRecords'] as $idx => $existing) {
                if (($existing['employeeId'] ?? '') === $employeeId && ($existing['month'] ?? '') === $month) $existingIndex = $idx;
            }
            if ($existingIndex >= 0) {
                $existingRecord = $db['payrollRecords'][$existingIndex];
                $db['payrollRecords'][$existingIndex] = [
                    'id' => $existingRecord['id'] ?? id_for('P'),
                    'createdAt' => $existingRecord['createdAt'] ?? date(DATE_ATOM),
                ] + $record + ['updatedAt' => date(DATE_ATOM)];
                $results[] = $db['payrollRecords'][$existingIndex];
            } else {
                $db['payrollRecords'][] = ['id' => id_for('P'), 'createdAt' => date(DATE_ATOM)] + $record;
                $results[] = $record;
            }
        }
        write_state($pdo, $table, $db);
        respond(200, ['month' => $month, 'results' => $results]);
    }

    if ($method === 'POST' && $path === '/api/payroll/finalize-month') {
        if (!can_run_payroll($user)) respond(403, ['error' => 'Bạn không có quyền chốt lương.']);
        $month = (string)($body['month'] ?? date('Y-m'));
        $overrideReason = trim((string)($body['overrideReason'] ?? ''));
        $view = decorate($db);
        $blockingRecords = array_values(array_filter($view['payrollRecords'] ?? [], fn($r) => ($r['month'] ?? '') === $month && ($r['status'] ?? '') === 'EMPLOYEE_CONFIRMED' && !empty($r['warnings'])));
        if (count($blockingRecords) && (($user['role'] ?? '') !== 'hr_admin' || $overrideReason === '')) {
            respond(422, [
                'error' => 'Ky luong con canh bao. HR Admin chi duoc chot khi nhap ly do override.',
                'items' => payroll_warning_details($blockingRecords),
            ]);
        }
        $count = 0;
        foreach ($db['payrollRecords'] as $idx => $record) {
            if (($record['month'] ?? '') === $month && ($record['status'] ?? '') === 'EMPLOYEE_CONFIRMED') {
                $db['payrollRecords'][$idx]['status'] = 'FINALIZED';
                $db['payrollRecords'][$idx]['finalizedAt'] = date(DATE_ATOM);
                if (count($blockingRecords)) {
                    $db['payrollRecords'][$idx]['finalizeOverrideReason'] = $overrideReason;
                    $db['payrollRecords'][$idx]['finalizeOverrideBy'] = $user['id'] ?? '';
                    $db['payrollRecords'][$idx]['finalizeOverrideAt'] = date(DATE_ATOM);
                }
                $count++;
            }
        }
        if (count($blockingRecords)) {
            add_audit_log($db, 'PAYROLL_FINALIZE_OVERRIDE', 'payrollRecords', $month, $user, $overrideReason, ['warningCount' => count(payroll_warning_details($blockingRecords))]);
        }
        write_state($pdo, $table, $db);
        respond(200, ['month' => $month, 'finalized' => $count, 'overrideUsed' => count($blockingRecords) > 0]);
    }

    if ($method === 'POST' && $path === '/api/payroll') {
        if (!can_run_payroll($user)) respond(403, ['error' => 'Bạn không có quyền tạo bảng lương.']);
        $employee = employee_by_id($db, $body['employeeId'] ?? '') ?? [];
        $payrollBody = $body;
        if (!isset($payrollBody['workDays']) || !is_numeric($payrollBody['workDays']) || (float)$payrollBody['workDays'] <= 0) {
            $payrollBody['workDays'] = employee_standard_work_days($employee);
        }
        if (!array_key_exists('allowance', $payrollBody) || !is_numeric($payrollBody['allowance'])) {
            $payrollBody['allowance'] = 0;
        }
        $pitMode = (($payrollBody['pitCalculationMode'] ?? 'auto') === 'manual') ? 'manual' : 'auto';
        if ($pitMode === 'manual') {
            $manualPitAmount = money_value($payrollBody, 'manualPitAmount');
            $manualPitReason = trim((string)($payrollBody['manualPitReason'] ?? ''));
            if (!can_manual_pit($user)) respond(403, ['error' => 'Chỉ HR Admin hoặc Payroll Admin được nhập thuế TNCN thủ công.']);
            if ($manualPitAmount < 0 || $manualPitReason === '') respond(422, ['error' => 'Nhập thuế TNCN thủ công cần số tiền và lý do.']);
            $payrollBody['manualPitAmount'] = $manualPitAmount;
            $payrollBody['manualPitReason'] = $manualPitReason;
            $payrollBody['manualPitUpdatedBy'] = $user['id'] ?? ($user['username'] ?? '');
            $payrollBody['manualPitUpdatedAt'] = date(DATE_ATOM);
        }
        $payrollBody['pitCalculationMode'] = $pitMode;
        if (!array_key_exists('overtimeHours', $payrollBody) || !array_key_exists('overtimePay', $payrollBody)) {
            $ot = approved_overtime_breakdown_in_month($db, $employee, (string)($body['month'] ?? ''), (float)$payrollBody['workDays'], 8);
            $payrollBody['overtimeHours'] = $ot['overtimeHours'];
            $payrollBody['probationOvertimeHours'] = $ot['probationOvertimeHours'];
            $payrollBody['officialOvertimeHours'] = $ot['officialOvertimeHours'];
            $payrollBody['overtimePay'] = round($ot['overtimePay']);
        }
        // Night shift breakdown for manual payroll
        if (!array_key_exists('nightShiftHours', $payrollBody) || !array_key_exists('nightShiftPay', $payrollBody)) {
            $nightShift = approved_night_shift_breakdown_in_month($db, $employee, (string)($body['month'] ?? ''));
            $payrollBody['nightShiftHours'] = $nightShift['nightShiftHours'];
            $payrollBody['nightShiftPay'] = round($nightShift['nightShiftPay']);
        }
        // Revoked leave days for manual payroll
        if (!array_key_exists('revokedLeaveDays', $payrollBody)) {
            $leaveSummary = approved_leave_summary_in_month($db, $employee, (string)($body['month'] ?? ''));
            $payrollBody['revokedLeaveDays'] = $leaveSummary['revokedDays'] ?? 0;
        }
        $record = enrich_payroll_record(array_merge($payrollBody, ['status' => 'Nháp']), $employee, insurance_policies($db));
        $existingIndex = -1;
        foreach ($db['payrollRecords'] as $idx => $existing) {
            if (($existing['employeeId'] ?? '') === ($record['employeeId'] ?? '') && ($existing['month'] ?? '') === ($record['month'] ?? '')) $existingIndex = $idx;
        }
        if ($existingIndex >= 0) {
            $existingRecord = $db['payrollRecords'][$existingIndex];
            $db['payrollRecords'][$existingIndex] = [
                'id' => $existingRecord['id'] ?? id_for('P'),
                'createdAt' => $existingRecord['createdAt'] ?? date(DATE_ATOM),
            ] + $record + ['updatedAt' => date(DATE_ATOM)];
            $item = $db['payrollRecords'][$existingIndex];
        } else {
            $item = add_item($db, 'payrollRecords', 'P', $record);
        }
        if (($record['pitCalculationMode'] ?? 'auto') === 'manual') {
            array_unshift($db['auditLogs'], [
                'id' => id_for('A'),
                'actorId' => $user['id'] ?? '',
                'actorName' => $user['username'] ?? ($user['role'] ?? ''),
                'action' => 'MANUAL_PIT',
                'target' => $item['id'] ?? '',
                'content' => 'Nhập tay thuế TNCN kỳ ' . ($record['month'] ?? '') . ': ' . ($record['manualPitAmount'] ?? 0) . '. Lý do: ' . ($record['manualPitReason'] ?? ''),
                'createdAt' => date(DATE_ATOM),
            ]);
        }
        write_state($pdo, $table, $db);
        respond(201, $item);
    }

    if ($method === 'PUT' && preg_match('#^/api/leave/requests/([^/]+)/(approve|reject|revoke|cancel)$#', $path, $m)) {
        $i = find_index($db['leaveRequests'], $m[1]);
        if ($i < 0) respond(404, ['error' => 'Không tìm thấy đơn nghỉ phép.']);
        $request = $db['leaveRequests'][$i];
        $statusNow = $request['status'] ?? '';
        $action = $m[2];
        if ($action === 'revoke' || $action === 'cancel') {
            if (!is_hr($user) && (($user['id'] ?? '') !== ($request['employeeId'] ?? '') || !str_starts_with((string)$statusNow, 'PENDING'))) respond(403, ['error' => 'Bạn không có quyền hủy đơn này.']);
            $db['leaveRequests'][$i]['status'] = $action === 'cancel' ? 'CANCELLED' : 'REVOKED';
        } else {
            $hasManagerPermission = !empty($request['managerId']) ? (($user['id'] ?? '') === $request['managerId'] && has_role($user, ['manager', 'deputy_manager'])) : manager_same_department($db, $user, $request['employeeId'] ?? '');
            if (($action === 'approve' || $action === 'reject') && ($user['id'] ?? '') === ($request['employeeId'] ?? '')) respond(403, ['error' => 'Bạn không thể tự duyệt/từ chối đơn của chính mình.']);
            $canManager = $hasManagerPermission && in_array($statusNow, ['PENDING_MANAGER','PENDING_L1'], true);
            $canHr = is_hr($user) && in_array($statusNow, ['PENDING_HR','PENDING_L2'], true);
            $canDirector = ($user['role'] ?? '') === 'director' && $statusNow === 'PENDING_DIRECTOR';
            if (!$canManager && !$canHr && !$canDirector) {
                $dbg = sprintf("mgrPerm=%d, stat=%s, reqMgr=%s, uId=%s, uRole=%s", $hasManagerPermission, $statusNow, $request['managerId'] ?? 'null', $user['id'] ?? 'null', $user['role'] ?? 'null');
                respond(403, ['error' => "Đơn nghỉ phép chưa đúng bước duyệt của vai trò hiện tại. ($dbg)"]);
            }
            if ($action === 'reject') {
                $db['leaveRequests'][$i]['status'] = 'REJECTED';
            } elseif ($canManager) {
                // Determine if director approval is needed (>= 3 days or level 2)
                $typeId = $db['leaveRequests'][$i]['leaveTypeId'] ?? '';
                $type = null;
                foreach ($db['leaveTypes'] ?? [] as $t) if (($t['id'] ?? '') === $typeId) $type = $t;
                $days = (float)($db['leaveRequests'][$i]['days'] ?? 0);
                $requiresDirector = (($type['approvalLevel'] ?? 1) == 2) || ($days >= 3);
                
                $db['leaveRequests'][$i]['requiresDirectorApproval'] = $requiresDirector;
                $db['leaveRequests'][$i]['status'] = $requiresDirector ? 'PENDING_DIRECTOR' : 'APPROVED';
                $db['leaveRequests'][$i]['managerApprovedAt'] = date('c');
            } elseif ($canHr) {
                $requiresDirector = !empty($db['leaveRequests'][$i]['requiresDirectorApproval']);
                $db['leaveRequests'][$i]['status'] = ($requiresDirector && empty($db['leaveRequests'][$i]['directorApprovedAt'])) ? 'PENDING_DIRECTOR' : 'APPROVED';
                $db['leaveRequests'][$i]['hrApprovedAt'] = date('c');
            } else {
                $db['leaveRequests'][$i]['status'] = 'APPROVED';
                $db['leaveRequests'][$i]['directorApprovedAt'] = date('c');
            }
        }
        $db['leaveRequests'][$i]['approverNote'] = $body['note'] ?? '';
        
        $logAction = strtoupper("LEAVE_{$action}");
        if (!isset($db['auditLogs']) || !is_array($db['auditLogs'])) $db['auditLogs'] = [];
        array_unshift($db['auditLogs'], ['id' => id_for('LOG'), 'action' => $logAction, 'targetId' => $m[1], 'note' => $body['note'] ?? '', 'createdAt' => date(DATE_ATOM)]);
        
        if (in_array($action, ['approve', 'reject', 'cancel', 'revoke'], true)) {
            $employee = employee_by_id($db, $request['employeeId'] ?? '') ?? [];
            if (!isset($db['notifications']) || !is_array($db['notifications'])) $db['notifications'] = [];
            $titleMap = ['reject' => 'Đơn nghỉ phép của bạn đã bị từ chối', 'approve' => 'Đơn nghỉ phép của bạn đã được cập nhật', 'cancel' => 'Đơn nghỉ phép của bạn đã được hủy', 'revoke' => 'Đơn nghỉ phép của bạn đã bị thu hồi'];
            array_unshift($db['notifications'], [
                'id' => id_for('N'),
                'audience' => $employee['code'] ?? 'Nhân viên',
                'title' => $titleMap[$action] ?? 'Đơn nghỉ phép cập nhật',
                'channel' => 'In-app',
                'content' => ($request['startDate'] ?? '') . ' đến ' . ($request['endDate'] ?? '') . '. ' . (!empty($body['note']) ? 'Lý do/ghi chú: ' . $body['note'] : 'Vui lòng xem chi tiết.'),
                'employeeId' => $request['employeeId'] ?? '',
                'createdAt' => date(DATE_ATOM),
            ]);
            
            if ($action === 'revoke' && $statusNow === 'APPROVED') {
                $notifyIds = [];
                if (!empty($request['managerId'])) $notifyIds[] = $request['managerId'];
                foreach ($db['employees'] ?? [] as $e) {
                    if (in_array($e['systemRole'] ?? '', ['hr_admin', 'hr_staff'], true)) $notifyIds[] = $e['id'];
                }
                $notifyIds = array_unique($notifyIds);
                foreach ($notifyIds as $nid) {
                    $nEmp = employee_by_id($db, $nid);
                    if ($nEmp) {
                         array_unshift($db['notifications'], [
                             'id' => id_for('N'),
                             'audience' => $nEmp['code'] ?? '',
                             'title' => "Đơn phép đã duyệt bị thu hồi: " . ($employee['fullName'] ?? $request['employeeId']),
                             'channel' => 'In-app',
                             'content' => 'Nhân sự đã thu hồi đơn phép từ ' . ($request['startDate'] ?? '') . ' đến ' . ($request['endDate'] ?? '') . '. Hệ thống đã tự động hoàn lại phép.',
                             'employeeId' => $nid,
                             'createdAt' => date(DATE_ATOM),
                         ]);
                    }
                }
            }
        }
        
        write_state($pdo, $table, $db);
        respond(200, $db['leaveRequests'][$i]);
    }

    
    if ($method === 'PUT' && preg_match('#^/api/night-shift/([^/]+)/(approve|reject|confirm)$#', $path, $m)) {
        $i = find_index($db['nightShiftRequests'], $m[1]);
        if ($i < 0) respond(404, ['error' => 'Khong tim thay don truc dem.']);
        $req = &$db['nightShiftRequests'][$i];
        $action = $m[2];
        $note = trim((string)($body['note'] ?? ''));

        $actorId = employee_id_for_token($db, $token);
        $hasManagerPermission = !empty($req['managerId']) ? ($actorId === $req['managerId']) : manager_same_department($db, $user, $req['employeeId']);
        $role = $user['role'] ?? '';
        $canManagerHandle = in_array($role, ['manager', 'deputy_manager']) && $req['employeeId'] !== $actorId && $hasManagerPermission;
        if (($action === 'approve' || $action === 'reject') && $actorId === $req['employeeId']) {
            respond(403, ['error' => 'Ban khong the tu duyet don cua chinh minh.']);
        }

        $canHrHandle = in_array($role, ['hr_admin', 'hr_staff']);
        $canDirectorHandle = $role === 'director';
        $status = $req['status'] ?? 'SUBMITTED';

        if ($action === 'approve') {
            // Handle both PENDING_MANAGER (regular employee) and PENDING_DIRECTOR (manager submitter)
            if (in_array($status, ['SUBMITTED', 'PENDING', 'PENDING_MANAGER', 'PENDING_DIRECTOR'])) {
                $submitter = employee_by_id($db, $req['employeeId']);
                $submitterIsManager = ($submitter['systemRole'] ?? '') === 'manager';

                if ($status === 'PENDING_DIRECTOR' || ($submitterIsManager && $canDirectorHandle)) {
                    // Director approves manager's night shift request
                    if (!$canDirectorHandle) respond(403, ['error' => 'Chỉ Giám đốc được duyệt đơn của Trưởng phòng.']);
                    $req['status'] = 'MANAGER_APPROVED';
                    $req['managerApprovalStatus'] = 'approved';
                    $req['managerApprovedAt'] = gmdate('Y-m-d\TH:i:s\Z');
                    $req['directorApprovalStatus'] = 'approved';
                    $req['directorApprovedAt'] = gmdate('Y-m-d\TH:i:s\Z');
                    $req['approverNote'] = $note;
                } else if ($status === 'PENDING_MANAGER' && ($canManagerHandle || $canHrHandle)) {
                    // Manager approves regular employee's night shift request
                    $req['status'] = 'MANAGER_APPROVED';
                    $req['managerApprovalStatus'] = 'approved';
                    $req['managerApprovedAt'] = gmdate('Y-m-d\TH:i:s\Z');
                    $req['approverNote'] = $note;
                } else {
                    respond(403, ['error' => 'Ban khong co quyen duyet don nay.']);
                }
            } else {
                respond(422, ['error' => 'Don truc dem chua dung buoc duyet.']);
            }
        }

        if ($action === 'confirm') {
            if (!$canHrHandle) respond(403, ['error' => 'Chi HR duoc xac nhan truc dem.']);
            if ($status !== 'MANAGER_APPROVED') respond(422, ['error' => 'Don truc dem chua duoc duyet.']);
            $req['status'] = 'HR_CONFIRMED';
            $req['hrConfirmationStatus'] = 'confirmed';
            $req['hrConfirmedAt'] = gmdate('Y-m-d\TH:i:s\Z');
            $req['hrNote'] = $note;
        }

        if ($action === 'reject') {
            if (!$note) respond(422, ['error' => 'Vui long nhap ly do tu choi.']);
            if (in_array($status, ['SUBMITTED', 'PENDING'])) {
                $submitter = employee_by_id($db, $req['employeeId']);
                $submitterIsManager = ($submitter['systemRole'] ?? '') === 'manager';
                if ($submitterIsManager && $canDirectorHandle) {
                    $req['status'] = 'REJECTED';
                    $req['directorApprovalStatus'] = 'rejected';
                    $req['approverNote'] = $note;
                } else if ($canManagerHandle || $canHrHandle) {
                    $req['status'] = 'REJECTED';
                    $req['managerApprovalStatus'] = 'rejected';
                    $req['approverNote'] = $note;
                } else {
                    respond(403, ['error' => 'Ban khong co quyen tu choi don nay.']);
                }
            } else if ($status === 'MANAGER_APPROVED') {
                if (!$canHrHandle) respond(403, ['error' => 'Chi HR duoc tu choi o buoc nay.']);
                $req['status'] = 'REJECTED';
                $req['hrConfirmationStatus'] = 'rejected';
                $req['approverNote'] = $note;
            } else {
                respond(422, ['error' => 'Don truc dem chua dung buoc tu choi.']);
            }
        }
        
        $submitterCode = employee_by_id($db, $req['employeeId'])['code'] ?? 'Nhan vien';
        array_unshift($db['notifications'], [
            'id' => id_for('N'),
            'audience' => $submitterCode,
            'title' => $action === 'reject' ? 'Don truc dem da bi tu choi' : 'Don truc dem da duoc cap nhat',
            'channel' => 'In-app',
            'content' => 'Don truc dem ngay '.$req['date'].' cua ban da duoc cap nhat trang thai.',
            'employeeId' => $req['employeeId'],
            'createdAt' => gmdate('Y-m-d\TH:i:s\Z')
        ]);
        
        write_db($db);
        respond(200, $req);
    }
  
    if ($method === 'PUT' && preg_match('#^/api/overtime/([^/]+)/(approve|reject|submit-director|confirm|hr-confirm|payroll-lock)$#', $path, $m)) {
        $i = find_index($db['overtimeRequests'], $m[1]);
        if ($i < 0) respond(404, ['error' => 'Không tìm thấy đơn tăng ca.']);
        $request = $db['overtimeRequests'][$i];
        $statusNow = $request['status'] ?? '';
        $action = $m[2] === 'submit-director' ? 'approve' : $m[2];
        $hasManagerPermission = !empty($request['managerId']) ? (($user['id'] ?? '') === $request['managerId'] && has_role($user, ['manager', 'deputy_manager'])) : manager_same_department($db, $user, $request['employeeId'] ?? '');
            if (($action === 'approve' || $action === 'reject') && ($user['id'] ?? '') === ($request['employeeId'] ?? '')) respond(403, ['error' => 'Bạn không thể tự duyệt/từ chối đơn của chính mình.']);
        $canManager = $hasManagerPermission;
        $canHr = is_hr($user);
        $canDirector = ($user['role'] ?? '') === 'director';
        if ($action === 'approve') {
            if (in_array($statusNow, ['SUBMITTED', 'PENDING', 'PENDING_MANAGER'], true)) {
                if (!$canManager && !$canHr) respond(403, ['error' => 'Bạn không có quyền duyệt bước trưởng phòng.']);
                $db['overtimeRequests'][$i]['managerApprovalStatus'] = 'approved';
                $db['overtimeRequests'][$i]['managerApprovedAt'] = date(DATE_ATOM);
                $db['overtimeRequests'][$i]['managerNote'] = $body['note'] ?? ($db['overtimeRequests'][$i]['managerNote'] ?? '');
                
                if (!empty($request['overMonthlyLimit'])) {
                    $db['overtimeRequests'][$i]['status'] = 'MANAGER_APPROVED';
                    array_unshift($db['notifications'], [
                        'id' => id_for('N'),
                        'audience' => 'Ban Giám đốc',
                        'title' => 'Đơn tăng ca vượt ngưỡng chờ duyệt',
                        'channel' => 'In-app',
                        'content' => 'Đơn tăng ca của nhân viên (' . ($request['hours'] ?? '') . ' giờ) đã qua bước duyệt của Trưởng phòng và cần BGĐ duyệt do vượt ngưỡng.',
                        'employeeId' => $request['employeeId'] ?? '',
                        'createdAt' => date(DATE_ATOM),
                    ]);
                } else {
                    $db['overtimeRequests'][$i]['status'] = 'EMPLOYEE_CONFIRMED';
                    $db['overtimeRequests'][$i]['directorApprovalStatus'] = 'skipped';
                    $db['overtimeRequests'][$i]['directorApprovedAt'] = date(DATE_ATOM);
                    $db['overtimeRequests'][$i]['employeeConsent'] = true;
                    $db['overtimeRequests'][$i]['employeeConfirmedAt'] = date(DATE_ATOM);
                }
            } elseif (in_array($statusNow, ['MANAGER_APPROVED', 'PENDING_DIRECTOR'], true)) {
                if (!$canDirector) respond(403, ['error' => 'Chỉ Ban Giám đốc được duyệt bước này.']);
                $db['overtimeRequests'][$i]['status'] = 'EMPLOYEE_CONFIRMED';
                $db['overtimeRequests'][$i]['directorApprovalStatus'] = 'approved';
                $db['overtimeRequests'][$i]['directorApprovedAt'] = date(DATE_ATOM);
                $db['overtimeRequests'][$i]['directorNote'] = $body['note'] ?? ($db['overtimeRequests'][$i]['directorNote'] ?? '');
                $db['overtimeRequests'][$i]['employeeConsent'] = true;
                $db['overtimeRequests'][$i]['employeeConfirmedAt'] = date(DATE_ATOM);
            } else {
                respond(422, ['error' => 'Đơn tăng ca chưa đúng bước duyệt.']);
            }
            $db['overtimeRequests'][$i]['approverNote'] = $body['note'] ?? '';
        } elseif ($action === 'confirm') {
            if (($user['id'] ?? '') !== ($request['employeeId'] ?? '')) respond(403, ['error' => 'Bạn chỉ được xác nhận đơn tăng ca của chính mình.']);
            if (!in_array($statusNow, ['DIRECTOR_APPROVED', 'APPROVED'], true)) respond(422, ['error' => 'Chỉ xác nhận sau khi Ban Giám đốc đã duyệt.']);
            if ($statusNow === 'APPROVED' && (!((($request['managerApprovalStatus'] ?? '') === 'approved') || !empty($request['managerApprovedAt'])) || !((($request['directorApprovalStatus'] ?? '') === 'approved') || !empty($request['directorApprovedAt'])))) respond(422, ['error' => 'Đơn tăng ca APPROVED cũ thiếu dấu duyệt trưởng phòng/BGĐ, cần HR rà soát lại trước khi tính lương.']);
            $db['overtimeRequests'][$i]['status'] = 'EMPLOYEE_CONFIRMED';
            $db['overtimeRequests'][$i]['employeeConsent'] = true;
            $db['overtimeRequests'][$i]['employeeConfirmedAt'] = date(DATE_ATOM);
            $db['overtimeRequests'][$i]['employeeNote'] = $body['note'] ?? ($db['overtimeRequests'][$i]['employeeNote'] ?? '');
        } elseif ($action === 'hr-confirm') {
            if (!$canHr) respond(403, ['error' => 'Chỉ HR được xác nhận giờ tăng ca tính lương.']);
            if (!in_array($statusNow, ['EMPLOYEE_CONFIRMED', 'DIRECTOR_APPROVED', 'APPROVED'], true)) respond(422, ['error' => 'Đơn tăng ca chưa đủ bước để HR xác nhận tính lương.']);
            if ($statusNow === 'APPROVED' && (!((($request['managerApprovalStatus'] ?? '') === 'approved') || !empty($request['managerApprovedAt'])) || !((($request['directorApprovalStatus'] ?? '') === 'approved') || !empty($request['directorApprovedAt'])))) respond(422, ['error' => 'Đơn tăng ca APPROVED cũ thiếu dấu duyệt trưởng phòng/BGĐ, cần HR rà soát lại trước khi tính lương.']);
            $actualOvertimeHours = (float)($request['actualOvertimeHours'] ?? ($request['hours'] ?? 0));
            $confirmedHours = min((float)($body['hrConfirmedHours'] ?? $actualOvertimeHours), $actualOvertimeHours);
            if ($confirmedHours <= 0) respond(422, ['error' => 'Số giờ HR xác nhận phải lớn hơn 0.']);
            $db['overtimeRequests'][$i]['status'] = 'PAYROLL_READY';
            $db['overtimeRequests'][$i]['employeeConsent'] = true;
            $db['overtimeRequests'][$i]['hrConfirmationStatus'] = 'confirmed';
            $db['overtimeRequests'][$i]['hrConfirmedAt'] = date(DATE_ATOM);
            $db['overtimeRequests'][$i]['hrConfirmedHours'] = $confirmedHours;
            $db['overtimeRequests'][$i]['payableOvertimeHours'] = $confirmedHours;
            $db['overtimeRequests'][$i]['hrNote'] = $body['note'] ?? ($db['overtimeRequests'][$i]['hrNote'] ?? '');
        } elseif ($action === 'payroll-lock') {
            if (!$canHr) respond(403, ['error' => 'Chỉ HR được khóa tăng ca vào kỳ lương.']);
            if ($statusNow !== 'PAYROLL_READY') respond(422, ['error' => 'Chỉ khóa đơn đã sẵn sàng tính lương.']);
            $db['overtimeRequests'][$i]['status'] = 'PAYROLL_LOCKED';
            $db['overtimeRequests'][$i]['payrollLockedAt'] = date(DATE_ATOM);
        } else {
            if (in_array($statusNow, ['MANAGER_APPROVED', 'PENDING_DIRECTOR'], true)) {
                if (!$canDirector) respond(403, ['error' => 'Chỉ Ban Giám đốc được từ chối bước này.']);
                $db['overtimeRequests'][$i]['status'] = 'DIRECTOR_REJECTED';
                $db['overtimeRequests'][$i]['directorApprovalStatus'] = 'rejected';
            } elseif (in_array($statusNow, ['SUBMITTED', 'PENDING', 'PENDING_MANAGER'], true)) {
                if (!($canManager || $canHr)) respond(403, ['error' => 'Bạn không có quyền từ chối đơn tăng ca này.']);
                $db['overtimeRequests'][$i]['status'] = 'MANAGER_REJECTED';
                $db['overtimeRequests'][$i]['managerApprovalStatus'] = 'rejected';
            } else {
                respond(403, ['error' => 'Bạn không có quyền từ chối đơn tăng ca này.']);
            }
            $db['overtimeRequests'][$i]['approverNote'] = $body['note'] ?? '';
        }
        write_state($pdo, $table, $db);
        respond(200, $db['overtimeRequests'][$i]);
    }

    if ($method === 'PUT' && preg_match('#^/api/payroll/([^/]+)$#', $path, $m)) {
        if (!can_edit_payroll($user)) respond(403, ['error' => 'Bạn không có quyền chỉnh sửa phiếu lương.']);
        $i = find_index($db['payrollRecords'], $m[1]);
        if ($i < 0) respond(404, ['error' => 'Không tìm thấy phiếu lương.']);
        $current = $db['payrollRecords'][$i];
        if (($current['status'] ?? '') === 'FINALIZED') respond(422, ['error' => 'Phiếu lương đã chốt không được sửa trực tiếp.']);
        $reason = trim((string)($body['adjustmentReason'] ?? ''));
        if ($reason === '') respond(422, ['error' => 'Cần nhập lý do chỉnh sửa phiếu lương.']);
        $employee = employee_by_id($db, $current['employeeId'] ?? ($body['employeeId'] ?? '')) ?? [];
        if (!$employee) respond(404, ['error' => 'Không tìm thấy nhân viên của phiếu lương.']);

        $editableFields = [
            'workDays', 'actualDays', 'payrollPaidDays', 'attendanceDays', 'paidLeaveDays', 'paidHolidayDays',
            'kpiAmount', 'allowance', 'allowanceTaxable', 'allowanceNonTaxable', 'bonus', 'commission',
            'overtimeHours', 'probationOvertimeHours', 'officialOvertimeHours', 'overtimePay',
            'insuranceSalary', 'socialInsurancePercent', 'healthInsurancePercent', 'unemploymentInsurancePercent',
            'insurance', 'employerInsurance', 'pitCalculationMode', 'manualPitAmount', 'manualPitReason',
            'tax', 'advancePayment', 'otherDeduction', 'deduction', 'gross', 'net', 'hrNote'
        ];
        $patch = [];
        foreach ($editableFields as $field) {
            if (!array_key_exists($field, $body)) continue;
            $value = $body[$field];
            if (in_array($field, ['pitCalculationMode', 'manualPitReason', 'hrNote'], true)) {
                $patch[$field] = is_string($value) ? trim($value) : $value;
            } elseif ($value === '' || $value === null) {
                $patch[$field] = 0;
            } elseif (is_numeric($value)) {
                $patch[$field] = (float)$value;
            } else {
                $patch[$field] = money_value([$field => $value], $field);
            }
        }
        if (array_key_exists('actualDays', $patch) && !array_key_exists('payrollPaidDays', $patch)) {
            $patch['payrollPaidDays'] = $patch['actualDays'];
        }
        $pitMode = (($patch['pitCalculationMode'] ?? ($current['pitCalculationMode'] ?? 'auto')) === 'manual') ? 'manual' : 'auto';
        if ($pitMode === 'manual') {
            if (!can_manual_pit($user)) respond(403, ['error' => 'Chỉ HR Admin hoặc Payroll Admin được nhập thuế TNCN thủ công.']);
            $manualAmount = money_value($patch, 'manualPitAmount', money_value($current, 'manualPitAmount'));
            $manualReason = trim((string)($patch['manualPitReason'] ?? ($current['manualPitReason'] ?? '')));
            if ($manualReason === '') respond(422, ['error' => 'Nhập thuế TNCN thủ công cần lý do.']);
            $patch['manualPitAmount'] = $manualAmount;
            $patch['manualPitReason'] = $manualReason;
            $patch['manualPitUpdatedBy'] = $user['id'] ?? ($user['username'] ?? '');
            $patch['manualPitUpdatedAt'] = date(DATE_ATOM);
        } else {
            $patch['pitCalculationMode'] = 'auto';
            unset($patch['tax'], $patch['manualPitAmount']);
        }

        $before = $current;
        $merged = array_merge($current, $patch);
        foreach (['baseEarned', 'companyTotalCost', 'warnings'] as $computedField) {
            unset($merged[$computedField]);
        }
        if (!array_key_exists('gross', $patch)) unset($merged['gross']);
        if (!array_key_exists('net', $patch)) unset($merged['net']);
        if (!array_key_exists('insurance', $patch)) unset($merged['insurance']);
        if (!array_key_exists('employerInsurance', $patch)) unset($merged['employerInsurance']);
        if ($pitMode === 'auto' || !array_key_exists('tax', $patch)) unset($merged['tax']);
        $merged['status'] = 'Nháp';
        $merged['updatedAt'] = date(DATE_ATOM);
        $merged['lastAdjustedBy'] = $user['id'] ?? ($user['username'] ?? '');
        $merged['lastAdjustedAt'] = date(DATE_ATOM);
        $merged['lastAdjustmentReason'] = $reason;
        $merged['hrNote'] = trim((string)($patch['hrNote'] ?? '')) ?: $reason;
        $updated = enrich_payroll_record($merged, $employee, insurance_policies($db));
        $history = $updated['payrollAdjustmentHistory'] ?? [];
        if (!is_array($history)) $history = [];
        $changedFields = [];
        foreach ($patch as $field => $value) {
            if (($before[$field] ?? null) != $value) $changedFields[] = $field;
        }
        $history[] = [
            'at' => date(DATE_ATOM),
            'by' => $user['id'] ?? ($user['username'] ?? ''),
            'reason' => $reason,
            'changedFields' => $changedFields,
            'fromStatus' => $before['status'] ?? '',
            'toStatus' => 'Nháp',
        ];
        $updated['payrollAdjustmentHistory'] = $history;
        $db['payrollRecords'][$i] = $updated;
        add_audit_log($db, 'PAYROLL_RECORD_ADJUSTED', 'payrollRecords', $m[1], $user, $reason, [
            'employeeId' => $updated['employeeId'] ?? '',
            'month' => $updated['month'] ?? '',
            'fromStatus' => $before['status'] ?? '',
            'changedFields' => $changedFields,
        ]);
        write_state($pdo, $table, $db);
        respond(200, $updated);
    }

    if ($method === 'PUT' && preg_match('#^/api/payroll/([^/]+)/(confirm|complain|approve|reject|resend|send-employee)$#', $path, $m)) {
        $i = find_index($db['payrollRecords'], $m[1]);
        if ($i < 0) respond(404, ['error' => 'Không tìm thấy phiếu lương.']);
        $record = $db['payrollRecords'][$i];
        if (in_array($m[2], ['confirm','complain'], true) && (($user['id'] ?? '') !== ($record['employeeId'] ?? ''))) respond(403, ['error' => 'Bạn chỉ được xử lý phiếu lương của chính mình.']);
        if (in_array($m[2], ['resend', 'send-employee'], true) && !is_hr($user)) respond(403, ['error' => 'Chỉ HR được gửi phiếu lương cho nhân viên.']);
        if (in_array($m[2], ['approve','reject'], true)) respond(403, ['error' => 'Ban giám đốc không xử lý bảng lương trong phiên bản này.']);
        $map = ['confirm' => 'EMPLOYEE_CONFIRMED', 'complain' => 'EMPLOYEE_COMPLAINED', 'approve' => 'APPROVED', 'reject' => 'REJECTED', 'resend' => 'PENDING_EMPLOYEE', 'send-employee' => 'PENDING_EMPLOYEE'];
        $db['payrollRecords'][$i]['status'] = $map[$m[2]];
        $db['payrollRecords'][$i]['employeeNote'] = $body['note'] ?? ($db['payrollRecords'][$i]['employeeNote'] ?? '');
        $db['payrollRecords'][$i]['directorNote'] = $body['note'] ?? ($db['payrollRecords'][$i]['directorNote'] ?? '');
        if (in_array($m[2], ['send-employee', 'resend'], true)) {
            $employee = employee_by_id($db, $db['payrollRecords'][$i]['employeeId'] ?? '') ?? [];
            if (!isset($db['notifications']) || !is_array($db['notifications'])) $db['notifications'] = [];
            array_unshift($db['notifications'], [
                'id' => id_for('N'),
                'title' => 'Phiếu lương cần kiểm tra',
                'content' => 'Phiếu lương tháng ' . ($db['payrollRecords'][$i]['month'] ?? '') . ' đã được gửi để bạn kiểm tra.',
                'channel' => 'In-app',
                'audience' => $employee['code'] ?? '',
                'employeeId' => $employee['id'] ?? ($db['payrollRecords'][$i]['employeeId'] ?? ''),
                'employeeName' => $employee['fullName'] ?? '',
                'createdAt' => date(DATE_ATOM),
            ]);
        }
        write_state($pdo, $table, $db);
        respond(200, $db['payrollRecords'][$i]);
    }

    if ($method === 'PUT' && preg_match('#^/api/alerts/([^/]+)/resolve$#', $path, $m)) {
        if (!has_role($user, ['hr_admin','hr_staff','director'])) respond(403, ['error' => 'Bạn không có quyền xử lý cảnh báo.']);
        $i = find_index($db['urgentAlerts'], $m[1]);
        if ($i < 0) respond(404, ['error' => 'Không tìm thấy cảnh báo.']);
        $db['urgentAlerts'][$i]['status'] = 'RESOLVED';
        write_state($pdo, $table, $db);
        respond(200, $db['urgentAlerts'][$i]);
    }

    if ($method === 'PUT' && preg_match('#^/api/device-requests/([^/]+)/(approve|reject)$#', $path, $m)) {
        if (!is_hr($user)) respond(403, ['error' => 'Chỉ HR được duyệt thiết bị chấm công.']);
        $i = find_index($db['deviceRequests'], $m[1]);
        if ($i < 0) respond(404, ['error' => 'Không tìm thấy yêu cầu thiết bị.']);
        $db['deviceRequests'][$i]['status'] = $m[2] === 'approve' ? 'APPROVED' : 'REJECTED';
        if ($m[2] === 'approve') {
            $employeeId = $db['deviceRequests'][$i]['employeeId'] ?? '';
            $ei = find_index($db['employees'], $employeeId);
            if ($ei >= 0) {
                $db['employees'][$ei]['deviceFingerprint'] = $db['deviceRequests'][$i]['fingerprint'] ?? ($db['deviceRequests'][$i]['deviceId'] ?? '');
                $db['employees'][$ei]['deviceRegisteredAt'] = date(DATE_ATOM);
            }
        }
        write_state($pdo, $table, $db);
        respond(200, ['success' => true, 'request' => $db['deviceRequests'][$i]]);
    }

    if ($method === 'PUT' && preg_match('#^/api/employees/([^/]+)$#', $path, $m)) {
        if (!is_hr($user)) respond(403, ['error' => 'Bạn không có quyền cập nhật hồ sơ nhân viên.']);
        $i = find_index($db['employees'], $m[1]);
        if ($i < 0) respond(404, ['error' => 'Không tìm thấy nhân viên.']);
        $before = $db['employees'][$i];
        unset($body['password']);
        unset($body['passwordHash']);
        $db['employees'][$i] = array_merge($db['employees'][$i], $body, ['updatedAt' => date(DATE_ATOM)]);
        $syncedEvaluations = 0;
        if (array_key_exists('jobChecklist', $body) && is_array($body['jobChecklist'])) {
            $syncedEvaluations = sync_pending_evaluations($db, $db['employees'][$i]['id'], $body['jobChecklist']);
        }
        add_audit_log($db, 'EMPLOYEE_PROFILE_UPDATED', 'employees', $m[1], $user, 'Updated employee profile.', ['changedFields' => array_keys($body), 'beforeCode' => $before['code'] ?? '', 'syncedEvaluations' => $syncedEvaluations]);
        write_state($pdo, $table, $db);
        respond(200, array_merge($db['employees'][$i], ['syncedEvaluations' => $syncedEvaluations]));
    }

    if ($method === 'PUT' && preg_match('#^/api/employees/([^/]+)/(password|status|role|salary|reset-device|reset-password|contract)$#', $path, $m)) {
        $id = $m[1]; $action = $m[2];
        $i = find_index($db['employees'], $id);
        if ($i < 0) respond(404, ['error' => 'Không tìm thấy nhân viên.']);
        if ($action === 'password') {
            if (!is_hr($user)) respond(403, ['error' => 'Chỉ HR được đặt mật khẩu nhân viên.']);
            $password = (string)($body['password'] ?? '');
            if (strlen($password) < 3) respond(422, ['error' => 'Mật khẩu phải có ít nhất 3 ký tự.']);
            $db['employees'][$i]['passwordHash'] = hash_password($password);
            $db['employees'][$i]['accountStatus'] = 'ACTIVE';
            $db['employees'][$i]['passwordSetAt'] = date(DATE_ATOM);
            add_audit_log($db, 'EMPLOYEE_PASSWORD_RESET', 'employees', $id, $user, 'Reset employee login password.');
            write_state($pdo, $table, $db);
            respond(200, ['success' => true, 'employeeId' => $id, 'hasPassword' => true]);
        }
        if ($action === 'reset-password') {
            if (!is_hr($user)) respond(403, ['error' => 'Chỉ HR được reset mật khẩu nhân viên.']);
            // Xóa mật khẩu → nhân viên phải tự đặt mật khẩu lần đầu khi đăng nhập lại
            unset($db['employees'][$i]['passwordHash'], $db['employees'][$i]['password']);
            $db['employees'][$i]['accountStatus'] = 'PENDING_ACTIVATION';
            $db['employees'][$i]['passwordSetAt'] = '';
            add_audit_log($db, 'EMPLOYEE_PASSWORD_CLEARED', 'employees', $id, $user, 'Cleared employee password - requires first-time setup.');
            write_state($pdo, $table, $db);
            respond(200, ['success' => true, 'employeeId' => $id, 'hasPassword' => false]);
        }
        if ($action === 'status') {
            if (!is_hr($user)) respond(403, ['error' => 'Chỉ HR được đổi trạng thái nhân viên.']);
            $db['employees'][$i]['status'] = $body['status'] ?? $db['employees'][$i]['status'];
            $db['employees'][$i]['statusReason'] = $body['reason'] ?? '';
            write_state($pdo, $table, $db);
            respond(200, $db['employees'][$i]);
        }
        if ($action === 'role') {
            if (!is_hr($user)) respond(403, ['error' => 'Chỉ HR được đổi phân quyền phần mềm.']);
            $db['employees'][$i]['systemRole'] = $body['systemRole'] ?? 'employee';
            write_state($pdo, $table, $db);
            respond(200, $db['employees'][$i]);
        }
        if ($action === 'reset-device') {
            if (!is_hr($user)) respond(403, ['error' => 'Chỉ HR được reset thiết bị chấm công.']);
            unset($db['employees'][$i]['deviceFingerprint'], $db['employees'][$i]['deviceRegisteredAt']);
            write_state($pdo, $table, $db);
            respond(200, ['success' => true, 'employeeId' => $id]);
        }
        if ($action === 'salary') {
            if (!is_hr($user)) respond(403, ['error' => 'Bạn không có quyền điều chỉnh lương.']);
            $beforeSalary = [
                'baseSalary' => $db['employees'][$i]['baseSalary'] ?? null,
                'salaryGross' => $db['employees'][$i]['salaryGross'] ?? null,
                'insuranceSalary' => $db['employees'][$i]['insuranceSalary'] ?? null,
            ];
            $db['employees'][$i] = array_merge($db['employees'][$i], $body);
            $adjustment = add_item($db, 'salaryAdjustments', 'SA', ['employeeId' => $id] + $body);
            add_audit_log($db, 'EMPLOYEE_SALARY_UPDATED', 'employees', $id, $user, 'Updated employee salary/payroll configuration.', ['before' => $beforeSalary, 'changedFields' => array_keys($body), 'salaryAdjustmentId' => $adjustment['id'] ?? '']);
            write_state($pdo, $table, $db);
            respond(200, $adjustment);
        }
        if ($action === 'contract') {
            if (!is_hr($user)) respond(403, ['error' => 'Chỉ HR được tạo hợp đồng cho nhân viên.']);
            $emp = $db['employees'][$i];
            $contract = add_item($db, 'employeeContracts', 'CT', [
                'employeeId' => $id,
                'contractNo' => 'HDLD-' . ($emp['code'] ?? $id) . '-' . date('Y'),
                'title' => 'Hợp đồng lao động - ' . ($emp['fullName'] ?? ''),
                'contractType' => normalize_contract_type_value((string)($emp['contractType'] ?? '12m')),
                'startDate' => $emp['contractStartDate'] ?? ($emp['startDate'] ?? ''),
                'endDate' => normalize_contract_type_value((string)($emp['contractType'] ?? '12m')) === 'indefinite_labor_contract' ? '' : ($emp['contractEndDate'] ?? ($emp['probationEndDate'] ?? '')),
                'contractEndDate' => $emp['contractEndDate'] ?? '',
                'renewalCount' => 0,
                'previousContractId' => null,
                'nextContractId' => null,
                'isLatest' => true,
                'isExceptionMultipleFixedTermAllowed' => false,
                'renewalDecisionStatus' => 'not_started',
                'status' => 'active',
                'sentAt' => date(DATE_ATOM),
                'updatedAt' => date(DATE_ATOM),
                'contentHtml' => '<p>Hợp đồng lao động đã được cấp vào tài khoản nhân viên.</p>',
            ]);
            write_state($pdo, $table, $db);
            respond(200, $contract);
        }
    }

    if ($method === 'POST' && preg_match('#^/api/employees/([^/]+)/contract-scan$#', $path, $m)) {
        if (!is_hr($user)) respond(403, ['error' => 'Chỉ tài khoản Admin HR hệ thống được upload file scan hợp đồng.']);
        $id = $m[1];
        $i = find_index($db['employees'], $id);
        if ($i < 0) respond(404, ['error' => 'Không tìm thấy nhân viên.']);
        
        if (!isset($_FILES['contractScanPdf']) || $_FILES['contractScanPdf']['error'] !== UPLOAD_ERR_OK) {
            respond(422, ['error' => 'Vui lòng chọn file PDF hợp đồng.']);
        }
        
        $file = $_FILES['contractScanPdf'];
        if (strtolower(pathinfo($file['name'], PATHINFO_EXTENSION)) !== 'pdf') {
            respond(422, ['error' => 'File hợp đồng phải là PDF hợp lệ.']);
        }
        
        $content = file_get_contents($file['tmp_name']);
        if (substr($content, 0, 4) !== "%PDF") {
            respond(422, ['error' => 'File hợp đồng phải là PDF hợp lệ.']);
        }
        
        $uploadDir = __DIR__ . '/../../uploads/contracts';
        if (!is_dir($uploadDir)) mkdir($uploadDir, 0777, true);
        
        $employee = $db['employees'][$i];
        $safeCode = preg_replace('/[^a-z0-9_-]/i', '', (string)($employee['code'] ?? $employee['id']));
        $filename = $safeCode . '-' . time() . '-' . bin2hex(random_bytes(3)) . '.pdf';
        $target = $uploadDir . '/' . $filename;
        
        move_uploaded_file($file['tmp_name'], $target);
        
        $url = '/uploads/contracts/' . $filename;
        $db['employees'][$i]['contractScanPdfUrl'] = $url;
        
        foreach ($db['employeeContracts'] as $j => $contract) {
            if (($contract['employeeId'] ?? '') === $id && ($contract['status'] ?? '') !== 'SUPERSEDED') {
                $db['employeeContracts'][$j]['scanPdfUrl'] = $url;
            }
        }
        
        add_audit_log($db, 'UPLOAD_CONTRACT_SCAN', 'employees', $id, $user, 'Uploaded contract scan', ['url' => $url]);
        write_state($pdo, $table, $db);
        respond(200, ['message' => 'Upload thành công', 'url' => $url]);
    }

    if ($method === 'GET' && preg_match('#^/api/contracts/([^/]+)/scan$#', $path, $m)) {
        $id = $m[1];
        $contract = null;
        foreach ($db['employeeContracts'] as $c) {
            if (($c['id'] ?? '') === $id) {
                $contract = $c;
                break;
            }
        }
        if (!$contract || empty($contract['scanPdfUrl'])) respond(404, ['error' => 'Không tìm thấy file scan.']);
        
        $filename = basename($contract['scanPdfUrl']);
        $filepath = __DIR__ . '/../../uploads/contracts/' . $filename;
        if (!file_exists($filepath)) respond(404, ['error' => 'Không tìm thấy file scan PDF.']);
        
        header('Content-Type: application/pdf');
        header('Content-Length: ' . filesize($filepath));
        readfile($filepath);
        exit;
    }

    if ($method === 'GET' && $path === '/api/chat') {
        if (!$user) respond(401, ['error' => 'Chưa đăng nhập']);
        // Đảm bảo bảng hrm_messages tồn tại (auto-create khi lần đầu dùng)
        $pdo->exec("CREATE TABLE IF NOT EXISTS hrm_messages (
            id VARCHAR(64) NOT NULL PRIMARY KEY,
            sender_id VARCHAR(64) NOT NULL,
            receiver_id VARCHAR(64) NOT NULL,
            content TEXT NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            is_read TINYINT(1) NOT NULL DEFAULT 0,
            INDEX idx_msg_sender (sender_id),
            INDEX idx_msg_receiver (receiver_id),
            INDEX idx_msg_created (created_at)
        ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
        // Auto delete old messages (>3 ngày)
        $pdo->exec("DELETE FROM hrm_messages WHERE created_at < DATE_SUB(NOW(), INTERVAL 3 DAY)");
        

        $receiverId = $_GET['receiver_id'] ?? '';
        $isAdmin = is_hr($user);
        
        if ($isAdmin) {
            if ($receiverId) {
                $stmt = $pdo->prepare("SELECT * FROM hrm_messages WHERE (sender_id = 'admin' AND receiver_id = ?) OR (sender_id = ? AND receiver_id = 'admin') ORDER BY created_at ASC");
                $stmt->execute([$receiverId, $receiverId]);
            } else {
                $stmt = $pdo->prepare("SELECT * FROM hrm_messages WHERE sender_id = 'admin' OR receiver_id = 'admin' ORDER BY created_at ASC");
                $stmt->execute();
            }
        } else {
            $stmt = $pdo->prepare("SELECT * FROM hrm_messages WHERE (sender_id = ? AND receiver_id = 'admin') OR (sender_id = 'admin' AND receiver_id = ?) ORDER BY created_at ASC");
            $stmt->execute([$user['id'], $user['id']]);
        }
        $messages = $stmt->fetchAll();
        respond(200, ['messages' => $messages]);
    }

    if ($method === 'POST' && $path === '/api/chat') {
        if (!$user) respond(401, ['error' => 'Chưa đăng nhập']);
        $isAdmin = is_hr($user);
        
        $receiverId = $body['receiver_id'] ?? '';
        $content = trim((string)($body['content'] ?? ''));
        if (!$content) respond(422, ['error' => 'Nội dung trống']);
        
        if (!$isAdmin) {
            $receiverId = 'admin'; 
        }
        
        $msgId = 'MSG' . bin2hex(random_bytes(8));
        $stmt = $pdo->prepare("INSERT INTO hrm_messages (id, sender_id, receiver_id, content, created_at, is_read) VALUES (?, ?, ?, ?, NOW(), 0)");
        $stmt->execute([$msgId, $isAdmin ? 'admin' : $user['id'], $receiverId, $content]);
        
        respond(200, ['success' => true, 'id' => $msgId]);
    }

    if ($method === 'POST' && $path === '/api/chat/read') {
        if (!$user) respond(401, ['error' => 'Chưa đăng nhập']);
        $isAdmin = is_hr($user);
        $senderId = $body['sender_id'] ?? '';
        
        if ($isAdmin) {
            // Admin reads employee's messages: sender=employee, receiver='admin'
            // sender_id comes from request body (the employee ID)
            $stmt = $pdo->prepare("UPDATE hrm_messages SET is_read = 1 WHERE sender_id = ? AND receiver_id = 'admin' AND is_read = 0");
            $stmt->execute([$senderId]);
        } else {
            // Employee reads admin's messages: sender='admin', receiver=employee
            $stmt = $pdo->prepare("UPDATE hrm_messages SET is_read = 1 WHERE sender_id = 'admin' AND receiver_id = ? AND is_read = 0");
            $stmt->execute([$user['id']]);
        }
        
        respond(200, ['success' => true]);
    }

    respond(404, ['error' => 'API PHP chưa hỗ trợ endpoint này.', 'path' => $path]);
} catch (Throwable $e) {
    respond(500, ['error' => $e->getMessage()]);
}
