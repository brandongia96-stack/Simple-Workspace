const fs = require('fs');
let s = fs.readFileSync('c:\\Users\\PC\\Test Antigravity\\workspace-app\\script.js', 'utf8');
if (s.includes('replace(/\\\\n/g')) {
    s = s.replace(/replace\(\/\\\\n\/g/g, 'replace(/\\\\n/g');
    fs.writeFileSync('c:\\Users\\PC\\Test Antigravity\\workspace-app\\script.js', s);
    console.log('Fixed double backslash in regex');
} else {
    console.log('No double backslash found in regex');
}
