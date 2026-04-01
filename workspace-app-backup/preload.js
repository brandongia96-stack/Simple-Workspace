const { contextBridge, webUtils } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  getFilePath: (file) => {
    if (webUtils && typeof webUtils.getPathForFile === 'function') {
        return webUtils.getPathForFile(file);
    }
    return file.path || '';
  },
  selectFile: () => require('electron').ipcRenderer.invoke('dialog:openFile'),
  openPath: (path) => require('electron').shell.openPath(path),
  openExternal: (url) => require('electron').shell.openExternal(url)
});
