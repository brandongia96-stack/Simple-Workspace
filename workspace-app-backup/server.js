const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const multer = require('multer');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.static(__dirname));

// ── Data folder (per-tool JSON files) ──────────────────────────
const dataDir     = path.join(__dirname, 'Data');
const uploadsDir  = path.join(__dirname, 'db', 'uploads');

if (!fs.existsSync(dataDir))    fs.mkdirSync(dataDir,  { recursive: true });
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

const DATA_FILES = {
    events:        path.join(dataDir, 'calendar.json'),
    notes:         path.join(dataDir, 'notes.json'),
    tasks:         path.join(dataDir, 'tasks.json'),
    boardItems:    path.join(dataDir, 'board.json'),
    boards:        path.join(dataDir, 'board.json'),
    activeBoardId: path.join(dataDir, 'board.json'),
    searchHistory: path.join(dataDir, 'search.json'),
    taskCols:      path.join(dataDir, 'tasks.json'),
    taskTags:      path.join(dataDir, 'tasks.json'),
    adminSettings: path.join(dataDir, 'settings.json'),
    quickApps:     path.join(dataDir, 'data.json'),
    accounts:      path.join(dataDir, 'data.json'),
    translateHistory: path.join(dataDir, 'data.json'),
};

// Canonical per-file defaults
const FILE_DEFAULTS = {
    [path.join(dataDir, 'calendar.json')]:  { events: [] },
    [path.join(dataDir, 'notes.json')]:     { notes: [] },
    [path.join(dataDir, 'tasks.json')]:     { tasks: [], taskCols: [], taskTags: [] },
    [path.join(dataDir, 'board.json')]:     { boardItems: [], boards: [], activeBoardId: 'default' },
    [path.join(dataDir, 'search.json')]:    { searchHistory: [] },
    [path.join(dataDir, 'settings.json')]:  {
        adminSettings: {
            username: "User", avatarUrl: "",
            themeColor: "#1a73e8", darkMode: false,
            searchPreset: "google", defaultTab: "calendar",
            boardBackground: "dots", showWeekends: true
        }
    },
    [path.join(dataDir, 'data.json')]: {
        quickApps: [
            { id: '_qa1', name: 'Google', url: 'https://google.com', icon: 'https://www.google.com/s2/favicons?sz=64&domain=google.com' },
            { id: '_qa2', name: 'YouTube', url: 'https://youtube.com', icon: 'https://www.google.com/s2/favicons?sz=64&domain=youtube.com' }
        ],
        accounts: [{ id: 'admin', username: 'admin', password: '123456789', role: 'admin' }],
        translateHistory: []
    }
};

function readFile(filePath) {
    try {
        if (fs.existsSync(filePath)) return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch(e) { console.error('Read error', filePath, e); }
    return FILE_DEFAULTS[filePath] || {};
}

function writeFile(filePath, data) {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
}

// ── GET /api/state  →  merge all Data files into one state object ──
app.get('/api/state', (req, res) => {
    try {
        const state = {};
        const allFiles = [...new Set(Object.values(DATA_FILES))];
        for (const f of allFiles) {
            const chunk = readFile(f);
            Object.assign(state, chunk);
        }
        res.json(state);
    } catch(e) {
        console.error('Read state error', e);
        res.status(500).json({ error: 'Failed to read state' });
    }
});

// ── POST /api/state  →  split payload into per-tool Data files ──
app.post('/api/state', (req, res) => {
    try {
        const body = req.body;

        writeFile(path.join(dataDir, 'calendar.json'), { events: body.events || [] });
        writeFile(path.join(dataDir, 'notes.json'),    { notes: body.notes || [] });
        writeFile(path.join(dataDir, 'tasks.json'),    { tasks: body.tasks || [], taskCols: body.taskCols || [], taskTags: body.taskTags || [] });
        writeFile(path.join(dataDir, 'board.json'),    { 
            boardItems: body.boardItems || [], 
            boards: body.boards || [], 
            activeBoardId: body.activeBoardId || 'default' 
        });
        writeFile(path.join(dataDir, 'search.json'),   { searchHistory: body.searchHistory || [] });
        writeFile(path.join(dataDir, 'settings.json'), { adminSettings: body.adminSettings || FILE_DEFAULTS[path.join(dataDir,'settings.json')].adminSettings });
        writeFile(path.join(dataDir, 'data.json'),     {
            quickApps: body.quickApps || FILE_DEFAULTS[path.join(dataDir,'data.json')].quickApps,
            accounts: body.accounts || FILE_DEFAULTS[path.join(dataDir,'data.json')].accounts,
            translateHistory: body.translateHistory || []
        });

        res.json({ success: true });
    } catch(e) {
        console.error('Write state error', e);
        res.status(500).json({ error: 'Failed to write state' });
    }
});

// ── Image upload ──────────────────────────────────────────────
const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadsDir),
    filename:    (req, file, cb) => {
        const ext  = path.extname(file.originalname);
        const name = Date.now() + '-' + Math.random().toString(36).substring(7);
        cb(null, name + ext);
    }
});
const upload = multer({ storage });

app.post('/api/upload', upload.single('image'), (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    res.json({ url: `/db/uploads/${req.file.filename}` });
});

//  POST /api/open    App forces default browser to open link 
const { exec } = require('child_process');
app.post('/api/open', (req, res) => {
    try {
        const url = req.body.url;
        if (!url || typeof url !== 'string') {
            return res.status(400).json({ error: 'Invalid URL' });
        }
        // Escaping simple quotes for protection
        const cleanUrl = url.replace(/"/g, '%22');

        let target = cleanUrl;
        let isUWP = false;

        if (target.startsWith('file:///')) {
            target = target.replace('file:///', '').replace(/\//g, '\\');
            // Decode URI component in case of spaces like Program%20Files
            target = decodeURIComponent(target);
        } else if (target.startsWith('uwp://')) {
            target = target.replace('uwp://', '');
            isUWP = true;
        }

        let cmd;
        if (process.platform === 'win32') {
            if (isUWP) {
                cmd = `explorer.exe shell:AppsFolder\\${target}`;
            } else {
                cmd = `start "" "${target}"`;
            }
        } else {
            cmd = `xdg-open "${target}"`;
        }
        
        exec(cmd);
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// GET /api/storage   Calculate total size of Data folder
app.get('/api/storage', (req, res) => {
    try {
        let totalSize = 0;
        function getDirSize(dirPath) {
            const files = fs.readdirSync(dirPath);
            files.forEach(file => {
                const fullPath = path.join(dirPath, file);
                const stats = fs.statSync(fullPath);
                if (stats.isDirectory()) getDirSize(fullPath);
                else totalSize += stats.size;
            });
        }
        if (fs.existsSync(dataDir)) getDirSize(dataDir);
        
        res.json({ bytes: totalSize });
    } catch(e) {
        res.status(500).json({ error: e.message });
    }
});

// ── GEMINI API PROXY ────────────────────────────────────────────
app.post('/api/gemini', async (req, res) => {
    try {
        const { apiKey, prompt } = req.body;
        if (!apiKey || !prompt) {
            return res.status(400).json({ error: 'Missing apiKey or prompt' });
        }

        // All current free-tier Gemini models (2025/2026) — ordered by availability
        const ATTEMPTS = [
            // Gemini 2.0 Flash family (highest free quota)
            ['v1beta', 'gemini-2.0-flash'],
            ['v1beta', 'gemini-2.0-flash-lite'],
            ['v1beta', 'gemini-2.0-flash-exp'],
            ['v1',     'gemini-2.0-flash'],
            ['v1',     'gemini-2.0-flash-lite'],
            // Gemini 2.5 / 2.0 Pro experimental
            ['v1beta', 'gemini-2.5-pro-exp-03-25'],
            ['v1beta', 'gemini-2.0-pro-exp'],
            ['v1beta', 'gemini-2.0-pro-exp-02-05'],
            // Gemini 1.5 family fallbacks
            ['v1beta', 'gemini-1.5-flash'],
            ['v1beta', 'gemini-1.5-flash-latest'],
            ['v1',     'gemini-1.5-flash-latest'],
            ['v1beta', 'gemini-1.5-flash-8b'],
            ['v1beta', 'gemini-1.5-pro-latest'],
            // Legacy
            ['v1beta', 'gemini-pro'],
        ];

        const errors = [];
        let result = null;
        let successfulModel = '';
        let invalidKey = false;
        let zeroQuotaProject = false; // limit:0 = project not configured for free-tier

        for (const [version, model] of ATTEMPTS) {
            // Stop immediately if we know the project has zero quota
            if (zeroQuotaProject) break;

            try {
                const url = `https://generativelanguage.googleapis.com/${version}/models/${model}:generateContent?key=${apiKey}`;
                const response = await fetch(url, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'User-Agent': 'WorkspaceApp/1.0 Node.js'
                    },
                    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
                });

                if (response.status === 400 || response.status === 403) {
                    let msg = `HTTP ${response.status}`;
                    try { const e = await response.json(); if (e?.error?.message) msg = e.error.message; } catch(x) {}
                    if (response.status === 403) {
                        invalidKey = true;
                        errors.push(`[KEY_INVALID] ${msg}`);
                        break;
                    }
                    errors.push(`[${version}/${model}] ${msg}`);
                    continue;
                }

                if (response.status === 404) {
                    errors.push(`[${version}/${model}] 404 Not Found`);
                    continue;
                }

                if (response.status === 429) {
                    const errData = await response.json().catch(() => ({}));

                    // Detect limit:0 — project-level quota misconfiguration (not free-tier enabled)
                    const violations = errData?.error?.details?.find(d => d['@type']?.includes('QuotaFailure'))?.violations || [];
                    const hasZeroLimit = violations.some(v =>
                        v.quotaMetric?.includes('free_tier') &&
                        // Google sets limit:0 when the project doesn't have free-tier access enabled
                        // We detect this by checking the error message for "limit: 0" 
                        (errData?.error?.message?.includes('limit: 0') || false)
                    );

                    if (hasZeroLimit) {
                        zeroQuotaProject = true;
                        errors.push(`[ZERO_QUOTA] Project free-tier limit is 0. API key not created via AI Studio.`);
                        break; // No point trying other models — same project, same 0 limit
                    }

                    // Normal quota exceeded — grab retryDelay for logging
                    const retryInfo = errData?.error?.details?.find(d => d['@type']?.includes('RetryInfo'));
                    const retryDelay = retryInfo?.retryDelay || '';
                    const quotaIds = violations.map(v => v.quotaId || '').filter(Boolean).join(', ');
                    errors.push(`[${version}/${model}] 429 Quota${retryDelay ? ' (retry in ' + retryDelay + ')' : ''}${quotaIds ? ': ' + quotaIds : ''}`);
                    continue;
                }

                if (!response.ok) {
                    let msg = `HTTP ${response.status}`;
                    try { const e = await response.json(); if (e?.error?.message) msg = e.error.message; } catch(x) {}
                    errors.push(`[${version}/${model}] ${msg}`);
                    continue;
                }

                const data = await response.json();
                result = data?.candidates?.[0]?.content?.parts?.[0]?.text;
                if (result) {
                    successfulModel = `${version}/${model}`;
                    break;
                } else {
                    errors.push(`[${version}/${model}] Empty response`);
                    continue;
                }
            } catch (err) {
                errors.push(`[${version}/${model}] ${err.message}`);
                continue;
            }
        }

        if (result) {
            return res.json({ success: true, text: result, model: successfulModel });
        }

        // Classify failure type accurately
        const is403        = invalidKey || errors.some(e => e.includes('KEY_INVALID'));
        const isZeroQuota  = zeroQuotaProject || errors.some(e => e.includes('ZERO_QUOTA'));
        const real429      = errors.filter(e => e.includes('429')).length;
        const real404      = errors.filter(e => e.includes('404')).length;
        const otherErrors  = errors.length - real429 - real404;

        const is429Only    = !is403 && !isZeroQuota && real429 > 0 && otherErrors === 0;
        const isAllMissing = !is403 && !isZeroQuota && real429 === 0 && real404 === errors.length;

        let userMsg;
        if (is403) {
            userMsg = 'API key is invalid or has access restrictions (HTTP 403). Check your key at aistudio.google.com/apikey — make sure it was created with a personal Gmail (not a Workspace account).';
        } else if (isZeroQuota) {
            userMsg = 'Your API key\'s Google Cloud project has free-tier quota set to 0 (limit: 0). This happens when the key was NOT created through AI Studio. Fix: Go to aistudio.google.com/apikey → sign in with your personal Gmail → click "Create API key" → copy the new key and paste it here.';
        } else if (is429Only) {
            userMsg = 'All Gemini models returned quota exceeded (HTTP 429). Your free daily quota may be used up — try again tomorrow, or create a new key at aistudio.google.com/apikey.';
        } else if (isAllMissing) {
            userMsg = 'No valid Gemini model could be reached (all 404). The API endpoint may have changed. Please report this issue.';
        } else {
            userMsg = `Gemini API error. Details: ${errors.slice(0, 3).join(' | ')}`;
        }

        console.error('[Gemini Proxy] All attempts failed:\n', errors.join('\n'));
        res.status(500).json({ success: false, error: userMsg, details: errors });

    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// ── GEMINI TEST ENDPOINT ─────────────────────────────────────────
// Tests key validity via models list AND an actual generateContent call
app.get('/api/gemini/test', async (req, res) => {
    const { apiKey } = req.query;
    if (!apiKey) return res.status(400).json({ error: 'Missing apiKey query param' });

    const result = { keyValid: false, generateOk: false, models: [], rawError: null, generateError: null };

    try {
        // 1) List models – confirms key is accepted by Google
        const listRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`, {
            headers: { 'User-Agent': 'WorkspaceApp/1.0 Node.js' }
        });
        if (listRes.ok) {
            const data = await listRes.json();
            result.keyValid = true;
            result.models = (data.models || []).map(m => m.name);
        } else {
            const errData = await listRes.json().catch(() => ({}));
            result.rawError = { status: listRes.status, body: errData };
            return res.json({ success: false, status: listRes.status, error: errData?.error?.message || 'Key rejected', ...result });
        }
    } catch (e) {
        return res.json({ success: false, error: e.message, ...result });
    }

    try {
        // 2) Actually try generateContent with one fast model
        const genRes = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-lite:generateContent?key=${apiKey}`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'User-Agent': 'WorkspaceApp/1.0 Node.js' },
                body: JSON.stringify({ contents: [{ parts: [{ text: 'Say "ok"' }] }] })
            }
        );
        const genData = await genRes.json().catch(() => ({}));
        if (genRes.ok && genData?.candidates?.[0]?.content?.parts?.[0]?.text) {
            result.generateOk = true;
            return res.json({ success: true, ...result });
        } else {
            result.generateError = { status: genRes.status, body: genData };
            return res.json({
                success: false,
                status: genRes.status,
                error: genData?.error?.message || `generateContent failed (HTTP ${genRes.status})`,
                ...result
            });
        }
    } catch (e) {
        result.generateError = { message: e.message };
        return res.json({ success: false, error: e.message, ...result });
    }
});

// ── GEMINI DIAGNOSTIC — returns raw Google response for debugging ──
app.post('/api/gemini/diagnostic', async (req, res) => {
    const { apiKey, model = 'gemini-2.0-flash-lite', version = 'v1beta' } = req.body;
    if (!apiKey) return res.status(400).json({ error: 'Missing apiKey' });

    const url = `https://generativelanguage.googleapis.com/${version}/models/${model}:generateContent?key=${apiKey}`;
    try {
        const r = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'User-Agent': 'WorkspaceApp/1.0 Node.js' },
            body: JSON.stringify({ contents: [{ parts: [{ text: 'Say "ok"' }] }] })
        });
        const body = await r.json().catch(() => ({}));
        res.json({ status: r.status, ok: r.ok, url: url.replace(apiKey, '***'), body });
    } catch (e) {
        res.json({ status: 0, ok: false, error: e.message });
    }
});


app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));

// GET /api/startup — check if app is in Windows startup
app.get('/api/startup', (req, res) => {
    if (process.platform !== 'win32') return res.json({ enabled: false, unsupported: true });
    const appPath = process.execPath.replace(/\\/g, '\\\\');
    const regKey = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
    exec(`reg query "${regKey}" /v "WorkspaceApp" 2>nul`, (err, stdout) => {
        res.json({ enabled: !err && stdout.includes('WorkspaceApp') });
    });
});

// POST /api/startup — enable or disable Windows startup
app.post('/api/startup', (req, res) => {
    if (process.platform !== 'win32') return res.json({ success: false, unsupported: true });
    const { enable } = req.body;
    const regKey = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
    // Use the VBS launcher if it exists, otherwise node directly
    const vbsPath = path.join(__dirname, 'Run_Workspace.vbs');
    const batPath = path.join(__dirname, 'Open_Workspace.bat');
    let startCmd;
    if (fs.existsSync(vbsPath)) {
        startCmd = `wscript.exe "${vbsPath}"`;
    } else if (fs.existsSync(batPath)) {
        startCmd = `"${batPath}"`;
    } else {
        startCmd = `node "${path.join(__dirname, 'server.js')}"`;
    }
    const cmd = enable
        ? `reg add "${regKey}" /v "WorkspaceApp" /t REG_SZ /d "${startCmd.replace(/"/g, '\\"')}" /f`
        : `reg delete "${regKey}" /v "WorkspaceApp" /f`;
    exec(cmd, (err) => {
        if (err) return res.json({ success: false, error: err.message });
        res.json({ success: true, enabled: enable });
    });
});

const server = app.listen(PORT, () => console.log(`Workspace Server running on http://localhost:${PORT}`));
server.on('error', (e) => {
    if (e.code === 'EADDRINUSE') {
        console.log('Address in use, continuing because server is already running on port ' + PORT);
    } else {
        console.error('Server error:', e);
    }
});
