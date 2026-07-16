const fs = require("fs");
let content = fs.readFileSync("public/api/app.php", "utf8");

// Add array keys
content = content.replace("'allowanceTypes','insurancePolicies','paidHolidays']", "'allowanceTypes','insurancePolicies','paidHolidays','evaluationCycles','performanceEvaluations']");

// Add to scopedBootstrap
// find "'auditLogs' => is_system_admin($tokenUser) ? array_slice($db['auditLogs'], 0, 30) : [],"
const scopedFind = "'auditLogs' => is_system_admin($tokenUser) ? array_slice($db['auditLogs'], 0, 30) : [],";
const scopedReplace = scopedFind + `
        'evaluationCycles' => $db['evaluationCycles'] ?? [],
        'performanceEvaluations' => array_values(array_filter($db['performanceEvaluations'] ?? [], function($item) use ($employeeIds, $actor, $canSeeHrData) {
            return in_array($item['employeeId'], $employeeIds, true) || ($actor && ($item['managerId'] ?? '') === $actor['id']) || $canSeeHrData;
        })),`;
content = content.replace(scopedFind, scopedReplace);

// Add normalizeEmployeePayload jobChecklist
const normalizeFind = "'probationStartDate' => $cfg['probationStartDate'],";
const normalizeReplace = normalizeFind + `
        'jobChecklist' => is_array($body['jobChecklist'] ?? null) ? $body['jobChecklist'] : [],`;
content = content.replace(normalizeFind, normalizeReplace);

// Add POST endpoints for evaluation before api/login
const phpEndpoints = `
    if ($method === 'POST' && $path === '/api/evaluation-cycles') {
        if (!has_role($tokenUser, ['hr_admin', 'hr_staff', 'director'])) respond(403, ['error' => 'Bạn không có quyền tạo đợt đánh giá.']);
        $month = $body['month'] ?? date('Y-m');
        foreach ($db['evaluationCycles'] ?? [] as $c) {
            if ($c['month'] === $month) respond(400, ['error' => 'Đợt đánh giá cho tháng này đã tồn tại.']);
        }
        $cycle = ['id' => id_for('EVC'), 'month' => $month, 'status' => 'OPEN', 'createdAt' => date('c')];
        array_unshift($db['evaluationCycles'], $cycle);
        
        foreach ($db['employees'] as $emp) {
            if (($emp['status'] ?? '') === 'Đã nghỉ việc') continue;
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
            array_unshift($db['performanceEvaluations'], $eval);
        }
        
        array_unshift($db['auditLogs'], ['id' => id_for('LOG'), 'action' => 'EVALUATION_CYCLE_CREATED', 'actorId' => $tokenUser['id'] ?? '', 'actorRole' => $tokenUser['role'] ?? '', 'createdAt' => date('c')]);
        write_state($pdo, $table, $db);
        respond(200, ['success' => true, 'cycle' => $cycle]);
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
        
        if ($evaluation['employeeId'] !== ($tokenUser['id'] ?? '')) respond(403, ['error' => 'Chỉ nhân viên mới được tự đánh giá.']);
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
        
        if (!has_role($tokenUser, ['hr_admin', 'hr_staff', 'manager', 'director'])) respond(403, ['error' => 'Bạn không có quyền đánh giá.']);
        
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
        
        $evaluation['finalScore'] = ($evaluation['managerTotalScore'] * 0.6) + (($evaluation['employeeTotalScore'] ?? 0) * 0.4);
        
        if ($evaluation['finalScore'] >= 9) $evaluation['systemRemark'] = 'Xuất sắc';
        elseif ($evaluation['finalScore'] >= 7) $evaluation['systemRemark'] = 'Tốt';
        elseif ($evaluation['finalScore'] >= 5) $evaluation['systemRemark'] = 'Đạt';
        else $evaluation['systemRemark'] = 'Cần cải thiện';
        
        $evaluation['managerId'] = $tokenUser['id'] ?? '';
        $evaluation['status'] = 'COMPLETED';
        $evaluation['updatedAt'] = date('c');
        write_state($pdo, $table, $db);
        respond(200, ['success' => true, 'evaluation' => $evaluation]);
    }
`;

content = content.replace("if ($method === 'POST' && $path === '/api/login') {", phpEndpoints + "\n    if ($method === 'POST' && $path === '/api/login') {");

fs.writeFileSync("public/api/app.php", content, "utf8");
