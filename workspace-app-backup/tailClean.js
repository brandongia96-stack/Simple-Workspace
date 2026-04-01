const fs = require('fs');
const content = fs.readFileSync('c:\\Users\\PC\\Test Antigravity\\workspace-app\\script.js', 'utf8');
const lines = content.replace(/\\r/g, '').trim().split('\\n').slice(-50);
console.log(lines.join('\\n'));
