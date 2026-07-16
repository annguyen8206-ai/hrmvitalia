const fs = require('fs');

// ─── FIX 1: wifi.css — summer-badge contrast + light theme fixes ───
{
    let css = fs.readFileSync('public/wifi.css', 'utf8');
    const addition = `
/* ── LIGHT THEME: summer-badge & wifi checkin contrast fixes ── */
.summer-badge {
  background:
    linear-gradient(135deg, rgba(255, 209, 102, 0.18), rgba(20, 152, 173, 0.08)) !important;
  border-color: rgba(255, 180, 60, 0.38) !important;
}

.summer-badge span {
  color: #a05c00 !important;
  font-weight: 900;
}

.summer-badge strong {
  color: #0c4a5c !important;
  font-size: 16px;
  font-weight: 800;
}
/* ────────────────────────────────────────────────── */
`;
    if (!css.includes('LIGHT THEME: summer-badge')) {
        css += addition;
        fs.writeFileSync('public/wifi.css', css, 'utf8');
        console.log('Fixed: public/wifi.css');
    } else {
        console.log('Already fixed: public/wifi.css');
    }
}

// ─── FIX 2: styles.css — input color-scheme + org-member-list .org-card ───
{
    const files = ['public/styles.css', 'hrm-upload-ready-20260615/styles.css'];
    const addition = `
/* ── LIGHT THEME: input color-scheme + org member dark card fix ── */

/* Fix browser date/month/time pickers showing dark UI */
input[type="date"],
input[type="month"],
input[type="time"],
input,
select,
textarea {
  color-scheme: light !important;
  color: #10233f !important;
  background: #ffffff !important;
  border-color: rgba(20, 152, 173, 0.22) !important;
}

input[type="date"]::-webkit-calendar-picker-indicator,
input[type="month"]::-webkit-calendar-picker-indicator,
input[type="time"]::-webkit-calendar-picker-indicator {
  filter: none !important;
  opacity: 0.7 !important;
}

input::placeholder, textarea::placeholder {
  color: #7a8fa3 !important;
}

/* Fix org member name cards (dark gray boxes in org chart) */
.org-member-list .org-card,
.org-member-list .org-card:nth-child(odd),
.org-member-list .org-card:nth-child(even) {
  background: linear-gradient(180deg, #ffffff, #f4fbfb) !important;
  color: #10233f !important;
  border-color: rgba(20, 152, 173, 0.18) !important;
  box-shadow: 0 4px 14px rgba(20, 152, 173, 0.07) !important;
}

/* Fix mobile org member cards */
@media (max-width: 1024px) {
  .org-member-list .org-card {
    background: #ffffff !important;
    color: #10233f !important;
    border-color: rgba(20, 152, 173, 0.18) !important;
  }

  input[type="date"],
  input[type="month"],
  input[type="time"],
  input,
  select,
  textarea {
    color-scheme: light !important;
    color: #10233f !important;
    background: #ffffff !important;
    border-color: rgba(20, 152, 173, 0.22) !important;
  }
}
/* ─────────────────────────────────────────────────────── */
`;
    for (const f of files) {
        if (!fs.existsSync(f)) { console.log('NOT FOUND: ' + f); continue; }
        let css = fs.readFileSync(f, 'utf8');
        if (!css.includes('LIGHT THEME: input color-scheme')) {
            css += addition;
            fs.writeFileSync(f, css, 'utf8');
            console.log('Fixed: ' + f);
        } else {
            console.log('Already fixed: ' + f);
        }
    }
}

// ─── FIX 3: Copy wifi.css to hrm-upload-ready ───
{
    const src = fs.readFileSync('public/wifi.css', 'utf8');
    fs.writeFileSync('hrm-upload-ready-20260615/wifi.css', src, 'utf8');
    console.log('Copied wifi.css to hrm-upload-ready-20260615/');
}
