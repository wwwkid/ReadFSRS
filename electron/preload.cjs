const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('readFsrsApi', {
  loadData: () => ipcRenderer.invoke('data:load'),
  saveData: (data) => ipcRenderer.invoke('data:save', data),
  getDataPath: () => ipcRenderer.invoke('data:getPath'),
  openDataFolder: () => ipcRenderer.invoke('data:openFolder'),
  lookupWord: (word) => ipcRenderer.invoke('dict:lookup', { word }),
  translateText: (text, aiConfig) =>
    ipcRenderer.invoke('dict:translate', { text, aiConfig }),
  findSimilarWords: (word) => ipcRenderer.invoke('dict:similar', { word }),
  fetchFeedArticles: (payload) => ipcRenderer.invoke('import:feed', payload),
  importFromUrl: (url) => ipcRenderer.invoke('import:url', { url }),
  aiExplain: (payload) => ipcRenderer.invoke('ai:explain', payload),
  aiTestConnection: (config) => ipcRenderer.invoke('ai:test', config),
  exportAnki: (content, defaultName) =>
    ipcRenderer.invoke('export:anki', { content, defaultName }),
  exportBackup: (content) => ipcRenderer.invoke('export:backup', { content }),
  importBackup: () => ipcRenderer.invoke('import:backup'),
  importTextFile: () => ipcRenderer.invoke('import:textFile')
});
