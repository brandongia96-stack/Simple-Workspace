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

// 1. Remove red boundary (max-height) from Note Editor
patch(HTML,
`                                <div id="active-note-body" class="rich-textarea" contenteditable="true" style="flex:1; overflow-y:auto; padding: 24px; outline:none; font-size:15px; line-height:1.6;" placeholder="Start typing... Ctrl+V for images" oninput="updateActiveNoteFromEditor()" onpaste="handleActiveNotePaste(event)"></div>`,
`                                <div id="active-note-body" class="rich-textarea" contenteditable="true" style="flex:1; overflow-y:auto; padding: 24px; outline:none; font-size:15px; line-height:1.6; max-height:none;" placeholder="Start typing... Ctrl+V for images" oninput="updateActiveNoteFromEditor()" onpaste="handleActiveNotePaste(event)"></div>`
);

// 2. Add text sizing context menu to shape-rect
patch(JS,
`                <div class="draggable shape-rect" id="board-\${item.id}" 
                     title="Chuột giữa để đổi màu / Nhấn đúp để sửa chữ" 
                     onauxclick="handleMiddleClickChangeColor(event, '\${item.id}')" 
                     ondblclick="editBoardNodeText('\${item.id}', 'rect')" `,
`                <div class="draggable shape-rect" id="board-\${item.id}" 
                     title="Chuột giữa để đổi màu / Nhấn đúp sửa chữ / Chuột phải đổi kích thước" 
                     onauxclick="handleMiddleClickChangeColor(event, '\${item.id}')" 
                     ondblclick="editBoardNodeText('\${item.id}', 'rect')" 
                     oncontextmenu="handleTextRightClick(event, '\${item.id}')" `
);

// 3. Update handleTextRightClick for flexible inputs
patch(JS,
`function handleTextRightClick(e, id) {
    e.preventDefault();
    e.stopPropagation();
    const item = appState.boardItems.find(x => x.id === id);
    if (!item) return;
    
    const sizes = [12, 14, 16, 20, 24, 32, 48, 64];
    const currSize = item.size || 20;
    const idx = sizes.indexOf(currSize);
    const nextSize = sizes[(idx + 1) % sizes.length];
    
    item.size = nextSize;
    snapshotBoard();
    const el = document.getElementById(\`board-\${id}\`);
    if (el) el.style.fontSize = nextSize + 'px';
    saveState();
    showToast(\`Text Size → \${nextSize}px\`, 900);
}`,
`function handleTextRightClick(e, id) {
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
    
    const nodeEl = document.getElementById(\`board-\${id}\`);
    if (nodeEl) nodeEl.style.fontSize = nextSize + 'px';
    
    const innerEl = document.getElementById(\`board-text-inner-\${id}\`);
    if (innerEl) innerEl.style.fontSize = nextSize + 'px';
    
    saveState();
    showToast(\`Kích thước → \${nextSize}px\`, 900);
}`
);

// 4. Overhaul switchBoard to fully prevent data corruption
patch(JS,
`function switchBoard(id) {
    if (id === appState.activeBoardId) return;
    
    syncActiveBoardItems(); // Save current before switching
    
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
    
    saveState().then(() => {
        renderBoardTabs();
        renderBoard();
        renderLayers();
    });
}`,
`function switchBoard(id) {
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
}`
);

console.log('Done 3');
