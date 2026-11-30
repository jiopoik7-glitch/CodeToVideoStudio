import React, { useMemo, useRef } from 'react';
import { Plus, ZoomIn, ZoomOut } from 'lucide-react';
import { useStudioStore } from '../store/studioStore';

export const TimelineDock: React.FC = () => {
  const projects = useStudioStore((s) => s.projects);
  const activeProjectId = useStudioStore((s) => s.activeProjectId);
  const currentFrame = useStudioStore((s) => s.currentFrame);
  const setCurrentFrame = useStudioStore((s) => s.setCurrentFrame);
  const setPlaying = useStudioStore((s) => s.setPlaying);
  const timelineZoomPxPerSec = useStudioStore((s) => s.timelineZoomPxPerSec);
  const setTimelineZoom = useStudioStore((s) => s.setTimelineZoom);
  const selectedSfxCueId = useStudioStore((s) => s.selectedSfxCueId);
  const setSelectedSfxCueId = useStudioStore((s) => s.setSelectedSfxCueId);
  const setInspectorTab = useStudioStore((s) => s.setInspectorTab);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);

  const activeProject = projects.find((p) => p.projectId === activeProjectId) ?? projects[0] ?? null;
  const trackAreaRef = useRef<HTMLDivElement | null>(null);

  const duration = activeProject?.durationSeconds ?? 12;
  const fps = activeProject?.fps ?? 30;
  const currentSec = currentFrame / Math.max(1, fps);
  const timelineWidthPx = Math.max(760, Math.ceil(duration * timelineZoomPxPerSec));
  const playheadX = currentSec * timelineZoomPxPerSec;

  const ticks = useMemo(() => {
    const step = timelineZoomPxPerSec >= 90 ? 0.5 : timelineZoomPxPerSec >= 45 ? 1 : 2;
    const arr: number[] = [];
    for (let s = 0; s <= duration + 0.001; s += step) {
      arr.push(Number(s.toFixed(2)));
    }
    return arr;
  }, [duration, timelineZoomPxPerSec]);

  const scrubAtClientX = (clientX: number) => {
    if (!trackAreaRef.current) return;
    const rect = trackAreaRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(timelineWidthPx, clientX - rect.left + trackAreaRef.current.scrollLeft));
    const sec = Math.max(0, Math.min(duration, x / timelineZoomPxPerSec));
    setPlaying(false);
    setCurrentFrame(Math.round(sec * fps));
  };

  if (!activeProject) return null;

  return (
    <section
      aria-label="Multi-track interactive timeline"
      className="h-48 shrink-0 bg-[#0D111B] border-t border-slate-800/90 flex flex-col select-none"
    >
      {/* Timeline Header Bar */}
      <div className="h-8 shrink-0 px-3 border-b border-slate-800/80 bg-[#111622] flex items-center justify-between gap-4 text-[11px]">
        <div className="flex items-center gap-3">
          <span className="font-semibold text-slate-200">Timeline</span>
          <span className="font-mono text-slate-500 tabular-nums">
            {currentSec.toFixed(2)}s / {duration.toFixed(1)}s · {activeProject.scenes.length} scenes ·{' '}
            {activeProject.audio.sfxCues.length} SFX · {activeProject.subtitles.length} captions
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveModal('sfx')}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#182032] hover:bg-[#222D45] text-sky-300 cursor-pointer"
          >
            <Plus className="w-3 h-3" aria-hidden="true" />
            <span>Add SFX at {currentSec.toFixed(1)}s</span>
          </button>

          <div className="flex items-center gap-1 text-slate-400">
            <button
              type="button"
              onClick={() => setTimelineZoom(timelineZoomPxPerSec - 16)}
              aria-label="Zoom out timeline"
              className="p-1 hover:text-white cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <span className="font-mono text-[10px] w-11 text-center tabular-nums">
              {timelineZoomPxPerSec}px
            </span>
            <button
              type="button"
              onClick={() => setTimelineZoom(timelineZoomPxPerSec + 16)}
              aria-label="Zoom in timeline"
              className="p-1 hover:text-white cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Multi-Track Body */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Track Labels Column */}
        <div className="w-32 shrink-0 bg-[#101521] border-r border-slate-800/80 flex flex-col text-[11px] font-medium text-slate-400">
          <div className="h-6 border-b border-slate-800/60 px-2.5 flex items-center text-[10px] text-slate-500 font-mono">
            TIME
          </div>
          <div className="h-8 border-b border-slate-800/60 px-2.5 flex items-center">Scenes</div>
          <div className="h-8 border-b border-slate-800/60 px-2.5 flex items-center">VO / BGM</div>
          <div className="h-8 border-b border-slate-800/60 px-2.5 flex items-center">SFX Cues</div>
          <div className="h-8 px-2.5 flex items-center">Captions</div>
        </div>

        {/* Scrollable Tracks + Playhead */}
        <div
          ref={trackAreaRef}
          className="flex-1 overflow-x-auto overflow-y-hidden relative"
          onMouseDown={(e) => {
            if ((e.target as HTMLElement).closest('button')) return;
            scrubAtClientX(e.clientX);
          }}
        >
          <div style={{ width: `${timelineWidthPx}px` }} className="relative h-full">
            {/* Time Ruler */}
            <div className="h-6 border-b border-slate-800/70 bg-[#0B0F18] relative">
              {ticks.map((sec) => (
                <div
                  key={sec}
                  style={{ left: `${sec * timelineZoomPxPerSec}px` }}
                  className="absolute top-0 bottom-0 border-l border-slate-800/90 pl-1 text-[10px] font-mono text-slate-500 tabular-nums"
                >
                  {sec}s
                </div>
              ))}
            </div>

            {/* Track 1: Scenes */}
            <div className="h-8 border-b border-slate-800/50 relative">
              {activeProject.scenes.length === 0 ? (
                <div
                  style={{ width: `${duration * timelineZoomPxPerSec}px` }}
                  className="absolute top-1 bottom-1 left-0 rounded bg-[#182235] border border-slate-700/70 px-2 flex items-center text-[11px] text-slate-300 truncate"
                >
                  Main Composition ({duration}s)
                </div>
              ) : (
                activeProject.scenes.map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => {
                      setPlaying(false);
                      setCurrentFrame(Math.round(sc.startSec * fps));
                    }}
                    style={{
                      left: `${sc.startSec * timelineZoomPxPerSec}px`,
                      width: `${Math.max(24, (sc.endSec - sc.startSec) * timelineZoomPxPerSec - 2)}px`,
                      borderColor: `${sc.colorHex}80`,
                      backgroundColor: `${sc.colorHex}24`,
                    }}
                    className="absolute top-1 bottom-1 rounded border px-1.5 text-left text-[11px] text-slate-100 truncate hover:brightness-125 cursor-pointer"
                  >
                    {sc.name}
                  </button>
                ))
              )}
            </div>

            {/* Track 2: VO & BGM */}
            <div className="h-8 border-b border-slate-800/50 relative">
              {activeProject.audio.enabled && (activeProject.audio.musicBed !== 'none' || activeProject.audio.bgmFilePath) && (
                <div
                  style={{ width: `${duration * timelineZoomPxPerSec}px` }}
                  className="absolute top-1 bottom-1 left-0 rounded bg-emerald-500/15 border border-emerald-500/40 px-2 flex items-center justify-between text-[10px] font-mono text-emerald-300 truncate"
                >
                  <span>
                    BGM: {activeProject.audio.bgmFilePath ? activeProject.audio.bgmFilePath.split(/[\\/]/).pop() : activeProject.audio.musicBed}
                  </span>
                  {activeProject.audio.voFilePath && (
                    <span className="text-sky-300 ml-2">
                      VO: {activeProject.audio.voFilePath.split(/[\\/]/).pop()}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Track 3: SFX Cues */}
            <div className="h-8 border-b border-slate-800/50 relative">
              {activeProject.audio.sfxCues.map((cue) => {
                const isSelected = cue.id === selectedSfxCueId;
                return (
                  <button
                    key={cue.id}
                    type="button"
                    onClick={() => {
                      setSelectedSfxCueId(cue.id);
                      setInspectorTab('audio');
                      setPlaying(false);
                      setCurrentFrame(Math.round(cue.atSec * fps));
                    }}
                    style={{ left: `${cue.atSec * timelineZoomPxPerSec}px` }}
                    className={`absolute top-1 bottom-1 max-w-[140px] px-1.5 rounded border text-[10px] font-mono truncate cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-sky-500/30 border-sky-400 text-white z-10'
                        : 'bg-amber-500/15 border-amber-500/45 text-amber-200 hover:bg-amber-500/25'
                    }`}
                  >
                    {cue.type}
                  </button>
                );
              })}
            </div>

            {/* Track 4: Captions */}
            <div className="h-8 relative">
              {activeProject.subtitles.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => {
                    setInspectorTab('captions');
                    setPlaying(false);
                    setCurrentFrame(Math.round(sub.startSec * fps));
                  }}
                  style={{
                    left: `${sub.startSec * timelineZoomPxPerSec}px`,
                    width: `${Math.max(36, (sub.endSec - sub.startSec) * timelineZoomPxPerSec - 2)}px`,
                  }}
                  className="absolute top-1 bottom-1 rounded bg-violet-500/20 border border-violet-400/40 px-1.5 text-left text-[10px] text-violet-200 truncate hover:bg-violet-500/30 cursor-pointer"
                >
                  {sub.text}
                </button>
              ))}
            </div>

            {/* Playhead Needle */}
            <div
              aria-hidden="true"
              style={{ transform: `translateX(${playheadX}px)` }}
              className="pointer-events-none absolute top-0 bottom-0 left-0 w-px bg-sky-400 z-20"
            >
              <div className="w-2.5 h-2.5 -ml-[4.5px] bg-sky-400 rotate-45 -mt-1" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
