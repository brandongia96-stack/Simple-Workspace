const { app, BrowserWindow } = require('electron');
const path = require('path');

// Start the express server
try {
    require('./server.js');
} catch (e) {
    console.error("Server running error or already in use:", e);
}

function createWindow () {
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      webviewTag: true
    }
  });

  // Give the server a tiny bit of time to start
  setTimeout(() => {
    mainWindow.loadURL('http://127.0.0.1:3000');
  }, 500);

  // Force all window.open and target="_blank" to open in default OS browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http')) {
        require('electron').shell.openExternal(url);
    }
    return { action: 'deny' };
  });
}

app.whenReady().then(() => {
  createWindow();

  const { ipcMain, dialog } = require('electron');
  ipcMain.handle('dialog:openFile', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      properties: ['openFile'],
      filters: [
        { name: 'Programs & Links', extensions: ['exe', 'lnk', 'bat', 'cmd'] },
        { name: 'All Files', extensions: ['*'] }
      ]
    });
    if (!canceled && filePaths.length > 0) return filePaths[0];
    return null;
  });

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') app.quit();
});
