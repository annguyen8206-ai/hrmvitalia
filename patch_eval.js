const fs = require("fs");
let content = fs.readFileSync("public/app.js", "utf8");

content = content.replace("dashboard: \"Tổng quan hệ thống\",", "dashboard: \"Tổng quan hệ thống\",\n  evaluations: \"Đánh giá Năng lực\",");
// actually let's just replace the exact titles string in English/utf8
content = content.replace(/dashboard: ".*?",/g, match => match + "\n  evaluations: \"Đánh giá Năng lực\",");

// Add "evaluations" to views arrays
content = content.replace(/views: \[(.*?)\]/g, (match, p1) => {
  if (!p1.includes("\"evaluations\"")) {
    return `views: [${p1}, "evaluations"]`;
  }
  return match;
});

// Add renderEvaluations to render()
content = content.replace(/renderEmployeeDetail\(\);/, "renderEmployeeDetail();\n  renderEvaluations();");

// Add new functions at the end of the file
const newFuncs = `

window.editJobChecklist = function(id) {
  const emp = state.data.employees.find(e => e.id === id);
  if (!emp) return;
  const currentText = (emp.jobChecklist || []).map(t => \`\${t.task}|\${t.weight}\`).join("\\n");
  const input = prompt(\`Nhập checklist công việc cho \${emp.fullName}.\\nMỗi dòng 1 công việc theo định dạng: Tên công việc|Trọng số (%)\\nVí dụ:\\nLập trình Frontend|40\\nLập trình Backend|60\`, currentText);
  if (input === null) return;
  
  const newChecklist = input.split("\\n").map(line => line.trim()).filter(Boolean).map(line => {
    const parts = line.split("|");
    return { id: "CHK" + Math.random().toString(36).substr(2, 6), task: parts[0].trim(), weight: Number(parts[1]) || 0 };
  });
  
  const total = newChecklist.reduce((sum, t) => sum + t.weight, 0);
  if (total !== 100 && newChecklist.length > 0) {
    if (!confirm(\`Tổng trọng số là \${total}%, không phải 100%. Bạn có chắc chắn muốn lưu không?\`)) return;
  }
  
  api.put(\`/api/employees/\${id}\`, { jobChecklist: newChecklist }).then(res => {
    toast("Cập nhật checklist thành công");
    fetchData().then(() => {
       renderEmployeeDetail(state.data.employees.find(e => e.id === id));
    });
  }).catch(err => alert(err.message));
};

function renderEvaluations() {
  if (state.activeRole === "hr_admin" || state.activeRole === "hr_staff" || state.activeRole === "director") {
    $("#btnCreateEvaluationCycle").style.display = "block";
  } else {
    $("#btnCreateEvaluationCycle").style.display = "none";
  }
  
  const myEval = (state.data.performanceEvaluations || []).filter(e => e.employeeId === state.currentUser?.id);
  const managerEval = (state.data.performanceEvaluations || []).filter(e => e.status === "PENDING_MANAGER" && canManageEmployee(e.employeeId) && e.employeeId !== state.currentUser?.id);
  
  $("#myEvaluationsTable").innerHTML = \`
    <thead><tr><th>Tháng</th><th>Trạng thái</th><th>Điểm NV</th><th>Điểm QL</th><th>Kết quả</th><th>Thao tác</th></tr></thead>
    <tbody>
      \${myEval.length ? myEval.map(e => \`
        <tr>
          <td>\${e.month}</td>
          <td>\${evalStatusBadge(e.status)}</td>
          <td>\${e.employeeTotalScore ? e.employeeTotalScore.toFixed(1) : ''}</td>
          <td>\${e.managerTotalScore ? e.managerTotalScore.toFixed(1) : ''}</td>
          <td>\${e.finalScore ? \`<strong>\${e.finalScore.toFixed(1)}</strong> (\${e.systemRemark})\` : ''}</td>
          <td><button class="ghost" onclick="openEvaluationModal('\${e.id}')">\${e.status === "PENDING_EMPLOYEE" ? "Tự đánh giá" : "Xem"}</button></td>
        </tr>
      \`).join("") : '<tr><td colspan="6">Không có đợt đánh giá nào.</td></tr>'}
    </tbody>
  \`;
  
  if (managerEval.length > 0) {
    $("#managerEvaluationsSection").style.display = "block";
    $("#managerEvaluationsTable").innerHTML = \`
      <thead><tr><th>Nhân viên</th><th>Tháng</th><th>Trạng thái</th><th>Điểm NV</th><th>Thao tác</th></tr></thead>
      <tbody>
        \${managerEval.map(e => {
          const emp = state.data.employees.find(em => em.id === e.employeeId);
          return \`
          <tr>
            <td>\${emp ? emp.fullName : e.employeeId}</td>
            <td>\${e.month}</td>
            <td>\${evalStatusBadge(e.status)}</td>
            <td>\${e.employeeTotalScore ? e.employeeTotalScore.toFixed(1) : ''}</td>
            <td><button class="ghost" onclick="openEvaluationModal('\${e.id}')">Đánh giá</button></td>
          </tr>
          \`;
        }).join("")}
      </tbody>
    \`;
  } else {
    $("#managerEvaluationsSection").style.display = "none";
  }
}

function evalStatusBadge(status) {
  if (status === "PENDING_EMPLOYEE") return badge("Chờ tự đánh giá", "warn");
  if (status === "PENDING_MANAGER") return badge("Chờ QL duyệt", "warn");
  if (status === "COMPLETED") return badge("Hoàn tất", "ok");
  return badge(status, "neutral");
}

window.openEvaluationModal = function(id) {
  const evaluation = (state.data.performanceEvaluations || []).find(e => e.id === id);
  if (!evaluation) return;
  const isSelf = evaluation.employeeId === state.currentUser?.id;
  const canEvaluate = (isSelf && evaluation.status === "PENDING_EMPLOYEE") || (!isSelf && evaluation.status === "PENDING_MANAGER" && canManageEmployee(evaluation.employeeId));
  const isCompleted = evaluation.status === "COMPLETED";
  
  $("#evaluationIdInput").value = evaluation.id;
  const emp = state.data.employees.find(e => e.id === evaluation.employeeId);
  $("#evaluationModalTitle").textContent = \`Đánh giá Năng lực - \${evaluation.month}\`;
  $("#evaluationModalMeta").textContent = emp ? emp.fullName : "";
  
  let html = \`<table class="table">
    <thead><tr>
      <th>Công việc</th>
      <th style="width:80px; text-align:center;">Trọng số</th>
      <th style="width:100px; text-align:center;">Điểm NV (1-10)</th>
      <th style="width:100px; text-align:center;">Điểm QL (1-10)</th>
    </tr></thead>
    <tbody>
  \`;
  
  evaluation.checklistScores.forEach((item, index) => {
    html += \`<tr>
      <td>\${item.taskName}</td>
      <td style="text-align:center;">\${item.weight}%</td>
      <td style="text-align:center;">
        \${(isSelf && canEvaluate) ? \`<input type="number" name="empScore_\${item.taskId}" min="1" max="10" step="0.5" value="\${item.employeeScore || ''}" required style="width: 70px;">\` : (item.employeeScore || '-')}
      </td>
      <td style="text-align:center;">
        \${(!isSelf && canEvaluate) ? \`<input type="number" name="mgrScore_\${item.taskId}" min="1" max="10" step="0.5" value="\${item.managerScore || ''}" required style="width: 70px;">\` : (item.managerScore || '-')}
      </td>
    </tr>\`;
  });
  
  html += \`</tbody></table>\`;
  $("#evaluationChecklistContainer").innerHTML = html;
  
  if (isCompleted || (!isSelf && evaluation.status === "PENDING_MANAGER")) {
    $("#evaluationResultSection").style.display = "block";
    $("#evalResEmp").textContent = evaluation.employeeTotalScore ? evaluation.employeeTotalScore.toFixed(1) : '0';
    $("#evalResMgr").textContent = evaluation.managerTotalScore ? evaluation.managerTotalScore.toFixed(1) : '0';
    $("#evalResFinal").textContent = evaluation.finalScore ? evaluation.finalScore.toFixed(1) : '0';
    $("#evalResRemark").textContent = evaluation.systemRemark || 'Chưa đánh giá';
  } else {
    $("#evaluationResultSection").style.display = "none";
  }
  
  $("#submitEvaluationBtn").style.display = canEvaluate ? "inline-block" : "none";
  $("#evaluationModal").hidden = false;
};

$("#closeEvaluationModal") && $("#closeEvaluationModal").addEventListener("click", () => {
  $("#evaluationModal").hidden = true;
});

$("#evaluationForm") && $("#evaluationForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const evaluationId = $("#evaluationIdInput").value;
  const evaluation = (state.data.performanceEvaluations || []).find(ev => ev.id === evaluationId);
  const isSelf = evaluation.employeeId === state.currentUser?.id;
  const endpoint = isSelf ? "/api/performance-evaluations/self" : "/api/performance-evaluations/manager";
  const prefix = isSelf ? "empScore_" : "mgrScore_";
  
  const scores = [];
  const formData = new FormData(e.target);
  for (let [key, value] of formData.entries()) {
    if (key.startsWith(prefix)) {
      scores.push({ taskId: key.replace(prefix, ""), score: Number(value) });
    }
  }
  
  api.post(endpoint, { evaluationId, scores }).then(res => {
    toast("Nộp đánh giá thành công");
    $("#evaluationModal").hidden = true;
    fetchData().then(() => renderEvaluations());
  }).catch(err => alert(err.message));
});

$("#btnCreateEvaluationCycle") && $("#btnCreateEvaluationCycle").addEventListener("click", () => {
  if (!confirm("Tạo đợt đánh giá năng lực cho tháng này cho tất cả nhân viên?")) return;
  api.post("/api/evaluation-cycles", {}).then(() => {
    toast("Đã tạo đợt đánh giá mới");
    fetchData().then(() => renderEvaluations());
  }).catch(err => alert(err.message));
});

`;

if (!content.includes("window.openEvaluationModal = function")) {
  fs.writeFileSync("public/app.js", content + newFuncs);
}
