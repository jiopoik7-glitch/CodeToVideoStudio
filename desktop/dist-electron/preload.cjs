"use strict";

// electron/preload.ts
var import_electron = require("electron");
var api = {
  listProjects: () => import_electron.ipcRenderer.invoke("projects:list"),
  saveProject: (project) => import_electron.ipcRenderer.invoke("projects:save", project),
  deleteProject: (projectId) => import_electron.ipcRenderer.invoke("projects:delete", projectId),
  duplicateProject: (projectId) => import_electron.ipcRenderer.invoke("projects:duplicate", projectId),
  importProjectFile: () => import_electron.ipcRenderer.invoke("projects:import"),
  exportProjectFile: (project) => import_electron.ipcRenderer.invoke("projects:export", project),
  saveRecoverySnapshot: (project) => import_electron.ipcRenderer.invoke("recovery:save", project),
  getRecoverySnapshot: () => import_electron.ipcRenderer.invoke("recovery:get"),
  clearRecoverySnapshot: () => import_electron.ipcRenderer.invoke("recovery:clear"),
  pickMediaFile: (kind) => import_electron.ipcRenderer.invoke("media:pick", kind),
  pickSaveVideoPath: (defaultFileName) => import_electron.ipcRenderer.invoke("export:pick-path", defaultFileName),
  revealInFolder: (targetPath) => import_electron.ipcRenderer.invoke("system:reveal", targetPath),
  auditionSfx: (sfxId, opts) => import_electron.ipcRenderer.invoke("audio:audition-sfx", sfxId, opts),
  auditionBgm: (presetId, durationSec) => import_electron.ipcRenderer.invoke("audio:audition-bgm", presetId, durationSec),
  analyzeAudioEnvelope: (audio, durationSeconds, fps) => import_electron.ipcRenderer.invoke("audio:analyze-envelope", audio, durationSeconds, fps),
  probeEncoders: (forceRefresh) => import_electron.ipcRenderer.invoke("export:probe-encoders", Boolean(forceRefresh)),
  startExport: (config) => import_electron.ipcRenderer.invoke("export:start", config),
  cancelExport: (jobId) => import_electron.ipcRenderer.invoke("export:cancel", jobId),
  onExportProgress: (listener) => {
    const wrapped = (_event, payload) => {
      listener(payload);
    };
    import_electron.ipcRenderer.on("export:progress", wrapped);
    return () => {
      import_electron.ipcRenderer.removeListener("export:progress", wrapped);
    };
  },
  getDiagnostics: () => import_electron.ipcRenderer.invoke("system:diagnostics")
};
import_electron.contextBridge.exposeInMainWorld("studio", api);
