const fs = require('fs');
const targetFile = 'c:\\Users\\PC\\Test Antigravity\\workspace-app\\script.js';
let content = fs.readFileSync(targetFile, 'utf8');

const targetRegex = /        dd\.classList\.add\('hidden'\);\r?\n    }\r?\n}\r?\n\r?\nfunction closeAvatarDropdown\(\) {\r?\n    const dd = document\.getElementById\('avatar-dropdown'\);\r?\n    if \(dd\) dd\.classList\.add\('hidden'\);\r?\n}/;

const replaceStr = `// ============================================================
// PASSWORD MANAGER
// ============================================================
function togglePwdManager(e) {
    if (e) e.stopPropagation();
    const dd = document.getElementById('pwd-mgr-dropdown');
    if (!dd) return;
    if (dd.classList.contains('hidden')) {
        dd.classList.remove('hidden');
        renderPasswords();
        renderIcons();
        setTimeout(() => document.addEventListener('click', closePwdManager, { once: true }), 0);
    } else {
        dd.classList.add('hidden');
    }
}

function closePwdManager() {
    const dd = document.getElementById('pwd-mgr-dropdown');
    if (dd) dd.classList.add('hidden');
}

function openAddPwdModal() {
    document.getElementById('pwd-edit-id').value = '';
    document.getElementById('add-pwd-title').value = '';
    document.getElementById('add-pwd-user').value = '';
    document.getElementById('add-pwd-pass').value = '';
    openModal('add-pwd-modal');
}

async function savePassword() {
    if (!appState.passwords) appState.passwords = [];
    const id = document.getElementById('pwd-edit-id').value || generateId();
    const title = document.getElementById('add-pwd-title').value.trim();
    const user = document.getElementById('add-pwd-user').value.trim();
    const pass = document.getElementById('add-pwd-pass').value;
    
    if (!title || !pass) {
        showToast('Title and Password are required');
        return;
    }
    
    const existingIdx = appState.passwords.findIndex(p => p.id === id);
    if (existingIdx > -1) {
        appState.passwords[existingIdx] = { id, title, user, pass };
    } else {
        appState.passwords.push({ id, title, user, pass });
    }
    
    await saveState();
    closeModal('add-pwd-modal');
    renderPasswords();
    showToast('Password saved');
}

function copyPwdField(text, type) {
    navigator.clipboard.writeText(text).then(() => {
        showToast('Copied to clipboard');
    });
}

function deletePassword(id) {
    if (confirm("Delete this password entry?")) {
        appState.passwords = appState.passwords.filter(p => p.id !== id);
        saveState();
        renderPasswords();
    }
}

function renderPasswords() {
    const list = document.getElementById('pwd-list');
    const search = document.getElementById('pwd-search-input')?.value.toLowerCase() || '';
    if (!list) return;
    list.innerHTML = '';
    if (!appState.passwords || appState.passwords.length === 0) {
        list.innerHTML = \`<div style="text-align:center; padding: 20px; color: var(--text-muted); font-size: 13px;">No passwords saved yet.</div>\`;
        return;
    }
    const filtered = appState.passwords.filter(p => p.title.toLowerCase().includes(search) || p.user.toLowerCase().includes(search));
    
    filtered.forEach(p => {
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
                <button class="btn btn-secondary border" title="Copy User" onclick="copyPwdField('\${p.user.replace(/'/g, "\\\\'")}', 'Username')" style="padding: 4px 6px; height: 26px; display:inline-flex; align-items:center; justify-content:center;"><i data-lucide="user" style="width:14px;height:14px;"></i></button>
                <button class="btn btn-primary" title="Copy Pass" onclick="copyPwdField('\${p.pass.replace(/'/g, "\\\\'")}', 'Password')" style="padding: 4px 6px; height: 26px; display:inline-flex; align-items:center; justify-content:center;"><i data-lucide="copy" style="width:14px;height:14px;"></i></button>
                <button class="btn btn-secondary border text-danger" title="Delete" onclick="deletePassword('\${p.id}')" style="padding: 4px 6px; height: 26px; display:inline-flex; align-items:center; justify-content:center;"><i data-lucide="trash-2" style="width:14px;height:14px;"></i></button>
            </div>
        \`;
        list.appendChild(item);
    });
    renderIcons();
}`;

if (targetRegex.test(content)) {
    content = content.replace(targetRegex, replaceStr);
    fs.writeFileSync(targetFile, content, 'utf8');
    console.log('Fixed script.js successfully via regex');
} else {
    console.log('Target regex not found in script.js');
}
