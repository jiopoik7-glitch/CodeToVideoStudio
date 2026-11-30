import { contextBridge, ipcRenderer } from 'electron';
import type { DesktopStudioApi } from '../src/shared/ipcTypes';
import type { ExportJobConfig, ExportProgressEvent, StudioAudioConfig, StudioProject } from '../src/shared/projectTypes';

const api: DesktopStudioApi = {
  listProjects: () => ipcRenderer.invoke('projects:list'),
  saveProject: (project: StudioProject) => ipcRenderer.invoke('projects:save', project),
  deleteProject: (projectId: string) => ipcRenderer.invoke('projects:delete', projectId),
  duplicateProject: (projectId: string) => ipcRenderer.invoke('projects:duplicate', projectId),
  importProjectFile: () => ipcRenderer.invoke('projects:import'),
  exportProjectFile: (project: StudioProject) => ipcRenderer.invoke('projects:export', project),

  saveRecoverySnapshot: (project: StudioProject) => ipcRenderer.invoke('recovery:save', project),
  getRecoverySnapshot: () => ipcRenderer.invoke('recovery:get'),
  clearRecoverySnapshot: () => ipcRenderer.invoke('recovery:clear'),

  pickMediaFile: (kind) => ipcRenderer.invoke('media:pick', kind),
  pickSaveVideoPath: (defaultFileName) => ipcRenderer.invoke('export:pick-path', defaultFileName),
  revealInFolder: (targetPath) => ipcRenderer.invoke('system:reveal', targetPath),

  auditionSfx: (sfxId, opts) => ipcRenderer.invoke('audio:audition-sfx', sfxId, opts),
  auditionBgm: (presetId, durationSec) => ipcRenderer.invoke('audio:audition-bgm', presetId, durationSec),
  analyzeAudioEnvelope: (audio: StudioAudioConfig, durationSeconds: number, fps: number) =>
    ipcRenderer.invoke('audio:analyze-envelope', audio, durationSeconds, fps),

  probeEncoders: (forceRefresh) => ipcRenderer.invoke('export:probe-encoders', Boolean(forceRefresh)),
  startExport: (config: ExportJobConfig) => ipcRenderer.invoke('export:start', config),
  cancelExport: (jobId: string) => ipcRenderer.invoke('export:cancel', jobId),
  onExportProgress: (listener: (event: ExportProgressEvent) => void) => {
    const wrapped = (_event: Electron.IpcRendererEvent, payload: ExportProgressEvent) => {
      listener(payload);
    };
    ipcRenderer.on('export:progress', wrapped);
    return () => {
      ipcRenderer.removeListener('export:progress', wrapped);
    };
  },

  getDiagnostics: () => ipcRenderer.invoke('system:diagnostics'),
};

contextBridge.exposeInMainWorld('studio', api);
