import React from 'react';
import { RefreshCw, ShieldCheck, X } from 'lucide-react';
import { useStudioStore } from '../store/studioStore';

export const DiagnosticsModal: React.FC = () => {
  const activeModal = useStudioStore((s) => s.activeModal);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);
  const diagnostics = useStudioStore((s) => s.diagnostics);
  const refreshDiagnostics = useStudioStore((s) => s.refreshDiagnostics);

  if (activeModal !== 'diagnostics') return null;

  const probe = diagnostics?.encoderProbe;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="System Diagnostics and Licenses"
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-6"
    >
      <div className="w-full max-w-2xl bg-[#111622] border border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-white">System Diagnostics & Licenses</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Runtime environment, FFmpeg GPU probe results, and open-source notices
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void refreshDiagnostics()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#182032] hover:bg-[#222D45] text-xs text-slate-200 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" aria-hidden="true" />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              aria-label="Close diagnostics"
              className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-[#1B2436] cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4 text-xs max-h-[75vh] overflow-y-auto">
          <div className="grid grid-cols-2 gap-3 font-mono text-[11px] bg-[#0D111B] border border-slate-800 rounded-md p-3.5">
            <div>
              <span className="text-slate-500 block">Application</span>
              <span className="text-slate-200">CodeToVideoStudio v{diagnostics?.appVersion ?? '5.0.0'}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Platform / Arch</span>
              <span className="text-slate-200">
                {diagnostics?.platform ?? 'web'} ({diagnostics?.arch ?? 'x64'})
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Electron / Node / Chromium</span>
              <span className="text-slate-200">
                {diagnostics?.electronVersion ?? 'n/a'} / {diagnostics?.nodeVersion ?? 'n/a'} /{' '}
                {diagnostics?.chromeVersion ?? 'n/a'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Bundled Core SFX WAVs</span>
              <span className="text-slate-200 tabular-nums">{diagnostics?.bundledWavCount ?? 24} files (+ 293 DSP)</span>
            </div>
            <div className="col-span-2">
              <span className="text-slate-500 block">Projects Directory</span>
              <span className="text-slate-300 break-all">{diagnostics?.projectsDir ?? 'n/a'}</span>
            </div>
          </div>

          <div className="bg-[#0D111B] border border-slate-800 rounded-md p-3.5 space-y-2">
            <div className="font-semibold text-slate-200">FFmpeg & Hardware Encoder Probe</div>
            <div className="font-mono text-[11px] text-slate-400">
              Binary: {probe?.ffmpegPath ?? 'Not detected'}
            </div>
            <div className="font-mono text-[11px] text-slate-400">
              Version: {probe?.ffmpegVersion ?? 'Unknown'}
            </div>
            <div className="font-mono text-[11px] text-sky-300">
              Selected Auto Encoder: {probe?.selectedEncoder ?? 'libx264'}
            </div>
            {probe && probe.probeNotes.length > 0 && (
              <ul className="mt-2 space-y-1 font-mono text-[11px] text-slate-400 list-disc pl-4">
                {probe.probeNotes.map((n, idx) => (
                  <li key={idx}>{n}</li>
                ))}
              </ul>
            )}
          </div>

          <div className="bg-[#0D111B] border border-slate-800 rounded-md p-3.5 space-y-1.5">
            <div className="flex items-center gap-1.5 font-semibold text-slate-200">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              <span>Third-Party Licenses & GPL-3.0 Compliance</span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              CodeToVideoStudio Desktop bundles Three.js r149 (MIT), Plus Jakarta Sans / JetBrains Mono / Playfair
              Display / Inter (SIL OFL 1.1), Lucide Icons (ISC), and executes FFmpeg (GPL-3.0, BtbN win64-gpl build
              with NVENC/QSV/AMF/libx264) strictly as an external subprocess. Full license texts and source provenance
              are distributed in <span className="font-mono text-slate-300">resources/THIRD_PARTY_LICENSES.txt</span>{' '}
              and <span className="font-mono text-slate-300">resources/licenses/GPL-3.0.txt</span>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
