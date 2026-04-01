const fs = require('fs');
const filePath = 'c:\\Users\\PC\\Test Antigravity\\workspace-app\\script.js';
let content = fs.readFileSync(filePath, 'utf8');

const oldBlock = `    // Persist current tab so refresh restores it\r\n    try { sessionStorage.setItem('wp_active_tab', tabId); } catch(e) {}\r\n}`;

const newBlock = `    // Persist current tab so refresh restores it\r\n    try { sessionStorage.setItem('wp_active_tab', tabId); } catch(e) {}\r\n\r\n    // Trigger tab-specific renders so content is never blank on first visit\r\n    switch(tabId) {\r\n        case 'calendar':\r\n            if (typeof renderCalendar === 'function') renderCalendar();\r\n            break;\r\n        case 'notes':\r\n            if (typeof renderNotesList === 'function') renderNotesList();\r\n            break;\r\n        case 'tasks':\r\n            if (typeof renderTasks === 'function') renderTasks();\r\n            break;\r\n        case 'board':\r\n            if (typeof renderBoardTabs === 'function') renderBoardTabs();\r\n            if (typeof renderBoard === 'function') renderBoard();\r\n            break;\r\n        case 'quick-tools':\r\n            if (typeof renderQuickApps === 'function') renderQuickApps();\r\n            if (typeof renderMiniCalendar === 'function') renderMiniCalendar();\r\n            break;\r\n        case 'translate':\r\n            if (typeof renderTranslateHistory === 'function') renderTranslateHistory();\r\n            break;\r\n    }\r\n    if (typeof renderIcons === 'function') renderIcons();\r\n}`;

if (content.includes(oldBlock)) {
    content = content.replace(oldBlock, newBlock);
    fs.writeFileSync(filePath, content, 'utf8');
    console.log('SUCCESS: switchTab patched with render calls');
} else {
    // Try with just \n
    const oldBlock2 = `    // Persist current tab so refresh restores it\n    try { sessionStorage.setItem('wp_active_tab', tabId); } catch(e) {}\n}`;
    if (content.includes(oldBlock2)) {
        const newBlock2 = newBlock.replace(/\r\n/g, '\n');
        content = content.replace(oldBlock2, newBlock2);
        fs.writeFileSync(filePath, content, 'utf8');
        console.log('SUCCESS (LF): switchTab patched');
    } else {
        console.log('FAILED: block not found');
        // Show context around line 154
        const lines = content.split('\n');
        for (let i = 148; i < 158; i++) {
            console.log((i+1) + ': ' + JSON.stringify(lines[i]));
        }
    }
}
