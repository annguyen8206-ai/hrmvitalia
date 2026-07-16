const fs = require('fs');

const newOverrides = `

/* ============================================================
   LIGHT THEME FINAL FIXES — overrides dark remnants
   ============================================================ */

/* 1. Employee Action Menu buttons (Nhập vai, Nghỉ phép, Tăng ca, Thông báo) */
.employee-action-menu button {
  background: linear-gradient(180deg, #ffffff 0%, #f0fbfa 100%) !important;
  color: #10233f !important;
  border-color: rgba(20, 152, 173, 0.20) !important;
  box-shadow: 0 6px 20px rgba(20, 152, 173, 0.10) !important;
}

.employee-action-menu button:hover {
  background: linear-gradient(135deg, rgba(20, 152, 173, 0.08), rgba(34, 199, 169, 0.06)) !important;
  border-color: rgba(20, 152, 173, 0.35) !important;
  transform: translateY(-2px);
  box-shadow: 0 10px 28px rgba(20, 152, 173, 0.18) !important;
}

.employee-action-menu strong {
  color: #0f5f70 !important;
}

.employee-action-menu span {
  color: #637083 !important;
}

/* 2. Page tabs (Bảng tin nội bộ) */
.page-tabs {
  background: rgba(240, 251, 250, 0.92) !important;
  border-color: rgba(20, 152, 173, 0.20) !important;
}

.page-tabs button {
  color: #637083 !important;
  background: transparent !important;
}

.page-tabs button.active {
  color: #ffffff !important;
  background: linear-gradient(135deg, #1498ad, #22c7a9) !important;
}

/* 3. Wifi checkin summer-badge */
.summer-badge {
  background: linear-gradient(135deg, rgba(255, 209, 102, 0.14), rgba(20, 152, 173, 0.08)) !important;
  border-color: rgba(255, 209, 102, 0.30) !important;
}

.summer-badge strong {
  color: #0f5f70 !important;
}

.summer-badge span {
  color: #b7791f !important;
}

/* 4. Login page logo — remove dark box behind logo */
.login-logo,
.login-card img,
.login-box img,
.login img {
  background: transparent !important;
  box-shadow: none !important;
}

/* 5. Brand logo on sidebar — always transparent bg */
.brand-logo,
.sidebar .brand-logo,
.nav-header .brand-logo {
  background: transparent !important;
  box-shadow: none !important;
  border-radius: 0 !important;
  padding: 0 !important;
}

/* 6. Heading color on all light pages */
h1, h2, h3,
.panel h2, .panel h3,
.panel-head h2,
.card h3,
.employee-hero h2,
.org-card h3,
.org-unit-head h3,
.modal-card h2,
#pageTitle {
  color: #0f5f70 !important;
}

/* 7. Panel head fix */
.panel-head {
  background: linear-gradient(180deg, rgba(20, 152, 173, 0.04), rgba(255, 255, 255, 0)) !important;
  border-bottom-color: rgba(20, 152, 173, 0.12) !important;
}

/* 8. Employee record alternating rows */
.employee-record:nth-child(even),
#employeeTable.employee-card-table tbody tr:nth-child(even) {
  background: rgba(20, 152, 173, 0.03) !important;
}

/* 9. Org even cards */
.org-card:nth-child(even) {
  background: linear-gradient(135deg, #f3fbfa, #f8fffe) !important;
}

/* 10. Mobile overrides (consistent with desktop) */
@media (max-width: 1024px) {
  .employee-action-menu button {
    background: linear-gradient(180deg, #ffffff 0%, #f0fbfa 100%) !important;
    color: #10233f !important;
    border-color: rgba(20, 152, 173, 0.20) !important;
  }

  .employee-action-menu button:hover {
    background: rgba(20, 152, 173, 0.06) !important;
    border-color: rgba(20, 152, 173, 0.30) !important;
  }

  .employee-action-menu strong {
    color: #0f5f70 !important;
  }

  .employee-action-menu span {
    color: #637083 !important;
  }

  .page-tabs {
    background: rgba(240, 251, 250, 0.92) !important;
    border-color: rgba(20, 152, 173, 0.20) !important;
  }

  .page-tabs button { color: #637083 !important; }
  .page-tabs button.active {
    color: #fff !important;
    background: linear-gradient(135deg, #1498ad, #22c7a9) !important;
  }

  .summer-badge strong { color: #0f5f70 !important; }
  .summer-badge span { color: #b7791f !important; }
  .summer-badge {
    background: linear-gradient(135deg, rgba(255, 209, 102, 0.14), rgba(20, 152, 173, 0.08)) !important;
    border-color: rgba(255, 209, 102, 0.30) !important;
  }

  h1, h2, h3, .panel h2, .panel-head h2, .panel h3, #pageTitle {
    color: #0f5f70 !important;
  }
}
/* ============================================================ */
`;

function appendToFile(file) {
    if (!fs.existsSync(file)) {
        console.log('NOT FOUND: ' + file);
        return;
    }
    let css = fs.readFileSync(file, 'utf8');
    // Remove old "OVERRIDES FOR LIGHT THEME FIXES" block if present
    css = css.replace(/\n\/\* --- OVERRIDES FOR LIGHT THEME FIXES --- \*\/[\s\S]*?\/\* Inputs in dark cards fix \*\/[\s\S]*?\}\n/g, '');
    css += newOverrides;
    fs.writeFileSync(file, css, 'utf8');
    console.log('Updated: ' + file);
}

appendToFile('public/styles.css');
appendToFile('hrm-upload-ready-20260615/styles.css');
