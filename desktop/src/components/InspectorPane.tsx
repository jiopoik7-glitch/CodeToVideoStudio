import React, { useState } from 'react';
import { FolderOpen, Play, Plus, Trash2 } from 'lucide-react';
import { useStudioStore, type InspectorTab } from '../store/studioStore';
import {
  RESOLUTION_PRESETS,
  type CaptionStylePreset,
  type SfxReverbMode,
  type VideoFps,
} from '../shared/projectTypes';
import { AMBIENCE_ONLY, BGM_PRESETS } from '../shared/sfxCatalog';
import { formatSubtitlesToSrt, parseSubtitlesText } from '../shared/metadataParser';
import { playAuditionBgm, playAuditionSfx } from '../engine/engineBridge';

const COLOR_GRADES = [
  'none',
  'apple_clean',
  'cinema_teal_orange',
  'kodak_2383',
  'fuji_warm_film',
  'pixar_vibrant',
  'kinfolk_editorial',
  'moonlight_blue',
  'botanical_rich',
  'noir_gold',
];

export const InspectorPane: React.FC = () => {
  const projects = useStudioStore((s) => s.projects);
  const activeProjectId = useStudioStore((s) => s.activeProjectId);
  const inspectorTab = useStudioStore((s) => s.inspectorTab);
  const setInspectorTab = useStudioStore((s) => s.setInspectorTab);
  const updatePropValue = useStudioStore((s) => s.updatePropValue);
  const updateAudioConfig = useStudioStore((s) => s.updateAudioConfig);
  const setSubtitles = useStudioStore((s) => s.setSubtitles);
  const updateSceneSettings = useStudioStore((s) => s.updateSceneSettings);
  const selectedSfxCueId = useStudioStore((s) => s.selectedSfxCueId);
  const updateSfxCue = useStudioStore((s) => s.updateSfxCue);
  const deleteSfxCue = useStudioStore((s) => s.deleteSfxCue);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);
  const showToast = useStudioStore((s) => s.showToast);

  const activeProject = projects.find((p) => p.projectId === activeProjectId) ?? projects[0] ?? null;
  const [srtDraft, setSrtDraft] = useState('');

  if (!activeProject) return null;

  const selectedCue = activeProject.audio.sfxCues.find((c) => c.id === selectedSfxCueId) ?? null;

  const tabs: Array<{ id: InspectorTab; label: string }> = [
    { id: 'props', label: 'Props' },
    { id: 'audio', label: 'Audio' },
    { id: 'captions', label: 'Captions' },
    { id: 'scene', label: 'Scene' },
  ];

  const handlePickAudioTrack = async (target: 'vo' | 'bgm') => {
    if (!window.studio) {
      showToast('Local audio file picker runs inside the Electron desktop app.');
      return;
    }
    const asset = await window.studio.pickMediaFile('audio');
    if (!asset) return;
    if (target === 'vo') {
      updateAudioConfig({ voFilePath: asset.filePath });
      showToast(`Voice Over loaded: ${asset.fileName}`);
    } else {
      updateAudioConfig({ bgmFilePath: asset.filePath });
      showToast(`BGM file loaded: ${asset.fileName}`);
    }
  };

  return (
    <aside
      aria-label="Project inspector"
      className="w-72 shrink-0 bg-[#111622] flex flex-col min-h-0"
    >
      {/* Inspector Tab Switcher */}
      <div className="p-2 border-b border-slate-800/80">
        <div role="tablist" aria-label="Inspector panels" className="grid grid-cols-4 gap-1 p-0.5 rounded-md bg-[#0B0E14]">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={inspectorTab === tab.id}
              onClick={() => setInspectorTab(tab.id)}
              className={`py-1.5 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                inspectorTab === tab.id
                  ? 'bg-[#1D2538] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-4 text-xs">
        {/* PROPS TAB */}
        {inspectorTab === 'props' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-slate-200">Dynamic Props</h2>
              <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                {activeProject.props.length} synced
              </span>
            </div>

            {activeProject.props.length === 0 ? (
              <p className="text-[11px] text-slate-500 leading-relaxed">
                No dynamic props detected. Define <span className="font-mono text-slate-300">props</span> in{' '}
                <span className="font-mono text-slate-300">/*&lt;studio-meta&gt;*/</span> or reference{' '}
                <span className="font-mono text-slate-300">P.myKey</span> in your script.
              </p>
            ) : (
              activeProject.props.map((prop) => (
                <div key={prop.key} className="space-y-1 pb-2.5 border-b border-slate-800/60 last:border-b-0">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor={`prop-${prop.key}`} className="text-[11px] font-medium text-slate-300 truncate">
                      {prop.label}
                    </label>
                    <span className="text-[10px] font-mono text-slate-500">P.{prop.key}</span>
                  </div>

                  {prop.type === 'COLOR' ? (
                    <div className="flex items-center gap-2">
                      <input
                        id={`prop-${prop.key}`}
                        type="color"
                        value={/^#[0-9a-f]{6}$/i.test(prop.value) ? prop.value : '#38bdf8'}
                        onChange={(e) => updatePropValue(prop.key, e.target.value)}
                        className="w-8 h-7 rounded bg-transparent border border-slate-700 cursor-pointer"
                      />
                      <input
                        type="text"
                        aria-label={`${prop.label} hex color`}
                        value={prop.value}
                        onChange={(e) => updatePropValue(prop.key, e.target.value)}
                        className="flex-1 px-2 py-1 text-xs font-mono bg-[#0B0E14] border border-slate-800 rounded text-slate-200 focus:outline-none focus:border-sky-500"
                      />
                    </div>
                  ) : prop.type === 'RANGE' ? (
                    <div className="flex items-center gap-2">
                      <input
                        id={`prop-${prop.key}`}
                        type="range"
                        min={prop.min ?? 0}
                        max={prop.max ?? 100}
                        step={prop.step ?? 1}
                        value={Number(prop.value) || 0}
                        onChange={(e) => updatePropValue(prop.key, e.target.value)}
                        className="flex-1 accent-sky-400"
                      />
                      <span className="w-10 text-right font-mono text-[11px] text-slate-300 tabular-nums">
                        {prop.value}
                      </span>
                    </div>
                  ) : prop.type === 'BOOLEAN' ? (
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        id={`prop-${prop.key}`}
                        type="checkbox"
                        checked={prop.value === 'true'}
                        onChange={(e) => updatePropValue(prop.key, e.target.checked ? 'true' : 'false')}
                        className="accent-sky-400"
                      />
                      <span className="text-[11px] text-slate-400">{prop.value === 'true' ? 'Enabled' : 'Disabled'}</span>
                    </label>
                  ) : (
                    <input
                      id={`prop-${prop.key}`}
                      type="text"
                      value={prop.value}
                      onChange={(e) => updatePropValue(prop.key, e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs bg-[#0B0E14] border border-slate-800 rounded text-slate-200 focus:outline-none focus:border-sky-500"
                    />
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* AUDIO TAB */}
        {inspectorTab === 'audio' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <label className="inline-flex items-center gap-2 font-semibold text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={activeProject.audio.enabled}
                  onChange={(e) => updateAudioConfig({ enabled: e.target.checked })}
                  className="accent-sky-400"
                />
                <span>48 kHz Offline Audio Mix</span>
              </label>
            </div>

            {/* Track 1: Voice Over */}
            <div className="space-y-2 pb-3 border-b border-slate-800/70">
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-300">Track 1 · Voice Over (VO)</span>
                <button
                  type="button"
                  onClick={() => void handlePickAudioTrack('vo')}
                  className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300 cursor-pointer"
                >
                  <FolderOpen className="w-3 h-3" aria-hidden="true" />
                  <span>Load File</span>
                </button>
              </div>
              <div className="text-[11px] text-slate-500 font-mono truncate">
                {activeProject.audio.voFilePath ? activeProject.audio.voFilePath.split(/[\\/]/).pop() : 'No VO track attached'}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-slate-400 w-10">Gain</span>
                <input
                  type="range"
                  aria-label="Voice over gain"
                  min={0}
                  max={1.8}
                  step={0.05}
                  value={activeProject.audio.voGain}
                  onChange={(e) => updateAudioConfig({ voGain: Number(e.target.value) })}
                  className="flex-1 accent-sky-400"
                />
                <span className="w-9 text-right font-mono text-[11px] tabular-nums">
                  {Math.round(activeProject.audio.voGain * 100)}%
                </span>
              </div>
            </div>

            {/* Track 2: Procedural / External BGM */}
            <div className="space-y-2 pb-3 border-b border-slate-800/70">
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-300">Track 2 · BGM Composer</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void playAuditionBgm(activeProject.audio.musicBed)}
                    className="inline-flex items-center gap-1 text-[11px] text-emerald-400 hover:text-emerald-300 cursor-pointer"
                  >
                    <Play className="w-3 h-3" aria-hidden="true" />
                    <span>Preview</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handlePickAudioTrack('bgm')}
                    className="text-[11px] text-sky-400 hover:text-sky-300 cursor-pointer"
                  >
                    File
                  </button>
                </div>
              </div>

              <select
                aria-label="Procedural BGM preset"
                value={activeProject.audio.musicBed}
                onChange={(e) => updateAudioConfig({ musicBed: e.target.value, bgmFilePath: null })}
                className="w-full px-2 py-1.5 text-xs bg-[#0B0E14] border border-slate-800 rounded text-slate-200 focus:outline-none focus:border-sky-500"
              >
                {BGM_PRESETS.map((bgm) => (
                  <option key={bgm.id} value={bgm.id}>
                    {bgm.title} {bgm.bpm > 0 ? `(${bgm.bpm} BPM)` : ''}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-2">
                <span className="text-[11px] text-slate-400 w-10">Gain</span>
                <input
                  type="range"
                  aria-label="BGM gain"
                  min={0}
                  max={1.2}
                  step={0.02}
                  value={activeProject.audio.bgmGain}
                  onChange={(e) => updateAudioConfig({ bgmGain: Number(e.target.value) })}
                  className="flex-1 accent-sky-400"
                />
                <span className="w-9 text-right font-mono text-[11px] tabular-nums">
                  {Math.round(activeProject.audio.bgmGain * 100)}%
                </span>
              </div>
            </div>

            {/* Track 4: Ambience Bed & Sidechain Ducking */}
            <div className="space-y-2 pb-3 border-b border-slate-800/70">
              <span className="font-medium text-slate-300 block">Track 4 · Ambience Bed</span>
              <select
                aria-label="Ambience bed preset"
                value={activeProject.audio.ambienceType}
                onChange={(e) => updateAudioConfig({ ambienceType: e.target.value })}
                className="w-full px-2 py-1.5 text-xs bg-[#0B0E14] border border-slate-800 rounded text-slate-200 focus:outline-none focus:border-sky-500"
              >
                <option value="none">None</option>
                {AMBIENCE_ONLY.map((amb) => (
                  <option key={amb.id} value={amb.id}>
                    {amb.id}
                  </option>
                ))}
              </select>

              <label className="flex items-center justify-between pt-1 cursor-pointer">
                <span className="text-[11px] text-slate-300">Sidechain Ducking (VO & Impact)</span>
                <input
                  type="checkbox"
                  checked={activeProject.audio.sidechainDucking}
                  onChange={(e) => updateAudioConfig({ sidechainDucking: e.target.checked })}
                  className="accent-sky-400"
                />
              </label>
            </div>

            {/* Selected SFX Cue Editor */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-300">
                  Track 3 · SFX Cues ({activeProject.audio.sfxCues.length})
                </span>
                <button
                  type="button"
                  onClick={() => setActiveModal('sfx')}
                  className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300 cursor-pointer"
                >
                  <Plus className="w-3 h-3" aria-hidden="true" />
                  <span>Browse 317</span>
                </button>
              </div>

              {selectedCue ? (
                <div className="p-2.5 rounded-md bg-[#0B0E14] border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs text-sky-300 truncate">{selectedCue.type}</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          void playAuditionSfx(selectedCue.type, {
                            pitch: selectedCue.pitch,
                            reverb: selectedCue.reverb,
                            gain: selectedCue.gain,
                          })
                        }
                        aria-label={`Audition ${selectedCue.type}`}
                        className="p-1 text-emerald-400 hover:text-emerald-300 cursor-pointer"
                      >
                        <Play className="w-3 h-3" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteSfxCue(selectedCue.id)}
                        aria-label={`Delete SFX cue ${selectedCue.type}`}
                        className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="text-[10px] text-slate-400">Time (s)</span>
                      <input
                        type="number"
                        step={0.05}
                        min={0}
                        max={activeProject.durationSeconds}
                        value={selectedCue.atSec}
                        onChange={(e) => updateSfxCue(selectedCue.id, { atSec: Math.max(0, Number(e.target.value) || 0) })}
                        className="w-full px-2 py-1 text-xs font-mono bg-[#111622] border border-slate-800 rounded text-slate-200"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] text-slate-400">Reverb</span>
                      <select
                        value={selectedCue.reverb}
                        onChange={(e) => updateSfxCue(selectedCue.id, { reverb: e.target.value as SfxReverbMode })}
                        className="w-full px-1.5 py-1 text-xs bg-[#111622] border border-slate-800 rounded text-slate-200"
                      >
                        <option value="none">Dry</option>
                        <option value="room">Room</option>
                        <option value="hall">Hall</option>
                        <option value="underwater">Underwater</option>
                      </select>
                    </label>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                      <span>Pan ({selectedCue.pan.toFixed(2)})</span>
                      <span>Pitch ({selectedCue.pitch.toFixed(2)}x)</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="range"
                        aria-label="SFX pan"
                        min={-1}
                        max={1}
                        step={0.05}
                        value={selectedCue.pan}
                        onChange={(e) => updateSfxCue(selectedCue.id, { pan: Number(e.target.value) })}
                        className="accent-sky-400"
                      />
                      <input
                        type="range"
                        aria-label="SFX pitch"
                        min={0.5}
                        max={2.0}
                        step={0.05}
                        value={selectedCue.pitch}
                        onChange={(e) => updateSfxCue(selectedCue.id, { pitch: Number(e.target.value) })}
                        className="accent-sky-400"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-slate-500">
                  Select an SFX marker on the timeline to adjust timing, stereo pan, pitch, or reverb.
                </p>
              )}
            </div>
          </div>
        )}

        {/* CAPTIONS TAB */}
        {inspectorTab === 'captions' && (
          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-slate-300">Caption Style Preset</span>
              <select
                value={activeProject.captionStyle}
                onChange={(e) => setSubtitles(activeProject.subtitles, e.target.value as CaptionStylePreset)}
                className="w-full px-2 py-1.5 text-xs bg-[#0B0E14] border border-slate-800 rounded text-slate-200"
              >
                <option value="pill_highlight">Pill Highlight (Viral Karaoke)</option>
                <option value="toon_stroke">Toon Stroke</option>
                <option value="editorial_glass">Editorial Glass</option>
                <option value="minimal_sub">Minimal Clean</option>
              </select>
            </label>

            <div className="space-y-1.5">
              <label htmlFor="srt-import-box" className="text-[11px] font-medium text-slate-300 block">
                Paste SRT / Timed Lines / Plain Text
              </label>
              <textarea
                id="srt-import-box"
                rows={4}
                value={srtDraft}
                onChange={(e) => setSrtDraft(e.target.value)}
                placeholder={'0.0-2.5: Welcome to Studio v5\n2.5-5.0: Deterministic 3D rendering'}
                className="w-full p-2 text-[11px] font-mono bg-[#0B0E14] border border-slate-800 rounded text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-sky-500"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const parsed = parseSubtitlesText(srtDraft, activeProject.durationSeconds);
                    if (parsed.length > 0) {
                      setSubtitles(parsed);
                      showToast(`Parsed ${parsed.length} caption cues.`);
                    }
                  }}
                  className="flex-1 py-1.5 rounded bg-[#1B2438] hover:bg-[#25314C] text-slate-200 text-[11px] font-medium cursor-pointer"
                >
                  Apply Captions
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const srt = formatSubtitlesToSrt(activeProject.subtitles);
                    setSrtDraft(srt);
                    showToast('Loaded current captions into editor.');
                  }}
                  className="px-2.5 py-1.5 rounded bg-[#141B2A] hover:bg-[#1E283D] text-slate-400 text-[11px] cursor-pointer"
                >
                  Load SRT
                </button>
              </div>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-slate-800/70">
              <div className="text-[11px] font-medium text-slate-300">
                Active Cues ({activeProject.subtitles.length})
              </div>
              {activeProject.subtitles.length === 0 ? (
                <p className="text-[11px] text-slate-500">No caption cues yet.</p>
              ) : (
                activeProject.subtitles.map((cue) => (
                  <div
                    key={cue.id}
                    className="px-2 py-1.5 rounded bg-[#0B0E14] border border-slate-800/70 text-[11px]"
                  >
                    <div className="font-mono text-[10px] text-sky-400 tabular-nums">
                      {cue.startSec.toFixed(2)}s – {cue.endSec.toFixed(2)}s
                    </div>
                    <div className="text-slate-200 mt-0.5">{cue.text}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* SCENE TAB */}
        {inspectorTab === 'scene' && (
          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-slate-300">Project Title</span>
              <input
                type="text"
                value={activeProject.name}
                onChange={(e) => updateSceneSettings({ name: e.target.value })}
                className="w-full px-2.5 py-1.5 text-xs bg-[#0B0E14] border border-slate-800 rounded text-slate-200 focus:outline-none focus:border-sky-500"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-slate-300">Resolution Preset</span>
              <select
                value={`${activeProject.width}x${activeProject.height}`}
                onChange={(e) => {
                  const [w, h] = e.target.value.split('x').map(Number);
                  if (w && h) updateSceneSettings({ width: w, height: h });
                }}
                className="w-full px-2 py-1.5 text-xs bg-[#0B0E14] border border-slate-800 rounded text-slate-200"
              >
                {RESOLUTION_PRESETS.map((res) => (
                  <option key={res.id} value={`${res.width}x${res.height}`}>
                    {res.label}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-300">Frame Rate</span>
                <select
                  value={activeProject.fps}
                  onChange={(e) => updateSceneSettings({ fps: Number(e.target.value) as VideoFps })}
                  className="w-full px-2 py-1.5 text-xs font-mono bg-[#0B0E14] border border-slate-800 rounded text-slate-200"
                >
                  <option value={24}>24 fps</option>
                  <option value={30}>30 fps</option>
                  <option value={60}>60 fps</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-300">Duration (s)</span>
                <input
                  type="number"
                  min={1}
                  max={180}
                  step={0.5}
                  value={activeProject.durationSeconds}
                  onChange={(e) =>
                    updateSceneSettings({
                      durationSeconds: Math.max(1, Math.min(180, Number(e.target.value) || 6)),
                    })
                  }
                  className="w-full px-2 py-1.5 text-xs font-mono bg-[#0B0E14] border border-slate-800 rounded text-slate-200 tabular-nums"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-300">Deterministic Seed</span>
                <input
                  type="number"
                  value={activeProject.seed}
                  onChange={(e) => updateSceneSettings({ seed: Math.round(Number(e.target.value) || 0) })}
                  className="w-full px-2 py-1.5 text-xs font-mono bg-[#0B0E14] border border-slate-800 rounded text-slate-200 tabular-nums"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-300">Color Grade</span>
                <select
                  value={activeProject.colorGrade}
                  onChange={(e) => updateSceneSettings({ colorGrade: e.target.value })}
                  className="w-full px-2 py-1.5 text-xs bg-[#0B0E14] border border-slate-800 rounded text-slate-200"
                >
                  {COLOR_GRADES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
