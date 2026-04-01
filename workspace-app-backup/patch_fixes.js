const fs = require('fs');
const path = require('path');

// ── helpers ────────────────────────────────────────────────────────────────
function patch(file, find, replace) {
    let src = fs.readFileSync(file, 'utf8');
    // normalise to LF for matching, then restore CRLF
    const srcLF = src.replace(/\r\n/g, '\n');
    const findLF = find.replace(/\r\n/g, '\n');
    if (!srcLF.includes(findLF)) {
        console.error(`❌  NOT FOUND in ${path.basename(file)}:\n${findLF.slice(0,120)}`);
        return false;
    }
    const replaced = srcLF.replace(findLF, replace.replace(/\r\n/g, '\n'));
    // write back with original line endings
    fs.writeFileSync(file, replaced.replace(/\r?\n/g, '\r\n'), 'utf8');
    console.log(`✅  Patched ${path.basename(file)}`);
    return true;
}

const SCRIPT = path.join(__dirname, 'script.js');
const HTML   = path.join(__dirname, 'index.html');
const CSS    = path.join(__dirname, 'style.css');

// ══════════════════════════════════════════════════════════════════
// 1. loadState — restore boardItems from active board after load
// ══════════════════════════════════════════════════════════════════
patch(SCRIPT,
`        // Also merge any localStorage data as secondary fallback
        appState = {
            ...appState,
            ...stored,
            adminSettings: { ...appState.adminSettings, ...(stored.adminSettings || {}) }
        };
        // Sync localStorage with server data
        try { localStorage.setItem(LS_KEY, JSON.stringify(appState)); } catch(e) {}
        return;`,
`        // Merge server state into appState
        appState = {
            ...appState,
            ...stored,
            adminSettings: { ...appState.adminSettings, ...(stored.adminSettings || {}) }
        };
        // Restore boardItems from active board to keep working buffer in sync
        if (appState.boards && appState.boards.length > 0 && appState.activeBoardId) {
            const _ab = appState.boards.find(b => b.id === appState.activeBoardId);
            if (_ab && _ab.items) appState.boardItems = JSON.parse(JSON.stringify(_ab.items));
        }
        // Sync localStorage with server data
        try { localStorage.setItem(LS_KEY, JSON.stringify(appState)); } catch(e) {}
        return;`
);

// ══════════════════════════════════════════════════════════════════
// 2. saveState — sync board items BEFORE persisting
// ══════════════════════════════════════════════════════════════════
patch(SCRIPT,
`function saveState() {
    // Sync active board items into boards array BEFORE saving (prevents board data loss on tab switch)
    if (appState.boards && appState.activeBoardId) {
        const cb = appState.boards.find(b => b.id === appState.activeBoardId);
        if (cb) cb.items = JSON.parse(JSON.stringify(appState.boardItems || []));
    }

    // Always save to localStorage immediately (synchronous backup)
    try { localStorage.setItem(LS_KEY, JSON.stringify(appState)); } catch(e) {}`,
// already applied? use original text as fallback
`ALREADY_APPLIED_SKIP`
);

// Try original text for saveState if not already patched
let scriptSrc = fs.readFileSync(SCRIPT,'utf8').replace(/\r\n/g,'\n');
if (!scriptSrc.includes('// Sync active board items into boards array BEFORE saving')) {
    patch(SCRIPT,
`function saveState() {
    // Always save to localStorage immediately (synchronous backup)
    try { localStorage.setItem(LS_KEY, JSON.stringify(appState)); } catch(e) {}`,
`function saveState() {
    // Sync active board items into boards array BEFORE saving (prevents data loss on tab switch)
    if (appState.boards && appState.activeBoardId) {
        const _cb = appState.boards.find(b => b.id === appState.activeBoardId);
        if (_cb) _cb.items = JSON.parse(JSON.stringify(appState.boardItems || []));
    }

    // Always save to localStorage immediately (synchronous backup)
    try { localStorage.setItem(LS_KEY, JSON.stringify(appState)); } catch(e) {}`
    );
}

// ══════════════════════════════════════════════════════════════════
// 3. Board wheel zoom — add stopPropagation + disable transition
// ══════════════════════════════════════════════════════════════════
patch(SCRIPT,
`    // Zooming
    canvas.addEventListener('wheel', (e) => {
        e.preventDefault();
        const zAmount = e.deltaY > 0 ? 0.9 : 1.1; // scroll down = zoom out
        const newZoom = boardZoom * zAmount;
        if (newZoom < 0.15 || newZoom > 20) return;
        const rect = canvas.getBoundingClientRect();
        // Mouse absolute position relative to canvas top-left
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        
        // Pan adjusting formula: keeps \`mx, my\` visually at the same point under the cursor
        boardPanX = mx - (mx - boardPanX) * (newZoom / boardZoom);
        boardPanY = my - (my - boardPanY) * (newZoom / boardZoom);
        boardZoom = newZoom;
        
        applyBoardTransform();
    }, { passive: false });`,
`    // Zooming — scroll wheel zooms in/out centred on the cursor
    canvas.addEventListener('wheel', (e) => {
        e.preventDefault();
        e.stopPropagation();

        // Disable CSS transition during zoom for immediate visual feedback
        const _contentEl = document.getElementById('canvas-content');
        if (_contentEl) _contentEl.style.transition = 'none';

        const zAmount = e.deltaY > 0 ? 0.9 : 1.1; // scroll down = zoom out
        const newZoom = boardZoom * zAmount;
        if (newZoom < 0.15 || newZoom > 20) return;
        const rect = canvas.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;

        // Keep the point under cursor visually stable
        boardPanX = mx - (mx - boardPanX) * (newZoom / boardZoom);
        boardPanY = my - (my - boardPanY) * (newZoom / boardZoom);
        boardZoom = newZoom;

        applyBoardTransform();

        // Re-enable transition after wheel gesture settles
        clearTimeout(canvas._zoomEndTimer);
        canvas._zoomEndTimer = setTimeout(() => {
            if (_contentEl) _contentEl.style.transition = 'transform 0.05s linear';
        }, 200);
    }, { passive: false });`
);

// ══════════════════════════════════════════════════════════════════
// 4. renderPasswords — show URL field with open-link button
// ══════════════════════════════════════════════════════════════════
// find the renderPasswords filtered.forEach block and replace rendering logic
scriptSrc = fs.readFileSync(SCRIPT,'utf8').replace(/\r\n/g,'\n');
const pwdForEachOld = `    filtered.forEach(p => {
        const item = document.createElement('div');
        item.style.padding = '8px 12px';
        item.style.border = '1px solid var(--border-color)';
        item.style.borderRadius = '8px';
        item.style.display = 'flex';
        item.style.justifyContent = 'space-between';
        item.style.alignItems = 'center';
        item.style.background = 'var(--bg-body)';
        
        let userInfo = p.user ? \`<div style="font-size: 11px; color: var(--text-muted);">\${p.user}</div>\` : '';
        item.innerHTML = \`
            <div style="flex:1; overflow:hidden;">
                <div style="font-weight: 500; font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--text-primary);">\${p.title}</div>
                \${userInfo}
            </div>
            <div style="display:flex; margin-left:8px; gap:4px">
                <button class="btn btn-secondary border" title="Copy User" onclick="copyPwdField('\${p.user.replace(/'/g, \"\\\\'\")}', 'Username')" style="padding: 4px 6px; height: 26px; display:inline-flex; align-items:center; justify-content:center;"><i data-lucide="user" style="width:14px;height:14px;"></i></button>
                <button class="btn btn-primary" title="Copy Pass" onclick="copyPwdField('\${p.pass.replace(/'/g, \"\\\\'\")}', 'Password')" style="padding: 4px 6px; height: 26px; display:inline-flex; align-items:center; justify-content:center;"><i data-lucide="copy" style="width:14px;height:14px;"></i></button>
                <button class="btn btn-secondary border text-danger" title="Delete" onclick="deletePassword('\${p.id}')" style="padding: 4px 6px; height: 26px; display:inline-flex; align-items:center; justify-content:center;"><i data-lucide="trash-2" style="width:14px;height:14px;"></i></button>
            </div>
        \`;
        list.appendChild(item);
    });`;

if (scriptSrc.includes(pwdForEachOld)) {
    const pwdForEachNew = `    filtered.forEach(p => {
        const _su = (p.user||'').replace(/'/g,"\\\\'");
        const _sp = (p.pass||'').replace(/'/g,"\\\\'");
        const _url = p.url || '';
        const _urlDisplay = _url.replace(/^https?:\\/\\//,'').split('/')[0];
        const _urlHtml = _url
            ? \`<a href="\${_url}" target="_blank" style="font-size:11px;color:var(--primary-color);display:block;text-decoration:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:200px;" title="\${_url}" onclick="event.stopPropagation()">\${_urlDisplay}</a>\`
            : '';
        const _userHtml = p.user ? \`<div style="font-size:11px;color:var(--text-muted);">\${p.user}</div>\` : '';
        const _openBtn = _url ? \`<button class="btn btn-secondary border" title="Open" onclick="window.open('\${_url.replace(/'/g,\\"\\\\\\'\\")}','_blank')" style="padding:4px 6px;height:26px;display:inline-flex;align-items:center;justify-content:center;"><i data-lucide="external-link" style="width:14px;height:14px;"></i></button>\` : '';

        const item = document.createElement('div');
        item.style.cssText = 'padding:8px 12px;border:1px solid var(--border-color);border-radius:8px;display:flex;justify-content:space-between;align-items:center;background:var(--bg-body);gap:8px;';
        item.innerHTML = \`
            <div style="flex:1;overflow:hidden;min-width:0;">
                <div style="font-weight:600;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--text-primary);">\${p.title}</div>
                \${_userHtml}\${_urlHtml}
            </div>
            <div style="display:flex;flex-shrink:0;gap:4px;">
                \${_openBtn}
                <button class="btn btn-secondary border" title="Copy Username" onclick="copyPwdField('\${_su}','Username')" style="padding:4px 6px;height:26px;display:inline-flex;align-items:center;justify-content:center;"><i data-lucide="user" style="width:14px;height:14px;"></i></button>
                <button class="btn btn-primary" title="Copy Password" onclick="copyPwdField('\${_sp}','Password')" style="padding:4px 6px;height:26px;display:inline-flex;align-items:center;justify-content:center;"><i data-lucide="copy" style="width:14px;height:14px;"></i></button>
                <button class="btn btn-secondary border" title="Edit" onclick="editPassword('\${p.id}')" style="padding:4px 6px;height:26px;display:inline-flex;align-items:center;justify-content:center;"><i data-lucide="pencil" style="width:14px;height:14px;"></i></button>
                <button class="btn btn-secondary border text-danger" title="Delete" onclick="deletePassword('\${p.id}')" style="padding:4px 6px;height:26px;display:inline-flex;align-items:center;justify-content:center;"><i data-lucide="trash-2" style="width:14px;height:14px;"></i></button>
            </div>
        \`;
        list.appendChild(item);
    });`;
    let src2 = fs.readFileSync(SCRIPT,'utf8').replace(/\r\n/g,'\n');
    fs.writeFileSync(SCRIPT, src2.replace(pwdForEachOld, pwdForEachNew).replace(/\r?\n/g,'\r\n'), 'utf8');
    console.log('✅  Patched renderPasswords forEach (URL column)');
} else {
    console.log('ℹ️  renderPasswords forEach: already patched or not found — skipping');
}

// ══════════════════════════════════════════════════════════════════
// 5. editPassword function — add after renderPasswords closing brace
// ══════════════════════════════════════════════════════════════════
scriptSrc = fs.readFileSync(SCRIPT,'utf8').replace(/\r\n/g,'\n');
if (!scriptSrc.includes('function editPassword(id)')) {
    patch(SCRIPT,
`    renderIcons();
}

function copyPwdField(text, type) {`,
`    renderIcons();
}

function editPassword(id) {
    if (!appState.passwords) return;
    const p = appState.passwords.find(x => x.id === id);
    if (!p) return;
    document.getElementById('pwd-edit-id').value = p.id;
    document.getElementById('add-pwd-title').value = p.title || '';
    document.getElementById('add-pwd-user').value = p.user || '';
    document.getElementById('add-pwd-pass').value = p.pass || '';
    const urlEl = document.getElementById('add-pwd-url');
    if (urlEl) urlEl.value = p.url || '';
    openModal('add-pwd-modal');
}

function copyPwdField(text, type) {`
    );
} else {
    console.log('ℹ️  editPassword: already exists — skipping');
}

// ══════════════════════════════════════════════════════════════════
// 6. saveQuickApp — add after browseIconFile function
// ══════════════════════════════════════════════════════════════════
scriptSrc = fs.readFileSync(SCRIPT,'utf8').replace(/\r\n/g,'\n');
if (!scriptSrc.includes('async function saveQuickApp()')) {
    patch(SCRIPT,
`const predefinedIconsBase = [`,
`async function saveQuickApp() {
    const name   = document.getElementById('app-name-input').value.trim();
    const rawUrl = document.getElementById('app-url-input').value.trim();
    const iconIn = document.getElementById('app-icon-input').value.trim();
    const editId = document.getElementById('edit-app-id').value;

    if (!name || !rawUrl) { showToast('Name and URL are required'); return; }

    // Auto-generate favicon icon if none provided
    let icon = iconIn;
    if (!icon) {
        let domain = rawUrl;
        try { domain = new URL(rawUrl.startsWith('http') ? rawUrl : 'https://' + rawUrl).hostname; } catch(e) {}
        icon = 'https://www.google.com/s2/favicons?sz=64&domain=' + domain;
    }

    // Normalise URL — local paths and UWP AUMIDs stay as-is
    let url = rawUrl;
    if (!url.startsWith('http') && !url.startsWith('file://') && !url.startsWith('uwp://')) {
        if (url.includes('\\\\') || (url.includes(':') && !url.startsWith('http'))) {
            url = 'file:///' + url.replace(/\\\\/g, '/');
        } else {
            url = 'https://' + url;
        }
    }

    if (!appState.quickApps) appState.quickApps = [];

    if (editId) {
        const idx = appState.quickApps.findIndex(a => a.id === editId);
        if (idx > -1) appState.quickApps[idx] = { ...appState.quickApps[idx], name, url, icon };
    } else {
        appState.quickApps.push({ id: generateId(), name, url, icon });
    }

    await saveState();
    closeModal('quick-app-modal');
    document.getElementById('edit-app-id').value = '';
    document.getElementById('quick-app-modal-title').textContent = 'Add Quick App';
    document.getElementById('quick-app-save-btn').textContent = 'Add App';
    renderQuickApps();
    showToast('"' + name + '" saved');
}

const predefinedIconsBase = [`
    );
} else {
    console.log('ℹ️  saveQuickApp: already exists — skipping');
}

// ══════════════════════════════════════════════════════════════════
// 7. index.html — Notes workspace: fix flex so editor fills height
// ══════════════════════════════════════════════════════════════════
patch(HTML,
`                        <div style="flex: 1; display:flex; flex-direction:column; border-right: 1px solid var(--border-color); background: var(--bg-main);" id="note-editor-pane">`,
`                        <div style="flex: 1; display:flex; flex-direction:column; border-right: 1px solid var(--border-color); background: var(--bg-main); min-height:0; overflow:hidden;" id="note-editor-pane">`
);

patch(HTML,
`                            <div id="note-editor-active" style="display: none; flex-direction: column; height: 100%;">`,
`                            <div id="note-editor-active" style="display: none; flex-direction: column; flex: 1; min-height: 0;">`
);

// ══════════════════════════════════════════════════════════════════
// 8. index.html — Password modal: add URL field
// ══════════════════════════════════════════════════════════════════
patch(HTML,
`                <div class="settings-group" style="margin-bottom:12px;">
                    <label class="field-label">Password</label>
                    <input type="password" id="add-pwd-pass" class="input-field" placeholder="Password">
                </div>
            </div>
            <div class="modal-footer">
                <button class="btn btn-secondary" onclick="closeModal('add-pwd-modal')">Cancel</button>
                <button class="btn btn-primary" onclick="savePassword()">Save</button>`,
`                <div class="settings-group" style="margin-bottom:12px;">
                    <label class="field-label">Password</label>
                    <input type="password" id="add-pwd-pass" class="input-field" placeholder="Password">
                </div>
                <div class="settings-group" style="margin-bottom:4px;">
                    <label class="field-label">Website / Link (Optional)</label>
                    <input type="url" id="add-pwd-url" class="input-field" placeholder="https://example.com">
                </div>
            </div>
            <div class="modal-footer">
                <button class="btn btn-secondary" onclick="closeModal('add-pwd-modal')">Cancel</button>
                <button class="btn btn-primary" onclick="savePassword()">Save</button>`
);

// ══════════════════════════════════════════════════════════════════
// 9. style.css — Calendar: add bottom padding for breathing room
// ══════════════════════════════════════════════════════════════════
patch(CSS,
`/* Calendar fills full height — no padding, no extra scroll */
#calendar .content-body {
    padding: 0;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    min-height: 0;
}`,
`/* Calendar fills full height — small bottom gap for visual comfort */
#calendar .content-body {
    padding: 0 0 16px 0;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    min-height: 0;
}`
);

console.log('\nAll patches done.');
