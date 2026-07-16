const fs = require('fs');

const overrides = `
/* --- OVERRIDES FOR LIGHT THEME FIXES --- */

/* 1. Fix Brand Logo Background */
.brand-logo {
  background: transparent !important;
  box-shadow: none !important;
  border-radius: 0 !important;
  padding: 0 !important;
}

/* 2. Fix Employee Cards */
.employee-record,
.employee-record:nth-child(odd),
.employee-record:nth-child(even),
#employeeTable.employee-card-table tr,
#employeeTable.employee-card-table tbody tr:nth-child(odd),
#employeeTable.employee-card-table tbody tr:nth-child(even),
#leaveTable tr,
#leaveTable tbody tr:nth-child(even) {
  background: var(--panel) !important;
  color: var(--text) !important;
  border-color: var(--line) !important;
}

.employee-record:hover,
#employeeTable.employee-card-table tbody tr:hover {
  background: rgba(20, 152, 173, 0.04) !important;
}

.employee-identity strong,
.employee-kv,
.employee-kv b + *,
#employeeTable.employee-card-table td[data-label],
.org-unit-head h3,
.org-board > .org-unit-head h3 {
  color: var(--text) !important;
}

/* 3. Fix Org Unit Cards */
.org-unit, .org-card {
  background: var(--panel) !important;
  color: var(--text) !important;
  border-color: var(--line) !important;
}

.org-board > .org-unit-head span {
  color: var(--amber) !important;
}

.org-board > .org-unit-head p {
  color: var(--muted) !important;
}

/* 4. Fix Mobile Backgrounds */
@media (max-width: 1024px) {
  .employee-notice,
  .org-unit,
  .org-card,
  .contract-card,
  .payroll-action-card,
  .employee-record,
  #employeeTable.employee-card-table tr {
    background: var(--panel) !important;
  }
}

/* 5. Fix Headings Color (Blue instead of dark) */
h1, h2, h3, .panel h2, .panel h3, .card h3, .employee-hero h2, .org-card h3, .modal-card h2, .org-unit-head h3 {
  color: var(--blue) !important;
}

/* 6. General text colors inside the cards */
.org-card p,
.org-card dt,
.employee-kv small {
  color: var(--muted) !important;
}

.employee-identity span:not(.employee-code) {
  color: var(--muted) !important;
}

/* Inputs in dark cards fix */
.employee-record input, .employee-record select {
  color: var(--text);
  background: rgba(0,0,0,0.05);
  border-color: rgba(0,0,0,0.1);
}
`;

function appendCss(file) {
    if (!fs.existsSync(file)) return;
    let css = fs.readFileSync(file, 'utf8');
    if (!css.includes('/* --- OVERRIDES FOR LIGHT THEME FIXES --- */')) {
        css += '\n' + overrides + '\n';
        fs.writeFileSync(file, css, 'utf8');
        console.log('Appended overrides to ' + file);
    } else {
        console.log('Overrides already present in ' + file);
    }
}

appendCss('public/styles.css');
appendCss('hrm-upload-ready-20260615/styles.css');
