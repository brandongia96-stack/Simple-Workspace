const fs = require('fs');
const targetFile = 'c:\\Users\\PC\\Test Antigravity\\workspace-app\\script.js';
let content = fs.readFileSync(targetFile, 'utf8');

const regexRender = /<h4[^>]*>\\$\\{note\\.title \\|\\| 'Untitled Note'\\}<\\/h4>/;
const replaceRender = `<h4 id="list-item-title-\${note.id}" style="margin:0; font-size:14px; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width: 200px;">\${note.title || 'Untitled Note'}</h4>`;

const regexRender2 = /<p style="margin:0; font-size:12px;([^>]*)>\\$\\{plainBody \\|\\| '\\.\\.\\.'\\}<\\/p>/;
const replaceRender2 = `<p id="list-item-body-\${note.id}" style="margin:0; font-size:12px;$1>\${plainBody || '...'}</p>`;

const regexRender3 = /<div style="font-size:11px; color:var\(--text-muted\);">\\$\\{dateStr\\}<\\/div>/;
const replaceRender3 = `<div id="list-item-date-\${note.id}" style="font-size:11px; color:var(--text-muted);">\${dateStr}</div>`;

const regexUpdate = /const dateEl = document\.getElementById\('active-note-date'\);\s*if \(dateEl\) dateEl\.innerText = 'Last updated: ' \+ d\.toLocaleDateString\(\) \+ ' ' \+ d\.toLocaleTimeString\(\[\], \{hour: '2-digit', minute:'2-digit'\}\);/;
const replaceUpdate = `const dateEl = document.getElementById('active-note-date');
        if (dateEl) dateEl.innerText = 'Last updated: ' + d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
        
        const listTitleEl = document.getElementById('list-item-title-' + n.id);
        if (listTitleEl) listTitleEl.innerText = n.title || 'Untitled Note';
        const listBodyEl = document.getElementById('list-item-body-' + n.id);
        if (listBodyEl) listBodyEl.innerText = n.body.replace(/<[^>]+>/g, ' ').substring(0, 60) || '...';
        const listDateEl = document.getElementById('list-item-date-' + n.id);
        if (listDateEl) listDateEl.innerText = d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});`;

let changed = false;
if (content.match(regexRender)) { content = content.replace(regexRender, replaceRender); changed = true; }
if (content.match(regexRender2)) { content = content.replace(regexRender2, replaceRender2); changed = true; }
if (content.match(regexRender3)) { content = content.replace(regexRender3, replaceRender3); changed = true; }
if (content.match(regexUpdate)) { content = content.replace(regexUpdate, replaceUpdate); changed = true; }

if (changed) {
    fs.writeFileSync(targetFile, content, 'utf8');
    console.log('Applied live update logic');
} else {
    console.log('Regex did not match');
}
