const fs = require('fs');
const txt = fs.readFileSync('c:\\Users\\PC\\Test Antigravity\\workspace-app\\script.js', 'utf8');
const lines = txt.split(/\\r?\\n/);
lines.forEach((l, i) => { if (l.includes('renderNotes')) console.log((i+1) + ': ' + l.trim()); });
