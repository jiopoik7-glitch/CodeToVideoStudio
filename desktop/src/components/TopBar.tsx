import React from 'react';
import { Download, Save, Sliders, Sparkles, Activity } from 'lucide-react';
import { useStudioStore } from '../store/studioStore';

export const TopBar: React.FC = () => {
  const dirty = useStudioStore((s) => s.dirty);
  const saving = useStudioStore((s) => s.saving);
  const saveActiveProject = useStudioStore((s) => s.saveActiveProject);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);

  return (
    <header className="h-12 shrink-0 bg-[#0F1420] border-b border-slate-800/90 px-4 flex items-center justify-between gap-8 select-none">
      {/* Zone 1: Single-line Brand Wordmark */}
      <span className="text-[15px] font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0">
        CodeToVideoStudio
      </span>

      {/* Zone 2: Concise single-line workspace navigation actions */}
      <nav aria-label="Workspace tools" className="flex items-center gap-6 text-xs font-medium text-slate-300">
        <button
          type="button"
          onClick={() => void saveActiveProject()}
          disabled={saving}
          className="inline-flex items-center gap-1.5 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
        >
          <Save className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
          <span>{saving ? 'Saving...' : dirty ? 'Save*' : 'Save'}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveModal('sfx')}
          className="inline-flex items-center gap-1.5 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Sliders className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
          <span>SFX Studio</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveModal('ai')}
          className="inline-flex items-center gap-1.5 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
          <span>AI Creator</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveModal('diagnostics')}
          className="inline-flex items-center gap-1.5 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Activity className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
          <span>Diagnostics</span>
        </button>
      </nav>

      {/* Zone 3: Single Primary Action CTA */}
      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={() => setActiveModal('export')}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-md bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-300"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Export MP4</span>
        </button>
      </div>
    </header>
  );
};
