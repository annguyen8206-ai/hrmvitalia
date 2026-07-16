const fs = require('fs');

const fix = [
  '',
  '/* -- MOBILE TOPBAR: hide img.brand-logo, use ::before icon only -- */',
  '@media (max-width: 760px) {',
  '  .topbar .brand-logo,',
  '  .topbar img.brand-logo {',
  '    display: none !important;',
  '  }',
  '',
  '  .topbar > div:first-child {',
  '    padding-left: 56px !important;',
  '  }',
  '',
  '  .topbar > div:first-child::before {',
  '    content: "" !important;',
  '    width: 46px !important;',
  '    height: 46px !important;',
  '    border-radius: 12px !important;',
  '    background-color: #ffffff !important;',
  "    background-image: url('/vitalia_logo_chu-den.png') !important;",
  '    background-size: 80% auto !important;',
  '    background-position: center !important;',
  '    background-repeat: no-repeat !important;',
  '    border: 1px solid rgba(20, 152, 173, 0.22) !important;',
  '    box-shadow: 0 6px 18px rgba(20, 152, 173, 0.14) !important;',
  '    font-size: 0 !important;',
  '  }',
  '}',
  '/* ----------------------------------------- */',
  '',
].join('\n');

const files = ['public/styles.css', 'hrm-upload-ready-20260615/styles.css'];

for (const f of files) {
    if (!fs.existsSync(f)) { console.log('NOT FOUND: ' + f); continue; }
    let css = fs.readFileSync(f, 'utf8');
    if (!css.includes('MOBILE TOPBAR: hide img.brand-logo')) {
        css += fix;
        fs.writeFileSync(f, css, 'utf8');
        console.log('Fixed: ' + f);
    } else {
        console.log('Already fixed: ' + f);
    }
}

// Copy wifi.css
const wifiSrc = fs.readFileSync('public/wifi.css', 'utf8');
fs.writeFileSync('hrm-upload-ready-20260615/wifi.css', wifiSrc, 'utf8');
console.log('Copied wifi.css to hrm-upload-ready-20260615/');

// Verify
let css = fs.readFileSync('public/styles.css', 'utf8');
console.log(css.includes('MOBILE TOPBAR: hide img.brand-logo') ? 'OK: mobile topbar fix present' : 'MISSING');
