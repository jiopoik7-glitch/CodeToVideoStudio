import React, { useEffect } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { useStudioStore } from './store/studioStore';
import { TopBar } from './components/TopBar';
import { ProjectSidebar } from './components/ProjectSidebar';
import { CodeEditorPane } from './components/CodeEditorPane';
import { PreviewCanvasPane } from './components/PreviewCanvasPane';
import { InspectorPane } from './components/InspectorPane';
import { TimelineDock } from './components/TimelineDock';
import { SfxStudioModal } from './components/SfxStudioModal';
import { AiCreatorModal } from './components/AiCreatorModal';
import { ExportModal } from './components/ExportModal';
import { DiagnosticsModal } from './components/DiagnosticsModal';

export const App: React.FC = () => {
  const initWorkspace = useStudioStore((s) => s.initWorkspace);
  const initialized = useStudioStore((s) => s.initialized);
  const recoverySnapshot = useStudioStore((s) => s.recoverySnapshot);
  const restoreRecoverySnapshot = useStudioStore((s) => s.restoreRecoverySnapshot);
  const dismissRecoverySnapshot = useStudioStore((s) => s.dismissRecoverySnapshot);
  const setExportProgress = useStudioStore((s) => s.setExportProgress);
  const saveActiveProject = useStudioStore((s) => s.saveActiveProject);
  const togglePlaying = useStudioStore((s) => s.togglePlaying);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);
  const toastMessage = useStudioStore((s) => s.toastMessage);

  useEffect(() => {
    void initWorkspace();
  }, [initWorkspace]);

  // Subscribe to Electron export progress stream
  useEffect(() => {
    if (!window.studio) return;
    return window.studio.onExportProgress((ev) => {
      setExportProgress(ev);
    });
  }, [setExportProgress]);

  // Global desktop NLE keyboard shortcuts (Ctrl+S, Space, Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void saveActiveProject();
        return;
      }
      if (e.key === 'Escape') {
        setActiveModal(null);
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (e.code === 'Space' && tag !== 'textarea' && tag !== 'input' && tag !== 'select') {
        e.preventDefault();
        togglePlaying();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [saveActiveProject, setActiveModal, togglePlaying]);

  if (!initialized) {
    return (
      <div className="h-screen w-screen bg-[#0B0E14] text-slate-300 flex items-center justify-center text-sm">
        Loading CodeToVideoStudio v5.0 Workspace...
      </div>
    );
  }

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0B0E14] text-slate-100 overflow-hidden">
      <TopBar />

      {/* Crash Recovery Banner (shown only if unsaved snapshot exists) */}
      {recoverySnapshot && (
        <div className="px-4 py-2 bg-amber-950/60 border-b border-amber-700/60 flex items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2 text-amber-200">
            <RotateCcw className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
            <span>
              Unsaved session found for <strong>{recoverySnapshot.projectName}</strong> (saved{' '}
              {new Date(recoverySnapshot.savedAtEpochMs).toLocaleTimeString()}).
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void restoreRecoverySnapshot()}
              className="px-2.5 py-1 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-[11px] cursor-pointer"
            >
              Restore Session
            </button>
            <button
              type="button"
              onClick={() => void dismissRecoverySnapshot()}
              aria-label="Dismiss recovery banner"
              className="p-1 text-amber-300 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Main 4-Pane Desktop NLE Workspace */}
      <main className="flex-1 flex min-h-0 overflow-hidden">
        <ProjectSidebar />
        <CodeEditorPane />
        <PreviewCanvasPane />
        <InspectorPane />
      </main>

      {/* Bottom Interactive Multi-Track Timeline */}
      <TimelineDock />

      {/* Modals */}
      <SfxStudioModal />
      <AiCreatorModal />
      <ExportModal />
      <DiagnosticsModal />

      {/* Subtle Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-3.5 py-2 rounded-md bg-[#182133] border border-slate-700 text-xs text-slate-100 shadow-lg"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
};

export default App;
