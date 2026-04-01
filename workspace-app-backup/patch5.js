const fs = require('fs');
const path = require('path');

function patch(file, find, replace) {
    let src = fs.readFileSync(file, 'utf8');
    const srcLF = src.replace(/\r\n/g, '\n');
    const findLF = find.replace(/\r\n/g, '\n');
    if (!srcLF.includes(findLF)) {
        console.error(`❌  NOT FOUND in ${path.basename(file)}:\n${findLF.slice(0,120)}`);
        return false;
    }
    const replaced = srcLF.replace(findLF, replace.replace(/\r\n/g, '\n'));
    fs.writeFileSync(file, replaced.replace(/\r?\n/g, '\r\n'), 'utf8');
    console.log(`✅  Patched ${path.basename(file)}`);
    return true;
}

const HTML = path.join(__dirname, 'index.html');
const JS   = path.join(__dirname, 'script.js');

patch(HTML,
`                        <div style="display:flex; align-items:center; gap:4px; cursor:pointer;" onclick="this.querySelector('.color-option').click()">
                            <div class="color-option selected" data-color="#4285f4" style="background-color: #4285f4; margin:0;"></div>
                            <span style="font-size:12px; color:var(--text-secondary);">Blue</span>
                        </div>
                        <div style="display:flex; align-items:center; gap:4px; cursor:pointer;" onclick="this.querySelector('.color-option').click()">
                            <div class="color-option" data-color="#ea4335" style="background-color: #ea4335; margin:0;"></div>
                            <span style="font-size:12px; color:var(--text-secondary);">Red</span>
                        </div>
                        <div style="display:flex; align-items:center; gap:4px; cursor:pointer;" onclick="this.querySelector('.color-option').click()">
                            <div class="color-option" data-color="#fbbc04" style="background-color: #fbbc04; margin:0;"></div>
                            <span style="font-size:12px; color:var(--text-secondary);">Yellow</span>
                        </div>
                        <div style="display:flex; align-items:center; gap:4px; cursor:pointer;" onclick="this.querySelector('.color-option').click()">
                            <div class="color-option" data-color="#34a853" style="background-color: #34a853; margin:0;"></div>
                            <span style="font-size:12px; color:var(--text-secondary);">Green</span>
                        </div>
                        <div style="display:flex; align-items:center; gap:4px; cursor:pointer;" onclick="this.querySelector('.color-option').click()">
                            <div class="color-option" data-color="#9aa0a6" style="background-color: #9aa0a6; margin:0;"></div>
                            <span style="font-size:12px; color:var(--text-secondary);">Grey</span>
                        </div>
                        <div style="display:flex; align-items:center; gap:4px; cursor:pointer;" onclick="this.querySelector('.color-option').click()">
                            <div class="color-option" data-color="#9334e6" style="background-color: #9334e6; margin:0;"></div>
                            <span style="font-size:12px; color:var(--text-primary); font-weight:500;">Task Link (Purple)</span>
                        </div>`,
`                        <div style="display:flex; align-items:center; gap:4px; cursor:pointer;" onclick="this.querySelector('.color-option').click()">
                            <div class="color-option selected" data-color="#4285f4" style="background-color: #4285f4; margin:0;"></div>
                            <span class="color-label-text" data-color="#4285f4" ondblclick="renameColorLabel(event, this, '#4285f4')" title="Nhấn đúp để đổi tên" style="font-size:12px; color:var(--text-secondary);">Blue</span>
                        </div>
                        <div style="display:flex; align-items:center; gap:4px; cursor:pointer;" onclick="this.querySelector('.color-option').click()">
                            <div class="color-option" data-color="#ea4335" style="background-color: #ea4335; margin:0;"></div>
                            <span class="color-label-text" data-color="#ea4335" ondblclick="renameColorLabel(event, this, '#ea4335')" title="Nhấn đúp để đổi tên" style="font-size:12px; color:var(--text-secondary);">Red</span>
                        </div>
                        <div style="display:flex; align-items:center; gap:4px; cursor:pointer;" onclick="this.querySelector('.color-option').click()">
                            <div class="color-option" data-color="#fbbc04" style="background-color: #fbbc04; margin:0;"></div>
                            <span class="color-label-text" data-color="#fbbc04" ondblclick="renameColorLabel(event, this, '#fbbc04')" title="Nhấn đúp để đổi tên" style="font-size:12px; color:var(--text-secondary);">Yellow</span>
                        </div>
                        <div style="display:flex; align-items:center; gap:4px; cursor:pointer;" onclick="this.querySelector('.color-option').click()">
                            <div class="color-option" data-color="#34a853" style="background-color: #34a853; margin:0;"></div>
                            <span class="color-label-text" data-color="#34a853" ondblclick="renameColorLabel(event, this, '#34a853')" title="Nhấn đúp để đổi tên" style="font-size:12px; color:var(--text-secondary);">Green</span>
                        </div>
                        <div style="display:flex; align-items:center; gap:4px; cursor:pointer;" onclick="this.querySelector('.color-option').click()">
                            <div class="color-option" data-color="#9aa0a6" style="background-color: #9aa0a6; margin:0;"></div>
                            <span class="color-label-text" data-color="#9aa0a6" ondblclick="renameColorLabel(event, this, '#9aa0a6')" title="Nhấn đúp để đổi tên" style="font-size:12px; color:var(--text-secondary);">Grey</span>
                        </div>
                        <div style="display:flex; align-items:center; gap:4px; cursor:pointer;" onclick="this.querySelector('.color-option').click()">
                            <div class="color-option" data-color="#9334e6" style="background-color: #9334e6; margin:0;"></div>
                            <span class="color-label-text" data-color="#9334e6" ondblclick="renameColorLabel(event, this, '#9334e6')" title="Nhấn đúp để đổi tên" style="font-size:12px; color:var(--text-primary); font-weight:500;">Task Link (Purple)</span>
                        </div>`
);

patch(JS,
`function getSelectedEventColor() {
    const sel = document.querySelector('.color-option.selected');
    return sel ? sel.getAttribute('data-color') : '#4285f4';
}`,
`function getSelectedEventColor() {
    const sel = document.querySelector('.color-option.selected');
    return sel ? sel.getAttribute('data-color') : '#4285f4';
}

function renameColorLabel(e, el, color) {
    if (e) e.stopPropagation();
    const currentName = el.textContent;
    const newName = prompt("Nhập tên mới cho nhãn màu này:", currentName);
    if (newName !== null && newName.trim() !== '') {
        if (!appState.calendarColorNames) appState.calendarColorNames = {};
        appState.calendarColorNames[color] = newName.trim();
        saveState();
        updateColorLabels();
    }
}

function updateColorLabels() {
    if (!appState.calendarColorNames) return;
    const labels = document.querySelectorAll('.color-label-text');
    labels.forEach(lbl => {
        const c = lbl.getAttribute('data-color');
        if (appState.calendarColorNames[c]) {
            lbl.textContent = appState.calendarColorNames[c];
        }
    });
}`
);

patch(JS,
`    applySettings();
    switchTranslateMode('google'); // init translate tab`,
`    applySettings();
    updateColorLabels();
    switchTranslateMode('google'); // init translate tab`
);

console.log('Done 5');
