const fs = require('fs');

// --- 1. Patch server.js ---
let server = fs.readFileSync('server.js', 'utf8');
const singleEvalServer = `
    if (pathname === "/api/evaluation-single") {
      if (!hasRole(tokenUser, ["hr_admin", "hr_staff", "director"])) return send(res, 403, { error: "Bạn không có quyền tạo đánh giá." });
      const month = body.month || new Date().toISOString().slice(0, 7);
      const employeeId = body.employeeId;
      if (!employeeId) return send(res, 400, { error: "Chưa chọn nhân viên." });
      
      const emp = db.employees.find(e => e.id === employeeId);
      if (!emp) return send(res, 404, { error: "Không tìm thấy nhân viên." });
      if (emp.status === "Đã nghỉ việc") return send(res, 400, { error: "Nhân viên đã nghỉ việc." });
      if (!emp.jobChecklist || emp.jobChecklist.length === 0) return send(res, 400, { error: "Nhân viên này chưa được thiết lập checklist công việc." });
      
      // Find or create cycle
      let cycle = (db.evaluationCycles || []).find(c => c.month === month);
      if (!cycle) {
        cycle = { id: idFor("EVC"), month, status: "OPEN", createdAt: new Date().toISOString() };
        if (!db.evaluationCycles) db.evaluationCycles = [];
        db.evaluationCycles.unshift(cycle);
      }
      
      // Check if already exists
      const existing = (db.performanceEvaluations || []).find(e => e.employeeId === employeeId && e.month === month);
      if (existing) return send(res, 400, { error: "Nhân viên này đã có phiếu đánh giá trong tháng " + month });
      
      db.performanceEvaluations.unshift({
        id: idFor("PEV"),
        employeeId: emp.id,
        cycleId: cycle.id,
        month: cycle.month,
        status: "PENDING_EMPLOYEE",
        checklistScores: emp.jobChecklist.map(t => ({ taskId: t.id, taskName: t.task, weight: Number(t.weight) || 0, employeeScore: 0, managerScore: 0 })),
        employeeTotalScore: 0,
        managerTotalScore: 0,
        finalScore: 0,
        systemRemark: "",
        managerId: null,
        createdAt: new Date().toISOString()
      });
      
      db.auditLogs.unshift({ id: idFor("LOG"), action: "EVALUATION_SINGLE_CREATED", targetId: emp.id, actorId: tokenUser?.id, actorRole: tokenUser?.role, createdAt: new Date().toISOString() });
      await writeDb(db);
      return send(res, 200, { success: true });
    }
`;

// Insert after evaluation-cycles
if (!server.includes('pathname === "/api/evaluation-single"')) {
    server = server.replace(
        'if (pathname === "/api/performance-evaluations/self") {', 
        singleEvalServer + '\n    if (pathname === "/api/performance-evaluations/self") {'
    );
    fs.writeFileSync('server.js', server, 'utf8');
}

// --- 2. Patch app.php ---
let appPhp = fs.readFileSync('public/api/app.php', 'utf8');
const singleEvalPhp = `
    if ($method === 'POST' && $path === '/api/evaluation-single') {
        if (!has_role($tokenUser, ['hr_admin', 'hr_staff', 'director'])) respond(403, ['error' => 'Bạn không có quyền tạo đánh giá.']);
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
            array_unshift($db['evaluationCycles'], $cycle);
        }
        
        foreach ($db['performanceEvaluations'] ?? [] as $e) {
            if ($e['employeeId'] === $employeeId && $e['month'] === $month) {
                respond(400, ['error' => 'Nhân viên này đã có phiếu đánh giá trong tháng ' . $month]);
            }
        }
        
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
        
        array_unshift($db['auditLogs'], ['id' => id_for('LOG'), 'action' => 'EVALUATION_SINGLE_CREATED', 'targetId' => $emp['id'], 'actorId' => $tokenUser['id'] ?? '', 'actorRole' => $tokenUser['role'] ?? '', 'createdAt' => date('c')]);
        write_state($pdo, $table, $db);
        respond(200, ['success' => true]);
    }
`;

if (!appPhp.includes('$path === \'/api/evaluation-single\'')) {
    appPhp = appPhp.replace(
        "if ($method === 'POST' && $path === '/api/performance-evaluations/self') {",
        singleEvalPhp + "\n    if ($method === 'POST' && $path === '/api/performance-evaluations/self') {"
    );
    fs.writeFileSync('public/api/app.php', appPhp, 'utf8');
}

// --- 3. Patch index.html ---
let html = fs.readFileSync('public/index.html', 'utf8');

const oldHtmlHeader = `<div class="panel view-header">
          <div class="view-header-row">
            <h2>Đánh giá Năng lực</h2>
            <button class="primary eval-hr-only" id="btnCreateEvaluationCycle">+ Tạo đợt đánh giá mới</button>
          </div>
        </div>`;

const newHtmlHeader = `<div class="view-header-row" style="margin-bottom: 24px;">
          <div>
             <!-- Removed redundant h2 since it's in the top bar -->
          </div>
          <div style="display: flex; gap: 8px;">
            <button class="ghost eval-hr-only" id="btnCreateSingleEvaluation">+ Tạo cho 1 NV</button>
            <button class="primary eval-hr-only" id="btnCreateEvaluationCycle">+ Tạo đợt hàng loạt</button>
          </div>
        </div>`;

html = html.replace(oldHtmlHeader, newHtmlHeader);
fs.writeFileSync('public/index.html', html, 'utf8');


// --- 4. Patch app.js ---
let appJs = fs.readFileSync('public/app.js', 'utf8');

const jsAction = `
$("#btnCreateSingleEvaluation") && $("#btnCreateSingleEvaluation").addEventListener("click", () => {
  const code = prompt("Nhập mã nhân viên (VD: NV001) để tạo phiếu đánh giá riêng:");
  if (!code) return;
  const emp = state.data.employees.find(e => e.code.toUpperCase() === code.toUpperCase());
  if (!emp) return alert("Không tìm thấy mã nhân viên này!");
  if (!confirm(\`Tạo phiếu đánh giá năng lực cho \${emp.fullName} trong tháng này?\`)) return;
  
  api.post("/api/evaluation-single", { employeeId: emp.id }).then(() => {
    toast("Đã tạo phiếu đánh giá");
    fetchData().then(() => renderEvaluations());
  }).catch(err => alert(err.message));
});
`;

if (!appJs.includes('btnCreateSingleEvaluation')) {
    appJs = appJs.replace(
        '$("#btnCreateEvaluationCycle") && $("#btnCreateEvaluationCycle").addEventListener("click", () => {',
        jsAction + '\n$("#btnCreateEvaluationCycle") && $("#btnCreateEvaluationCycle").addEventListener("click", () => {'
    );
    fs.writeFileSync('public/app.js', appJs, 'utf8');
}

console.log('Patch complete.');
