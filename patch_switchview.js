const fs = require('fs');
let c = fs.readFileSync('public/app.js', 'utf8');
// Add renderEvaluations call inside switchView, right before closing brace
const target = '  $("#pageTitle").textContent = titles[view] || "Sơ đồ tổ chức";\n}';
const replacement = '  $("#pageTitle").textContent = titles[view] || "Sơ đồ tổ chức";\n  if (view === "evaluations") renderEvaluations();\n}';
if (c.includes(target)) {
  c = c.replace(target, replacement);
  fs.writeFileSync('public/app.js', c, 'utf8');
  console.log('Done - patched switchView');
} else {
  console.log('Target not found, trying alternative...');
  // try with ASCII fallback
  const idx = c.indexOf('titles[view] ||');
  if (idx !== -1) {
    const nlAfter = c.indexOf('\n}', idx);
    if (nlAfter !== -1) {
      c = c.slice(0, nlAfter + 1) + '  if (view === "evaluations") renderEvaluations();\n' + c.slice(nlAfter + 1);
      fs.writeFileSync('public/app.js', c, 'utf8');
      console.log('Done - patched via index');
    }
  }
}
