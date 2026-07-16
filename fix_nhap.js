const fs = require('fs');

function addMapping(file) {
    if (!fs.existsSync(file)) return;
    let text = fs.readFileSync(file, 'utf8');
    
    // PHP
    text = text.split("'Nháºp' => 'Nháp',").join("'NhÃ¡p' => 'Nháp',\n        'Nháºp' => 'Nháp',");
    
    // JS
    text = text.split('"Nháºp": "Nháp",').join('"NhÃ¡p": "Nháp",\n    "Nháºp": "Nháp",');
    
    fs.writeFileSync(file, text, 'utf8');
    console.log('Added mapping to ' + file);
}

addMapping('public/api/app.php');
addMapping('public/app.js');
addMapping('hrm-upload-ready-20260615/api/app.php');
addMapping('hrm-upload-ready-20260615/app.js');
