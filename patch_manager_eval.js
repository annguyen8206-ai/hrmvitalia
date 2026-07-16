const fs = require('fs');

let php = fs.readFileSync('public/api/app.php', 'utf8');

const phpCycleOriginal = `
    if ($method === 'POST' && $path === '/api/evaluation-cycles') {
        if (!has_role($tokenUser, ['hr_admin', 'hr_staff', 'director'])) respond(403, ['error' => 'Bạn không có quyền tạo đợt đánh giá.']);
        $month = $body['month'] ?? date('Y-m');
        foreach ($db['evaluationCycles'] ?? [] as $c) {
            if ($c['month'] === $month) respond(400, ['error' => 'Đợt đánh giá cho tháng này đã tồn tại.']);
        }
        $cycle = ['id' => id_for('EVC'), 'month' => $month, 'status' => 'OPEN', 'createdAt' => date('c')];
        if (!isset($db['evaluationCycles'])) $db['evaluationCycles'] = [];
        array_unshift($db['evaluationCycles'], $cycle);
        
        foreach ($db['employees'] as $emp) {
            if (($emp['status'] ?? '') === 'Đã nghỉ việc') continue;
            $checklist = $emp['jobChecklist'] ?? [];
            if (empty($checklist)) continue;
`;

const phpCycleNew = `
    if ($method === 'POST' && $path === '/api/evaluation-cycles') {
        if (!has_role($tokenUser, ['hr_admin', 'hr_staff', 'director', 'manager'])) respond(403, ['error' => 'Bạn không có quyền tạo đợt đánh giá.']);
        $month = $body['month'] ?? date('Y-m');
        $isManager = has_role($tokenUser, ['manager']) && !has_role($tokenUser, ['hr_admin', 'hr_staff', 'director']);
        $scopedIds = $isManager ? array_flip(scoped_employee_ids($db, $tokenUser)) : [];
        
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
`;

php = php.replace(phpCycleOriginal.trim(), phpCycleNew.trim());

const phpSingleOriginal = `
    if ($method === 'POST' && $path === '/api/evaluation-single') {
        if (!has_role($tokenUser, ['hr_admin', 'hr_staff', 'director'])) respond(403, ['error' => 'Bạn không có quyền tạo đánh giá.']);
        $month = $body['month'] ?? date('Y-m');
`;

const phpSingleNew = `
    if ($method === 'POST' && $path === '/api/evaluation-single') {
        if (!has_role($tokenUser, ['hr_admin', 'hr_staff', 'director', 'manager'])) respond(403, ['error' => 'Bạn không có quyền tạo đánh giá.']);
        $isManager = has_role($tokenUser, ['manager']) && !has_role($tokenUser, ['hr_admin', 'hr_staff', 'director']);
        $month = $body['month'] ?? date('Y-m');
`;

php = php.replace(phpSingleOriginal.trim(), phpSingleNew.trim());

// Also need to check scoped access in single evaluation
const phpSingleScopeCheck = `
        $emp = null;
        foreach ($db['employees'] as $e) {
            if ($e['id'] === $employeeId) { $emp = $e; break; }
        }
        if (!$emp) respond(400, ['error' => 'Nhân viên không tồn tại.']);
`;

const phpSingleScopeCheckNew = `
        $emp = null;
        foreach ($db['employees'] as $e) {
            if ($e['id'] === $employeeId) { $emp = $e; break; }
        }
        if (!$emp) respond(400, ['error' => 'Nhân viên không tồn tại.']);
        if ($isManager && !in_array($emp['id'], scoped_employee_ids($db, $tokenUser), true)) respond(403, ['error' => 'Bạn không quản lý nhân viên này.']);
`;

php = php.replace(phpSingleScopeCheck.trim(), phpSingleScopeCheckNew.trim());

fs.writeFileSync('public/api/app.php', php, 'utf8');

// NOW UPDATE SERVER.JS
let js = fs.readFileSync('server.js', 'utf8');

// Replace evaluation-cycles in server.js
// We don't have to be super strict with server.js since it's just for local dev, but let's try to update it safely if possible
const jsCycleOld = `
    app.post("/api/evaluation-cycles", async (req, res) => {
      const tokenUser = authenticate(req);
      if (!hasRole(tokenUser, ["hr_admin", "hr_staff", "director"])) return send(res, 403, { error: "Bạn không có quyền tạo đợt đánh giá." });
      
      const month = req.body.month || new Date().toISOString().slice(0, 7);
      if (db.evaluationCycles.some(c => c.month === month)) {
        return send(res, 400, { error: "Đợt đánh giá cho tháng này đã tồn tại." });
      }
      
      const cycle = { id: idFor("EVC"), month, status: "OPEN", createdAt: new Date().toISOString() };
      db.evaluationCycles.unshift(cycle);
      
      // Auto generate evaluations for all active employees
      for (const emp of db.employees) {
        if (emp.status === "Đã nghỉ việc") continue;
        if (!emp.jobChecklist || emp.jobChecklist.length === 0) continue; // No checklist, no evaluation
`;

const jsCycleNew = `
    app.post("/api/evaluation-cycles", async (req, res) => {
      const tokenUser = authenticate(req);
      if (!hasRole(tokenUser, ["hr_admin", "hr_staff", "director", "manager"])) return send(res, 403, { error: "Bạn không có quyền tạo đợt đánh giá." });
      
      const isManager = hasRole(tokenUser, ["manager"]) && !hasRole(tokenUser, ["hr_admin", "hr_staff", "director"]);
      const scopedIds = isManager ? scopedEmployeeIds(db, tokenUser) : [];
      
      const month = req.body.month || new Date().toISOString().slice(0, 7);
      let cycle = db.evaluationCycles.find(c => c.month === month);
      
      if (!cycle) {
        cycle = { id: idFor("EVC"), month, status: "OPEN", createdAt: new Date().toISOString() };
        db.evaluationCycles.unshift(cycle);
      }
      
      const existingEvals = new Set(db.performanceEvaluations.filter(e => e.cycleId === cycle.id).map(e => e.employeeId));
      
      // Auto generate evaluations
      for (const emp of db.employees) {
        if (emp.status === "Đã nghỉ việc") continue;
        if (isManager && !scopedIds.includes(emp.id)) continue;
        if (existingEvals.has(emp.id)) continue;
        if (!emp.jobChecklist || emp.jobChecklist.length === 0) continue; // No checklist, no evaluation
`;

if (js.includes('app.post("/api/evaluation-cycles"')) {
    js = js.replace(jsCycleOld.trim(), jsCycleNew.trim());
}

fs.writeFileSync('server.js', js, 'utf8');

console.log('Success');
