const fs = require('fs');
let c = fs.readFileSync('public/api/app.php', 'utf8');

c = c.split("array_unshift($db['evaluationCycles'], $cycle);").join("if (!isset($db['evaluationCycles'])) $db['evaluationCycles'] = [];\n        array_unshift($db['evaluationCycles'], $cycle);");
c = c.split("array_unshift($db['performanceEvaluations'], $eval);").join("if (!isset($db['performanceEvaluations'])) $db['performanceEvaluations'] = [];\n            array_unshift($db['performanceEvaluations'], $eval);");

fs.writeFileSync('public/api/app.php', c, 'utf8');
console.log('Fixed PHP unshift');
