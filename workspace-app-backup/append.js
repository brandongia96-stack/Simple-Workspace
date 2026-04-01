const fs = require('fs');
const targetFile = 'c:\\Users\\PC\\Test Antigravity\\workspace-app\\script.js';

const code = `
// ===================================
// RESTORED SETTINGS NAV FUNCTIONS
// ===================================

function openUserSettings() {
    const page = document.getElementById('user-settings-page');
    if (page) page.classList.add('active');
    const s = appState.adminSettings || {};
    const nameEl = document.getElementById('user-set-name');
    if (nameEl) nameEl.value = s.username || 'User';
    const avatarEl = document.getElementById('user-set-avatar');
    if (avatarEl) avatarEl.value = s.avatarUrl || '';
    
    // Show Admin Panel hub card if current user is admin
    const role = localStorage.getItem('wp_current_role') || '';
    const adminBtn = document.getElementById('user-set-admin-btn');
    if (adminBtn) adminBtn.style.display = (role === 'admin') ? 'inline-flex' : 'none';
        
    renderIcons();
}

function closeUserSettings() {
    const page = document.getElementById('user-settings-page');
    if (page) page.classList.remove('active');
}

async function saveUserSettings() {
    if(!appState.adminSettings) appState.adminSettings = {};
    const nameEl = document.getElementById('user-set-name');
    if (nameEl) appState.adminSettings.username = nameEl.value;
    const avatarEl = document.getElementById('user-set-avatar');
    if (avatarEl) {
        appState.adminSettings.avatarUrl = avatarEl.value;
        const topAv = document.getElementById('topbar-avatar-img');
        if (topAv) topAv.src = avatarEl.value || 'https://i.pravatar.cc/150';
    }
    
    if (appState.accounts) {
        const u = localStorage.getItem('wp_current_user');
        const acc = appState.accounts.find(a => a.username === u);
        if (acc && nameEl) {
            acc.username = nameEl.value;
            localStorage.setItem('wp_current_user', nameEl.value);
        }
    }
    
    await saveState();
    showToast('Profile saved');
}

function openAppSettings() {
    const page = document.getElementById('app-settings-page');
    if (page) page.classList.add('active');
    applySettings();
    loadStartupSetting();
    renderIcons();
}

function closeAppSettings() {
    const page = document.getElementById('app-settings-page');
    if (page) page.classList.remove('active');
}

async function changePassword() {
    const current = document.getElementById('user-set-current-pwd').value;
    const newP = document.getElementById('user-set-new-pwd').value;
    const confP = document.getElementById('user-set-confirm-pwd').value;
    
    const u = localStorage.getItem('wp_current_user');
    if (!u || !appState.accounts) return showToast('Not logged in');
    
    const acc = appState.accounts.find(a => a.username === u);
    if (!acc) return;
    
    if (acc.password !== current) return showToast('Incorrect current password');
    if (newP !== confP) return showToast('New passwords do not match');
    if (newP.length < 4) return showToast('Password too short');
    
    acc.password = newP;
    await saveState();
    
    document.getElementById('user-set-current-pwd').value = '';
    document.getElementById('user-set-new-pwd').value = '';
    document.getElementById('user-set-confirm-pwd').value = '';
    showToast('Password changed successfully');
}
`;

fs.appendFileSync(targetFile, code, 'utf8');
console.log('Appended safely via node.');
