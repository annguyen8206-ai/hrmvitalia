const fs = require('fs');
let c = fs.readFileSync('public/app.js', 'utf8');

// Replace button show/hide logic: toggle class on the evaluations section
const oldBtn = `  if (state.role === "hr_admin" || state.role === "hr_staff" || state.role === "director") {
    $("#btnCreateEvaluationCycle").style.display = "block";
  } else {
    $("#btnCreateEvaluationCycle").style.display = "none";
  }`;

const newBtn = `  const evalSection = document.getElementById("evaluations");
  const canCreateEval = ["hr_admin", "hr_staff", "director"].includes(state.role);
  if (evalSection) evalSection.classList.toggle("eval-hr-visible", canCreateEval);`;

if (c.includes(oldBtn)) {
  c = c.replace(oldBtn, newBtn);
  fs.writeFileSync('public/app.js', c, 'utf8');
  console.log('Done - fixed renderEvaluations button visibility');
} else {
  console.log('Target not found - checking partial...');
  if (c.includes('$("#btnCreateEvaluationCycle").style.display')) {
    console.log('Found inline style reference');
  }
}
