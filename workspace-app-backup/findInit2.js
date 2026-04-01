const fs = require('fs');
const content = fs.readFileSync('c:\\Users\\PC\\Test Antigravity\\workspace-app\\script.js', 'utf8');
const lines = content.split('\n');
// Search for await loadState()
lines.forEach((l, i) => {
    if (l.includes('loadState') || l.includes('applySettings') || l.includes('renderCalendar') || l.includes('renderBoardTabs') || l.includes('defaultTab')) {
        console.log((i+1) + ': ' + l.trim());
    }
});
