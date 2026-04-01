const fs = require('fs');
const filePath = 'c:\\Users\\PC\\Test Antigravity\\workspace-app\\script.js';
let content = fs.readFileSync(filePath, 'utf8');

// Fix 1: null-safe boardItems.forEach in init
const old1 = `    appState.boardItems.forEach(i => { if(i.z > highestZ) highestZ = i.z; });`;
const new1 = `    (appState.boardItems || []).forEach(i => { if(i.z > highestZ) highestZ = i.z; });`;

// Fix 2: clean up the init — remove redundant individual renders since switchTab now handles them,
// but keep renderQuickApps, renderSearchHistory, and the board-specific ones
const old2 = `    renderBoardTabs();\r\n    renderQuickApps();\r\n    renderCalendar();\r\n    renderNotesList();\r\n    renderTasks();`;
const new2 = `    renderBoardTabs();\r\n    renderQuickApps();\r\n    renderSearchHistory();`;

let changed = 0;
if (content.includes(old1)) { content = content.replace(old1, new1); changed++; console.log('Fix 1 applied'); }
else console.log('Fix 1 not found');

// Check if we already have redundant renders duplicated after switchTab
// Just patch the boardItems null-safety - most important
fs.writeFileSync(filePath, content, 'utf8');
console.log(`Done. ${changed} changes applied`);
