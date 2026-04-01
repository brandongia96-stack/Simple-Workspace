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

// 1. Update index.html to label the colors
patch(HTML,
`                    <label class="field-label">Color Label</label>
                    <div class="color-picker" id="event-color-picker">
                        <div class="color-option selected" data-color="#4285f4" style="background-color: #4285f4;"></div>
                        <div class="color-option" data-color="#ea4335" style="background-color: #ea4335;"></div>
                        <div class="color-option" data-color="#fbbc04" style="background-color: #fbbc04;"></div>
                        <div class="color-option" data-color="#34a853" style="background-color: #34a853;"></div>
                        <div class="color-option" data-color="#9aa0a6" style="background-color: #9aa0a6;"></div>
                        <div class="color-option" data-color="#9334e6" style="background-color: #9334e6;"></div>
                    </div>`,
`                    <label class="field-label">Color Label</label>
                    <div class="color-picker" id="event-color-picker" style="display:flex; flex-wrap:wrap; gap:12px;">
                        <div style="display:flex; align-items:center; gap:4px; cursor:pointer;" onclick="this.querySelector('.color-option').click()">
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
                        </div>
                    </div>`
);

let jsSrc = fs.readFileSync(JS,'utf8').replace(/\r\n/g,'\n');
if (!jsSrc.includes('function checkLoginState()')) {
    patch(JS,
`// GUEST / OPTIONAL LOGIN
// ============================================================
function enterWithoutLogin() {`,
`// GUEST / OPTIONAL LOGIN
// ============================================================
function checkLoginState() {
    const currentUser = localStorage.getItem('wp_current_user');
    const dismissed = localStorage.getItem('wp_login_dismissed');
    const overlay = document.getElementById('login-overlay');
    if (currentUser || dismissed === 'true') {
        if (overlay) overlay.style.display = 'none';
        const nameEl = document.getElementById('avatar-dd-name');
        if (nameEl && currentUser) nameEl.textContent = currentUser;
    } else {
        if (overlay) overlay.style.display = 'flex';
    }
}

function handleLogin() {
    const uInp = document.getElementById('login-username').value.trim();
    const pInp = document.getElementById('login-password').value;
    const err = document.getElementById('login-error');
    if (!appState.accounts || appState.accounts.length === 0) {
        appState.accounts = [{ id: 'admin', username: 'admin', password: '123456789', role: 'admin' }];
    }
    const acc = appState.accounts.find(x => x.username === uInp);
    if (acc && acc.password === pInp) {
        localStorage.setItem('wp_current_user', uInp);
        localStorage.removeItem('wp_login_dismissed');
        if (err) err.style.display = 'none';
        const overlay = document.getElementById('login-overlay');
        if (overlay) overlay.style.display = 'none';
        const nameEl = document.getElementById('avatar-dd-name');
        if (nameEl) nameEl.textContent = uInp;
        showToast('Logged in successfully');
        
        // ensure UI data is rendered now that they've logged in
        renderNotesList(); renderTasks(); renderBoard(); renderCalendar(); renderQuickApps();
    } else {
        if (err) err.style.display = 'block';
    }
}

function toggleLoginPwd() {
    const pInp = document.getElementById('login-password');
    const icon = document.querySelector('#login-pwd-toggle i');
    if (pInp.type === 'password') {
        pInp.type = 'text';
        icon.setAttribute('data-lucide', 'eye-off');
    } else {
        pInp.type = 'password';
        icon.setAttribute('data-lucide', 'eye');
    }
    lucide.createIcons();
}

function enterWithoutLogin() {`
    );
}

console.log('Done 2');
