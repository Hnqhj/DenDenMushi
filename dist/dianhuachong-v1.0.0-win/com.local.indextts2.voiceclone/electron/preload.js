const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('ttsApp', {
  pickModelDir: () => ipcRenderer.invoke('pick-model-dir'),
  pickIndexCodeDir: () => ipcRenderer.invoke('pick-index-code-dir'),
  pickOutputDir: () => ipcRenderer.invoke('pick-output-dir'),
  pickAudioFile: () => ipcRenderer.invoke('pick-audio-file'),
  pickPythonFile: () => ipcRenderer.invoke('pick-python-file'),
  saveRecordedAudio: (payload) => ipcRenderer.invoke('save-recorded-audio', payload),
  getBackendUrl: () => ipcRenderer.invoke('get-backend-url'),
  getBackendConfig: () => ipcRenderer.invoke('get-backend-config'),
  getAppInfo: () => ipcRenderer.invoke('get-app-info'),
  getDefaultConfig: () => ipcRenderer.invoke('get-default-config'),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (settings) => ipcRenderer.invoke('settings:set', settings),
  setSettingsSync: (settings) => ipcRenderer.sendSync('settings:set-sync', settings),
  minimizeWindow: () => ipcRenderer.invoke('window:minimize'),
  closeWindow: () => ipcRenderer.invoke('window:close'),
  revealFile: (filePath) => ipcRenderer.invoke('reveal-file', filePath),
  onBackendLog: (callback) => {
    const listener = (_event, message) => callback(message);
    ipcRenderer.on('backend-log', listener);
    return () => ipcRenderer.removeListener('backend-log', listener);
  }
});

contextBridge.exposeInMainWorld('resolveAPI', {
  getStatus: () => ipcRenderer.invoke('resolve:get-status'),
  scanSubtitleTrack: () => ipcRenderer.invoke('resolve:scan-subtitle-track'),
  extractReferenceAudio: (options) => ipcRenderer.invoke('resolve:extract-reference-audio', options),
  importMedia: (filePath) => ipcRenderer.invoke('resolve:import-media', filePath),
  insertAudioAtPlayhead: (filePath) => ipcRenderer.invoke('resolve:insert-audio-at-playhead', filePath),
  insertAudioAtEmptyTrack: (filePath) => ipcRenderer.invoke('resolve:insert-audio-at-empty-track', filePath),
  insertAudioAtFrame: (options) => ipcRenderer.invoke('resolve:insert-audio-at-frame', options),
  cleanup: () => ipcRenderer.invoke('resolve:cleanup')
});
