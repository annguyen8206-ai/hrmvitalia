const fs = require('fs');
let c = fs.readFileSync('public/app.js', 'utf8');

// Fix 1: state.activeRole -> state.role in renderEvaluations
c = c.replace(
  'if (state.activeRole === "hr_admin" || state.activeRole === "hr_staff" || state.activeRole === "director") {',
  'if (state.role === "hr_admin" || state.role === "hr_staff" || state.role === "director") {'
);

// Fix 2: state.currentUser?.id -> state.actorId  (HR admin has no actorId in employees list, use user.id)
c = c.replace(
  'const myEval = (state.data.performanceEvaluations || []).filter(e => e.employeeId === state.currentUser?.id);',
  'const myEval = (state.data.performanceEvaluations || []).filter(e => e.employeeId === (state.actorId || user.id));'
);
c = c.replace(
  'const managerEval = (state.data.performanceEvaluations || []).filter(e => e.status === "PENDING_MANAGER" && canManageEmployee(e.employeeId) && e.employeeId !== state.currentUser?.id);',
  'const managerEval = (state.data.performanceEvaluations || []).filter(e => e.status === "PENDING_MANAGER" && canManageEmployee(e.employeeId) && e.employeeId !== (state.actorId || user.id));'
);

// Fix 3: state.currentUser?.id in openEvaluationModal
c = c.replace(/evaluation\.employeeId === state\.currentUser\?\.id/g, 'evaluation.employeeId === (state.actorId || user.id)');

fs.writeFileSync('public/app.js', c, 'utf8');
console.log('Done - fixed state.role and state.actorId references');
