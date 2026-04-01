let appState = {
    events: [], // {id, date: 'YYYY-MM-DD', endDate, color, title, desc}
    notes: [], // {id, title, body, date: 'YYYY-MM-DD'}
    quickApps: [
        { id: '_qa1', name: 'Google', url: 'https://google.com', icon: 'https://www.google.com/s2/favicons?sz=64&domain=google.com' },
        { id: '_qa2', name: 'YouTube', url: 'https://youtube.com', icon: 'https://www.google.com/s2/favicons?sz=64&domain=youtube.com' }
    ],
    tasks: [], // {id, col: 'todo', title, desc, tag, date, image}
    taskCols: [ // dynamic columns
        { id: 'todo', title: 'To Do' },
        { id: 'inprogress', title: 'In Progress' },
        { id: 'done', title: 'Done' }
    ],
    boardItems: [], // {id, type: 'note|image|draw|line', content, x, y, z, ...}
    searchHistory: [], // array of strings
    translateHistory: [], // {id, from, to, sourceText, resultText, date}
    accounts: [ // user accounts
        { id: 'admin', username: 'admin', password: '123456789', role: 'admin' }
    ],
    taskTags: [
        { id: 'tag-blue', name: 'Design', color: '#1a73e8' },
        { id: 'tag-orange', name: 'Research', color: '#e8711a' },
        { id: 'tag-purple', name: 'Development', color: '#9333ea' },
        { id: 'tag-green', name: 'Planning', color: '#0f9d58' }
    ],
    adminSettings: {
        username: "User",
        avatarUrl: "https://i.pravatar.cc/150?img=11",
        themeColor: "#1a73e8",
        darkMode: false,
        searchPreset: "google",
        defaultTab: "calendar",
        boardBackground: "dots",
        showWeekends: true
    }
};

const generateId = () => '_' + Math.random().toString(36).substr(2, 9);

// ── Server-side persistence (Data/*.json via /api/state) ──────────
const LS_KEY = 'workspaceAppState';

async function loadState() {
    try {
        const res = await fetch('/api/state?ts=' + Date.now(), { cache: 'no-store' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const stored = await res.json();
        // Merge server state into appState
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
        return;
    } catch(e) {
        console.warn('Server unreachable, falling back to localStorage:', e.message);
    }
    // Fallback: localStorage
    try {
        const raw = localStorage.getItem(LS_KEY);
        if (raw) {
            const stored = JSON.parse(raw);
            appState = {
                ...appState,
                ...stored,
                adminSettings: { ...appState.adminSettings, ...(stored.adminSettings || {}) }
            };
        }
    } catch(e) {
        console.warn('localStorage load failed:', e);
    }
}

function saveState() {
    // Sync active board items into boards array BEFORE saving (prevents data loss on tab switch)
    if (appState.boards && appState.activeBoardId) {
        const _cb = appState.boards.find(b => b.id === appState.activeBoardId);
        if (_cb) _cb.items = JSON.parse(JSON.stringify(appState.boardItems || []));
    }

    // Always save to localStorage immediately (synchronous backup)
    try { localStorage.setItem(LS_KEY, JSON.stringify(appState)); } catch(e) {}

    // Also attempt server save
    return fetch('/api/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(appState)
    }).then(r => {
        if (!r.ok) throw new Error('Save HTTP ' + r.status);
    }).catch(e => {
        // Server unavailable — localStorage already saved above, so this is safe
        console.warn('Server save skipped (offline):', e.message);
    });
}


let highestZ = 10;
let currentMonth = new Date().getMonth();
let currentYear = new Date().getFullYear();
let activeNoteId = null;

// Board transform state
let boardZoom = 1;
let boardPanX = 0;
let boardPanY = 0;

function getBoardPoint(e) {
    const canvas = document.getElementById('infinite-canvas');
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
        x: (e.clientX - rect.left - boardPanX) / boardZoom,
        y: (e.clientY - rect.top - boardPanY) / boardZoom
    };
}
function applyBoardTransform() {
    const el = document.getElementById('canvas-content');
    if (el) el.style.transform = `translate(${boardPanX}px, ${boardPanY}px) scale(${boardZoom})`;
    
    // Sync dot grid background
    const canvas = document.getElementById('infinite-canvas');
    if (canvas) {
        canvas.style.backgroundPosition = `${boardPanX}px ${boardPanY}px`;
        canvas.style.backgroundSize = `${20 * boardZoom}px ${20 * boardZoom}px`;
    }
}

// Global init icon helper
const renderIcons = () => setTimeout(() => lucide.createIcons(), 0);

// --- LANDING PAGE NAVIGATION (TAB SWITCHING) ---
const navItems = document.querySelectorAll('.nav-item');
const sections = document.querySelectorAll('.landing-section');

function switchTab(tabId) {
    if(!tabId) return;
    
    // Hide all sections
    sections.forEach(sec => sec.classList.remove('active'));
    
    // Show target section
    const targetSection = document.getElementById(tabId);
    if(targetSection) {
        targetSection.classList.add('active');
    }
    
    // Update nav active states
    navItems.forEach(nav => {
        if (nav.getAttribute('data-tab') === tabId) {
            nav.classList.add('active');
        } else {
            nav.classList.remove('active');
        }
    });

    // Persist current tab so refresh restores it
    try { sessionStorage.setItem('wp_active_tab', tabId); } catch(e) {}

    // Trigger tab-specific renders so content is never blank on first visit
    switch(tabId) {
        case 'calendar':
            if (typeof renderCalendar === 'function') renderCalendar();
            break;
        case 'notes':
            if (typeof renderNotesList === 'function') renderNotesList();
            break;
        case 'tasks':
            if (typeof renderTasks === 'function') renderTasks();
            break;
        case 'board':
            if (typeof renderBoardTabs === 'function') renderBoardTabs();
            if (typeof renderBoard === 'function') renderBoard();
            break;
        case 'quick-tools':
            if (typeof renderQuickApps === 'function') renderQuickApps();
            if (typeof renderMiniCalendar === 'function') renderMiniCalendar();
            break;
        case 'translate':
            if (typeof renderTranslateHistory === 'function') renderTranslateHistory();
            break;
    }
    if (typeof renderIcons === 'function') renderIcons();
}

// Click to switch tab
navItems.forEach(item => {
    item.addEventListener('click', () => {
        const targetId = item.getAttribute('data-tab');
        switchTab(targetId);
    });
});

// --- MODALS COMMON ---
const overlay = document.getElementById('modal-overlay');
function openModal(id) {
    document.getElementById(id).classList.remove('hidden');
    overlay.classList.remove('hidden');
}
function closeModal(id) {
    document.getElementById(id).classList.add('hidden');
    overlay.classList.add('hidden');
}
function closeAllModals() {
    document.querySelectorAll('.modal').forEach(m => m.classList.add('hidden'));
    if(overlay) overlay.classList.add('hidden');
}

// ------ 1. CALENDAR TAB ------
function getVNHoliday(dateObj) {
    const sDay = dateObj.getDate();
    const sMonth = dateObj.getMonth() + 1;
    let holiday = '';
    
    if (sDay === 1 && sMonth === 1) holiday = "Tết Dương lịch";
    else if (sDay === 14 && sMonth === 2) holiday = "Valentine";
    else if (sDay === 8 && sMonth === 3) holiday = "Quốc tế Phụ nữ";
    else if (sDay === 30 && sMonth === 4) holiday = "Giải phóng miền Nam";
    else if (sDay === 1 && sMonth === 5) holiday = "Quốc tế Lao động";
    else if (sDay === 1 && sMonth === 6) holiday = "Quốc tế Thiếu nhi";
    else if (sDay === 2 && sMonth === 9) holiday = "Quốc khánh";
    else if (sDay === 20 && sMonth === 10) holiday = "Phụ nữ Việt Nam";
    else if (sDay === 20 && sMonth === 11) holiday = "Nhà giáo Việt Nam";
    else if (sDay === 22 && sMonth === 12) holiday = "Quân đội Nhân dân";
    else if (sDay === 25 && sMonth === 12) holiday = "Giáng sinh";

    if (typeof Lunar !== 'undefined') {
        const lDate = Lunar.fromDate(dateObj);
        const lDay = lDate.getDay();
        const lMonth = lDate.getMonth();
        
        if (lDay === 1 && lMonth === 1) holiday = "Mùng 1 Tết";
        else if (lDay === 2 && lMonth === 1) holiday = "Mùng 2 Tết";
        else if (lDay === 3 && lMonth === 1) holiday = "Mùng 3 Tết";
        else if (lDay === 15 && lMonth === 1) holiday = "Tết Nguyên Tiêu";
        else if (lDay === 10 && lMonth === 3) holiday = "Giỗ Tổ Hùng Vương";
        else if (lDay === 15 && lMonth === 4) holiday = "Lễ Phật Đản";
        else if (lDay === 5 && lMonth === 5) holiday = "Tết Đoan Ngọ";
        else if (lDay === 15 && lMonth === 7) holiday = "Lễ Vu Lan";
        else if (lDay === 15 && lMonth === 8) holiday = "Tết Trung Thu";
        else if (lDay === 23 && lMonth === 12) holiday = "Ông Công Ông Táo";
        else if (lMonth === 12) {
            const t = new Date(dateObj);
            t.setDate(t.getDate() + 1);
            const tLunar = Lunar.fromDate(t);
            if (tLunar.getDay() === 1 && tLunar.getMonth() === 1) holiday = "Giao thừa";
        }
    }
    return holiday;
}

function renderCalendar() {
    const grid = document.getElementById('calendar-grid');
    const monthYear = document.getElementById('calendar-month-year');
    grid.innerHTML = '';
    
    // getDay() gives 0=Sun, 1=Mon, ..., 6=Sat
    // We want Monday = 0, Sunday = 6
    let firstDay = new Date(currentYear, currentMonth, 1).getDay();
    firstDay = firstDay === 0 ? 6 : firstDay - 1;

    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    
    monthYear.innerText = `${monthNames[currentMonth]} ${currentYear}`;
    
    // Header days (Mon-Sun)
    ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].forEach(d => {
        grid.innerHTML += `<div class="day-name">${d}</div>`;
    });

    // Render all 42 calendar slots (6 weeks) including out-of-month days
    const prevMonthDays = new Date(currentYear, currentMonth, 0).getDate();
    const today = new Date();

    for (let i = 0; i < 42; i++) {
        let dayNum;
        let cMonth = currentMonth;
        let cYear = currentYear;
        let outClass = '';

        if (i < firstDay) {
            dayNum = prevMonthDays - firstDay + i + 1;
            cMonth--;
            if (cMonth < 0) { cMonth = 11; cYear--; }
            outClass = 'empty out-of-month';
        } else if (i >= firstDay + daysInMonth) {
            dayNum = i - firstDay - daysInMonth + 1;
            cMonth++;
            if (cMonth > 11) { cMonth = 0; cYear++; }
            outClass = 'empty out-of-month';
        } else {
            dayNum = i - firstDay + 1;
        }

        const dateStr = `${cYear}-${String(cMonth+1).padStart(2,'0')}-${String(dayNum).padStart(2,'0')}`;
        const isToday = dayNum === today.getDate() && cMonth === today.getMonth() && cYear === today.getFullYear() && !outClass;
        const dateObj = new Date(cYear, cMonth, dayNum);
        
        // Calculate the weekday for this date (Mon=0...Sun=6)
        const dayOfWeekIndex = i % 7;
        const isWeekend = dayOfWeekIndex === 5 || dayOfWeekIndex === 6;

        let lunarTxt = "";
        const holiday = getVNHoliday(dateObj);
        let isHolidayClass = holiday ? "holiday" : "";
        let holidayHtml = holiday ? `<span class="holiday-name">${holiday}</span>` : "";

        if (typeof Lunar !== 'undefined') {
            const lDate = Lunar.fromDate(dateObj);
            const lunarDay = lDate.getDay();
            const lunarMonth = lDate.getMonth();
            lunarTxt = lunarDay === 1 ? `${lunarDay}/${lunarMonth}` : `${lunarDay}`;
        }
        
        let eventsHtml = '';
        const dayEvents = (appState.events || []).filter(e => {
            const evStart = new Date(e.date).getTime();
            const evEnd = e.endDate ? new Date(e.endDate).getTime() : evStart;
            const currentObj = new Date(dateStr).getTime();
            return currentObj >= evStart && currentObj <= evEnd;
        });
        
        dayEvents.forEach(e => {
            const isStartDay = e.date === dateStr;
            const isEndDay = e.endDate ? e.endDate === dateStr : true;
            
            // Adjust styling for multi-day span
            let spanClass = '';
            if (!isStartDay && !isEndDay) spanClass = 'span-middle';
            else if (isStartDay && !isEndDay) spanClass = 'span-start';
            else if (!isStartDay && isEndDay) spanClass = 'span-end';

            const resizeRight = isEndDay ? `<div class="ev-resize-handle" onmousedown="startCalendarResize(event, '${e.id}', 'right')" title="Drag to extend"></div>` : '';
            const resizeLeft = isStartDay ? `<div class="ev-resize-handle-left" onmousedown="startCalendarResize(event, '${e.id}', 'left')" title="Drag to extend"></div>` : '';

            eventsHtml += `<div class="event-chip ${spanClass}" title="${e.title}" style="background-color: ${e.color || 'var(--calendar-event-bg)'}; position: relative;" draggable="true" ondragstart="dragCalendarEvent(event, '${e.id}')" onclick="openEventModal('${e.id}', event)">${isStartDay ? e.title : '&nbsp;'}${resizeLeft}${resizeRight}</div>`;
        });

        const lunarHtml = lunarTxt ? `<span class="lunar-date">${lunarTxt}</span>` : '';

        grid.innerHTML += `
            <div class="day ${outClass} ${isToday ? 'today' : ''} ${isWeekend ? 'weekend' : ''} ${isHolidayClass}" onclick="promptDateEvent('${dateStr}')" onmouseenter="calResizingEnter('${dateStr}')" ondragover="allowDrop(event)" ondrop="dropCalendarEvent(event, '${dateStr}')">
                <div class="date-header">
                    <span class="solar-date">${dayNum}</span>
                    ${lunarHtml}
                </div>
                ${holidayHtml}
                <div class="events-container">${eventsHtml}</div>
            </div>
        `;
    }
}
let currentCalView = 'month';

function setCalendarView(view) {
    currentCalView = view;
    document.getElementById('btn-view-month').style.background = view === 'month' ? 'var(--primary-color)' : 'transparent';
    document.getElementById('btn-view-month').style.color = view === 'month' ? 'white' : 'var(--text-secondary)';
    
    document.getElementById('btn-view-year').style.background = view === 'year' ? 'var(--primary-color)' : 'transparent';
    document.getElementById('btn-view-year').style.color = view === 'year' ? 'white' : 'var(--text-secondary)';
    
    const mgr = document.getElementById('calendar-grid');
    const ygr = document.getElementById('calendar-year-grid');
    if (view === 'month') {
        mgr.style.display = 'grid';
        ygr.style.display = 'none';
        renderCalendar();
    } else {
        mgr.style.display = 'none';
        ygr.style.display = 'grid';
        renderYearView();
    }
}

function renderYearView() {
    const ygr = document.getElementById('calendar-year-grid');
    const monthYear = document.getElementById('calendar-month-year');
    ygr.innerHTML = '';
    
    monthYear.innerText = `${currentYear}`;
    
    const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    const dNames = ['M','T','W','T','F','S','S'];
    const today = new Date();
    
    for (let m = 0; m < 12; m++) {
        let card = `<div class="year-month-card" onclick="currentMonth=${m}; setCalendarView('month');">`;
        card += `<div class="year-month-title">${monthNames[m]}</div>`;
        card += `<div class="year-mini-grid">`;
        
        dNames.forEach(d => {
            card += `<div class="year-mini-dayname">${d}</div>`;
        });
        
        let firstDay = new Date(currentYear, m, 1).getDay();
        firstDay = firstDay === 0 ? 6 : firstDay - 1;
        const daysInMonth = new Date(currentYear, m + 1, 0).getDate();
        
        for (let i = 0; i < firstDay; i++) {
            card += `<div class="year-mini-day empty">0</div>`;
        }
        
        for (let i = 1; i <= daysInMonth; i++) {
            const isToday = (i === today.getDate() && m === today.getMonth() && currentYear === today.getFullYear());
            
            // Check for events
            const dateStr = `${currentYear}-${String(m+1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
            const dayEvents = appState.events ? appState.events.filter(e => {
                const evStart = new Date(e.date).getTime();
                const evEnd = e.endDate ? new Date(e.endDate).getTime() : evStart;
                const currentObj = new Date(dateStr).getTime();
                return currentObj >= evStart && currentObj <= evEnd;
            }) : [];
            
            let classes = 'year-mini-day';
            let style = '';
            if(isToday) classes += ' today';
            
            if(dayEvents.length > 0) {
                const bgColor = dayEvents[0].color || 'var(--primary-color)';
                if(isToday) {
                    style = `background-color: ${bgColor}; color: white; outline: 2px solid var(--text-primary); outline-offset: -2px;`;
                } else {
                    style = `background-color: ${bgColor}; color: white; box-shadow: 0 1px 2px rgba(0,0,0,0.1);`;
                }
            }
            
            card += `<div class="${classes}" style="${style}">${i}</div>`;
        }
        card += `</div></div>`;
        ygr.innerHTML += card;
    }
}

function prevMonth() {
    if (currentCalView === 'month') {
        currentMonth--; 
        if(currentMonth < 0) { currentMonth = 11; currentYear--; } 
        renderCalendar();
    } else {
        currentYear--;
        renderYearView();
    }
}

function nextMonth() {
    if (currentCalView === 'month') {
        currentMonth++; 
        if(currentMonth > 11) { currentMonth = 0; currentYear++; } 
        renderCalendar();
    } else {
        currentYear++;
        renderYearView();
    }
}

function goToday() { 
    currentMonth = new Date().getMonth(); 
    currentYear = new Date().getFullYear(); 
    if (currentCalView === 'month') renderCalendar();
    else renderYearView();
}

// Color Picker Logic
document.querySelectorAll('.color-option').forEach(opt => {
    opt.addEventListener('click', (e) => {
        document.querySelectorAll('.color-option').forEach(o => o.classList.remove('selected'));
        e.target.classList.add('selected');
    });
});
function getSelectedEventColor() {
    const sel = document.querySelector('.color-option.selected');
    return sel ? sel.getAttribute('data-color') : '#4285f4';
}

function renameColorLabel(e, el, color) {
    if (e) { e.preventDefault(); e.stopPropagation(); }
    const spanEl = el.querySelector ? (el.querySelector('.color-label-text') || el) : el;
    if (spanEl._editing) return; // prevent re-enter
    spanEl._editing = true;

    const originalText = spanEl.textContent;
    spanEl.contentEditable = 'true';
    spanEl.style.outline = '1px solid var(--primary-color)';
    spanEl.style.borderRadius = '3px';
    spanEl.style.padding = '0 3px';
    spanEl.style.minWidth = '40px';
    spanEl.style.cursor = 'text';
    spanEl.style.pointerEvents = 'auto';
    spanEl.focus();

    // Select all text
    const range = document.createRange();
    range.selectNodeContents(spanEl);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);

    function finish() {
        if (!spanEl._editing) return;
        spanEl._editing = false;
        spanEl.contentEditable = 'false';
        spanEl.style.outline = '';
        spanEl.style.borderRadius = '';
        spanEl.style.padding = '';
        spanEl.style.minWidth = '';
        spanEl.style.cursor = '';
        spanEl.style.pointerEvents = 'none';

        const newName = spanEl.textContent.trim();
        if (newName && newName !== originalText) {
            if (!appState.calendarColorNames) appState.calendarColorNames = {};
            appState.calendarColorNames[color] = newName;
            saveState();
        } else {
            spanEl.textContent = originalText;
        }
    }

    spanEl.addEventListener('keydown', function onKey(ev) {
        if (ev.key === 'Enter') { ev.preventDefault(); spanEl.blur(); }
        if (ev.key === 'Escape') { spanEl.textContent = originalText; spanEl.removeEventListener('keydown', onKey); spanEl.blur(); }
    });
    spanEl.addEventListener('blur', finish, { once: true });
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
}

// Rich Text Paste handler
document.getElementById('event-desc').addEventListener('paste', async (e) => {
    e.preventDefault();
    const items = (e.clipboardData || e.originalEvent.clipboardData).items;
    let text = e.clipboardData.getData('text/plain');

    for (let item of items) {
        if (item.type.indexOf('image') === 0) {
            const blob = item.getAsFile();
            const reader = new FileReader();
            reader.onload = (event) => {
                const img = document.createElement('img');
                img.src = event.target.result;
                document.getElementById('event-desc').appendChild(img);
            };
            reader.readAsDataURL(blob);
            return; // Handled image
        }
    }
    // Fallback to text insertion
    document.execCommand("insertHTML", false, text.replace(/\n/g, '<br>'));
});

function promptDateEvent(dateStr) {
    document.getElementById('event-id').value = '';
    document.getElementById('event-date').value = dateStr;
    document.getElementById('event-end-date').value = dateStr;
    document.getElementById('event-title').value = '';
    document.getElementById('event-desc').innerHTML = '';
    document.getElementById('btn-delete-event').style.display = 'none';
    
    // reset color picker
    document.querySelectorAll('.color-option').forEach(o => o.classList.remove('selected'));
    document.querySelector('.color-option[data-color="#4285f4"]').classList.add('selected');
    
    openModal('event-modal');
}
function openEventModal(eventId = null, e = null) {
    if (e) e.stopPropagation();
    
    if (eventId) {
        const ev = appState.events.find(x => x.id === eventId);
        if(ev) {
            document.getElementById('event-id').value = ev.id;
            document.getElementById('event-title').value = ev.title;
            document.getElementById('event-date').value = ev.date;
            document.getElementById('event-end-date').value = ev.endDate || ev.date;
            document.getElementById('event-desc').innerHTML = ev.desc || '';
            document.getElementById('btn-delete-event').style.display = 'inline-flex';
            
            // set color
            document.querySelectorAll('.color-option').forEach(o => o.classList.remove('selected'));
            const colorEl = document.querySelector(`.color-option[data-color="${ev.color || '#4285f4'}"]`);
            if(colorEl) colorEl.classList.add('selected');
        }
    } else {
        promptDateEvent('');
    }
    openModal('event-modal');
}
async function saveEvent() {
    const id = document.getElementById('event-id').value;
    const title = document.getElementById('event-title').value.trim();
    const date = document.getElementById('event-date').value;
    const endDate = document.getElementById('event-end-date').value;
    const desc = document.getElementById('event-desc').innerHTML;
    const color = getSelectedEventColor();

    if(title && date) {
        // Validation: end date must be >= start date
        if (endDate && new Date(endDate) < new Date(date)) {
            alert("End date cannot be before start date.");
            return;
        }

        const newEv = { 
            id: id || generateId(), 
            date, 
            endDate: endDate || date,
            title, 
            desc, 
            color 
        };

        if (id) {
            const idx = appState.events.findIndex(x => x.id === id);
            if(idx > -1) appState.events[idx] = newEv;
        } else {
            appState.events.push(newEv);
        }
        
        await saveState(); 
        renderCalendar(); 
        closeModal('event-modal');
    }
}
async function deleteOpenedEvent() {
    const id = document.getElementById('event-id').value;
    if(id && confirm("Delete this event?")) {
        appState.events = appState.events.filter(ev => ev.id !== id);
        await saveState(); 
        renderCalendar();
        closeModal('event-modal');
    }
}

// Calendar Notion-like Resize & Drag Logic
let calResize = { active: false, eventId: null, direction: null };
function startCalendarResize(e, id, dir) {
    e.stopPropagation();
    calResize = { active: true, eventId: id, direction: dir };
    document.body.style.cursor = 'ew-resize';
}
function calResizingEnter(dateStr) {
    if (calResize.active) {
        const ev = appState.events.find(x => x.id === calResize.eventId);
        if (ev) {
            const hoverDate = new Date(dateStr);
            const startDate = new Date(ev.date);
            const endDate = new Date(ev.endDate || ev.date);
            
            if (calResize.direction === 'right') {
                if (hoverDate >= startDate) ev.endDate = dateStr;
            } else if (calResize.direction === 'left') {
                if (hoverDate <= endDate) ev.date = dateStr;
            }
            renderCalendar(); 
        }
    }
}
document.addEventListener('mouseup', () => {
    if (calResize.active) {
        calResize = { active: false, eventId: null, direction: null };
        document.body.style.cursor = '';
        saveState();
    }
});
function dragCalendarEvent(ev, id) {
    if(calResize.active) {
        ev.preventDefault();
        return;
    }
    ev.dataTransfer.setData("calEventId", id);
}
function dropCalendarEvent(ev, targetDateStr) {
    ev.preventDefault();
    const eventId = ev.dataTransfer.getData("calEventId");
    if(eventId) {
        const event = appState.events.find(t => t.id === eventId);
        if(event) {
            // Keep the same duration
            const startD = new Date(event.date);
            const endD = new Date(event.endDate || event.date);
            const diffTime = Math.abs(endD - startD);
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)); 
            event.date = targetDateStr;
            const newEnd = new Date(targetDateStr);
            newEnd.setDate(newEnd.getDate() + diffDays);
            event.endDate = newEnd.toISOString().split('T')[0];
            
            saveState(); 
            renderCalendar();
            ev.stopPropagation(); 
        }
    }
}

// ------ 2. NOTES TAB ------
function renderNotesList() {
    const listContainer = document.getElementById('notes-list-container');
    const empty = document.getElementById('notes-empty-state');
    
    if (!appState.notes || appState.notes.length === 0) {
        if(listContainer) listContainer.innerHTML = '';
        if(empty) empty.style.display = 'block';
        
        document.getElementById('note-editor-empty').style.display = 'flex';
        document.getElementById('note-editor-active').style.display = 'none';
        return;
    }
    
    if(empty) empty.style.display = 'none';
    if(listContainer) listContainer.innerHTML = '';
    
    let hasActive = false;
    appState.notes.forEach((note) => {
        const d = new Date(note.date);
        const dateStr = d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
        
        // Ensure some active note
        if (activeNoteId === note.id) hasActive = true;
        
        const card = document.createElement('div');
        card.className = 'note-card';
        card.dataset.noteId = note.id;
        card.style.cursor = 'pointer';
        card.style.margin = '0';
        card.style.position = 'relative';
        
        if (activeNoteId === note.id) {
            card.style.border = '2px solid var(--primary-color)';
        } else {
            card.style.border = '2px solid transparent';
        }
        
        card.onclick = () => selectNote(note.id);
        
        const plainBody = note.body.replace(/<[^>]+>/g, ' ').substring(0, 60);

        card.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:8px;">
                <h4 id="list-item-title-${note.id}" style="margin:0; font-size:14px; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width: 200px;">${note.title || 'Untitled Note'}</h4>
                <button class="icon-btn text-danger" onclick="deleteNoteById(event, '${note.id}')" style="padding:2px; height:auto; flex-shrink:0;"><i data-lucide="trash-2" style="width:14px;height:14px;"></i></button>
            </div>
            <p id="list-item-body-${note.id}" style="margin:0; font-size:12px; color:var(--text-secondary); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; margin-bottom:8px;">${plainBody || '...'}</p>
            <div id="list-item-date-${note.id}" style="font-size:11px; color:var(--text-muted);">${dateStr}</div>
        `;
        listContainer.appendChild(card);
    });
    
    if (!hasActive && appState.notes.length > 0) {
        selectNote(appState.notes[0].id);
    } else if (hasActive) {
        refreshActiveNoteUI();
    }
    
    renderIcons();
}

function selectNote(id) {
    if (activeNoteId === id && document.getElementById('note-editor-active').style.display === 'flex') return;
    activeNoteId = id;
    
    const cards = document.querySelectorAll('#notes-list-container .note-card');
    cards.forEach(card => {
        if (card.dataset.noteId === id) {
            card.style.border = '2px solid var(--primary-color)';
        } else {
            card.style.border = '2px solid transparent';
        }
    });

    refreshActiveNoteUI();
}

function refreshActiveNoteUI() {
    const note = appState.notes.find(x => x.id === activeNoteId);
    if (!note) {
        document.getElementById('note-editor-empty').style.display = 'flex';
        document.getElementById('note-editor-active').style.display = 'none';
        return;
    }
    
    document.getElementById('note-editor-empty').style.display = 'none';
    document.getElementById('note-editor-active').style.display = 'flex';
    
    const titleEl = document.getElementById('active-note-title');
    const bodyEl = document.getElementById('active-note-body');
    const dateEl = document.getElementById('active-note-date');
    
    if (titleEl && document.activeElement !== titleEl) {
        titleEl.value = note.title;
    }
    if (bodyEl && document.activeElement !== bodyEl) {
        bodyEl.innerHTML = note.body;
    }
    
    const d = new Date(note.date);
    if (dateEl) {
        dateEl.innerText = 'Last updated: ' + d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
    }
}

function createNewNote() {
    const newNote = { id: generateId(), title: '', body: '', date: new Date().toISOString() };
    if (!appState.notes) appState.notes = [];
    appState.notes.unshift(newNote);
    activeNoteId = newNote.id;
    saveState();
    renderNotesList();
    
    setTimeout(() => {
        const titleEl = document.getElementById('active-note-title');
        if(titleEl) titleEl.focus();
    }, 50);
}

function updateActiveNoteFromEditor() {
    if (!activeNoteId) return;
    const n = appState.notes.find(x => x.id === activeNoteId);
    if (!n) return;
    
    const titleEl = document.getElementById('active-note-title');
    const bodyEl = document.getElementById('active-note-body');
    
    let changed = false;
    if (titleEl && n.title !== titleEl.value) { n.title = titleEl.value; changed = true; }
    if (bodyEl && n.body !== bodyEl.innerHTML) { n.body = bodyEl.innerHTML; changed = true; }
    
    if (changed) {
        n.date = new Date().toISOString();
        saveState();
        
        // Realtime update the right-panel list card without re-rendering the whole list
        const d = new Date(n.date);
        const dateStr = d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
        const dateEl = document.getElementById('active-note-date');
        if (dateEl) dateEl.innerText = 'Last updated: ' + dateStr;

        // Update title in list card (right column)
        const listTitleEl = document.getElementById(`list-item-title-${activeNoteId}`);
        if (listTitleEl) listTitleEl.textContent = n.title || 'Untitled Note';

        // Update body preview in list card
        const listBodyEl = document.getElementById(`list-item-body-${activeNoteId}`);
        if (listBodyEl) {
            const plainBody = n.body.replace(/<[^>]+>/g, ' ').trim().substring(0, 80);
            listBodyEl.textContent = plainBody || '...';
        }

        // Update date in list card
        const listDateEl = document.getElementById(`list-item-date-${activeNoteId}`);
        if (listDateEl) listDateEl.textContent = dateStr;
    }
}

function deleteNoteById(e, id) {
    if (e) e.stopPropagation();
    if(confirm("Delete this note?")) {
        appState.notes = appState.notes.filter(n => n.id !== id);
        if (activeNoteId === id) activeNoteId = null;
        saveState(); 
        renderNotesList();
    }
}

function handleActiveNotePaste(e) {
    e.preventDefault();
    if (!activeNoteId) return;
    const items = (e.clipboardData || e.originalEvent.clipboardData).items;
    let text = e.clipboardData.getData('text/plain');

    for (let item of items) {
        if (item.type.indexOf('image') === 0) {
            const blob = item.getAsFile();
            const reader = new FileReader();
            reader.onload = (event) => {
                const img = document.createElement('img');
                img.src = event.target.result;
                img.style.maxWidth = '100%';
                img.style.borderRadius = '8px';
                img.style.display = 'block';
                img.style.margin = '8px 0';
                
                document.execCommand("insertHTML", false, img.outerHTML);
                updateActiveNoteFromEditor();
            };
            reader.readAsDataURL(blob);
            return;
        }
    }
    document.execCommand("insertHTML", false, text.replace(/\n/g, '<br>'));
    updateActiveNoteFromEditor();
}

// ------ 3. TASKS TAB ------
function renderTasks() {
    const wrapper = document.getElementById('kanban-wrapper');
    wrapper.innerHTML = '';

    // Initialize default columns if missing from old state
    if (!appState.taskCols || appState.taskCols.length === 0) {
        appState.taskCols = [
            { id: 'todo', title: 'To Do' },
            { id: 'inprogress', title: 'In Progress' },
            { id: 'done', title: 'Done' }
        ];
    }

    appState.taskCols.forEach(col => {
        let count = 0;
        const colTasks = (appState.tasks || []).filter(t => t.col === col.id);
        
        let tasksHtml = '';
        colTasks.forEach(task => {
            count++;
            const isDone = col.id === 'done';
            const icon = isDone ? 'check-circle' : 'calendar';
            const dateStr = task.date ? `<i data-lucide="${icon}"></i> ${task.date}` : '';
            const imgHtml = task.image ? `<img src="${task.image}" class="task-cover-img" alt="Task Image">` : '';
            
            let tagHtml = '';
            if (task.tag && appState.taskTags) {
                const tagObj = appState.taskTags.find(x => x.id === task.tag);
                if (tagObj) {
                    tagHtml = `<div class="task-tags"><span class="tag" style="background-color: ${tagObj.color}20; color: ${tagObj.color}; border: 1px solid ${tagObj.color}40;">${tagObj.name}</span></div>`;
                }
            }
            
            tasksHtml += `
                <div class="task-card ${isDone ? 'done' : ''}" draggable="true" ondragstart="dragTask(event, '${task.id}')" id="task-${task.id}" onclick="openTaskModal('${task.id}', event)">
                    <button class="task-delete" onclick="deleteTaskInline(event, '${task.id}')" title="Delete Task"><i data-lucide="x" style="width:16px;height:16px;"></i></button>
                    <button class="task-check-btn" onclick="markTaskDone(event, '${task.id}')" title="Mark as Done"><i data-lucide="check-circle" style="width:16px;height:16px;"></i></button>
                    ${imgHtml}
                    ${tagHtml}
                    <h4>${task.title}</h4>
                    ${task.desc ? `<p>${task.desc}</p>` : ''}
                    <div class="task-meta">${task.date ? `<span class="task-date-link" onclick="jumpToCalendarDate(event, '${task.date}')" title="View in Calendar"><i data-lucide="calendar" style='width:12px;height:12px;'></i> ${task.date}</span>` : ''}</div>
                </div>
            `;
        });

        let quickAddTagsHtml = appState.taskTags ? appState.taskTags.map(t => 
            `<span class="qa-tag-pill" onclick="selectQATag('${col.id}', '${t.id}', this)" style="background:${t.color}15; color:${t.color}; border:1px solid ${t.color}30; padding:3px 8px; border-radius:12px; font-size:11px; cursor:pointer; transition:all 0.2s;" title="${t.name}">${t.name}</span>`
        ).join('') : '';

        wrapper.innerHTML += `
            <div class="kanban-column" id="col-${col.id}">
                <div class="column-header">
                    <h3>${col.title} <span class="count">${count}</span></h3>
                    <button class="col-options" onclick="deleteCol('${col.id}')" title="Delete Column"><i data-lucide="x"></i></button>
                </div>
                <div class="column-body" id="body-${col.id}" ondrop="drop(event)" ondragover="allowDrop(event)">
                    ${tasksHtml}
                </div>
                <div class="inline-add-task" style="display:flex; flex-direction:column; gap:8px;">
                    <input type="text" placeholder="Quick add task..." onkeydown="handleQuickAddTask(event, '${col.id}')" style="width:100%;">
                    <div class="qa-tags-container" style="display:flex; flex-wrap:wrap; gap:6px;">
                        <input type="hidden" id="qa-tag-${col.id}" value="">
                        ${quickAddTagsHtml}
                    </div>
                </div>
            </div>
        `;
    });

    wrapper.innerHTML += `<button class="add-col-btn" onclick="addNewColumn()"><i data-lucide="plus"></i> Add Column</button>`;
    renderIcons();
}

async function addNewColumn() {
    const title = prompt("Enter column name:");
    if (title && title.trim()) {
        const id = 'col_' + Date.now();
        appState.taskCols.push({ id, title: title.trim() });
        await saveState();
        renderTasks();
    }
}

async function deleteCol(id) {
    if (confirm("Delete this column and all its tasks?")) {
        appState.taskCols = appState.taskCols.filter(c => c.id !== id);
        appState.tasks = appState.tasks.filter(t => t.col !== id);
        await saveState();
        renderTasks();
    }
}

async function deleteTaskInline(e, id) {
    if (e) e.stopPropagation();
    if (confirm("Delete this task?")) {
        appState.tasks = appState.tasks.filter(t => t.id !== id);
        await saveState();
        renderTasks();
    }
}

function selectQATag(colId, tagId, el) {
    const input = document.getElementById(`qa-tag-${colId}`);
    const isSelected = input.value === tagId;
    
    // reset visual state
    const parent = el.parentElement;
    parent.querySelectorAll('.qa-tag-pill').forEach(p => {
        p.style.opacity = '0.5';
        p.style.borderWidth = '1px';
    });
    
    if (isSelected) {
        // deselect
        input.value = '';
        parent.querySelectorAll('.qa-tag-pill').forEach(p => {
            p.style.opacity = '1';
        });
    } else {
        // select
        input.value = tagId;
        el.style.opacity = '1';
        el.style.borderWidth = '2px';
    }
}

async function handleQuickAddTask(e, colId) {
    if (e.key === 'Enter') {
        const title = e.target.value.trim();
        const tagSelect = document.getElementById(`qa-tag-${colId}`);
        const tag = tagSelect ? tagSelect.value : '';
        if (title) {
            // Get today's local date in YYYY-MM-DD format
            const tzoffset = (new Date()).getTimezoneOffset() * 60000;
            const localISOTime = (new Date(Date.now() - tzoffset)).toISOString().slice(0, 10);
            
            const newTaskId = generateId();
            appState.tasks.push({
                id: newTaskId, col: colId, title, desc: '', tag, date: localISOTime, image: null
            });
            
            // Auto-sync task date to calendar as an event
            appState.events.push({
                id: generateId(),
                taskId: newTaskId,
                date: localISOTime,
                endDate: localISOTime, // quick tasks get start=end date
                title: '📋 ' + title,
                color: '#9334e6',
                desc: ''
            });

            await saveState();
            renderTasks();
            renderCalendar();
        }
    }
}

function markTaskDone(e, taskId) {
    if(e) e.stopPropagation();
    const t = appState.tasks.find(x => x.id === taskId);
    if(t && t.col !== 'done') {
        const doneCol = appState.taskCols.find(c => c.id === 'done') || appState.taskCols[appState.taskCols.length - 1];
        if (doneCol) {
            t.col = doneCol.id;
            saveState().then(renderTasks);
        }
    }
}

function formatTag(val) { return val ? val.replace('tag-','').toUpperCase() : ''; }

// Inline Task Modal Image Paste
document.getElementById('task-image-dropzone').addEventListener('paste', (e) => {
    e.preventDefault();
    const items = (e.clipboardData || e.originalEvent.clipboardData).items;
    for (let item of items) {
        if (item.type.indexOf('image') === 0) {
            const blob = item.getAsFile();
            const reader = new FileReader();
            reader.onload = (event) => {
                const dz = document.getElementById('task-image-dropzone');
                dz.innerHTML = `<img src="${event.target.result}" style="max-width: 100%; border-radius: 4px;">`;
            };
            reader.readAsDataURL(blob);
            return;
        }
    }
});

function renderTagSelect() {
    const sel = document.getElementById('task-tag');
    if (sel) {
        sel.innerHTML = '<option value="">None</option>';
        if (appState.taskTags) {
            appState.taskTags.forEach(t => {
                sel.innerHTML += `<option value="${t.id}">${t.name}</option>`;
            });
        }
    }
}

// Render inline tag chips in task modal
function renderTaskTagChips(selectedTagId) {
    const container = document.getElementById('task-tag-chips');
    const hiddenInput = document.getElementById('task-tag');
    if (!container) return;
    container.innerHTML = '';

    // None chip
    const noneChip = document.createElement('span');
    noneChip.className = 'task-tag-chip task-tag-chip-none' + ((!selectedTagId || selectedTagId==='') ? ' selected' : '');
    noneChip.textContent = 'None';
    noneChip.onclick = () => { hiddenInput.value = ''; renderTaskTagChips(''); };
    container.appendChild(noneChip);

    if (appState.taskTags) {
        appState.taskTags.forEach(t => {
            const chip = document.createElement('span');
            chip.className = 'task-tag-chip' + (selectedTagId === t.id ? ' selected' : '');
            chip.style.cssText = `background-color:${t.color}18; color:${t.color};`;
            chip.textContent = t.name;
            chip.onclick = () => { hiddenInput.value = t.id; renderTaskTagChips(t.id); };
            container.appendChild(chip);
        });
    }
}

function openTagManager() {
    renderTagManagerEditor();
    openModal('tag-modal');
}

function renderTagManagerEditor() {
    const container = document.getElementById('existing-tags-container');
    container.innerHTML = '';
    if (appState.taskTags) {
        appState.taskTags.forEach((t, i) => {
            container.innerHTML += `<div class="custom-tag-chip" draggable="true" ondragstart="dragTag(event, ${i})" ondragover="allowDrop(event)" ondrop="dropTag(event, ${i})" style="background-color: ${t.color}20; color: ${t.color}; border-color: ${t.color}40; cursor: grab; user-select: none;">${t.name} <i data-lucide="x" onclick="deleteTag('${t.id}')"></i></div>`;
        });
    }
    renderIcons();
}

function dragTag(ev, index) { ev.dataTransfer.setData("tagIndex", index); }
async function dropTag(ev, targetIndex) {
    ev.preventDefault();
    const sourceIndex = ev.dataTransfer.getData("tagIndex");
    if(sourceIndex !== null && sourceIndex !== "" && sourceIndex !== targetIndex.toString()) {
        const arr = [...appState.taskTags];
        const [moved] = arr.splice(sourceIndex, 1);
        arr.splice(targetIndex, 0, moved);
        appState.taskTags = arr;
        await saveState();
        renderTagManagerEditor();
        renderTagSelect();
        renderTasks();
    }
}

async function addNewTag() {
    const name = document.getElementById('new-tag-name').value.trim();
    const color = document.getElementById('new-tag-color').value || '#1a73e8';
    if(name) {
        if(!appState.taskTags) appState.taskTags = [];
        appState.taskTags.push({ id: 'tag-' + Date.now(), name, color });
        document.getElementById('new-tag-name').value = '';
        await saveState();
        renderTagManagerEditor();
        renderTagSelect();
        renderTasks();
    }
}

async function deleteTag(id) {
    if(confirm('Delete this tag?')) {
        appState.taskTags = appState.taskTags.filter(t => t.id !== id);
        // Remove tag from existing tasks
        appState.tasks.forEach(t => { if(t.tag === id) t.tag = ''; });
        await saveState();
        renderTagManagerEditor();
        renderTagSelect();
        renderTasks();
    }
}

// ==========  TASK INLINE MINI CALENDAR  ==========
let ticState = { year: new Date().getFullYear(), month: new Date().getMonth(), startDate: '', endDate: '', selecting: 'start' };

function renderTaskInlineCalendar(startDate, endDate) {
    ticState.startDate = startDate || '';
    ticState.endDate = endDate || '';
    if (startDate) {
        const d = new Date(startDate + 'T00:00:00');
        ticState.year = d.getFullYear();
        ticState.month = d.getMonth();
    } else {
        ticState.year = new Date().getFullYear();
        ticState.month = new Date().getMonth();
    }
    ticState.selecting = !startDate ? 'start' : (!endDate ? 'end' : 'start');
    _drawTic();
}

function _drawTic() {
    const cal = document.getElementById('task-inline-calendar');
    if (!cal) return;
    const { year, month, startDate, endDate } = ticState;
    const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
    const today = new Date(); today.setHours(0,0,0,0);

    let firstDay = new Date(year, month, 1).getDay();
    firstDay = firstDay === 0 ? 6 : firstDay - 1; // Mon-based
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    let html = `<div class="tic-header">
        <button class="tic-nav" onclick="_ticPrev()">&#8249;</button>
        <span>${MONTHS[month]} ${year}</span>
        <button class="tic-nav" onclick="_ticNext()">&#8250;</button>
    </div><div class="tic-grid">`;
    ['Mo','Tu','We','Th','Fr','Sa','Su'].forEach(d => { html += `<div class="tic-dayname">${d}</div>`; });

    for (let i = 0; i < firstDay; i++) html += '<div class="tic-day empty"></div>';

    for (let d = 1; d <= daysInMonth; d++) {
        const ds = `${year}-${String(month+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
        let cls = 'tic-day';
        const dt = new Date(ds + 'T00:00:00');
        if (dt.getTime() === today.getTime()) cls += ' today-mark';
        if (startDate && endDate && ds > startDate && ds < endDate) cls += ' in-range';
        if (startDate && ds === startDate) cls += ' range-start';
        if (endDate && ds === endDate) cls += ' range-end';
        html += `<div class="${cls}" onclick="_ticClickDay('${ds}')">${d}</div>`;
    }
    html += '</div>';
    cal.innerHTML = html;

    // update labels
    const sl = document.getElementById('task-date-label');
    const el = document.getElementById('task-enddate-label');
    if (sl) sl.textContent = startDate || '—';
    if (el) el.textContent = endDate || '—';
}

function _ticPrev() {
    ticState.month--;
    if (ticState.month < 0) { ticState.month = 11; ticState.year--; }
    _drawTic();
}
function _ticNext() {
    ticState.month++;
    if (ticState.month > 11) { ticState.month = 0; ticState.year++; }
    _drawTic();
}
function _ticClickDay(ds) {
    if (ticState.selecting === 'start' || !ticState.startDate) {
        ticState.startDate = ds;
        ticState.endDate = '';
        ticState.selecting = 'end';
    } else {
        // If clicked before startDate, swap
        if (ds < ticState.startDate) {
            ticState.endDate = ticState.startDate;
            ticState.startDate = ds;
        } else {
            ticState.endDate = ds;
        }
        ticState.selecting = 'start';
    }
    document.getElementById('task-date').value = ticState.startDate;
    document.getElementById('task-enddate').value = ticState.endDate;
    _drawTic();
}

function openTaskModal(taskId = null, e = null) {
    if (e) e.stopPropagation();
    
    let currentTag = '';
    let startDate = new Date().toISOString().split('T')[0];
    let endDate = '';

    if (taskId) {
        const t = appState.tasks.find(x => x.id === taskId);
        if (t) {
            document.getElementById('task-id').value = t.id;
            document.getElementById('task-title').value = t.title;
            document.getElementById('task-desc').value = t.desc || '';
            currentTag = t.tag || '';
            startDate = t.date || startDate;
            endDate = t.endDate || '';
            document.getElementById('task-image-dropzone').innerHTML = t.image ? `<img src="${t.image}" style="max-width: 100%; border-radius: 4px;">` : '';
            document.getElementById('btn-delete-task').style.display = 'inline-block';
        }
    } else {
        document.getElementById('task-id').value = '';
        document.getElementById('task-title').value = '';
        document.getElementById('task-desc').value = '';
        currentTag = '';
        document.getElementById('task-image-dropzone').innerHTML = '';
        document.getElementById('btn-delete-task').style.display = 'none';
    }

    document.getElementById('task-tag').value = currentTag;
    document.getElementById('task-date').value = startDate;
    document.getElementById('task-enddate').value = endDate;

    renderTaskTagChips(currentTag);
    renderTaskInlineCalendar(startDate, endDate);
    openModal('task-modal');
}

async function saveTask() {
    const id = document.getElementById('task-id').value;
    const title = document.getElementById('task-title').value.trim();
    
    const dz = document.getElementById('task-image-dropzone');
    const imgEl = dz.querySelector('img');
    const image = imgEl ? imgEl.src : null;

    if (title) {
        const taskData = {
            id: id || generateId(),
            col: appState.taskCols.length > 0 ? appState.taskCols[0].id : 'todo',
            title,
            desc: document.getElementById('task-desc').value.trim(),
            tag: document.getElementById('task-tag').value,
            date: document.getElementById('task-date').value,
            endDate: document.getElementById('task-enddate').value,
            image
        };

        if (id) {
            const idx = appState.tasks.findIndex(x => x.id === id);
            if (idx > -1) {
                taskData.col = appState.tasks[idx].col;
                appState.tasks[idx] = taskData;
            }
        } else {
            appState.tasks.push(taskData);
        }

        // Auto-sync task date to calendar as an event (if start date set)
        if (taskData.date) {
            const calTitle = '📋 ' + taskData.title;
            const existingEvIdx = appState.events.findIndex(ev => ev.taskId === taskData.id);
            const calEv = {
                id: existingEvIdx > -1 ? appState.events[existingEvIdx].id : generateId(),
                taskId: taskData.id,
                date: taskData.date,
                endDate: taskData.endDate || taskData.date,
                title: calTitle,
                color: '#9334e6',
                desc: taskData.desc || ''
            };
            if (existingEvIdx > -1) appState.events[existingEvIdx] = calEv;
            else appState.events.push(calEv);
        }

        await saveState(); 
        renderTasks();
        renderCalendar();
        closeModal('task-modal');
    }
}

async function deleteOpenedTask() {
    const id = document.getElementById('task-id').value;
    if (id && confirm("Delete task?")) {
        appState.tasks = appState.tasks.filter(t => t.id !== id);
        await saveState(); 
        renderTasks();
        closeModal('task-modal');
    }
}

// Dnd Tasks
function allowDrop(ev) { ev.preventDefault(); }
function dragTask(ev, id) { ev.dataTransfer.setData("taskId", id); }
async function drop(ev) {
    ev.preventDefault();
    const taskId = ev.dataTransfer.getData("taskId");
    const targetColEl = ev.target.closest('.kanban-column');
    if(targetColEl) {
        const targetCol = targetColEl.id.replace('col-', '');
        const task = appState.tasks.find(t => t.id === taskId);
        if(task && targetCol) {
            task.col = targetCol;
            await saveState(); 
            renderTasks();
        }
    }
}

// ------ 4. BOARD TAB ------
let activeTool = 'pointer';
let boardHistory = [];
let boardFuture = [];

function snapshotBoard() {
    boardHistory.push(JSON.stringify(appState.boardItems));
    if (boardHistory.length > 50) boardHistory.shift();
    boardFuture = [];
}
function boardUndo() {
    if (!boardHistory.length) return;
    boardFuture.push(JSON.stringify(appState.boardItems));
    appState.boardItems = JSON.parse(boardHistory.pop());
    saveState().then(renderBoard);
}
function boardRedo() {
    if (!boardFuture.length) return;
    boardHistory.push(JSON.stringify(appState.boardItems));
    appState.boardItems = JSON.parse(boardFuture.pop());
    saveState().then(renderBoard);
}

function renderBoard() {
    const canvas = document.getElementById('infinite-canvas');
    if (!canvas) return;
    const contentBox = document.getElementById('canvas-content') || canvas;

    // Clear old draggable nodes
    contentBox.querySelectorAll('.draggable').forEach(c => c.remove());
    
    const drawGroup = document.getElementById('draw-lines');
    const mindmapGroup = document.getElementById('mindmap-lines');
    
    if (drawGroup) drawGroup.innerHTML = '';
    if (mindmapGroup) mindmapGroup.innerHTML = '';

    appState.boardItems.forEach(item => {
        if (item.type === 'draw') {
            const transform = (item.x || item.y) ? `transform="translate(${item.x || 0}, ${item.y || 0})"` : '';
            drawGroup.innerHTML += `<path id="board-${item.id}" d="${item.content}" ${transform} stroke="${appState.adminSettings.themeColor || '#1a73e8'}" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round" />`;
            return;
        }
        if (item.type === 'line') {
            mindmapGroup.innerHTML += `<path id="board-${item.id}" d="${item.content}" stroke="#9aa0a6" stroke-width="2" fill="none" marker-end="url(#arrowhead)" />`;
            return;
        }

        const deleteBtnHtml = `<button class="drag-delete" onclick="deleteBoardItem('${item.id}')"><i data-lucide="x" style="width:14px;height:14px;"></i></button>`;
        const dragHandleHtml = `<div class="drag-handle"><i data-lucide="grip-horizontal"></i></div>`;
        const portHtml = `<div class="node-port" onmousedown="startDrawLine(event, '${item.id}')" title="Drag to connect"></div>`;

        if (item.type === 'rect') {
            contentBox.insertAdjacentHTML('beforeend', `
                <div class="draggable shape-rect" id="board-${item.id}" 
                     title="Chuột giữa để đổi màu / Nhấn đúp sửa chữ / Chuột phải đổi kích thước" 
                     onauxclick="handleMiddleClickChangeColor(event, '${item.id}')" 
                     ondblclick="editBoardNodeText('${item.id}', 'rect')" 
                     oncontextmenu="handleTextRightClick(event, '${item.id}')" 
                     style="left:${item.x}px; top:${item.y}px; width:${item.w}px; height:${item.h}px; background-color:${item.color}; z-index:${item.z}; display:flex; align-items:center; justify-content:center; text-align:center;">
                    <div class="board-rect-text" id="board-text-inner-${item.id}" contenteditable="false" oninput="updateBoardNode('${item.id}', this.innerHTML)" onblur="blurBoardNodeText('${item.id}', 'rect')" style="width:100%; max-height:100%; box-sizing:border-box; max-width:100%; padding:16px; outline:none; cursor:text; overflow:hidden; font-weight:500; font-size:16px; color:${getContrastColor(item.color || '#f1f3f4')}; pointer-events:none; word-wrap:break-word; overflow-wrap:break-word; white-space:pre-wrap; line-height:1.4;">${item.content||''}</div>
                    ${portHtml}
                    <div class="drag-header" style="background:transparent; border:none;">${dragHandleHtml}${deleteBtnHtml}</div>
                    <div class="node-add-btn top" ondblclick="handleNodeAddBtn(event, '${item.id}', 'top')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg></div>
                    <div class="node-add-btn right" ondblclick="handleNodeAddBtn(event, '${item.id}', 'right')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M12 5l7 7-7 7"/></svg></div>
                    <div class="node-add-btn bottom" ondblclick="handleNodeAddBtn(event, '${item.id}', 'bottom')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M19 12l-7 7-7-7"/></svg></div>
                    <div class="node-add-btn left" ondblclick="handleNodeAddBtn(event, '${item.id}', 'left')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg></div>
                </div>
            `);
            return;
        }

        if (item.type === 'text') {
            contentBox.insertAdjacentHTML('beforeend', `
                <div class="draggable board-text-node" id="board-${item.id}" 
                     title="Chuột giữa để đổi màu / Nhấn đúp để sửa chữ / Chuột phải để đổi size" 
                     onauxclick="handleMiddleClickChangeColor(event, '${item.id}')"
                     oncontextmenu="handleTextRightClick(event, '${item.id}')" 
                     ondblclick="editBoardNodeText('${item.id}', 'text')" 
                     style="left:${item.x}px; top:${item.y}px; z-index:${item.z}; color:${item.color||'#1a1a1a'}; font-size:${item.size||20}px;">
                    <div class="drag-header board-text-controls">${dragHandleHtml}${deleteBtnHtml}</div>
                    <div id="board-text-inner-${item.id}" contenteditable="false" class="board-text-content" oninput="updateBoardNode('${item.id}', this.innerHTML)" onblur="blurBoardNodeText('${item.id}', 'text')" style="outline:none; min-width:60px; min-height:1em; pointer-events:none;">${item.content}</div>
                </div>
            `);
            return;
        }

        let innerHtml = '';
        if(item.type === 'note') {
            innerHtml = `
                <div class="drag-header">${dragHandleHtml}${deleteBtnHtml}</div>
                <textarea id="board-text-inner-${item.id}" oninput="updateBoardNode('${item.id}', this.value)" onblur="blurBoardNodeText('${item.id}', 'note')" style="pointer-events:none;" readonly>${item.content}</textarea>
            `;
        } else if(item.type === 'image') {
            innerHtml = `
                <div class="drag-header">${dragHandleHtml}${deleteBtnHtml}</div>
                <img src="${item.content}" alt="Board Image" draggable="false">
            `;
        }

        contentBox.insertAdjacentHTML('beforeend', `
            <div class="draggable ${item.type === 'note' ? 'sticky-note' : 'image-ref'}" id="board-${item.id}" onauxclick="handleElementMiddleClick(event, '${item.id}')" ${item.type === 'note' ? `ondblclick="editBoardNodeText('${item.id}', 'note')"` : ''} style="left:${item.x}px; top:${item.y}px; z-index:${item.z}">
                ${portHtml}
                ${innerHtml}
            </div>
        `);
    });
    renderIcons();

    // After rendering, wire click-to-select AND drag on all draggables
    canvas.querySelectorAll('.draggable').forEach(el => {
        el.addEventListener('mousedown', (e) => {
            if (activeTool !== 'pointer') return;
            if (e.target.closest('.board-handle')) return;
            if (e.target.closest('.drag-delete')) return;
            if (e.target.closest('.node-port')) return;
            if (e.target.isContentEditable || e.target.tagName === 'TEXTAREA') return;

            const id = el.id.replace('board-', '');
            const item = appState.boardItems.find(b => b.id === id);

            // Ctrl + drag = duplicate element
            if (e.ctrlKey && item) {
                e.preventDefault();
                snapshotBoard();
                highestZ++;
                const clone = JSON.parse(JSON.stringify(item));
                clone.id = generateId();
                clone.x = item.x + 20;
                clone.y = item.y + 20;
                clone.z = highestZ;
                appState.boardItems.push(clone);
                selectBoardItem(clone.id, e);
                bState = {
                    mode: 'drag', startX: e.clientX, startY: e.clientY,
                    inits: [{ id: clone.id, x: clone.x, y: clone.y }]
                };
                saveState().then(renderBoard);
                showToast('Element duplicated (Ctrl+drag)');
                return;
            }

            // If this item isn't in current selection, replace selection with just this item
            if (!window.selectedIds.includes(id)) {
                selectBoardItem(id, e);
            } else {
                e.stopPropagation();
            }
            // Build inits for ALL currently selected items
            bState = {
                mode: 'drag', startX: e.clientX, startY: e.clientY,
                inits: window.selectedIds.map(sid => {
                    const sitem = appState.boardItems.find(b => b.id === sid);
                    const sel = document.getElementById(`board-${sid}`);
                    return { id: sid, x: sitem ? sitem.x : parseInt(sel ? sel.style.left : 0), y: sitem ? sitem.y : parseInt(sel ? sel.style.top : 0) };
                })
            };
        }, { capture: true });
    });

    updateLayerSelectionUI();
}
function addBoardSticky() {
    const rx = 100 + Math.random() * 50;
    const ry = 100 + Math.random() * 50;
    addBoardText(rx, ry);
}

function getNextLayerName(prefix) {
    let max = 0;
    appState.boardItems.forEach(i => {
        if (i.name && i.name.startsWith(prefix)) {
            const num = parseInt(i.name.replace(prefix, '').trim());
            if (!isNaN(num) && num > max) max = num;
        }
    });
    return `${prefix} ${max + 1}`;
}

function addBoardText(x, y) {
    const color = document.getElementById('text-color') ? document.getElementById('text-color').value : '#1a1a1a';
    const size = document.getElementById('text-size') ? parseInt(document.getElementById('text-size').value) : 20;
    highestZ++;
    snapshotBoard();
    const newId = generateId();
    appState.boardItems.push({ id: newId, type: 'text', content: '', x, y, z: highestZ, color, size, name: getNextLayerName('Text') });
    saveState().then(() => {
        renderBoard();
        setTimeout(() => {
            const node = document.getElementById(`board-${newId}`);
            if (node) {
                editBoardNodeText(newId, 'text');
                selectBoardItem(newId, null);
            }
        }, 50);
    });
}

// ------ Layer Manager ------
let isLayerManagerPinned = false;
function togglePinLayerManager(e) {
    if (e) { e.preventDefault(); e.stopPropagation(); }
    isLayerManagerPinned = !isLayerManagerPinned;
    const btn = document.getElementById('btn-pin-layers');
    if (btn) {
        const icon = btn.querySelector('svg') || btn.querySelector('i');
        if(icon) icon.style.transform = isLayerManagerPinned ? 'rotate(45deg)' : 'none';
        btn.style.color = isLayerManagerPinned ? 'var(--primary-color)' : '';
        btn.title = isLayerManagerPinned ? 'Unpin Panel' : 'Pin Panel';
    }
}

function toggleLayerManager(e) {
    if (e) { e.preventDefault(); e.stopPropagation(); }
    const lm = document.getElementById('layer-manager');
    const btn = document.getElementById('btn-toggle-layers');
    if (!lm) return;
    
    // Nếu bảng layer đang mở thì KHÔNG làm gì cả (tránh chạy lại renderLayers gây giật UI)
    if (lm.style.display === 'flex') return;
    
    lm.style.display = 'flex';
    if (btn) btn.classList.add('active');
    renderLayers();
}

function renameLayer(id, newName) {
    const item = appState.boardItems.find(x => x.id === id);
    if(item) { item.name = newName; saveState().then(() => renderLayers()); }
}

function renderLayers() {
    const list = document.getElementById('layer-list');
    if (!list) return;
    list.innerHTML = '';
    const sorted = [...appState.boardItems].filter(i=>i.type!=='line').sort((a,b) => (b.z||0) - (a.z||0));
    sorted.forEach((item, index) => {
        let icon = 'square';
        let label = item.name || '';
        if (!label) {
            if (item.type === 'text') { label = item.content ? item.content.substring(0,18) : 'Text'; }
            else if (item.type === 'note') { label = item.content ? item.content.substring(0,18) : 'Note'; }
            else if (item.type === 'image') { label = 'Image'; }
            else if (item.type === 'draw') { label = 'Drawing'; }
            else label = 'Shape';
        }
        if (!label) label = '(empty)';

        const isSelected = window.selectedIds.includes(item.id);
        const bg = isSelected ? 'rgba(26,115,232,0.1)' : 'white';
        const border = isSelected ? '1px solid rgba(26,115,232,0.5)' : '1px solid rgba(0,0,0,0.05)';

        list.innerHTML += `
            <div id="layer-row-${item.id}" draggable="true" ondragstart="event.dataTransfer.setData('layerId', '${item.id}'); event.stopPropagation();" ondragover="event.preventDefault()" ondrop="dropLayer(event, '${item.id}')" style="display:flex; justify-content:space-between; align-items:center; padding:6px 8px; background:${bg}; border-radius:6px; border:${border}; font-size:12px; cursor:grab; transition:all 0.2s;" onclick="selectBoardItem('${item.id}', event)">
                <div style="display:flex; align-items:center; gap:8px; overflow:hidden;">
                    <i data-lucide="${icon}" style="width:14px;height:14px; color:#6b778c;"></i>
                    <input type="text" value="${label.replace(/"/g, '&quot;')}" onchange="renameLayer('${item.id}', this.value); this.blur();" onkeydown="if(event.key==='Enter') { renameLayer('${item.id}', this.value); this.blur(); }" onmousedown="event.stopPropagation()" style="border:none;background:transparent;outline:none; width:130px; font-size:12px; color:inherit; pointer-events:all; opacity:${label==='(empty)'?'0.5':'1'}" onclick="event.stopPropagation()">
                </div>
                <div style="display:flex; gap:4px;">
                    <button onclick="moveLayerUp('${item.id}', event)" title="Move Up" style="border:none; background:transparent; cursor:pointer; color:#6b778c; display:${index===0?'none':'block'};"><i data-lucide="chevron-up" style="width:14px;height:14px;"></i></button>
                    <button onclick="moveLayerDown('${item.id}', event)" title="Move Down" style="border:none; background:transparent; cursor:pointer; color:#6b778c; display:${index===sorted.length-1?'none':'block'};"><i data-lucide="chevron-down" style="width:14px;height:14px;"></i></button>
                </div>
            </div>
        `;
    });
    renderIcons();
}

async function dropLayer(ev, targetId) {
    ev.preventDefault();
    ev.stopPropagation();
    const srcId = ev.dataTransfer.getData("layerId");
    if (srcId && srcId !== targetId) {
        const srcItem = appState.boardItems.find(x => x.id === srcId);
        const tgtItem = appState.boardItems.find(x => x.id === targetId);
        if (srcItem && tgtItem && srcItem !== tgtItem) {
            const oldZ = srcItem.z || 0;
            const tgtZ = tgtItem.z || 0;
            if (oldZ > tgtZ) {
                // Dragged down the visual list -> place visually below (lower Z)
                srcItem.z = tgtZ - 0.5;
            } else {
                // Dragged up the visual list -> place visually above (higher Z)
                srcItem.z = tgtZ + 0.5;
            }
            reindexLayers();
            await saveState(); 
            renderBoard();
            renderLayers();
        }
    }
}

function showToast(msg, duration = 2500) {
    const t = document.getElementById('toast-notification');
    if(t) {
        t.innerText = msg;
        t.style.opacity = '1';
        t.style.transform = 'translateX(-50%) translateY(0)';
        clearTimeout(t._toastTimer);
        t._toastTimer = setTimeout(() => {
            t.style.opacity = '0';
            t.style.transform = 'translateX(-50%) translateY(100px)';
        }, duration);
    }
}

// --- BOARD TABS & MANAGEMENT ---
function getContrastColor(hex) {
    if(!hex) return '#1a1a1a';
    if(hex.startsWith('#')) hex = hex.substring(1);
    if(hex.length === 3) hex = hex.split('').map(c=>c+c).join('');
    if(hex.length !== 6) return '#1a1a1a';
    const r = parseInt(hex.substring(0,2), 16);
    const g = parseInt(hex.substring(2,4), 16);
    const b = parseInt(hex.substring(4,6), 16);
    const yiq = ((r*299)+(g*587)+(b*114))/1000;
    return (yiq >= 128) ? '#1a1a1a' : '#ffffff';
}

function renderBoardTabs() {
    const container = document.getElementById('board-tabs-container');
    if (!container) return;
    
    // Ensure default schema
    if (!appState.boards) appState.boards = [];
    if (!appState.activeBoardId) appState.activeBoardId = 'default';
    
    // Auto-migrate legacy savedBoards or boardItems
    if (appState.boards.length === 0) {
        if (appState.savedBoards && appState.savedBoards.length > 0) {
            appState.boards = JSON.parse(JSON.stringify(appState.savedBoards));
            appState.activeBoardId = appState.boards[0].id;
        } else {
            appState.boards.push({ id: 'default', name: 'Main Board', items: appState.boardItems || [] });
        }
    }
    
    let html = '';
    appState.boards.forEach(b => {
        const isActive = b.id === appState.activeBoardId;
        html += `
            <div class="board-tab ${isActive ? 'active' : ''}" 
                 id="board-tab-${b.id}"
                 onclick="if(!this.isContentEditable) switchBoard('${b.id}')" 
                 ondblclick="renameBoard('${b.id}')" 
                 oncontextmenu="deleteBoardTab(event, '${b.id}')"
                 title="Right-click to delete, Double-click to rename">
                ${b.name}
            </div>
        `;
    });
    html += `<div class="board-tab-add" onclick="addNewBoardTab()" title="New Board"><i data-lucide="plus" style="width:14px;height:14px;"></i></div>`;
    
    container.innerHTML = html;
    renderIcons();
}

function syncActiveBoardItems() {
    // Save current active board items back to the board list before switching or saving
    const currentBoard = appState.boards.find(b => b.id === appState.activeBoardId);
    if (currentBoard) {
        currentBoard.items = JSON.parse(JSON.stringify(appState.boardItems));
    }
}

function switchBoard(id) {
    if (id === appState.activeBoardId) return;
    
    // Explicitly sync current active board items back into appState.boards array synchronously
    const currentBoard = appState.boards.find(b => b.id === appState.activeBoardId);
    if (currentBoard) {
        currentBoard.items = JSON.parse(JSON.stringify(appState.boardItems || []));
    }
    
    const targetBoard = appState.boards.find(b => b.id === id);
    if (targetBoard) {
        appState.boardItems = targetBoard.items ? JSON.parse(JSON.stringify(targetBoard.items)) : [];
        appState.activeBoardId = id;
    }
    
    boardHistory = [];
    highestZ = 0;
    appState.boardItems.forEach(i => { if((i.z||0)>highestZ) highestZ = i.z; });
    
    boardZoom = 1; boardPanX = 0; boardPanY = 0; 
    applyBoardTransform();
    
    // Clear the board DOM before render to prevent artifacts
    const canvasBox = document.getElementById('canvas-content') || document.getElementById('infinite-canvas');
    if (canvasBox) canvasBox.querySelectorAll('.draggable').forEach(n => n.remove());
    
    renderBoardTabs();
    renderBoard();
    renderLayers();
    saveState(); // Run saveState fully asynchronously without delaying UI updates
}

function addNewBoardTab() {
    syncActiveBoardItems(); // Save current
    
    const newId = generateId();
    const newBoard = { id: newId, name: 'Board ' + (appState.boards.length + 1), items: [] };
    appState.boards.push(newBoard);
    
    appState.activeBoardId = newId;
    appState.boardItems = [];
    
    boardHistory = [];
    highestZ = 0;
    
    boardZoom = 1; boardPanX = 0; boardPanY = 0; 
    applyBoardTransform();
    
    saveState().then(() => {
        renderBoardTabs();
        renderBoard();
        renderLayers();
    });
}

function renameBoard(id) {
    const el = document.getElementById(`board-tab-${id}`);
    if (!el) return;
    el.contentEditable = true;
    el.focus();
    
    if (window.getSelection && document.createRange) {
        const range = document.createRange();
        range.selectNodeContents(el);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
    }
    
    const saveEdit = () => {
        el.contentEditable = false;
        const newName = el.innerText.trim() || 'Untitled';
        const board = appState.boards.find(b => b.id === id);
        if (board && board.name !== newName) {
            board.name = newName;
            saveState();
        }
        renderBoardTabs();
    };

    el.onblur = saveEdit;
    el.onkeydown = (e) => {
        if(e.key === 'Enter') { e.preventDefault(); el.blur(); }
        if(e.key === 'Escape') { el.innerText = appState.boards.find(b=>b.id===id).name; el.blur(); }
    };
}

function deleteBoardTab(e, id) {
    e.preventDefault();
    if (appState.boards.length <= 1) {
        alert("Cannot delete the last board.");
        return;
    }
    const board = appState.boards.find(b => b.id === id);
    if (confirm(`Delete board "${board.name}"? This cannot be undone.`)) {
        appState.boards = appState.boards.filter(b => b.id !== id);
        
        // If we deleted the active board, switch to the first available one
        if (id === appState.activeBoardId && appState.boards.length > 0) {
            const nextBoard = appState.boards[0];
            appState.boardItems = nextBoard.items ? JSON.parse(JSON.stringify(nextBoard.items)) : [];
            appState.activeBoardId = nextBoard.id;
        }
        
        boardHistory = [];
        highestZ = 0;
        appState.boardItems.forEach(i => { if((i.z||0)>highestZ) highestZ = i.z; });
        
        saveState().then(() => {
            renderBoardTabs();
            renderBoard();
            renderLayers();
        });
    }
}

function toggleSaveLoadPanel() {
    // Disabled legacy saveload panel — using Tabs instead
}
function loadSavedBoard(id) {}
function deleteSavedBoard(id) {}

function populateSavedBoards() {
    // Update the floating panel list
    populateSavedBoardsList();
}

function populateSavedBoardsList() {
    const container = document.getElementById('saved-boards-list');
    if (!container) return;
    container.innerHTML = '';
    if (!appState.savedBoards || appState.savedBoards.length === 0) {
        container.innerHTML = '<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:12px 0;">No boards saved yet.</div>';
        return;
    }
    appState.savedBoards.forEach(b => {
        const row = document.createElement('div');
        row.className = 'saved-board-row';
        row.innerHTML = `
            <span class="board-row-name" title="${b.name}">${b.name}</span>
            <div class="board-row-actions">
                <button onclick="loadSavedBoard('${b.id}'); event.stopPropagation();" title="Load"><i data-lucide="folder-open" style="width:13px;height:13px;"></i></button>
                <button onclick="confirmDeleteSavedBoard('${b.id}'); event.stopPropagation();" title="Delete"><i data-lucide="trash-2" style="width:13px;height:13px;"></i></button>
            </div>
        `;
        container.appendChild(row);
    });
    renderIcons();
}


function moveLayerUp(id, e) {
    if(e) { e.stopPropagation(); e.preventDefault(); }
    reindexLayers();
    const sorted = [...appState.boardItems].filter(i=>i.type!=='line').sort((a,b)=>(b.z||0)-(a.z||0));
    const idx = sorted.findIndex(x => x.id === id);
    if(idx > 0) { // Can move up (swap with the one before it in sorted array)
        const aboveItem = sorted[idx-1];
        const currentItem = sorted[idx];
        const tempZ = currentItem.z;
        currentItem.z = aboveItem.z;
        aboveItem.z = tempZ;
        saveState().then(() => { renderBoard(); renderLayers(); });
    }
}

function moveLayerDown(id, e) {
    if(e) { e.stopPropagation(); e.preventDefault(); }
    reindexLayers();
    const sorted = [...appState.boardItems].filter(i=>i.type!=='line').sort((a,b)=>(b.z||0)-(a.z||0));
    const idx = sorted.findIndex(x => x.id === id);
    if(idx < sorted.length - 1) { // Can move down (swap with the one after it)
        const belowItem = sorted[idx+1];
        const currentItem = sorted[idx];
        const tempZ = currentItem.z;
        currentItem.z = belowItem.z;
        belowItem.z = tempZ;
        saveState().then(() => { renderBoard(); renderLayers(); });
    }
}

function reindexLayers() {
    appState.boardItems.sort((a,b) => (a.z||0) - (b.z||0));
    appState.boardItems.forEach((item, idx) => { item.z = idx + 1; });
    highestZ = appState.boardItems.length + 1;
}

function setBoardTool(tool) {
    activeTool = tool;
    
    document.querySelectorAll('.tool-btn').forEach(btn => {
        btn.classList.remove('active');
        btn.style.backgroundColor = 'white';
        btn.style.borderColor = 'var(--border-color)';
    });
    
    const activeBtn = document.getElementById(`btn-tool-${tool}`);
    if(activeBtn) {
        activeBtn.classList.add('active');
        activeBtn.style.backgroundColor = 'var(--bg-active)';
        activeBtn.style.borderColor = 'var(--primary-color)';
    }
    
    const eraserPanel = document.getElementById('eraser-tools');
    const shapePanel = document.getElementById('shape-tools');
    const textPanel = document.getElementById('text-tools');
    if(eraserPanel) eraserPanel.style.display = (tool === 'eraser') ? 'flex' : 'none';
    if(shapePanel) shapePanel.style.display = (tool === 'shape') ? 'flex' : 'none';
    if(textPanel) textPanel.style.display = (tool === 'text') ? 'flex' : 'none';
    
    const canvas = document.getElementById('infinite-canvas');
    if(!canvas) return;
    if (tool === 'draw') canvas.style.cursor = 'crosshair';
    else if (tool === 'eraser') canvas.style.cursor = 'cell';
    else if (tool === 'shape') canvas.style.cursor = 'crosshair';
    else if (tool === 'text') canvas.style.cursor = 'text';
    else canvas.style.cursor = 'default';
    
    canvas.classList.toggle('drawing-mode', tool !== 'pointer');
}

function eraseAt(e) {
    const canvas = document.getElementById('infinite-canvas');
    if (!canvas) return;
    const pt = getBoardPoint(e);
    const mx = pt.x;
    const my = pt.y;
    const radius = (parseInt(document.getElementById('eraser-size').value) || 30) / 2;

    let modified = false;

    [[-radius, 0], [radius, 0], [0, -radius], [0, radius], [0, 0]].forEach(([dx, dy]) => {
        const els = document.elementsFromPoint(e.clientX + dx, e.clientY + dy);
        els.forEach(el => {
            if (el.id && el.id.startsWith('board-')) {
                const id = el.id.replace('board-', '');
                if (appState.boardItems.some(x => x.id === id)) {
                    appState.boardItems = appState.boardItems.filter(b => b.id !== id && b.from !== id && b.to !== id);
                    modified = true;
                }
            }
        });
    });

    appState.boardItems = appState.boardItems.filter(item => {
        if (item.type === 'draw') {
            const el = document.getElementById(`board-${item.id}`);
            if (el) {
                const bb = el.getBBox();
                if (mx >= bb.x - radius && mx <= bb.x + bb.width + radius &&
                    my >= bb.y - radius && my <= bb.y + bb.height + radius) {
                    modified = true;
                    return false;
                }
            }
        }
        return true;
    });

    if (modified) saveState().then(() => { renderBoard(); renderLayers(); });
}
function deleteBoardItem(id) {
    appState.boardItems = appState.boardItems.filter(b => b.id !== id && b.from !== id && b.to !== id);
    saveState().then(() => { renderBoard(); renderLayers(); });
}
function updateBoardNode(id, val) {
    const item = appState.boardItems.find(b => b.id === id);
    if(item) { item.content = val; saveState(); }
}

const LATTE_COLORS = ['#ffffff', '#dc8a78', '#ea76cb', '#ca9ee6', '#40a02b', '#1e66f5', '#333333'];

let paletteTargetId = null;

function cycleToolColor(inputId, e) {
    const ev = e || window.event;
    if (ev) ev.stopPropagation();
    const input = document.getElementById(inputId);
    const btn = document.getElementById(inputId + '-btn');
    if (!input || !btn) return;
    let popup = document.getElementById('color-palette-popup');
    if(popup && popup.style.display !== 'none' && paletteTargetId === inputId) {
        popup.style.display = 'none';
        paletteTargetId = null;
        return;
    }
    paletteTargetId = inputId; // recycle logic for tool button
    showColorPalette(btn.getBoundingClientRect().left, btn.getBoundingClientRect().bottom + 4);
}

function handleElementMiddleClick(e, id) {
    if (e.button !== 1) return;
    e.preventDefault();
    e.stopPropagation();
    cycleElementColor(e, id);
}

function cycleElementColor(e, id) {
    if (e) {
        e.preventDefault();
        e.stopPropagation();
    }
    const item = appState.boardItems.find(x => x.id === id);
    if (!item) return;

    const currentColor = (item.color || LATTE_COLORS[0]).toLowerCase();
    const idx = LATTE_COLORS.findIndex(c => c.toLowerCase() === currentColor);
    const nextIdx = (idx + 1) % LATTE_COLORS.length;
    const nextColor = LATTE_COLORS[nextIdx];

    item.color = nextColor;
    snapshotBoard();

    const el = document.getElementById(`board-${item.id}`);
    if (el) {
        if (item.type === 'rect') {
            el.style.backgroundColor = nextColor;
            const innerTxt = document.getElementById(`board-text-inner-${item.id}`);
            if (innerTxt) innerTxt.style.color = getContrastColor(nextColor);
        }
        else if (item.type === 'text')  el.style.color = nextColor;
        else if (item.type === 'note')  el.style.backgroundColor = nextColor + '66';
    }

    saveState();
    showToast(`Color → ${nextColor}`, 900);
}

function handleMiddleClickChangeColor(e, id) {
    if (e.button === 1) {
        e.preventDefault(); e.stopPropagation();
        cycleElementColor(null, id);
    }
}

function handleSquareMiddleClick(e, id) { 
    if (e.button === 1) { 
        e.preventDefault(); e.stopPropagation(); 
        editBoardNodeText(id, 'rect'); 
    } 
}

function handleTextRightClick(e, id) {
    e.preventDefault();
    e.stopPropagation();
    const item = appState.boardItems.find(x => x.id === id);
    if (!item) return;
    
    const currSize = item.size || (item.type === 'rect' ? 16 : 20);
    const input = prompt("Nhập kích thước chữ (px):", currSize);
    if (!input) return;
    
    const nextSize = parseInt(input.trim(), 10);
    if (isNaN(nextSize) || nextSize < 6 || nextSize > 300) {
        showToast("Kích thước không hợp lệ (6-300)");
        return;
    }
    
    item.size = nextSize;
    snapshotBoard();
    
    const nodeEl = document.getElementById(`board-${id}`);
    if (nodeEl) nodeEl.style.fontSize = nextSize + 'px';
    
    const innerEl = document.getElementById(`board-text-inner-${id}`);
    if (innerEl) innerEl.style.fontSize = nextSize + 'px';
    
    saveState();
    showToast(`Kích thước → ${nextSize}px`, 900);
}

function showColorPalette(x, y) {
    let popup = document.getElementById('color-palette-popup');
    if (!popup) return;
    // Always rebuild to ensure onclick closures are fresh
    popup.innerHTML = '';
    LATTE_COLORS.forEach(c => {
        const btn = document.createElement('div');
        btn.style.cssText = `width:24px; height:24px; border-radius:12px; cursor:pointer; background:${c}; box-shadow:inset 0 0 2px rgba(0,0,0,0.1);`;
        btn.addEventListener('mousedown', (ev) => ev.stopPropagation());
        btn.addEventListener('click', (ev) => { ev.stopPropagation(); applyPaletteColor(c); });
        popup.appendChild(btn);
    });
    popup.style.display = 'grid';
    popup.style.left = x + 'px';
    popup.style.top = y + 'px';
}

function applyPaletteColor(c) {
    if(paletteTargetId === 'shape-color' || paletteTargetId === 'text-color') {
        const input = document.getElementById(paletteTargetId);
        const btn = document.getElementById(paletteTargetId + '-btn');
        if(input) input.value = c;
        if(btn) btn.style.backgroundColor = c;
        
        if (window.selectedIds && window.selectedIds.length > 0) {
            let changed = false;
            window.selectedIds.forEach(id => {
                const item = appState.boardItems.find(x => x.id === id);
                if (item) {
                    if (paletteTargetId === 'shape-color' && item.type === 'rect') { item.color = c; changed = true; }
                    else if (paletteTargetId === 'text-color' && item.type === 'text') { item.color = c; changed = true; }
                }
            });
            if (changed) saveState().then(renderBoard);
        }
    } else if(paletteTargetId) {
        const item = appState.boardItems.find(x => x.id === paletteTargetId);
        if(item) {
            item.color = c;
            snapshotBoard();
            // Live-update DOM without full re-render for smoothness
            const el = document.getElementById(`board-${item.id}`);
            if (el) {
                if (item.type === 'rect') {
                    el.style.backgroundColor = c;
                } else if (item.type === 'text') {
                    el.style.color = c;
                } else if (item.type === 'note') {
                    // cycle through note background shades
                    el.style.backgroundColor = c + '55'; // translucent tint
                }
            }
            saveState().then(renderBoard);
        }
    }
    const popup = document.getElementById('color-palette-popup');
    if(popup) popup.style.display = 'none';
    paletteTargetId = null;
}

document.addEventListener('mousedown', (e) => {
    const popup = document.getElementById('color-palette-popup');
    if(popup && popup.style.display !== 'none' && !popup.contains(e.target)) {
        // Don't close if clicking the trigger button itself (onclick will handle it)
        const shapeBtn = document.getElementById('shape-color-btn');
        const textBtn = document.getElementById('text-color-btn');
        if ((shapeBtn && shapeBtn.contains(e.target)) || (textBtn && textBtn.contains(e.target))) return;
        popup.style.display = 'none';
        paletteTargetId = null;
    }
});

function editBoardNodeText(id, type) {
    const el = document.getElementById(`board-text-inner-${id}`);
    if (el) {
        if (type !== 'note') {
            el.setAttribute('contenteditable', 'true');
        } else {
            el.removeAttribute('readonly');
        }
        el.style.pointerEvents = 'auto';
        el.focus();
        // Place cursor at the end for contenteditable elements
        if (type !== 'note' && typeof window.getSelection !== "undefined" && typeof document.createRange !== "undefined") {
            const range = document.createRange();
            range.selectNodeContents(el);
            range.collapse(false);
            const sel = window.getSelection();
            sel.removeAllRanges();
            sel.addRange(range);
        }
    }
}

function blurBoardNodeText(id, type) {
    const el = document.getElementById(`board-text-inner-${id}`);
    if (el) {
        if (type !== 'note') {
            el.setAttribute('contenteditable', 'false');
        } else {
            el.setAttribute('readonly', 'true');
        }
        el.style.pointerEvents = 'none';
        const val = type === 'note' ? el.value : el.innerHTML;
        updateBoardNode(id, val);
    }
}

// ------ Selection & Resize (Figma-style) ------
let selectedIds = [];
const HANDLES = ['nw','n','ne','e','se','s','sw','w'];
window.selectedIds = selectedIds; // global attach

function selectBoardItem(id, e, keepOthers = false) {
    if (activeTool !== 'pointer') setBoardTool('pointer');
    if (e) e.stopPropagation();

    if (!keepOthers) {
        deselectAll();
        window.selectedIds = [id];
    } else {
        if (!window.selectedIds.includes(id)) window.selectedIds.push(id);
        else window.selectedIds = window.selectedIds.filter(x => x !== id);
    }

    updateSelectionUI();

    const lm = document.getElementById('layer-manager');
    if (lm && lm.style.display !== 'none') {
        renderLayers();
    }
}

function updateSelectionUI() {
    document.querySelectorAll('#board-sel-box').forEach(b => b.remove());
    document.querySelectorAll('.board-selected').forEach(el => el.classList.remove('board-selected'));
    
    window.selectedIds.forEach(sid => {
        const el = document.getElementById(`board-${sid}`);
        if (!el) return;
        el.classList.add('board-selected');
        
        if (window.selectedIds.length === 1) {
            const sel = document.createElement('div');
            sel.id = 'board-sel-box';
            sel.className = 'board-sel-box';
            el.appendChild(sel);
            HANDLES.forEach(dir => {
                const h = document.createElement('div');
                h.className = `board-handle board-handle-${dir}`;
                h.dataset.dir = dir;
                h.addEventListener('mousedown', (ev) => startResizeBoard(ev, sid, dir));
                sel.appendChild(h);
            });
        }
    });
}

function deselectAll() {
    window.selectedIds = [];
    document.querySelectorAll('.board-selected').forEach(el => {
        el.classList.remove('board-selected');
        const box = el.querySelector('#board-sel-box');
        if (box) box.remove();
    });
    updateLayerSelectionUI();
}

function startResizeBoard(e, id, dir) {
    e.stopPropagation();
    e.preventDefault();
    const item = appState.boardItems.find(b => b.id === id);
    const el = document.getElementById(`board-${id}`);
    if (!item || !el) return;

    const initX = item.x || 0;
    const initY = item.y || 0;
    const initW = item.w || el.offsetWidth;
    const initH = item.h || el.offsetHeight;

    snapshotBoard();
    bState = {
        mode: 'resize',
        id, dir,
        startX: e.clientX, startY: e.clientY,
        initX, initY, initW, initH
    };
}

function bringToFront(id) {
    // Now handled inside selectBoardItem
    selectBoardItem(id, null);
}

// Drag / Draw logic
let bState = { mode: null, id: null, activeId: null, x: 0, y: 0, path: '', startNodeId: null };

function startDragBoard(e, id) {
    if(activeTool !== 'pointer') return;
    if (!window.selectedIds.includes(id)) {
        selectBoardItem(id, e);
    } else if (e) {
        e.stopPropagation();
    }
    bState = {
        mode: 'drag', startX: e.clientX, startY: e.clientY,
        inits: window.selectedIds.map(sid => {
            const item = appState.boardItems.find(b => b.id === sid);
            const el = document.getElementById(`board-${sid}`);
            return { id: sid, x: item ? item.x : parseInt(el ? el.style.left : 0), y: item ? item.y : parseInt(el ? el.style.top : 0) };
        })
    };
}

function startDrawLine(e, id) {
    if(activeTool !== 'pointer') return;
    const canvasEl = document.getElementById('infinite-canvas');
    const portRect = e.target.getBoundingClientRect();
    const canvasRect = canvasEl.getBoundingClientRect();
    const startX = portRect.left + 6 - canvasRect.left + canvasEl.scrollLeft;
    const startY = portRect.top + 6 - canvasRect.top + canvasEl.scrollTop;

    bState = { mode: 'line', startNodeId: id, startX, startY };
    e.stopPropagation();
}

function setupCanvas() {
    const canvas = document.getElementById('infinite-canvas');
    if (!canvas) return;

    applyBoardTransform(); // Init

    window.addEventListener('beforeunload', () => saveState());

    canvas.addEventListener('mousemove', (e) => {
        let cursor = document.getElementById('eraser-cursor');
        if (activeTool === 'eraser') {
            if (!cursor) {
                cursor = document.createElement('div');
                cursor.id = 'eraser-cursor';
                cursor.style.position = 'fixed';
                cursor.style.borderRadius = '50%';
                cursor.style.border = '1px solid rgba(0,0,0,0.5)';
                cursor.style.backgroundColor = 'rgba(255,255,255,0.4)';
                cursor.style.pointerEvents = 'none';
                cursor.style.zIndex = '999999';
                cursor.style.transform = 'translate(-50%, -50%)';
                document.body.appendChild(cursor);
            }
            const radius = (parseInt(document.getElementById('eraser-size').value) || 30);
            cursor.style.width = (radius * boardZoom) + 'px';
            cursor.style.height = (radius * boardZoom) + 'px';
            cursor.style.left = e.clientX + 'px';
            cursor.style.top = e.clientY + 'px';
            cursor.style.display = 'block';
        } else if (cursor) {
            cursor.style.display = 'none';
        }
    });

    canvas.addEventListener('mouseleave', () => {
        const cursor = document.getElementById('eraser-cursor');
        if (cursor) cursor.style.display = 'none';
    });

    // Fix contextmenu block from default if needed, currently custom ctx not implemented globally
    canvas.addEventListener('mousedown', (e) => {
        // Deselect when clicking canvas background
        if (!e.target.closest('.draggable') && !e.target.closest('.node-add-btn')) {
            if (activeTool === 'pointer') {
                if (e.button === 1 || e.shiftKey || e.ctrlKey) {
                    deselectAll();
                    document.body.style.cursor = 'grabbing';
                    bState = { mode: 'pan', startX: e.clientX, startY: e.clientY, startPanX: boardPanX, startPanY: boardPanY };
                } else {
                    if (!e.metaKey && !e.ctrlKey) deselectAll();
                    const pt = getBoardPoint(e);
                    bState = { mode: 'select-box', originX: pt.x, originY: pt.y, startX: e.clientX, startY: e.clientY };
                    const box = document.createElement('div');
                    box.id = 'board-selection-box';
                    box.style.position = 'absolute';
                    box.style.border = '1px dashed rgba(26,115,232,0.8)';
                    box.style.backgroundColor = 'rgba(26,115,232,0.1)';
                    box.style.pointerEvents = 'none';
                    box.style.zIndex = '99999';
                    document.getElementById('canvas-content').appendChild(box);
                }
                return;
            }
            deselectAll();
        }
        if(activeTool === 'pointer') return;
        if(e.target.closest('.node-add-btn')) return; // handled by handleNodeAddBtn
        if(e.target.closest('.board-panel') || e.target.closest('#board-tabs-container') || e.target.closest('.board-fab')) return; // Ignore clicks on UI elements
        if(e.target.closest('.draggable') && activeTool !== 'eraser') return;
        
        const pt = getBoardPoint(e);
        const x = pt.x;
        const y = pt.y;
        const activeId = generateId();

        if (activeTool === 'draw') {
            snapshotBoard();
            const startX = x; const startY = y;
            bState = { 
                mode: 'draw', activeId, path: `M ${startX} ${startY}`,
                currentX: startX, currentY: startY, targetX: startX, targetY: startY 
            };
            const newDraw = { id: activeId, type: 'draw', content: bState.path, name: getNextLayerName('Draw'), x: 0, y: 0, z: highestZ };
            appState.boardItems.push(newDraw);
            
            const drawGroup = document.getElementById('draw-lines');
            const lm = document.getElementById('layer-manager');
            if (lm && lm.style.display !== 'none') renderLayers();
            if (drawGroup) {
                const pathEl = document.createElementNS("http://www.w3.org/2000/svg", "path");
                pathEl.setAttribute('id', `board-${activeId}`);
                pathEl.setAttribute('d', bState.path);
                pathEl.setAttribute('stroke', appState.adminSettings.themeColor || '#1a73e8');
                pathEl.setAttribute('stroke-width', '3');
                pathEl.setAttribute('fill', 'none');
                pathEl.setAttribute('stroke-linecap', 'round');
                pathEl.setAttribute('stroke-linejoin', 'round');
                drawGroup.appendChild(pathEl);
            }
            if(window.smoothDrawReq) cancelAnimationFrame(window.smoothDrawReq);
            window.smoothDrawReq = requestAnimationFrame(animateSmoothDraw);
        } else if (activeTool === 'eraser') {
            bState = { mode: 'erase' };
            eraseAt(e);
        } else if (activeTool === 'shape') {
            const color = document.getElementById('shape-color').value || '#f1f3f4';
            bState = { mode: 'shape', activeId, originX: x, originY: y };
            highestZ++;
            snapshotBoard();
            const newRect = { id: activeId, type: 'rect', color, x, y, w: 0, h: 0, z: highestZ, name: getNextLayerName('Shape') };
            appState.boardItems.push(newRect);
            renderBoard();
        } else if (activeTool === 'text') {
            addBoardText(x, y);
            setBoardTool('pointer');
        }
    });

    // Helper for Paste & DragDrop
    const processAndAddImage = (file, dropX, dropY) => {
        if (!file || file.type.indexOf('image') !== 0) return;
        const reader = new FileReader();
        reader.onload = async (event) => {
            const img = new Image();
            img.onload = async () => {
                // Resize if too big (max 1600px dimension) to stay light, preserve detail
                let w = img.width, h = img.height;
                const MAX_DIM = 1600;
                if (w > MAX_DIM || h > MAX_DIM) {
                    const ratio = Math.min(MAX_DIM / w, MAX_DIM / h);
                    w *= ratio; h *= ratio;
                }
                const cvs = document.createElement('canvas');
                cvs.width = w; cvs.height = h;
                const ctx = cvs.getContext('2d');
                ctx.drawImage(img, 0, 0, w, h);
                
                // Convert to WebP (0.85 quality) to drastically cut JSON bloat
                const webpBase64 = cvs.toDataURL('image/webp', 0.85);
                
                highestZ++;
                let finalX = dropX, finalY = dropY;
                if (finalX == null) {
                    const rect = canvas.getBoundingClientRect();
                    finalX = (-boardPanX + rect.width / 2) / boardZoom - 100;
                    finalY = (-boardPanY + rect.height / 2) / boardZoom - 100;
                }
                
                appState.boardItems.push({ id: generateId(), type: 'image', content: webpBase64, x: finalX, y: finalY, z: highestZ, name: getNextLayerName('Image') });
                await saveState();
                renderBoard();
                showToast("Added image (optimized)");
            };
            img.src = event.target.result;
        };
        reader.readAsDataURL(file);
    };

    canvas.addEventListener('paste', async (e) => {
        const items = (e.clipboardData || e.originalEvent.clipboardData).items;
        for (let item of items) {
            if (item.type.indexOf('image') === 0) {
                processAndAddImage(item.getAsFile(), null, null);
                return;
            }
        }
    });

    canvas.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
    });
    
    canvas.addEventListener('drop', (e) => {
        e.preventDefault();
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            const pt = getBoardPoint(e);
            processAndAddImage(e.dataTransfer.files[0], pt.x, pt.y);
        }
    });

    // Zooming — scroll wheel zooms in/out centred on the cursor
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
    }, { passive: false });
}

function animateSmoothDraw() {
    if (bState && bState.mode === 'draw') {
        const dx = bState.targetX - bState.currentX;
        const dy = bState.targetY - bState.currentY;
        bState.currentX += dx * 0.15; // 15% follow speed (smooth draw delay)
        bState.currentY += dy * 0.15;
        
        if (Math.abs(dx) > 0.3 || Math.abs(dy) > 0.3) {
            bState.path += ` L ${bState.currentX.toFixed(2)} ${bState.currentY.toFixed(2)}`;
            const p = document.getElementById(`board-${bState.activeId}`);
            if (p) p.setAttribute('d', bState.path);
        }
        window.smoothDrawReq = requestAnimationFrame(animateSmoothDraw);
    }
}

document.addEventListener('mousemove', (e) => {
    if(!bState.mode) return;
    const pt = getBoardPoint(e);
    const x = pt.x;
    const y = pt.y;

    if (bState.mode === 'pan') {
        boardPanX = bState.startPanX + (e.clientX - bState.startX);
        boardPanY = bState.startPanY + (e.clientY - bState.startY);
        applyBoardTransform();
    } else if(bState.mode === 'drag') {
        bState.inits.forEach(init => {
            const item = appState.boardItems.find(b => b.id === init.id);
            if(item) {
                item.x = init.x + (e.clientX - bState.startX) / boardZoom;
                item.y = init.y + (e.clientY - bState.startY) / boardZoom;
                const el = document.getElementById(`board-${init.id}`);
                if(el) { el.style.left = item.x + 'px'; el.style.top = item.y + 'px'; }
                updateConnectedLines(init.id);
            }
        });
    } else if (bState.mode === 'resize') {
        const item = appState.boardItems.find(b => b.id === bState.id);
        const el = document.getElementById(`board-${bState.id}`);
        if (!item || !el) return;
        const dx = (e.clientX - bState.startX) / boardZoom;
        const dy = (e.clientY - bState.startY) / boardZoom;
        const MIN = 40;

        let { initX: nx, initY: ny, initW: nw, initH: nh } = bState;
        const dir = bState.dir;

        if (dir.includes('e')) nw = Math.max(MIN, bState.initW + dx);
        if (dir.includes('s')) nh = Math.max(MIN, bState.initH + dy);
        if (dir.includes('w')) { nw = Math.max(MIN, bState.initW - dx); nx = bState.initX + bState.initW - nw; }
        if (dir.includes('n')) { nh = Math.max(MIN, bState.initH - dy); ny = bState.initY + bState.initH - nh; }

        if (item.type === 'rect' && e.shiftKey) {
            const ratio = bState.initW / bState.initH;
            if (dir.includes('e') || dir.includes('w')) {
                nh = nw / ratio;
            } else if (dir.includes('s') || dir.includes('n')) {
                nw = nh * ratio;
            } else {
                // Diagonal constraint
                if (nw / ratio >= nh) nh = nw / ratio;
                else nw = nh * ratio;
            }
            if (dir.includes('n')) ny = bState.initY + bState.initH - nh;
            if (dir.includes('w')) nx = bState.initX + bState.initW - nw;
        }

        item.x = nx; item.y = ny; item.w = nw; item.h = nh;
        el.style.left = nx + 'px'; el.style.top = ny + 'px';
        el.style.width = nw + 'px'; el.style.height = nh + 'px';
    } else if(bState.mode === 'draw') {
        bState.targetX = x; 
        bState.targetY = y;
    } else if (bState.mode === 'erase') {
        eraseAt(e);
    } else if (bState.mode === 'shape') {
        const item = appState.boardItems.find(v => v.id === bState.activeId);
        if (item) {
            let cx = x; let cy = y;
            if (e.shiftKey) {
                const diffX = Math.abs(x - bState.originX);
                const diffY = Math.abs(y - bState.originY);
                const maxDiff = Math.max(diffX, diffY);
                cx = bState.originX + Math.sign(x - bState.originX) * maxDiff;
                cy = bState.originY + Math.sign(y - bState.originY) * maxDiff;
            }
            item.x = Math.min(cx, bState.originX);
            item.y = Math.min(cy, bState.originY);
            item.w = Math.abs(cx - bState.originX);
            item.h = Math.abs(cy - bState.originY);
            const el = document.getElementById(`board-${bState.activeId}`);
            if (el) {
                el.style.left = item.x + 'px';
                el.style.top = item.y + 'px';
                el.style.width = item.w + 'px';
                el.style.height = item.h + 'px';
            }
        }
    } else if (bState.mode === 'select-box') {
        const pt = getBoardPoint(e);
        const bx = Math.min(pt.x, bState.originX);
        const by = Math.min(pt.y, bState.originY);
        const bw = Math.abs(pt.x - bState.originX);
        const bh = Math.abs(pt.y - bState.originY);
        const box = document.getElementById('board-selection-box');
        if (box) {
            box.style.left = bx + 'px';
            box.style.top = by + 'px';
            box.style.width = bw + 'px';
            box.style.height = bh + 'px';
        }
    } else if (bState.mode === 'pending-line') {
        const dx = (e.clientX - bState.clickX) / boardZoom;
        const dy = (e.clientY - bState.clickY) / boardZoom;
        if (Math.max(Math.abs(dx), Math.abs(dy)) > 5) {
            bState.mode = 'line';
        }
    } else if(bState.mode === 'line') {
        let tempLine = document.getElementById('temp-line');
        if(!tempLine) {
            tempLine = document.createElementNS("http://www.w3.org/2000/svg", "path");
            tempLine.setAttribute('id', 'temp-line');
            tempLine.setAttribute('stroke', '#9aa0a6');
            tempLine.setAttribute('stroke-width', '2');
            tempLine.setAttribute('fill', 'none');
            document.getElementById('mindmap-lines').appendChild(tempLine);
        }
        // curve path
        const d = `M ${bState.startX} ${bState.startY} C ${bState.startX + 50} ${bState.startY}, ${x - 50} ${y}, ${x} ${y}`;
        tempLine.setAttribute('d', d);
    }
});

document.addEventListener('mouseup', async (e) => {
    if(bState.mode) {
        if (bState.mode === 'select-box') {
            const box = document.getElementById('board-selection-box');
            if (box) {
                const pt = getBoardPoint(e);
                const bx = Math.min(pt.x, bState.originX);
                const by = Math.min(pt.y, bState.originY);
                const bw = Math.abs(pt.x - bState.originX);
                const bh = Math.abs(pt.y - bState.originY);
                
                appState.boardItems.forEach(item => {
                    if (item.type !== 'line') {
                        let ix = item.x || 0;
                        let iy = item.y || 0;
                        let iw = item.w || 150;
                        let ih = item.h || 150;
                        
                        if (item.type === 'draw') {
                            const domNode = document.getElementById(`board-${item.id}`);
                            if (domNode && domNode.getBBox) {
                                const bbox = domNode.getBBox();
                                ix = bbox.x + ix;
                                iy = bbox.y + iy;
                                iw = bbox.width;
                                ih = bbox.height;
                            }
                        } else {
                            const domNode = document.getElementById(`board-${item.id}`);
                            if (domNode) { iw = domNode.offsetWidth; ih = domNode.offsetHeight; }
                        }
                        
                        if (ix < bx + bw && ix + iw > bx && iy < by + bh && iy + ih > by) {
                            if (!window.selectedIds.includes(item.id)) window.selectedIds.push(item.id);
                        }
                    }
                });
                if (window.selectedIds.length > 0) {
                    updateSelectionUI();
                    const lm = document.getElementById('layer-manager');
                    if (lm && lm.style.display !== 'none') renderLayers();
                }
                box.remove();
            }
        } else if(bState.mode === 'draw') {
            if(window.smoothDrawReq) { cancelAnimationFrame(window.smoothDrawReq); window.smoothDrawReq = null; }
            const item = appState.boardItems.find(x => x.id === bState.activeId);
            if(item) {
                // Ensure the line meets exactly at the end point
                bState.path += ` L ${bState.targetX.toFixed(2)} ${bState.targetY.toFixed(2)}`;
                item.content = bState.path;
                const el = document.getElementById(`board-${bState.activeId}`);
                if (el) el.setAttribute('d', bState.path);
            }
        } else if(bState.mode === 'pending-line') {
            const id = bState.startNodeId;
            const dir = bState.dir;
            const item = appState.boardItems.find(b => b.id === id);
            if(item && item.w && item.h) {
                snapshotBoard();
                highestZ++;
                const cloneId = generateId();
                const GAP = 80;
                let nx = item.x, ny = item.y;
                if (dir === 'top')    ny = item.y - item.h - GAP;
                if (dir === 'bottom') ny = item.y + item.h + GAP;
                if (dir === 'left')   nx = item.x - item.w - GAP;
                if (dir === 'right')  nx = item.x + item.w + GAP;

                appState.boardItems.push({
                    id: cloneId, type: 'rect', content: '', 
                    x: nx, y: ny, w: item.w, h: item.h, 
                    color: item.color, z: highestZ
                });

                // Edge-to-edge bezier, direction-aware
                let fx, fy, tx, ty, cx1, cy1, cx2, cy2;
                const CP = 70;
                if (dir === 'right') {
                    fx = item.x + item.w; fy = item.y + item.h/2;
                    tx = nx;              ty = ny + item.h/2;
                    cx1 = fx + CP; cy1 = fy; cx2 = tx - CP; cy2 = ty;
                } else if (dir === 'left') {
                    fx = item.x;        fy = item.y + item.h/2;
                    tx = nx + item.w;   ty = ny + item.h/2;
                    cx1 = fx - CP; cy1 = fy; cx2 = tx + CP; cy2 = ty;
                } else if (dir === 'bottom') {
                    fx = item.x + item.w/2; fy = item.y + item.h;
                    tx = nx + item.w/2;     ty = ny;
                    cx1 = fx; cy1 = fy + CP; cx2 = tx; cy2 = ty - CP;
                } else {
                    fx = item.x + item.w/2; fy = item.y;
                    tx = nx + item.w/2;     ty = ny + item.h;
                    cx1 = fx; cy1 = fy - CP; cx2 = tx; cy2 = ty + CP;
                }
                const linePath = `M ${fx} ${fy} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${tx} ${ty}`;
                appState.boardItems.push({
                    id: generateId(), type: 'line', 
                    from: id, to: cloneId,
                    content: linePath
                });
                await saveState();
                renderBoard();
                selectBoardItem(cloneId);
            }
        } else if(bState.mode === 'line') {
            const temp = document.getElementById('temp-line');
            if(temp) temp.remove();
            
            const targetEl = document.elementFromPoint(e.clientX, e.clientY);
            const dropNode = targetEl ? targetEl.closest('.draggable') : null;
            
            if(dropNode) {
                const endNodeId = dropNode.id.replace('board-', '');
                if(endNodeId !== bState.startNodeId) {
                    appState.boardItems.push({
                        id: generateId(),
                        type: 'line',
                        from: bState.startNodeId,
                        to: endNodeId,
                        content: calculateLinePath(bState.startNodeId, endNodeId)
                    });
                }
            }
        } else if(bState.mode === 'pan') {
            document.body.style.cursor = '';
        } else if(bState.mode === 'shape') {
            setBoardTool('pointer');
        }
        bState = { mode: null };
        await saveState();
    }
});

function calculateLinePath(fromId, toId) {
    const fromEl = document.getElementById(`board-${fromId}`);
    const toEl   = document.getElementById(`board-${toId}`);
    if (!fromEl || !toEl) return '';

    const fL = parseInt(fromEl.style.left),  fT = parseInt(fromEl.style.top);
    const fW = fromEl.offsetWidth,            fH = fromEl.offsetHeight;
    const tL = parseInt(toEl.style.left),    tT = parseInt(toEl.style.top);
    const tW = toEl.offsetWidth,              tH = toEl.offsetHeight;

    // Centre points
    const fCX = fL + fW / 2, fCY = fT + fH / 2;
    const tCX = tL + tW / 2, tCY = tT + tH / 2;

    const dx = tCX - fCX;
    const dy = tCY - fCY;
    const CP = 70;

    let fx, fy, tx, ty, cx1, cy1, cx2, cy2;

    if (Math.abs(dx) >= Math.abs(dy)) {
        // Horizontal dominates → connect left/right edges
        if (dx >= 0) {
            // to is to the RIGHT
            fx = fL + fW; fy = fCY;
            tx = tL;      ty = tCY;
            cx1 = fx + CP; cy1 = fy; cx2 = tx - CP; cy2 = ty;
        } else {
            // to is to the LEFT
            fx = fL;      fy = fCY;
            tx = tL + tW; ty = tCY;
            cx1 = fx - CP; cy1 = fy; cx2 = tx + CP; cy2 = ty;
        }
    } else {
        // Vertical dominates → connect top/bottom edges
        if (dy >= 0) {
            // to is BELOW
            fx = fCX; fy = fT + fH;
            tx = tCX; ty = tT;
            cx1 = fx; cy1 = fy + CP; cx2 = tx; cy2 = ty - CP;
        } else {
            // to is ABOVE
            fx = fCX; fy = fT;
            tx = tCX; ty = tT + tH;
            cx1 = fx; cy1 = fy - CP; cx2 = tx; cy2 = ty + CP;
        }
    }

    return `M ${fx} ${fy} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${tx} ${ty}`;
}

function updateConnectedLines(nodeId) {
    appState.boardItems.filter(i => i.type === 'line' && (i.from === nodeId || i.to === nodeId)).forEach(line => {
        line.content = calculateLinePath(line.from, line.to);
        const el = document.getElementById(`board-${line.id}`);
        if(el) el.setAttribute('d', line.content);
    });
}

// (Moved into setupCanvas)

// ------ 5. SEARCH TAB ------
const searchInput = document.getElementById('sku-input');

function triggerSearchWith(engine) {
    const query = searchInput ? searchInput.value.trim() : '';
    if (!query) {
        showToast('Please enter a search query first.');
        if(searchInput) searchInput.focus();
        return;
    }
    // Highlight the chosen button briefly
    document.querySelectorAll('.engine-btn').forEach(b => b.classList.remove('active'));
    const btn = document.querySelector(`.engine-btn[data-engine="${engine}"]`);
    if (btn) { btn.classList.add('active'); setTimeout(() => btn.classList.remove('active'), 600); }
    
    // Save to history with date
    saveSearchHistory(query);
    
    let url = '';
    if (engine === 'google') {
        url = `https://www.google.com/search?q=${encodeURIComponent(query)}`;
    } else if (engine === 'amazon') {
        url = `https://www.amazon.de/s?k=${encodeURIComponent(query)}`;
    } else if (engine === 'deuba') {
        url = `https://www.google.com/search?q=${encodeURIComponent(query + " deuba")}`;
    } else if (engine === 'artikel') {
        url = `https://deubagermany.sharepoint.com/sites/Artikelablage/_layouts/15/search.aspx/siteall?q=${encodeURIComponent(query)}`;
    }
    
    if (url) {
        window.open(url, '_blank');
    }
}

function saveSearchHistory(query) {
    const existing = appState.searchHistory.find(h => (h.query || h) === query);
    if (!existing) {
        const today = new Date().toLocaleDateString('vi-VN', { day:'2-digit', month:'2-digit', year:'numeric' });
        appState.searchHistory.unshift({ query, date: today });
        if(appState.searchHistory.length > 30) appState.searchHistory.pop();
        saveState(); renderSearchHistory();
    }
}

function triggerSearch(query) {
    if (!query) return;
    document.getElementById('sku-input').value = query;
    const preset = appState.adminSettings.searchPreset || 'google';
    triggerSearchWith(preset);
}

// ------ INTERNAL BROWSER TABS ------
let browserTabs = [];
let activeBrowserTabId = null;

function openInInternalBrowser(url, title) {
    const wrapper = document.getElementById('internal-browser-wrapper');
    if (wrapper) wrapper.style.display = 'flex';
    
    const id = 'tab_' + Date.now();
    browserTabs.push({ id, url, title });
    
    // Create webview
    const webview = document.createElement('webview');
    webview.id = 'webview_' + id;
    webview.src = url;
    webview.style.width = '100%';
    webview.style.height = '100%';
    webview.style.position = 'absolute';
    webview.style.top = '0';
    webview.style.left = '0';
    webview.style.border = 'none';
    
    // Auto-update title when page loads
    webview.addEventListener('page-title-updated', (e) => {
        const tab = browserTabs.find(t => t.id === id);
        if (tab) {
            tab.title = e.title;
            renderBrowserTabs();
        }
    });

    document.getElementById('browser-content').appendChild(webview);
    
    activateBrowserTab(id);
    renderBrowserTabs();
}

function renderBrowserTabs() {
    const bar = document.getElementById('browser-tabs-bar');
    if (!bar) return;
    
    // Keep the "Close All" button, remove others
    const closeAllBtn = bar.querySelector('button[onclick="closeAllBrowserTabs()"]');
    bar.innerHTML = '';
    
    browserTabs.forEach(tab => {
        const isActive = tab.id === activeBrowserTabId;
        const btn = document.createElement('div');
        btn.style.cssText = `
            display:flex; align-items:center; gap:8px; padding:6px 12px; border-radius:16px; 
            font-size:13px; font-weight:500; cursor:pointer; max-width:200px;
            background:${isActive ? 'white' : 'transparent'}; 
            color:${isActive ? 'var(--primary-color)' : 'var(--text-secondary)'};
            box-shadow:${isActive ? 'var(--shadow-sm)' : 'none'};
            border:1px solid ${isActive ? 'transparent' : 'var(--border-color)'};
        `;
        btn.onclick = () => activateBrowserTab(tab.id);
        
        btn.innerHTML = `
            <span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${tab.title}</span>
            <i data-lucide="x" style="width:14px; height:14px; cursor:pointer; opacity:0.6;" onclick="event.stopPropagation(); closeBrowserTab('${tab.id}')"></i>
        `;
        bar.appendChild(btn);
    });
    
    if (closeAllBtn) bar.appendChild(closeAllBtn);
    if (window.lucide) lucide.createIcons();
}

function activateBrowserTab(id) {
    activeBrowserTabId = id;
    browserTabs.forEach(tab => {
        const wv = document.getElementById('webview_' + tab.id);
        if (wv) {
            wv.style.visibility = tab.id === id ? 'visible' : 'hidden';
            wv.style.zIndex = tab.id === id ? '2' : '1';
        }
    });
    renderBrowserTabs();
}

function closeBrowserTab(id) {
    const wv = document.getElementById('webview_' + id);
    if (wv) wv.remove();
    
    const idx = browserTabs.findIndex(t => t.id === id);
    if (idx > -1) {
        browserTabs.splice(idx, 1);
        if (activeBrowserTabId === id) {
            if (browserTabs.length > 0) {
                activateBrowserTab(browserTabs[Math.max(0, idx - 1)].id);
            } else {
                activeBrowserTabId = null;
                document.getElementById('internal-browser-wrapper').style.display = 'none';
            }
        } else {
            renderBrowserTabs();
        }
    }
}

function closeAllBrowserTabs() {
    browserTabs.forEach(tab => {
        const wv = document.getElementById('webview_' + tab.id);
        if (wv) wv.remove();
    });
    browserTabs = [];
    activeBrowserTabId = null;
    document.getElementById('internal-browser-wrapper').style.display = 'none';
}

// Optional: Resizer logic
setTimeout(() => {
    const resizer = document.getElementById('browser-resizer');
    const wrapper = document.getElementById('internal-browser-wrapper');
    if(resizer && wrapper) {
        let isResizing = false;
        resizer.addEventListener('mousedown', (e) => { isResizing = true; document.body.style.cursor='ns-resize'; });
        document.addEventListener('mousemove', (e) => {
            if(!isResizing) return;
            const newHeight = window.innerHeight - e.clientY;
            if(newHeight > 100 && newHeight < window.innerHeight - 100) {
                wrapper.style.height = newHeight + 'px';
            }
        });
        document.addEventListener('mouseup', () => { isResizing = false; document.body.style.cursor=''; });
    }
}, 1000);

function renderSearchHistory() {
    const container = document.getElementById('search-history');
    if (!container) return;
    container.innerHTML = '';
    appState.searchHistory.forEach(item => {
        const sku  = item.query || item;  // backward-compat with old string entries
        const date = item.date  || '';
        container.innerHTML += `
            <div class="chip">
                <span onclick="triggerSearch('${sku}')" style="display:flex; flex-direction:column; gap:1px;">
                    <span style="font-weight:500;">${sku}</span>
                    ${date ? `<span style="font-size:10px; opacity:0.55; line-height:1;">${date}</span>` : ''}
                </span>
                <i data-lucide="copy" class="chip-copy" onclick="copySku('${sku}')" style="width:14px;height:14px; margin-left:8px;"></i>
            </div>
        `;
    });
    renderIcons();
}
function triggerSearch(query) {
    if(!query) return;
    // Put the query into the input field so user can re-choose engine
    if (searchInput) searchInput.value = query;
    triggerSearchWith('google');
}
function clearSearchHistory() {
    if(confirm("Clear search history?")) {
        appState.searchHistory = [];
        saveState(); renderSearchHistory();
    }
}
function copySku(sku) {
    navigator.clipboard.writeText(sku).then(() => alert('Copied: ' + sku));
}

// ------ Board keyboard shortcuts ------
document.addEventListener('keydown', (e) => {
    // Don't fire when typing inside an input/textarea/contenteditable
    const tag = document.activeElement.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || document.activeElement.isContentEditable) return;

    if (e.ctrlKey && (e.key === 'd' || e.key === 'D')) {
        e.preventDefault();
        if (window.selectedIds && window.selectedIds.length > 0) {
            snapshotBoard();
            window.selectedIds.forEach(sid => {
                const item = appState.boardItems.find(b => b.id === sid);
                if (item) {
                    highestZ++;
                    const clone = JSON.parse(JSON.stringify(item));
                    clone.id = generateId();
                    clone.x = item.x + 24;
                    clone.y = item.y + 24;
                    clone.z = highestZ;
                    appState.boardItems.push(clone);
                }
            });
            saveState().then(() => { renderBoard(); showToast('Duplicated!'); });
        }
        return;
    }
    if (e.ctrlKey && e.key === 'z') { e.preventDefault(); boardUndo(); return; }
    if (e.ctrlKey && (e.key === 'y' || e.key === 'Y')) { e.preventDefault(); boardRedo(); return; }

    const section = document.getElementById('board');
    if (!section || !section.classList.contains('active')) return;

    if (e.key === 'v' || e.key === 'V') setBoardTool('pointer');
    if (e.key === 'p' || e.key === 'P') setBoardTool('draw');
    if (e.key === 'e' || e.key === 'E') setBoardTool('eraser');
    if (e.key === 'r' || e.key === 'R') setBoardTool('shape');
    if (e.key === 't' || e.key === 'T') setBoardTool('text');
    if (e.key === 'Delete' || e.key === 'Backspace') {
        if (window.selectedIds && window.selectedIds.length > 0) {
            e.preventDefault();
            window.selectedIds.forEach(sid => deleteBoardItem(sid));
            deselectAll();
        }
    }
});

// Task → Calendar link
function jumpToCalendarDate(e, dateStr) {
    if (e) e.stopPropagation();
    if (!dateStr) return;
    const d = new Date(dateStr);
    currentMonth = d.getMonth();
    currentYear = d.getFullYear();
    switchTab('calendar');
    renderCalendar();
    // Highlight the target day cell
    setTimeout(() => {
        const cells = document.querySelectorAll('#calendar-grid .day');
        cells.forEach(cell => {
            cell.style.outline = '';
        });
        const dayNum = d.getDate();
        let dayIndex = dayNum;
        let firstDay = new Date(currentYear, currentMonth, 1).getDay();
        firstDay = firstDay === 0 ? 6 : firstDay - 1;
        const targetCell = document.querySelectorAll('#calendar-grid .day:not(.empty)')[dayNum - 1];
        if (targetCell) {
            targetCell.style.outline = '2px solid var(--primary-color)';
            targetCell.scrollIntoView({ behavior: 'smooth', block: 'center' });
            setTimeout(() => { targetCell.style.outline = ''; }, 2000);
        }
    }, 50);
}

// ------ 6. ADMIN TAB & GLOBAL UI ------
function applySettings() {
    const s = appState.adminSettings || {
        username: "User", avatarUrl: "https://i.pravatar.cc/150?img=11", themeColor: "#1a73e8",
        darkMode: false, searchPreset: "https://www.google.com/search?q=", defaultTab: "calendar", boardBackground: "dots", showWeekends: true
    };
    
    // Apply Theme
    document.documentElement.style.setProperty('--primary-color', s.themeColor);
    
    // Apply Dark mode
    if(s.darkMode) document.body.classList.add('dark-mode');
    else document.body.classList.remove('dark-mode');
    
    // Apply Avatar
    document.querySelector('.user-profile img').src = s.avatarUrl || 'https://i.pravatar.cc/150';
    
    // Apply Board BG
    const bBoard = document.querySelector('.canvas-body');
    if(s.boardBackground === 'dots') bBoard.style.backgroundImage = 'radial-gradient(#dadce0 1px, transparent 1px)';
    else if(s.boardBackground === 'grid') bBoard.style.backgroundImage = 'linear-gradient(#dadce0 1px, transparent 1px), linear-gradient(90deg, #dadce0 1px, transparent 1px)';
    else bBoard.style.backgroundImage = 'none';

    // Apply Weekends hide
    if (!s.showWeekends) {
        document.documentElement.style.setProperty('--cal-cols', '5');
        document.body.classList.add('hide-weekends');
    } else {
        document.documentElement.style.setProperty('--cal-cols', '7');
        document.body.classList.remove('hide-weekends');
    }

    // Populate Settings UI (hidden inputs + visible controls)
    const setEl = (id, val) => { const el = document.getElementById(id); if (el && el.type !== 'hidden') el.value = val; };
    setEl('set-username', s.username);
    setEl('set-avatar', s.avatarUrl);
    setEl('set-theme', s.themeColor);
    setEl('set-search', s.searchPreset);
    setEl('set-tab', s.defaultTab);
    setEl('set-boardbg', s.boardBackground);
    const darkChk = document.getElementById('set-dark');
    if (darkChk) darkChk.checked = !!s.darkMode;
    const weekendChk = document.getElementById('set-weekends');
    if (idx > -1) {
        browserTabs.splice(idx, 1);
        if (activeBrowserTabId === id) {
            if (browserTabs.length > 0) {
                activateBrowserTab(browserTabs[Math.max(0, idx - 1)].id);
            } else {
                activeBrowserTabId = null;
                document.getElementById('internal-browser-wrapper').style.display = 'none';
            }
        } else {
            renderBrowserTabs();
        }
    }
}

function closeAllBrowserTabs() {
    browserTabs.forEach(tab => {
        const wv = document.getElementById('webview_' + tab.id);
        if (wv) wv.remove();
    });
    browserTabs = [];
    activeBrowserTabId = null;
    document.getElementById('internal-browser-wrapper').style.display = 'none';
}

// Optional: Resizer logic
setTimeout(() => {
    const resizer = document.getElementById('browser-resizer');
    const wrapper = document.getElementById('internal-browser-wrapper');
    if(resizer && wrapper) {
        let isResizing = false;
        resizer.addEventListener('mousedown', (e) => { isResizing = true; document.body.style.cursor='ns-resize'; });
        document.addEventListener('mousemove', (e) => {
            if(!isResizing) return;
            const newHeight = window.innerHeight - e.clientY;
            if(newHeight > 100 && newHeight < window.innerHeight - 100) {
                wrapper.style.height = newHeight + 'px';
            }
        });
        document.addEventListener('mouseup', () => { isResizing = false; document.body.style.cursor=''; });
    }
}, 1000);

function renderSearchHistory() {
    const container = document.getElementById('search-history');
    if (!container) return;
    container.innerHTML = '';
    appState.searchHistory.forEach(item => {
        const sku  = item.query || item;  // backward-compat with old string entries
        const date = item.date  || '';
        container.innerHTML += `
            <div class="chip">
                <span onclick="triggerSearch('${sku}')" style="display:flex; flex-direction:column; gap:1px;">
                    <span style="font-weight:500;">${sku}</span>
                    ${date ? `<span style="font-size:10px; opacity:0.55; line-height:1;">${date}</span>` : ''}
                </span>
                <i data-lucide="copy" class="chip-copy" onclick="copySku('${sku}')" style="width:14px;height:14px; margin-left:8px;"></i>
            </div>
        `;
    });
    renderIcons();
}
function triggerSearch(query) {
    if(!query) return;
    // Put the query into the input field so user can re-choose engine
    if (searchInput) searchInput.value = query;
    triggerSearchWith('google');
}
function clearSearchHistory() {
    if(confirm("Clear search history?")) {
        appState.searchHistory = [];
        saveState(); renderSearchHistory();
    }
}
function copySku(sku) {
    navigator.clipboard.writeText(sku).then(() => alert('Copied: ' + sku));
}

// ------ Board keyboard shortcuts ------
document.addEventListener('keydown', (e) => {
    // Don't fire when typing inside an input/textarea/contenteditable
    const tag = document.activeElement.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || document.activeElement.isContentEditable) return;

    if (e.ctrlKey && (e.key === 'd' || e.key === 'D')) {
        e.preventDefault();
        if (window.selectedIds && window.selectedIds.length > 0) {
            snapshotBoard();
            window.selectedIds.forEach(sid => {
                const item = appState.boardItems.find(b => b.id === sid);
                if (item) {
                    highestZ++;
                    const clone = JSON.parse(JSON.stringify(item));
                    clone.id = generateId();
                    clone.x = item.x + 24;
                    clone.y = item.y + 24;
                    clone.z = highestZ;
                    appState.boardItems.push(clone);
                }
            });
            saveState().then(() => { renderBoard(); showToast('Duplicated!'); });
        }
        return;
    }
    if (e.ctrlKey && e.key === 'z') { e.preventDefault(); boardUndo(); return; }
    if (e.ctrlKey && (e.key === 'y' || e.key === 'Y')) { e.preventDefault(); boardRedo(); return; }

    const section = document.getElementById('board');
    if (!section || !section.classList.contains('active')) return;

    if (e.key === 'v' || e.key === 'V') setBoardTool('pointer');
    if (e.key === 'p' || e.key === 'P') setBoardTool('draw');
    if (e.key === 'e' || e.key === 'E') setBoardTool('eraser');
    if (e.key === 'r' || e.key === 'R') setBoardTool('shape');
    if (e.key === 't' || e.key === 'T') setBoardTool('text');
    if (e.key === 'Delete' || e.key === 'Backspace') {
        if (window.selectedIds && window.selectedIds.length > 0) {
            e.preventDefault();
            window.selectedIds.forEach(sid => deleteBoardItem(sid));
            deselectAll();
        }
    }
});

// Task → Calendar link
function jumpToCalendarDate(e, dateStr) {
    if (e) e.stopPropagation();
    if (!dateStr) return;
    const d = new Date(dateStr);
    currentMonth = d.getMonth();
    currentYear = d.getFullYear();
    switchTab('calendar');
    renderCalendar();
    // Highlight the target day cell
    setTimeout(() => {
        const cells = document.querySelectorAll('#calendar-grid .day');
        cells.forEach(cell => {
            cell.style.outline = '';
        });
        const dayNum = d.getDate();
        let dayIndex = dayNum;
        let firstDay = new Date(currentYear, currentMonth, 1).getDay();
        firstDay = firstDay === 0 ? 6 : firstDay - 1;
        const targetCell = document.querySelectorAll('#calendar-grid .day:not(.empty)')[dayNum - 1];
        if (targetCell) {
            targetCell.style.outline = '2px solid var(--primary-color)';
            targetCell.scrollIntoView({ behavior: 'smooth', block: 'center' });
            setTimeout(() => { targetCell.style.outline = ''; }, 2000);
        }
    }, 50);
}

// ------ 6. ADMIN TAB & GLOBAL UI ------
function applySettings() {
    const s = appState.adminSettings || {
        username: "User", avatarUrl: "https://i.pravatar.cc/150?img=11", themeColor: "#1a73e8",
        darkMode: false, searchPreset: "https://www.google.com/search?q=", defaultTab: "calendar", boardBackground: "dots", showWeekends: true
    };
    
    // Apply Theme
    document.documentElement.style.setProperty('--primary-color', s.themeColor);
    
    // Apply Dark mode
    if(s.darkMode) document.body.classList.add('dark-mode');
    else document.body.classList.remove('dark-mode');
    
    // Apply Board BG
    const bBoard = document.querySelector('.canvas-body');
    if(s.boardBackground === 'dots') bBoard.style.backgroundImage = 'radial-gradient(#dadce0 1px, transparent 1px)';
    else if(s.boardBackground === 'grid') bBoard.style.backgroundImage = 'linear-gradient(#dadce0 1px, transparent 1px), linear-gradient(90deg, #dadce0 1px, transparent 1px)';
    else bBoard.style.backgroundImage = 'none';

    // Apply Weekends hide
    if (!s.showWeekends) {
        document.documentElement.style.setProperty('--cal-cols', '5');
        document.body.classList.add('hide-weekends');
    } else {
        document.documentElement.style.setProperty('--cal-cols', '7');
        document.body.classList.remove('hide-weekends');
    }

    // Populate Settings UI (hidden inputs + visible controls)
    const setEl = (id, val) => { const el = document.getElementById(id); if (el && el.type !== 'hidden') el.value = val; };
    setEl('set-username', s.username);
    setEl('set-avatar', s.avatarUrl);
    setEl('set-theme', s.themeColor);
    setEl('set-search', s.searchPreset);
    setEl('set-tab', s.defaultTab);
    setEl('set-boardbg', s.boardBackground);
    const darkChk = document.getElementById('set-dark');
    if (darkChk) darkChk.checked = !!s.darkMode;
    const weekendChk = document.getElementById('set-weekends');
    if (weekendChk) weekendChk.checked = !!s.showWeekends;
    const geminiInp = document.getElementById('set-gemini-key');
    if (geminiInp) geminiInp.value = s.geminiApiKey || '';
}

function openSettings() {
    document.getElementById('admin-page').classList.add('active');
    applySettings(); // re-populate settings UI
    loadStartupSetting();
    // Show Admin Panel hub card if current user is admin
    const role = localStorage.getItem('wp_current_role') || '';
    const adminBtn = document.getElementById('user-set-admin-btn');
    if (adminBtn) adminBtn.style.display = (role === 'admin') ? 'flex' : 'none';
    renderIcons();
}
function closeSettings() {
    document.getElementById('admin-page').classList.remove('active');
}

async function saveAdminSettings() {
    const darkChecked = document.getElementById('set-dark')?.checked;
    const geminiKey = document.getElementById('set-gemini-key')?.value.trim() || '';

    appState.adminSettings = {
        ...appState.adminSettings,
        darkMode: darkChecked !== undefined ? darkChecked : appState.adminSettings.darkMode,
        geminiApiKey: geminiKey
    };
    await saveState();
    applySettings();
    showToast('Settings saved!');
}

async function hardResetDB() {
    if(prompt("Type 'DELETE' to confirm wiping all local application data:") === 'DELETE') {
        appState = {
            events: [], notes: [], tasks: [], boardItems: [], searchHistory: [], taskCols: [], taskTags: [], quickApps: [], passwords: [],
            adminSettings: { username: "User", avatarUrl: "", themeColor: "#1a73e8", darkMode: false, searchPreset: "google", defaultTab: "calendar", boardBackground: "dots", showWeekends: true, geminiApiKey: "" }
        };
        await saveState();
        location.reload();
    }
}

function exportData() {
    const str = JSON.stringify(appState, null, 2);
    const blob = new Blob([str], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `workspace-backup-${new Date().toISOString().slice(0,10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
}

// ------ INIT ------
document.addEventListener('DOMContentLoaded', async () => {
    lucide.createIcons();
    
    // Load state from server (Data/*.json files)
    await loadState();
    await saveState(); // Ensure Data/*.json files are written on first load

    applySettings();
    updateColorLabels();
    switchTranslateMode('google'); // init translate tab
    checkLoginState();

    // Restore last active tab (stays on refresh) or default to 'calendar'
    const savedTab = sessionStorage.getItem('wp_active_tab') || 'calendar';
    switchTab(savedTab);

    renderBoardTabs();
    renderQuickApps();
    renderCalendar();
    renderNotesList();
    renderTasks();
    
    // Set highest Z from board items
    (appState.boardItems || []).forEach(i => { if(i.z > highestZ) highestZ = i.z; });
    renderBoard();
    
    setupCanvas();
    renderSearchHistory();
});

function handleNodeAddBtn(e, id, dir) {
    e.stopPropagation();
    e.preventDefault();
    const item = appState.boardItems.find(b => b.id === id);
    if (!item || !item.w || !item.h) return;

    snapshotBoard();
    highestZ++;
    const cloneId = generateId();
    const GAP = 80;
    let nx = item.x, ny = item.y;
    if (dir === 'top')    ny = item.y - item.h - GAP;
    if (dir === 'bottom') ny = item.y + item.h + GAP;
    if (dir === 'left')   nx = item.x - item.w - GAP;
    if (dir === 'right')  nx = item.x + item.w + GAP;

    appState.boardItems.push({
        id: cloneId, type: 'rect', content: '', 
        x: nx, y: ny, w: item.w, h: item.h, 
        color: item.color, z: highestZ
    });

    // Edge-to-edge bezier path, direction-aware
    let fx, fy, tx, ty, cx1, cy1, cx2, cy2;
    const CP = 70;
    if (dir === 'right') {
        fx = item.x + item.w; fy = item.y + item.h/2;
        tx = nx;              ty = ny + item.h/2;
        cx1 = fx + CP; cy1 = fy; cx2 = tx - CP; cy2 = ty;
    } else if (dir === 'left') {
        fx = item.x;        fy = item.y + item.h/2;
        tx = nx + item.w;   ty = ny + item.h/2;
        cx1 = fx - CP; cy1 = fy; cx2 = tx + CP; cy2 = ty;
    } else if (dir === 'bottom') {
        fx = item.x + item.w/2; fy = item.y + item.h;
        tx = nx + item.w/2;     ty = ny;
        cx1 = fx; cy1 = fy + CP; cx2 = tx; cy2 = ty - CP;
    } else {
        fx = item.x + item.w/2; fy = item.y;
        tx = nx + item.w/2;     ty = ny + item.h;
        cx1 = fx; cy1 = fy - CP; cx2 = tx; cy2 = ty + CP;
    }
    const linePath = `M ${fx} ${fy} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${tx} ${ty}`;

    appState.boardItems.push({
        id: generateId(), type: 'line', 
        from: id, to: cloneId, content: linePath
    });

    saveState().then(() => { 
        renderBoard(); 
        selectBoardItem(cloneId);
    });
}

// ------ TRANSLATE TAB ------
const LANG_NAMES = {
    'vi': 'Tiếng Việt', 'en': 'English', 'zh-CN': '中文 (Simplified)',
    'ja': '日本語', 'ko': '한국어', 'fr': 'Français', 'de': 'Deutsch', 'es': 'Español'
};

const aiOutputPlaceholder = '<span style="color:var(--text-muted);font-style:italic;">Result will appear here...</span>';

// ── Current mode state ──
let currentTranslateMode = 'google'; // 'google' | 'ai'
let currentAiSubMode = 'translate';  // 'translate' | 'rewrite' | 'summarize'

// ══ MODE SWITCHER ══
function switchTranslateMode(mode) {
    currentTranslateMode = mode;

    // Toggle panes
    const gPane = document.getElementById('translate-google-pane');
    const aPane = document.getElementById('translate-ai-pane');
    if (gPane) gPane.style.display = mode === 'google' ? 'flex' : 'none';
    if (aPane) aPane.style.display = mode === 'ai'     ? 'flex' : 'none';

    // Toggle button styles
    document.getElementById('tmode-google')?.classList.toggle('active', mode === 'google');
    document.getElementById('tmode-ai')?.classList.toggle('active', mode === 'ai');

    // Show/hide clear-history button (only in AI mode)
    const histBtn = document.getElementById('translate-clear-history-btn');
    if (histBtn) histBtn.style.display = mode === 'ai' ? 'inline-flex' : 'none';

    if (mode === 'google') {
        updateGoogleTranslateWebview();
    } else {
        checkAiKey();
        renderTranslateHistory();
    }
    renderIcons();
}

// ══ GOOGLE TRANSLATE WEBVIEW MODE ══
function updateGoogleTranslateWebview() {
    const from = document.getElementById('translate-from')?.value || 'vi';
    const to   = document.getElementById('translate-to')?.value   || 'en';
    const url  = `https://translate.google.com/?sl=${from}&tl=${to}&op=translate`;

    const wv = document.getElementById('gt-webview');
    const fb = document.getElementById('gt-iframe-fallback');

    // Detect Electron runtime (webview tag only works in Electron)
    const isElectron = !!(window.electronAPI) ||
                       navigator.userAgent.toLowerCase().indexOf('electron') > -1;

    if (isElectron && wv) {
        wv.src = url;
        wv.style.display = '';
        if (fb) fb.style.display = 'none';
    } else {
        // Non-Electron browser: show the fallback button to open externally
        if (wv) wv.style.display = 'none';
        if (fb) { fb.style.display = 'flex'; }
    }
}

function openStandaloneGoogleTranslate() {
    const from = document.getElementById('translate-from')?.value || 'vi';
    const to   = document.getElementById('translate-to')?.value   || 'en';
    const url  = `https://translate.google.com/?sl=${from}&tl=${to}&op=translate`;
    if (window.electronAPI?.openExternal) window.electronAPI.openExternal(url);
    else window.open(url, '_blank');
}

// ══ AI MODE SETUP ══
function selectTone(el) {
    document.querySelectorAll('.tone-chip').forEach(c => c.classList.remove('active'));
    el.classList.add('active');
}

function checkAiKey() {
    // No longer needed, as we use a webview for Gemini instead of the API.
}

function clearAiPanes() {
    const inp = document.getElementById('ai-input');
    if (inp) inp.value = '';
}

// ══ AI REWRITE / TRANSLATE (CLIPBOARD & WEBVIEW) ══
async function doAiTranslate() {
    const text = document.getElementById('ai-input')?.value?.trim();
    if (!text) { showToast('Please enter text first'); return; }

    const tone = document.querySelector('.tone-chip.active')?.dataset?.tone || 'formal';
    const lang = document.getElementById('ai-rewrite-lang')?.value || 'same';
    const langInstruction = (lang === 'same') ? 'Keep the same language as the original.' : `Write the result in ${lang}.`;
    
    // Clean, direct prompt for Email Rewriting
    const prompt = `You are an expert business communication specialist. Rewrite the following email/text to be more ${tone} and professional.\n${langInstruction}\nImprove clarity, tone, and flow. Keep the core message intact.\nOutput ONLY the rewritten text, no commentary.\n\nOriginal:\n${text}`;

    try {
        if (window.require) {
            const { clipboard } = require('electron');
            clipboard.writeText(prompt);
        } else {
            await navigator.clipboard.writeText(prompt);
        }
        showToast('Prompt copied! Paste it in Gemini to the right.');
        
        // Optional: flash the webview container to indicate where to paste
        const wvContainer = document.getElementById('gemini-webview')?.parentElement;
        if (wvContainer) {
            wvContainer.style.transition = 'box-shadow 0.3s';
            wvContainer.style.boxShadow = 'inset 0 0 0 2px var(--primary-color)';
            setTimeout(() => wvContainer.style.boxShadow = 'none', 1000);
        }
    } catch (err) {
        console.error('Failed to copy', err);
        showToast('Failed to copy prompt to clipboard. Please copy manually.');
    }
}



// ── Legacy helpers kept for backward compat ──
function updateTranslateUI() {
    const from = document.getElementById('translate-from')?.value;
    const inp = document.getElementById('translate-input');
    if (inp) inp.placeholder = from === 'vi' ? 'Nhập văn bản cần dịch...' : 'Enter text to translate...';
}

function swapTranslateLangs() {
    const fromEl = document.getElementById('translate-from');
    const toEl   = document.getElementById('translate-to');
    if (!fromEl || !toEl) return;
    const tmp = fromEl.value;
    fromEl.value = toEl.value;
    toEl.value = tmp;
    updateTranslateUI();
    if (currentTranslateMode === 'google') updateGoogleTranslateWebview();
}

function openInGoogleTranslate() {
    openStandaloneGoogleTranslate();
}

let translateTimer = null;
function onTranslateInput() { /* no-op in new design */ }
function doTranslate() {
    if (currentTranslateMode === 'ai') doAiTranslate();
}


// ------ STARTUP WITH WINDOWS ------
async function toggleStartupWithWindows(enable) {
    try {
        const res = await fetch('/api/startup', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ enable })
        });
        const data = await res.json();
        if (data.success) {
            showToast(enable ? '✓ Will start with Windows' : 'Removed from startup');
        } else if (data.unsupported) {
            showToast('Not supported on this OS');
            const cb = document.getElementById('set-startup');
            if (cb) cb.checked = false;
        } else {
            showToast('Failed: ' + (data.error || 'unknown error'));
            const cb = document.getElementById('set-startup');
            if (cb) cb.checked = !enable; // revert
        }
    } catch(e) {
        showToast('Connection error');
    }
}

async function loadStartupSetting() {
    try {
        const res = await fetch('/api/startup');
        const data = await res.json();
        const cb = document.getElementById('set-startup');
        if (cb) cb.checked = data.enabled;
    } catch(e) {}
}

// ------ QUICK APPS ------
function renderQuickApps() {
    const container = document.getElementById('quick-apps-container');
    if (!container) return;
    container.innerHTML = '';
    
    // Ensure quickApps array exists
    if (!appState.quickApps) {
        appState.quickApps = [
            { id: '_qa1', name: 'Google', url: 'https://google.com', icon: 'https://www.google.com/s2/favicons?sz=64&domain=google.com' },
            { id: '_qa2', name: 'YouTube', url: 'https://youtube.com', icon: 'https://www.google.com/s2/favicons?sz=64&domain=youtube.com' }
        ];
    }
    
    appState.quickApps.forEach(app => {
        const btn = document.createElement('div');
        btn.className = 'sidebar-app-btn';
        btn.title = app.name;
        btn.innerHTML = `<img src="${app.icon}" alt="${app.name}" onerror="this.src='https://www.google.com/s2/favicons?sz=64&domain=example.com'">`;
        btn.onclick = (e) => launchQuickApp(e, app);
        btn.oncontextmenu = (e) => { e.preventDefault(); showQAContextMenu(e, app); };
        container.appendChild(btn);
    });

    // Setup drag-and-drop on the sidebar
    setupSidebarDrop();
}

function setupSidebarDrop() {
    const sidebar = document.getElementById('quick-apps-sidebar');
    if (!sidebar || sidebar._dropSetup) return;
    sidebar._dropSetup = true;

    sidebar.addEventListener('dragover', (e) => {
        e.preventDefault();
        sidebar.classList.add('sidebar-drop-active');
    });
    sidebar.addEventListener('dragleave', (e) => {
        if (!sidebar.contains(e.relatedTarget)) {
            sidebar.classList.remove('sidebar-drop-active');
        }
    });
    sidebar.addEventListener('drop', (e) => {
        e.preventDefault();
        sidebar.classList.remove('sidebar-drop-active');

        const dt = e.dataTransfer;
        
        // Debug: log all available types
        console.log('Drop types:', [...dt.types]);
        dt.types.forEach(t => console.log(t, '->', dt.getData(t)));
        
        // Check all sources of URL/path
        const uriList = dt.getData('text/uri-list');
        const plainText = dt.getData('text/plain');
        const mozUrl = dt.getData('text/x-moz-url');
        
        // UWP AUMID helper — true if looks like an App User Model ID
        const isAUMID = (s) => s && s.includes('!') && s.includes('_') && !s.startsWith('http');
        
        // Extract friendly name from AUMID (e.g. 5319275A.WhatsAppDesktop_cv1g…!App -> "WhatsApp Desktop")
        const parseAUMID = (aumid) => {
            // Try to match the segment between first dot and first underscore
            const m = aumid.match(/\.([A-Za-z][A-Za-z0-9]+)_/);
            if (m) return m[1].replace(/([A-Z])/g, ' $1').trim();
            // Fallback: take portion before first dot
            return aumid.split('.')[0] || '';
        };

        // 1) AUMID from text/plain (Windows UWP apps from Start)
        if (isAUMID(plainText)) {
            prefillAddAppModal(parseAUMID(plainText), plainText);
            return;
        }
        
        // 2) URL from uri-list (bookmarks, tab drag, web links)
        if (uriList && (uriList.startsWith('http://') || uriList.startsWith('https://'))) {
            let name = mozUrl ? mozUrl.split('\n')[1] : '';
            try { if (!name) name = new URL(uriList).hostname.replace('www.',''); } catch(_) {}
            prefillAddAppModal(name, uriList);
            return;
        }
        
        // 3) HTTP URL from plain text
        if (plainText && (plainText.startsWith('http://') || plainText.startsWith('https://'))) {
            let name = '';
            try { name = new URL(plainText).hostname.replace('www.',''); } catch(_) {}
            prefillAddAppModal(name, plainText);
            return;
        }

        // 4) File drop (.exe, .lnk from Explorer / Desktop)
        if (dt.files && dt.files.length > 0) {
            const file = dt.files[0];
            // Strip extension for display name
            const rawName = file.name.replace(/\.[^.]+$/, '');
            let filePath = '';
            if (window.electronAPI && typeof window.electronAPI.getFilePath === 'function') {
                filePath = window.electronAPI.getFilePath(file);
            }
            prefillAddAppModal(rawName, filePath);
            return;
        }

        // 5) Any remaining plain text
        if (plainText) {
            prefillAddAppModal('', plainText);
        }
    });
}

function prefillAddAppModal(name, url, icon = '') {
    document.getElementById('app-name-input').value = name;
    document.getElementById('app-url-input').value = url;
    document.getElementById('app-icon-input').value = icon;
    openModal('quick-app-modal');
    // Focus the URL field first so user can paste link directly
    setTimeout(() => {
        document.getElementById('app-url-input').focus();
    }, 100);
}

function openAddAppModal() {
    generateIconGallery();
    prefillAddAppModal('', '');
}

async function browseLocalFile() {
    if (window.electronAPI && typeof window.electronAPI.selectFile === 'function') {
        const path = await window.electronAPI.selectFile();
        if (path) {
            document.getElementById('app-url-input').value = path;
            const currentName = document.getElementById('app-name-input').value;
            // Best effort extraction of file name
            const base = path.split('\\').pop().split('/').pop();
            const prettyName = base.replace(/\.[^.]+$/, '');
            if (!currentName || currentName.match(/^[0-9A-F]+$/i)) {
                document.getElementById('app-name-input').value = prettyName;
            }
        }
    } else {
        showToast('Only available in Desktop App');
    }
}

async function browseIconFile() {
    if (window.electronAPI && typeof window.electronAPI.selectFile === 'function') {
        const path = await window.electronAPI.selectFile();
        if (path) {
            document.getElementById('app-icon-input').value = path;
        }
    } else {
        showToast('Only available in Desktop App');
    }
}

async function saveQuickApp() {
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
        if (url.includes('\\') || (url.includes(':') && !url.startsWith('http'))) {
            url = 'file:///' + url.replace(/\\/g, '/');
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

const predefinedIconsBase = [
    { text: '🌐' }, { text: '📁' }, { text: '💬' }, { text: '🎧' }, { text: '📸' },
    { text: '🔒' }, { text: '⚙️' }, { text: '🎮' }, { text: '🛒' }, { text: '🎨' },
    { text: '📊' }, { text: '🚀' }, { text: '💡' }, { text: '📅' }, { text: '📝' },
    { text: '🏠' }, { text: '🌍' }, { text: '✈️' }, { text: '🍔' }, { text: '🔍' },
    { text: '⭐' }, { text: '🔥' }, { text: '⚡' }, { text: '💎' }, { text: '🎵' },
    { text: '📧' }, { text: '🛍️' }, { text: '🎁' }, { text: '🏆' }, { text: '✨' },
    { text: '📱' }, { text: '💻' }, { text: '📷' }, { text: '📞' }, { text: '☕' },
    { text: '☀️' }, { text: '❄️' }, { text: '☂️' }, { text: '🚲' }, { text: '❤️' },
    { text: '📌' }, { text: '📎' }, { text: '✂️' }, { text: '✏️' }, { text: '✒️' },
    { text: '📏' }, { text: '📐' }, { text: '📑' }, { text: '📂' }, { text: '🗂️' },
    { text: '🗄️' }, { text: '🗑️' }, { text: '🗝️' }, { text: '🔨' }, { text: '🔧' },
    { text: '🔩' }, { text: '⚙️' }, { text: '🧰' }, { text: '🧲' }, { text: '🧪' }
];

function generateIconGallery() {
    const gallery = document.getElementById('icon-gallery');
    if(!gallery || gallery.children.length > 0) return;
    predefinedIconsBase.forEach(ic => {
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" font-size="44">${ic.text}</text></svg>`;
        const dataUri = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
        const div = document.createElement('div');
        div.style.cursor = 'pointer';
        div.style.borderRadius = '8px';
        div.style.overflow = 'hidden';
        div.style.border = '2px solid transparent';
        div.style.transition = '0.2s';
        div.innerHTML = `<img src="${dataUri}" width="100%" height="auto" style="display:block;">`;
        div.onmouseenter = () => div.style.backgroundColor = 'var(--bg-hover)';
        div.onmouseleave = () => div.style.backgroundColor = 'transparent';
        div.onclick = () => {
            document.getElementById('app-icon-input').value = dataUri;
            showToast('Icon selected');
        };
        gallery.appendChild(div);
    });
}

// ============================================================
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
    const urlEl = document.getElementById('add-pwd-url');
    if (urlEl) urlEl.value = '';
    openModal('add-pwd-modal');
}

async function savePassword() {
    if (!appState.passwords) appState.passwords = [];
    const id = document.getElementById('pwd-edit-id').value || generateId();
    const title = document.getElementById('add-pwd-title').value.trim();
    const user = document.getElementById('add-pwd-user').value.trim();
    const pass = document.getElementById('add-pwd-pass').value;
    const urlEl = document.getElementById('add-pwd-url');
    const url = urlEl ? urlEl.value.trim() : '';

    if (!title || !pass) {
        showToast('Title and Password are required');
        return;
    }

    const existingIdx = appState.passwords.findIndex(p => p.id === id);
    if (existingIdx > -1) {
        appState.passwords[existingIdx] = { id, title, user, pass, url };
    } else {
        appState.passwords.push({ id, title, user, pass, url });
    }

    await saveState();
    closeModal('add-pwd-modal');
    renderPasswords();
    showToast('Password saved');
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
        list.innerHTML = `<div style="text-align:center; padding: 20px; color: var(--text-muted); font-size: 13px;">No passwords saved yet.</div>`;
        return;
    }
    const filtered = appState.passwords.filter(p => p.title.toLowerCase().includes(search) || p.user.toLowerCase().includes(search));
    
    filtered.forEach(p => {
        const _su = (p.user||'').replace(/'/g,"\\'");
        const _sp = (p.pass||'').replace(/'/g,"\\'");
        const _url = p.url || '';
        const _urlDisplay = _url.replace(/^https?:\/\//,'').split('/')[0];
        const _urlHtml = _url
            ? `<a href="${_url}" target="_blank" style="font-size:11px;color:var(--primary-color);display:block;text-decoration:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:200px;" title="${_url}" onclick="event.stopPropagation()">${_urlDisplay}</a>`
            : '';
        const _userHtml = p.user ? `<div style="font-size:11px;color:var(--text-muted);">${p.user}</div>` : '';
        const _openBtn = _url ? `<button class="btn btn-secondary border" title="Open" onclick="window.open('${_url.replace(/'/g, "\\'")}', '_blank')" style="padding:4px 6px;height:26px;display:inline-flex;align-items:center;justify-content:center;"><i data-lucide="external-link" style="width:14px;height:14px;"></i></button>` : '';

        const item = document.createElement('div');
        item.style.cssText = 'padding:8px 12px;border:1px solid var(--border-color);border-radius:8px;display:flex;justify-content:space-between;align-items:center;background:var(--bg-body);gap:8px;';
        item.innerHTML = `
            <div style="flex:1;overflow:hidden;min-width:0;">
                <div style="font-weight:600;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--text-primary);">${p.title}</div>
                ${_userHtml}${_urlHtml}
            </div>
            <div style="display:flex;flex-shrink:0;gap:4px;">
                ${_openBtn}
                <button class="btn btn-secondary border" title="Copy Username" onclick="copyPwdField('${_su}','Username')" style="padding:4px 6px;height:26px;display:inline-flex;align-items:center;justify-content:center;"><i data-lucide="user" style="width:14px;height:14px;"></i></button>
                <button class="btn btn-primary" title="Copy Password" onclick="copyPwdField('${_sp}','Password')" style="padding:4px 6px;height:26px;display:inline-flex;align-items:center;justify-content:center;"><i data-lucide="copy" style="width:14px;height:14px;"></i></button>
                <button class="btn btn-secondary border" title="Edit" onclick="editPassword('${p.id}')" style="padding:4px 6px;height:26px;display:inline-flex;align-items:center;justify-content:center;"><i data-lucide="pencil" style="width:14px;height:14px;"></i></button>
                <button class="btn btn-secondary border text-danger" title="Delete" onclick="deletePassword('${p.id}')" style="padding:4px 6px;height:26px;display:inline-flex;align-items:center;justify-content:center;"><i data-lucide="trash-2" style="width:14px;height:14px;"></i></button>
            </div>
        `;
        list.appendChild(item);
    });
    renderIcons();
}

// ============================================================
// ADMIN PANEL (Account management)
// ============================================================
function openAdminPanel() {
    if (!appState.accounts) appState.accounts = [{ id: 'admin', username: 'admin', password: '123456789', role: 'admin' }];
    const panel = document.getElementById('admin-users-page');
    if (panel) { panel.classList.add('active'); renderAccountsList(); renderIcons(); }
}

function closeAdminPanel() {
    const panel = document.getElementById('admin-users-page');
    if (panel) panel.classList.remove('active');
}

function renderAccountsList() {
    const list = document.getElementById('accounts-list');
    if (!list || !appState.accounts) return;
    list.innerHTML = '';
    appState.accounts.forEach(acc => {
        const row = document.createElement('div');
        row.className = 'account-row';
        row.innerHTML = `
            <div class="account-avatar">${acc.username.charAt(0).toUpperCase()}</div>
            <div class="account-info">
                <div class="account-name">${acc.username}</div>
                <div class="account-role">${acc.role}</div>
            </div>
            <span class="account-badge ${acc.role}">${acc.role}</span>
            ${acc.id !== 'admin' ? `<button class="icon-btn text-danger" onclick="deleteAccount('${acc.id}')" title="Delete"><i data-lucide="trash-2" style="width:16px;height:16px;"></i></button>` : ''}
        `;
        list.appendChild(row);
    });
    renderIcons();
}

function openAddAccountModal() {
    document.getElementById('new-acc-username').value = '';
    document.getElementById('new-acc-password').value = '';
    document.getElementById('new-acc-role').value = 'user';
    openModal('add-account-modal');
}

async function saveNewAccount() {
    const username = document.getElementById('new-acc-username').value.trim();
    const password = document.getElementById('new-acc-password').value.trim();
    const role = document.getElementById('new-acc-role').value;
    if (!username || !password) return showToast('Fill all fields');
    if (!appState.accounts) appState.accounts = [];
    if (appState.accounts.find(a => a.username === username)) return showToast('Username already exists');
    appState.accounts.push({ id: generateId(), username, password, role });
    await saveState();
    renderAccountsList();
    closeModal('add-account-modal');
    showToast('Account added');
}

async function deleteAccount(id) {
    if (!confirm('Delete this account?')) return;
    appState.accounts = (appState.accounts || []).filter(a => a.id !== id);
    await saveState();
    renderAccountsList();
}

// ============================================================
// SETTINGS HELPERS
// ============================================================
function applyDarkModePreview(isDark) {
    if (isDark) document.body.classList.add('dark-mode');
    else document.body.classList.remove('dark-mode');
}

function toggleApiKeyVisibility() {
    const inp = document.getElementById('set-gemini-key');
    const eye = document.getElementById('api-key-eye');
    if (inp.type === 'password') {
        inp.type = 'text';
        if (eye) eye.setAttribute('data-lucide', 'eye-off');
    } else {
        inp.type = 'password';
        if (eye) eye.setAttribute('data-lucide', 'eye');
    }
    lucide.createIcons();
}

// ============================================================
// QUICK APP CONTEXT MENU
// ============================================================
let _qaContextApp = null;
let _qaContextLaunchFn = null;

function launchQuickApp(e, app) {
    if (e) { e.preventDefault(); e.stopPropagation(); }
    if (app.url.startsWith('file://')) {
        if (typeof window.electronAPI !== 'undefined' && window.electronAPI.openPath) {
            const target = decodeURIComponent(app.url.replace('file:///', '').replace(/\//g, '\\'));
            window.electronAPI.openPath(target);
        } else {
            fetch('/api/open', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: app.url }) });
        }
    } else if (app.url.startsWith('uwp://')) {
        fetch('/api/open', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: app.url }) });
    } else {
        window.open(app.url, '_blank');
    }
}

function showQAContextMenu(e, app) {
    e.stopPropagation();
    _qaContextApp = app;
    const menu = document.getElementById('quick-app-context-menu');
    if (!menu) return;
    menu.classList.remove('hidden');
    const margin = 8;
    let x = e.clientX, y = e.clientY;
    if (x + 164 > window.innerWidth) x = window.innerWidth - 164 - margin;
    if (y + 130 > window.innerHeight) y = window.innerHeight - 130 - margin;
    menu.style.left = x + 'px';
    menu.style.top = y + 'px';
    renderIcons();
    setTimeout(() => document.addEventListener('click', closeQAContextMenu, { once: true }), 0);
}

function closeQAContextMenu() {
    const menu = document.getElementById('quick-app-context-menu');
    if (menu) menu.classList.add('hidden');
    _qaContextApp = null; _qaContextLaunchFn = null;
}

function qaContextOpen() {
    closeQAContextMenu();
    if (_qaContextApp) launchQuickApp(null, _qaContextApp);
}

function qaContextEdit() {
    const app = _qaContextApp;
    closeQAContextMenu();
    if (!app) return;
    document.getElementById('app-name-input').value = app.name;
    document.getElementById('app-url-input').value = app.url.startsWith('file:///') ? app.url.replace('file:///', '').replace(/\//g, '\\') : app.url.replace(/^uwp:\/\//, '');
    
    // Check if the icon is auto-generated
    const isAutoIcon = app.icon && (app.icon.includes('ui-avatars.com') || app.icon.includes('google.com/s2/favicons'));
    document.getElementById('app-icon-input').value = isAutoIcon ? '' : (app.icon || '');
    
    document.getElementById('edit-app-id').value = app.id;
    document.getElementById('quick-app-modal-title').textContent = 'Edit Quick App';
    document.getElementById('quick-app-save-btn').textContent = 'Save Changes';
    openModal('quick-app-modal');
}

async function qaContextDelete() {
    const app = _qaContextApp;
    closeQAContextMenu();
    if (!app) return;
    if (confirm(`Remove "${app.name}"?`)) {
        appState.quickApps = appState.quickApps.filter(x => x.id !== app.id);
        await saveState();
        renderQuickApps();
    }
}

// keep old right-click for compatibility
async function deleteQuickApp(e, id) {
    e.preventDefault();
    if (confirm('Remove this quick app?')) {
        appState.quickApps = appState.quickApps.filter(x => x.id !== id);
        await saveState();
        renderQuickApps();
    }
}

// ============================================================
// TRANSLATE HISTORY
// ============================================================
function saveTranslateHistoryItem(sourceText, resultText, from, to) {
    if (!appState.translateHistory) appState.translateHistory = [];
    if (appState.translateHistory.find(h => h.sourceText === sourceText && h.from === from && h.to === to)) return;
    appState.translateHistory.unshift({
        id: generateId(), from, to, sourceText, resultText,
        date: new Date().toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })
    });
    if (appState.translateHistory.length > 20) appState.translateHistory.pop();
    saveState();
    renderTranslateHistory();
}

function renderTranslateHistory() {
    const chips = document.getElementById('translate-history-chips');
    if (!chips) return;
    chips.innerHTML = '';
    if (!appState.translateHistory || appState.translateHistory.length === 0) {
        chips.innerHTML = '<span style="font-size:12px;color:var(--text-muted);font-style:italic;">No history yet</span>';
        return;
    }
    appState.translateHistory.forEach(h => {
        const truncSrc = h.sourceText.length > 22 ? h.sourceText.slice(0, 22) + '…' : h.sourceText;
        const truncRes = h.resultText.length > 22 ? h.resultText.slice(0, 22) + '…' : h.resultText;
        const chip = document.createElement('div');
        chip.className = 'translate-history-chip';
        chip.title = `${h.from} → ${h.to}: ${h.sourceText}`;
        chip.innerHTML = `
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" onclick="loadTranslateHistory('${h.id}')">${truncSrc}</span>
            <i data-lucide="arrow-right" style="width:10px;height:10px;flex-shrink:0;"></i>
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" onclick="loadTranslateHistory('${h.id}')">${truncRes}</span>
            <span class="chip-del" onclick="deleteTranslateHistory('${h.id}',event)"><i data-lucide="x" style="width:10px;height:10px;"></i></span>
        `;
        chips.appendChild(chip);
    });
    renderIcons();
}

function loadTranslateHistory(id) {
    const h = (appState.translateHistory || []).find(x => x.id === id);
    if (!h) return;
    const fromSel = document.getElementById('translate-from');
    const toSel = document.getElementById('translate-to');
    const input = document.getElementById('translate-input');
    const output = document.getElementById('translate-output');
    if (fromSel) fromSel.value = h.from;
    if (toSel) toSel.value = h.to;
    if (input) input.value = h.sourceText;
    if (output) output.innerText = h.resultText;
    updateTranslateUI();
}

async function deleteTranslateHistory(id, e) {
    if (e) e.stopPropagation();
    appState.translateHistory = (appState.translateHistory || []).filter(x => x.id !== id);
    await saveState();
    renderTranslateHistory();
}

async function clearTranslateHistory() {
    if (confirm('Clear all translation history?')) {
        appState.translateHistory = [];
        await saveState();
        renderTranslateHistory();
    }
}

// ============================================================
// GUEST / OPTIONAL LOGIN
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

function enterWithoutLogin() {
    localStorage.setItem('wp_login_dismissed', 'true');
    const overlay = document.getElementById('login-overlay');
    if (overlay) overlay.style.display = 'none';
    const nameEl = document.getElementById('avatar-dd-name');
    if (nameEl) nameEl.textContent = 'Guest';
}

// ============================================================
// SETTINGS SUB-PAGES
// ============================================================
function openUserSettings() {
    // Pre-fill from current logged-in account
    const username = localStorage.getItem('wp_current_user') || '';
    const nameInp = document.getElementById('user-set-name');
    if (nameInp) nameInp.value = appState.adminSettings.username || username;
    const avatarInp = document.getElementById('user-set-avatar');
    if (avatarInp) avatarInp.value = appState.adminSettings.avatarUrl || '';
    // Clear password fields
    ['user-set-current-pwd','user-set-new-pwd','user-set-confirm-pwd'].forEach(id => {
        const el = document.getElementById(id); if (el) el.value = '';
    });
    document.getElementById('user-settings-page').classList.add('active');
    renderIcons();
}

function closeUserSettings() {
    document.getElementById('user-settings-page').classList.remove('active');
}

async function saveUserSettings() {
    const name   = document.getElementById('user-set-name')?.value.trim()  || appState.adminSettings.username;
    const avatar = document.getElementById('user-set-avatar')?.value.trim() || appState.adminSettings.avatarUrl;
    appState.adminSettings.username  = name;
    appState.adminSettings.avatarUrl = avatar;
    // Update avatar display in topbar
    const imgs = document.querySelectorAll('.user-profile img, #avatar-dd-img');
    imgs.forEach(img => { if (avatar) img.src = avatar; });
    await saveState();
    showToast('Profile saved!');
    closeUserSettings();
}

async function changePassword() {
    const currentPwd = document.getElementById('user-set-current-pwd')?.value;
    const newPwd     = document.getElementById('user-set-new-pwd')?.value;
    const confirmPwd = document.getElementById('user-set-confirm-pwd')?.value;
    if (!currentPwd || !newPwd || !confirmPwd) return showToast('Fill all password fields');
    if (newPwd !== confirmPwd) return showToast('New passwords do not match');
    const username = localStorage.getItem('wp_current_user');
    if (!username) return showToast('Not logged in');
    const account = (appState.accounts || []).find(a => a.username === username);
    if (!account) return showToast('Account not found');
    if (account.password !== currentPwd) return showToast('Current password is incorrect');
    account.password = newPwd;
    await saveState();
    showToast('Password changed!');
    ['user-set-current-pwd','user-set-new-pwd','user-set-confirm-pwd'].forEach(id => {
        const el = document.getElementById(id); if (el) el.value = '';
    });
}

function openAppSettings() {
    applySettings(); // ensure fields are populated
    document.getElementById('app-settings-page').classList.add('active');
    loadStartupSetting();
    renderIcons();
}

function closeAppSettings() {
    document.getElementById('app-settings-page').classList.remove('active');
}

// ============================================================
// BOARD SHORTCUTS POPUP
// ============================================================
function toggleBoardShortcuts(e) {
    e.stopPropagation();
    const popup = document.getElementById('board-shortcuts-popup');
    if (!popup) return;
    if (popup.classList.contains('hidden')) {
        popup.classList.remove('hidden');
        renderIcons();
        setTimeout(() => document.addEventListener('click', closeBoardShortcuts, { once: true }), 0);
    } else {
        popup.classList.add('hidden');
    }
}


function closeBoardShortcuts() {
    const popup = document.getElementById('board-shortcuts-popup');
    if (popup) popup.classList.add('hidden');
}


document.addEventListener('keydown', (e) => {
    const tag = e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target.isContentEditable) return;

    const calendarEl = document.getElementById('calendar');
    const isCalendarVisible = calendarEl && window.getComputedStyle(calendarEl).display !== 'none';

    if (isCalendarVisible) {
        if (e.key === 'ArrowLeft') {
            prevMonth();
        } else if (e.key === 'ArrowRight') {
            nextMonth();
        } else if (e.key.toLowerCase() === 'm') {
            setCalendarView('month');
        } else if (e.key.toLowerCase() === 'y') {
            setCalendarView('year');
        }
    }
});

function toggleApiKeyVisibility() {
    const el = document.getElementById('set-gemini-key');
    const eye = document.getElementById('api-key-eye');
    if (!el || !eye) return;
    if (el.type === 'password') {
        el.type = 'text';
        eye.innerHTML = '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle><line x1="1" y1="1" x2="23" y2="23"></line>';
    } else {
        el.type = 'password';
        eye.innerHTML = '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle>';
    }
}

async function testGeminiApiKey() {
    const key = document.getElementById('set-gemini-key')?.value?.trim();
    const resDiv = document.getElementById('test-api-key-result');
    const btn = document.getElementById('btn-test-gemini');
    if (!key) {
        if (window.showToast) showToast('Please enter an API key first');
        return;
    }

    resDiv.style.display = 'block';
    resDiv.style.backgroundColor = 'var(--bg-sidebar)';
    resDiv.style.border = '1px solid var(--border-color)';
    resDiv.innerHTML = '<span style="color:var(--text-muted);font-size:12px;">⏳ Testing key via server...</span>';
    if (btn) btn.disabled = true;

    try {
        const port = window.location.port || '3000';
        const res = await fetch(`http://localhost:${port}/api/gemini/test?apiKey=${encodeURIComponent(key)}`);
        const data = await res.json();

        if (data.success && data.generateOk) {
            // Full success — key valid AND generateContent works
            resDiv.style.backgroundColor = 'rgba(52,168,83,0.08)';
            resDiv.style.border = '1px solid rgba(52,168,83,0.3)';
            const cnt = (data.models || []).filter(m => m.includes('flash') || m.includes('pro')).length;
            resDiv.innerHTML = `<span style="color:#34a853;font-weight:600;">✅ Key works perfectly!</span><br><span style="color:var(--text-secondary);font-size:12px;">${cnt} capable models available. AI features are ready.</span>`;
        } else if (data.keyValid && !data.generateOk) {
            // Key is accepted by Google but generateContent failed
            const genErr = data.generateError || {};
            const httpStatus = genErr.status || data.status || '?';
            const rawMsg = genErr.body?.error?.message || data.error || 'Unknown';
            resDiv.style.backgroundColor = 'rgba(251,188,4,0.08)';
            resDiv.style.border = '1px solid rgba(251,188,4,0.3)';
            resDiv.innerHTML = `
                <span style="color:#f4b400;font-weight:600;">⚠️ Key accepted, but generate failed (HTTP ${httpStatus})</span><br>
                <span style="color:var(--text-secondary);font-size:12px;">Raw error: <code style="font-size:11px;background:var(--bg-body);padding:1px 4px;border-radius:3px;">${rawMsg}</code></span><br>
                <details style="margin-top:6px;">
                    <summary style="font-size:11px;cursor:pointer;color:var(--text-muted);">Full diagnostic JSON</summary>
                    <pre style="font-size:10px;overflow:auto;max-height:120px;background:var(--bg-body);padding:6px;border-radius:4px;margin-top:4px;">${JSON.stringify(genErr.body || {}, null, 2)}</pre>
                </details>`;
        } else {
            // Key itself is rejected
            const httpStatus = data.status || data.rawError?.status || '?';
            const rawMsg = data.error || data.rawError?.body?.error?.message || 'Unknown';
            resDiv.style.backgroundColor = 'rgba(234,67,53,0.08)';
            resDiv.style.border = '1px solid rgba(234,67,53,0.3)';
            resDiv.innerHTML = `
                <span style="color:#ea4335;font-weight:600;">❌ Key rejected (HTTP ${httpStatus})</span><br>
                <span style="color:var(--text-secondary);font-size:12px;">Raw error: <code style="font-size:11px;background:var(--bg-body);padding:1px 4px;border-radius:3px;">${rawMsg}</code></span>`;
        }
    } catch (e) {
        resDiv.style.backgroundColor = 'rgba(234,67,53,0.08)';
        resDiv.style.border = '1px solid rgba(234,67,53,0.3)';
        resDiv.innerHTML = `<span style="color:#ea4335;">❌ Cannot reach local server: ${e.message}</span>`;
    } finally {
        if (btn) btn.disabled = false;
        if (window.lucide) lucide.createIcons();
    }
}

// Close layer manager on outside click
document.addEventListener('click', (e) => {
    const lm = document.getElementById('layer-manager');
    const btn = document.getElementById('btn-toggle-layers');
    if (lm && lm.style.display === 'flex' && !isLayerManagerPinned) {
        if (!lm.contains(e.target) && (!btn || !btn.contains(e.target))) {
            lm.style.display = 'none';
            if (btn) btn.classList.remove('active');
        }
    }
});

function updateLayerSelectionUI() {
    const lm = document.getElementById('layer-manager');
    if (!lm || lm.style.display === 'none') return;
    appState.boardItems.forEach(item => {
        const row = document.getElementById('layer-row-' + item.id);
        if (row) {
            const isSelected = window.selectedIds.includes(item.id);
            row.style.background = isSelected ? 'rgba(26,115,232,0.1)' : 'white';
            row.style.border = isSelected ? '1px solid rgba(26,115,232,0.5)' : '1px solid rgba(0,0,0,0.05)';
        }
    });
}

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
