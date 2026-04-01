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
                        </div>`,
`                        <div style="display:flex; align-items:center; gap:4px; cursor:pointer;" onclick="this.querySelector('.color-option').click()" ondblclick="renameColorLabel(event, this, '#4285f4')" title="Nhấn đúp để đổi tên">
                            <div class="color-option selected" data-color="#4285f4" style="background-color: #4285f4; margin:0; pointer-events:none;"></div>
                            <span class="color-label-text" data-color="#4285f4" style="font-size:12px; color:var(--text-secondary); pointer-events:none;">Blue</span>
                        </div>
                        <div style="display:flex; align-items:center; gap:4px; cursor:pointer;" onclick="this.querySelector('.color-option').click()" ondblclick="renameColorLabel(event, this, '#ea4335')" title="Nhấn đúp để đổi tên">
                            <div class="color-option" data-color="#ea4335" style="background-color: #ea4335; margin:0; pointer-events:none;"></div>
                            <span class="color-label-text" data-color="#ea4335" style="font-size:12px; color:var(--text-secondary); pointer-events:none;">Red</span>
                        </div>
                        <div style="display:flex; align-items:center; gap:4px; cursor:pointer;" onclick="this.querySelector('.color-option').click()" ondblclick="renameColorLabel(event, this, '#fbbc04')" title="Nhấn đúp để đổi tên">
                            <div class="color-option" data-color="#fbbc04" style="background-color: #fbbc04; margin:0; pointer-events:none;"></div>
                            <span class="color-label-text" data-color="#fbbc04" style="font-size:12px; color:var(--text-secondary); pointer-events:none;">Yellow</span>
                        </div>
                        <div style="display:flex; align-items:center; gap:4px; cursor:pointer;" onclick="this.querySelector('.color-option').click()" ondblclick="renameColorLabel(event, this, '#34a853')" title="Nhấn đúp để đổi tên">
                            <div class="color-option" data-color="#34a853" style="background-color: #34a853; margin:0; pointer-events:none;"></div>
                            <span class="color-label-text" data-color="#34a853" style="font-size:12px; color:var(--text-secondary); pointer-events:none;">Green</span>
                        </div>
                        <div style="display:flex; align-items:center; gap:4px; cursor:pointer;" onclick="this.querySelector('.color-option').click()" ondblclick="renameColorLabel(event, this, '#9aa0a6')" title="Nhấn đúp để đổi tên">
                            <div class="color-option" data-color="#9aa0a6" style="background-color: #9aa0a6; margin:0; pointer-events:none;"></div>
                            <span class="color-label-text" data-color="#9aa0a6" style="font-size:12px; color:var(--text-secondary); pointer-events:none;">Grey</span>
                        </div>
                        <div style="display:flex; align-items:center; gap:4px; cursor:pointer;" onclick="this.querySelector('.color-option').click()" ondblclick="renameColorLabel(event, this, '#9334e6')" title="Nhấn đúp để đổi tên">
                            <div class="color-option" data-color="#9334e6" style="background-color: #9334e6; margin:0; pointer-events:none;"></div>
                            <span class="color-label-text" data-color="#9334e6" style="font-size:12px; color:var(--text-primary); font-weight:500; pointer-events:none;">Task Link (Purple)</span>
                        </div>`
);

patch(JS,
`function renameColorLabel(e, el, color) {
    if (e) e.stopPropagation();
    const currentName = el.textContent;`,
`function renameColorLabel(e, el, color) {
    if (e) e.stopPropagation();
    const spanEl = el.querySelector ? (el.querySelector('.color-label-text') || el) : el;
    const currentName = spanEl.textContent;`
);

console.log('Done 6');
