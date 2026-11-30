import React, { useEffect, useRef } from 'react';
import {
  AlertCircle,
  Grid,
  Pause,
  Play,
  Repeat,
  SkipBack,
  StepBack,
  StepForward,
} from 'lucide-react';
import { useStudioStore } from '../store/studioStore';
import { renderFrameToPreviewCanvas } from '../engine/engineBridge';
import type { AspectRatioId } from '../shared/projectTypes';

function formatTimecode(frame: number, fps: number): string {
  const totalSec = frame / Math.max(1, fps);
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const f = frame % Math.max(1, fps);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}:${String(f).padStart(2, '0')}`;
}

export const PreviewCanvasPane: React.FC = () => {
  const projects = useStudioStore((s) => s.projects);
  const activeProjectId = useStudioStore((s) => s.activeProjectId);
  const currentFrame = useStudioStore((s) => s.currentFrame);
  const isPlaying = useStudioStore((s) => s.isPlaying);
  const loopPlayback = useStudioStore((s) => s.loopPlayback);
  const previewScale = useStudioStore((s) => s.previewScale);
  const showSafeZone = useStudioStore((s) => s.showSafeZone);
  const renderError = useStudioStore((s) => s.renderError);
  const lastRenderMs = useStudioStore((s) => s.lastRenderMs);

  const setCurrentFrame = useStudioStore((s) => s.setCurrentFrame);
  const togglePlaying = useStudioStore((s) => s.togglePlaying);
  const setPlaying = useStudioStore((s) => s.setPlaying);
  const setLoopPlayback = useStudioStore((s) => s.setLoopPlayback);
  const setPreviewScale = useStudioStore((s) => s.setPreviewScale);
  const setShowSafeZone = useStudioStore((s) => s.setShowSafeZone);
  const setRenderStatus = useStudioStore((s) => s.setRenderStatus);
  const updateSceneSettings = useStudioStore((s) => s.updateSceneSettings);

  const activeProject = projects.find((p) => p.projectId === activeProjectId) ?? projects[0] ?? null;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderInFlightRef = useRef(false);
  const pendingRenderRef = useRef(false);

  const totalFrames = activeProject
    ? Math.max(1, Math.min(10800, Math.round(activeProject.durationSeconds * activeProject.fps)))
    : 360;

  // Render on-demand whenever project, frame, or scale changes (coalesced to prevent software-WebGL stalls)
  useEffect(() => {
    if (!activeProject || !canvasRef.current) return;
    let cancelled = false;

    const triggerRender = async () => {
      if (renderInFlightRef.current) {
        pendingRenderRef.current = true;
        return;
      }
      renderInFlightRef.current = true;
      try {
        do {
          pendingRenderRef.current = false;
          const state = useStudioStore.getState();
          const proj = state.getActiveProject();
          if (!proj || !canvasRef.current || cancelled) break;
          const res = await renderFrameToPreviewCanvas({
            canvas: canvasRef.current,
            project: proj,
            frame: state.currentFrame,
            previewScale: state.previewScale,
          });
          if (!cancelled) {
            setRenderStatus(res.ok ? null : (res.error ?? 'Unknown render error'), res.renderMs);
          }
        } while (pendingRenderRef.current && !cancelled);
      } finally {
        renderInFlightRef.current = false;
      }
    };

    void triggerRender();
    return () => {
      cancelled = true;
    };
  }, [
    activeProject?.projectId,
    activeProject?.script,
    activeProject?.width,
    activeProject?.height,
    activeProject?.fps,
    activeProject?.durationSeconds,
    activeProject?.seed,
    activeProject?.colorGrade,
    activeProject?.captionStyle,
    activeProject?.updatedAtEpochMs,
    currentFrame,
    previewScale,
    setRenderStatus,
  ]);

  // Software-WebGL-safe playback scheduler (advances only after previous frame completes)
  useEffect(() => {
    if (!isPlaying || !activeProject) return;
    let timerId: number | null = null;
    let stopped = false;
    const frameIntervalMs = 1000 / Math.max(1, activeProject.fps);

    const tick = () => {
      if (stopped) return;
      if (renderInFlightRef.current) {
        timerId = window.setTimeout(tick, 16);
        return;
      }
      const state = useStudioStore.getState();
      const proj = state.getActiveProject();
      if (!proj || !state.isPlaying) return;
      const maxF = Math.max(1, Math.round(proj.durationSeconds * proj.fps)) - 1;
      if (state.currentFrame >= maxF) {
        if (state.loopPlayback) {
          state.setCurrentFrame(0);
        } else {
          state.setPlaying(false);
          return;
        }
      } else {
        state.setCurrentFrame(state.currentFrame + 1);
      }
      timerId = window.setTimeout(tick, frameIntervalMs);
    };

    timerId = window.setTimeout(tick, frameIntervalMs);
    return () => {
      stopped = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [isPlaying, activeProject?.fps, activeProject?.projectId]);

  const applyAspect = (aspect: AspectRatioId) => {
    const map: Record<AspectRatioId, { width: number; height: number }> = {
      '9:16': { width: 1080, height: 1920 },
      '16:9': { width: 1920, height: 1080 },
      '1:1': { width: 1080, height: 1080 },
      '4:5': { width: 1080, height: 1350 },
    };
    updateSceneSettings(map[aspect]);
  };

  const currentAspect: AspectRatioId = activeProject
    ? activeProject.width === activeProject.height
      ? '1:1'
      : activeProject.width > activeProject.height
        ? '16:9'
        : Math.abs(activeProject.width / activeProject.height - 0.8) < 0.04
          ? '4:5'
          : '9:16'
    : '9:16';

  return (
    <section
      aria-label="Video preview viewport"
      className="flex-1 min-w-[380px] flex flex-col bg-[#0A0D13] border-r border-slate-800/90 min-h-0"
    >
      {/* Viewport Toolbar */}
      <div className="h-9 shrink-0 px-3 border-b border-slate-800/80 bg-[#111622] flex items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-1" role="group" aria-label="Aspect ratio presets">
          {(['9:16', '16:9', '1:1', '4:5'] as const).map((ar) => (
            <button
              key={ar}
              type="button"
              onClick={() => applyAspect(ar)}
              className={`px-2 py-0.5 rounded font-mono transition-colors cursor-pointer ${
                currentAspect === ar
                  ? 'bg-sky-500/20 text-sky-300'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-[#192234]'
              }`}
            >
              {ar}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-0.5 bg-[#0B0E14] rounded p-0.5" role="group" aria-label="Preview quality scale">
            {([0.5, 0.75, 1] as const).map((sc) => (
              <button
                key={sc}
                type="button"
                onClick={() => setPreviewScale(sc)}
                className={`px-1.5 py-0.5 rounded font-mono text-[10px] cursor-pointer ${
                  previewScale === sc ? 'bg-[#1F293D] text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {sc}x
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowSafeZone(!showSafeZone)}
            aria-pressed={showSafeZone}
            aria-label="Toggle social safe zone overlay"
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded transition-colors cursor-pointer ${
              showSafeZone ? 'bg-sky-500/20 text-sky-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Grid className="w-3 h-3" aria-hidden="true" />
            <span>Safe</span>
          </button>
        </div>
      </div>

      {/* Stage Area */}
      <div className="flex-1 relative flex items-center justify-center p-4 overflow-hidden min-h-0">
        <div
          className="relative flex items-center justify-center max-w-full max-h-full"
          style={{
            aspectRatio: activeProject ? `${activeProject.width} / ${activeProject.height}` : '9 / 16',
            height: activeProject && activeProject.height >= activeProject.width ? '100%' : 'auto',
            width: activeProject && activeProject.width > activeProject.height ? '100%' : 'auto',
          }}
        >
          <canvas
            ref={canvasRef}
            data-testid="studio-preview-canvas"
            data-frame={currentFrame}
            data-playing={isPlaying ? 'true' : 'false'}
            className="w-full h-full object-contain rounded-sm bg-black border border-slate-800/90 shadow-lg"
          />

          {/* Social Safe-Area Guide Overlay */}
          {showSafeZone && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 border border-sky-400/30"
            >
              <div className="absolute top-[11%] bottom-[17%] left-[8%] right-[14%] border border-dashed border-sky-400/70">
                <span className="absolute -top-4 left-1 text-[10px] font-mono text-sky-300">
                  Safe Title & HUD Zone
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Live Render Error Banner */}
        {renderError && (
          <div
            role="alert"
            className="absolute bottom-3 left-3 right-3 px-3 py-2 rounded-md bg-rose-950/95 border border-rose-700/80 text-rose-200 text-xs flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="font-mono text-[11px] break-words">{renderError}</div>
          </div>
        )}
      </div>

      {/* Transport Bar */}
      <div className="h-11 shrink-0 px-3 border-t border-slate-800/80 bg-[#111622] flex items-center justify-between gap-3">
        <div className="font-mono text-xs text-slate-200 tabular-nums whitespace-nowrap">
          {formatTimecode(currentFrame, activeProject?.fps ?? 30)}
          <span className="text-slate-500 ml-2 text-[11px]">
            F {currentFrame + 1}/{totalFrames}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setPlaying(false);
              setCurrentFrame(0);
            }}
            aria-label="Jump to start"
            className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-[#1B2436] cursor-pointer"
          >
            <SkipBack className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => {
              setPlaying(false);
              setCurrentFrame(currentFrame - 1);
            }}
            aria-label="Previous frame"
            className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-[#1B2436] cursor-pointer"
          >
            <StepBack className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={togglePlaying}
            aria-label={isPlaying ? 'Pause preview' : 'Play preview'}
            className="px-3 py-1.5 rounded-md bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            {isPlaying ? (
              <>
                <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Play</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setPlaying(false);
              setCurrentFrame(currentFrame + 1);
            }}
            aria-label="Next frame"
            className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-[#1B2436] cursor-pointer"
          >
            <StepForward className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setLoopPlayback(!loopPlayback)}
            aria-pressed={loopPlayback}
            aria-label="Toggle loop playback"
            className={`p-1.5 rounded cursor-pointer ${
              loopPlayback ? 'text-sky-400 bg-sky-500/15' : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            <Repeat className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="font-mono text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
          {activeProject ? `${activeProject.width}×${activeProject.height} · ${activeProject.fps}fps` : ''}
          {lastRenderMs > 0 ? ` · ${lastRenderMs.toFixed(0)}ms` : ''}
        </div>
      </div>
    </section>
  );
};
