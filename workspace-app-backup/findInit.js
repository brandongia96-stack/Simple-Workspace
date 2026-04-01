const fs = require('fs');
const content = fs.readFileSync('c:\\Users\\PC\\Test Antigravity\\workspace-app\\script.js', 'utf8');
const lines = content.split('\\n');
let start = lines.findIndex(l => l.includes('function init()') || l.includes('async function init('));
if (start !== -1) {
    console.log(lines.slice(start, start + 30).join('\\n'));
} else {
    console.log("Not found");
}
