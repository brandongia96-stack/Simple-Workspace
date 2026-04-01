const fs = require('fs');
const targetFile = 'c:\\Users\\PC\\Test Antigravity\\workspace-app\\script.js';
let content = fs.readFileSync(targetFile, 'utf8');
if (content.includes('renderNotesgrid')) {
    content = content.replace(/renderNotesgrid/g, 'renderNotesList');
    fs.writeFileSync(targetFile, content, 'utf8');
    console.log('Replaced renderNotesgrid with renderNotesList');
} else {
    console.log('No renderNotesgrid found');
}
