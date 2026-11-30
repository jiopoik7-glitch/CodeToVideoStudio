import React, { useEffect, useState } from 'react';
import { CheckCircle2, Cpu, Download, FolderOpen, RefreshCw, X, XCircle } from 'lucide-react';
import { useStudioStore } from '../store/studioStore';
import {
  createUuid,
  RESOLUTION_PRESETS,
  type EncoderPreference,
  type VideoFps,
  type VideoQualityPreset,
} from '../shared/projectTypes';

export const ExportModal: React.FC = () => {
  const activeModal = useStudioStore((s) => s.activeModal);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);
  const getActiveProject = useStudioStore((s) => s.getActiveProject);
  const diagnostics = useStudioStore((s) => s.diagnostics);
  const refreshDiagnostics = useStudioStore((s) => s.refreshDiagnostics);
  const exportProgress = useStudioStore((s) => s.exportProgress);
  const setExportProgress = useStudioStore((s) => s.setExportProgress);
  const showToast = useStudioStore((s) => s.showToast);

  const project = getActiveProject();
  const [width, setWidth] = useState(project?.width ?? 1080);
  const [height, setHeight] = useState(project?.height ?? 1920);
  const [fps, setFps] = useState<VideoFps>(project?.fps ?? 30);
  const [quality, setQuality] = useState<VideoQualityPreset>('high');
  const [encoderPref, setEncoderPref] = useState<EncoderPreference>('auto');
  const [includeAudio, setIncludeAudio] = useState(true);
  const [verifyWithFfprobe, setVerifyWithFfprobe] = useState(true);
  const [outputPath, setOutputPath] = useState('');
  const [activeJobId, setActiveJobId] = useState<string | null>(null);

  useEffect(() => {
    if (project && activeModal === 'export') {
      setWidth(project.width);
      setHeight(project.height);
      setFps(project.fps);
    }
  }, [activeModal, project?.projectId]);

  if (activeModal !== 'export' || !project) return null;

  const isRunning = Boolean(
    exportProgress &&
      ['probing', 'audio', 'rendering', 'muxing', 'verifying'].includes(exportProgress.stage)
  );
  const probe = diagnostics?.encoderProbe;

  const handleChooseOutput = async () => {
    if (!window.studio) {
      showToast('Native save dialog runs inside the Electron Windows desktop app.');
      return;
    }
    const safeBase = project.name.replace(/[^a-zA-Z0-9_-]+/g, '_') || 'studio_video';
    const picked = await window.studio.pickSaveVideoPath(`${safeBase}_${width}x${height}_${fps}fps.mp4`);
    if (picked) setOutputPath(picked);
  };

  const handleStartExport = async () => {
    if (!window.studio) {
      showToast('Hardware FFmpeg export executes in the Electron desktop runtime.');
      return;
    }
    let targetPath = outputPath;
    if (!targetPath) {
      const safeBase = project.name.replace(/[^a-zA-Z0-9_-]+/g, '_') || 'studio_video';
      const picked = await window.studio.pickSaveVideoPath(`${safeBase}_${width}x${height}_${fps}fps.mp4`);
      if (!picked) return;
      targetPath = picked;
      setOutputPath(picked);
    }

    const jobId = createUuid();
    setActiveJobId(jobId);
    setExportProgress({
      jobId,
      stage: 'probing',
      frame: 0,
      totalFrames: Math.round(project.durationSeconds * fps),
      percent: 1,
      fpsActual: 0,
      etaSeconds: 0,
      encoder: encoderPref,
      message: 'Starting deterministic export pipeline...',
    });

    await window.studio.startExport({
      jobId,
      project,
      outputPath: targetPath,
      width,
      height,
      fps,
      quality,
      encoderPreference: encoderPref,
      includeAudio,
      audioSampleRate: 48000,
      audioBitrateKbps: 192,
      verifyWithFfprobe,
    });
  };

  const handleCancelExport = async () => {
    if (window.studio && activeJobId) {
      await window.studio.cancelExport(activeJobId);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Export MP4 Video"
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-6"
    >
      <div className="w-full max-w-2xl bg-[#111622] border border-slate-800 rounded-lg overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-white">Export Video (H.264 MP4 + 48 kHz AAC)</h2>
            <p className="text-xs text-slate-400 font-mono tabular-nums mt-0.5">
              {project.name} · {project.durationSeconds}s · {Math.round(project.durationSeconds * fps)} frames
            </p>
          </div>
          <button
            type="button"
            disabled={isRunning}
            onClick={() => setActiveModal(null)}
            aria-label="Close export modal"
            className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-[#1B2436] cursor-pointer disabled:opacity-40"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Settings Body */}
        <div className="p-5 space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="font-medium text-slate-300">Output Resolution</span>
              <select
                disabled={isRunning}
                value={`${width}x${height}`}
                onChange={(e) => {
                  const [w, h] = e.target.value.split('x').map(Number);
                  if (w && h) {
                    setWidth(w);
                    setHeight(h);
                  }
                }}
                className="w-full px-2.5 py-2 bg-[#0B0E14] border border-slate-800 rounded text-slate-200"
              >
                {RESOLUTION_PRESETS.map((r) => (
                  <option key={r.id} value={`${r.width}x${r.height}`}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="font-medium text-slate-300">FPS</span>
                <select
                  disabled={isRunning}
                  value={fps}
                  onChange={(e) => setFps(Number(e.target.value) as VideoFps)}
                  className="w-full px-2.5 py-2 font-mono bg-[#0B0E14] border border-slate-800 rounded text-slate-200"
                >
                  <option value={24}>24 fps</option>
                  <option value={30}>30 fps</option>
                  <option value={60}>60 fps</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="font-medium text-slate-300">Quality</span>
                <select
                  disabled={isRunning}
                  value={quality}
                  onChange={(e) => setQuality(e.target.value as VideoQualityPreset)}
                  className="w-full px-2.5 py-2 bg-[#0B0E14] border border-slate-800 rounded text-slate-200"
                >
                  <option value="draft">Draft (Fast)</option>
                  <option value="standard">Standard</option>
                  <option value="high">High (Recommended)</option>
                  <option value="master">Master (Archival)</option>
                </select>
              </label>
            </div>
          </div>

          {/* Hardware Encoder Selection & Live Probe Status */}
          <div className="p-3 rounded-md bg-[#0D111B] border border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-medium text-slate-200">
                <Cpu className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                <span>FFmpeg Hardware Encoder</span>
              </div>
              <button
                type="button"
                disabled={isRunning}
                onClick={() => void refreshDiagnostics()}
                className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" aria-hidden="true" />
                <span>Re-probe GPU</span>
              </button>
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              {(
                [
                  { id: 'auto', label: 'Auto' },
                  { id: 'h264_nvenc', label: 'NVENC' },
                  { id: 'h264_qsv', label: 'Intel QSV' },
                  { id: 'h264_amf', label: 'AMD AMF' },
                  { id: 'libx264', label: 'CPU x264' },
                ] as const
              ).map((opt) => {
                const avail = opt.id === 'auto' ? true : Boolean(probe?.availableEncoders[opt.id]);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={isRunning}
                    onClick={() => setEncoderPref(opt.id)}
                    className={`py-1.5 px-2 rounded text-[11px] font-medium border transition-colors cursor-pointer ${
                      encoderPref === opt.id
                        ? 'bg-sky-500/20 border-sky-500 text-sky-200'
                        : 'bg-[#111622] border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <div>{opt.label}</div>
                    <div className="text-[9px] font-mono text-slate-500 mt-0.5">
                      {opt.id === 'auto'
                        ? probe?.selectedEncoder ?? 'auto'
                        : avail
                          ? 'Ready'
                          : 'Unavailable'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Output Path & Audio/Verification Flags */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={outputPath}
                placeholder="Choose destination .mp4 file..."
                className="flex-1 px-2.5 py-2 font-mono text-[11px] bg-[#0B0E14] border border-slate-800 rounded text-slate-300 placeholder:text-slate-600"
              />
              <button
                type="button"
                disabled={isRunning}
                onClick={() => void handleChooseOutput()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-[#182032] hover:bg-[#222D45] text-slate-200 text-xs cursor-pointer shrink-0"
              >
                <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Browse</span>
              </button>
            </div>

            <div className="flex items-center gap-6">
              <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={isRunning}
                  checked={includeAudio}
                  onChange={(e) => setIncludeAudio(e.target.checked)}
                  className="accent-sky-400"
                />
                <span>Include 48 kHz 4-Track Audio (AAC 192 kbps)</span>
              </label>

              <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={isRunning}
                  checked={verifyWithFfprobe}
                  onChange={(e) => setVerifyWithFfprobe(e.target.checked)}
                  className="accent-sky-400"
                />
                <span>Verify with ffprobe</span>
              </label>
            </div>
          </div>

          {/* Progress & Result Box */}
          {exportProgress && (
            <div className="p-3.5 rounded-md bg-[#0B0E14] border border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-200">{exportProgress.message}</span>
                <span className="font-mono text-sky-300 tabular-nums">{exportProgress.percent}%</span>
              </div>
              <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  style={{ width: `${exportProgress.percent}%` }}
                  className={`h-full transition-all duration-150 ${
                    exportProgress.stage === 'error'
                      ? 'bg-rose-500'
                      : exportProgress.stage === 'done'
                        ? 'bg-emerald-500'
                        : 'bg-sky-500'
                  }`}
                />
              </div>

              <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 tabular-nums">
                <span>
                  Frame {exportProgress.frame}/{exportProgress.totalFrames} · {exportProgress.encoder}
                </span>
                <span>
                  {exportProgress.fpsActual > 0 ? `${exportProgress.fpsActual} fps` : ''}
                  {exportProgress.etaSeconds > 0 ? ` · ETA ${exportProgress.etaSeconds}s` : ''}
                </span>
              </div>

              {exportProgress.stage === 'done' && exportProgress.ffprobeSummary && (
                <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 text-emerald-300 font-mono">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    {exportProgress.ffprobeSummary.videoCodec} {exportProgress.ffprobeSummary.width}×
                    {exportProgress.ffprobeSummary.height} · {exportProgress.ffprobeSummary.pixelFormat} ·{' '}
                    {exportProgress.ffprobeSummary.audioCodec || 'no-audio'}{' '}
                    {(exportProgress.ffprobeSummary.fileSizeBytes / (1024 * 1024)).toFixed(2)} MB
                  </span>
                  {exportProgress.outputPath && window.studio && (
                    <button
                      type="button"
                      onClick={() => void window.studio?.revealInFolder(exportProgress.outputPath!)}
                      className="text-sky-400 hover:text-sky-300 cursor-pointer shrink-0"
                    >
                      Reveal in Folder
                    </button>
                  )}
                </div>
              )}

              {exportProgress.stage === 'error' && (
                <div className="pt-2 border-t border-rose-900/50 text-rose-300 text-[11px] flex items-center gap-1.5">
                  <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="font-mono break-all">{exportProgress.errorDetails || exportProgress.message}</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3 border-t border-slate-800 bg-[#0D111B] flex items-center justify-end gap-2">
          {isRunning ? (
            <button
              type="button"
              onClick={() => void handleCancelExport()}
              className="px-4 py-2 rounded bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer"
            >
              Cancel Export
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="px-4 py-2 rounded bg-[#182032] hover:bg-[#222D45] text-slate-300 text-xs font-medium cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => void handleStartExport()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Render MP4</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
