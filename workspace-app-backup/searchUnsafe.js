const fs = require('fs');
const content = fs.readFileSync('c:\\Users\\PC\\Test Antigravity\\workspace-app\\script.js', 'utf8');
const lines = content.split('\\n');
lines.forEach((l, i) => {
    if (l.match(/appState\.[a-zA-Z]+\.(filter|forEach|map|find|push|unshift|findIndex|splice)/) || l.match(/appState\.[a-zA-Z]+\[/)) {
        if (!l.match(/\|\|\s*\[\]/)) {
            console.log((i+1) + ': ' + l.trim());
        }
    }
});
