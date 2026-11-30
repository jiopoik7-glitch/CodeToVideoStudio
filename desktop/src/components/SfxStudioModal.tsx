import React, { useMemo, useState } from 'react';
import { Play, Plus, Search, Volume2, X } from 'lucide-react';
import { useStudioStore } from '../store/studioStore';
import {
  BGM_PRESETS,
  BUNDLED_WAV_SET,
  getSfxCategories,
  searchSfxCatalog,
} from '../shared/sfxCatalog';
import { playAuditionBgm, playAuditionSfx } from '../engine/engineBridge';
import type { SfxReverbMode } from '../shared/projectTypes';

export const SfxStudioModal: React.FC = () => {
  const activeModal = useStudioStore((s) => s.activeModal);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);
  const currentFrame = useStudioStore((s) => s.currentFrame);
  const getActiveProject = useStudioStore((s) => s.getActiveProject);
  const addSfxCue = useStudioStore((s) => s.addSfxCue);
  const updateAudioConfig = useStudioStore((s) => s.updateAudioConfig);
  const showToast = useStudioStore((s) => s.showToast);

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('ALL');
  const [pitch, setPitch] = useState(1.0);
  const [reverb, setReverb] = useState<SfxReverbMode>('none');

  const categories = useMemo(() => getSfxCategories(), []);
  const results = useMemo(() => searchSfxCatalog(query, category), [query, category]);

  if (activeModal !== 'sfx') return null;

  const project = getActiveProject();
  const playheadSec = project ? Number((currentFrame / Math.max(1, project.fps)).toFixed(2)) : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="SFX Studio and Procedural BGM Catalog"
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-6"
    >
      <div className="w-full max-w-4xl h-[82vh] bg-[#111622] border border-slate-800 rounded-lg flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-white">SFX Studio & Offline Audio Catalog</h2>
            <p className="text-xs text-slate-400 mt-0.5 font-mono tabular-nums">
              317 SFX & Ambience · 6 Procedural BGM · 24 Bundled WAVs · 48 kHz Stereo DSP
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            aria-label="Close SFX Studio"
            className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-[#1B2436] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Search & Audition Controls */}
        <div className="px-5 py-3 border-b border-slate-800/80 bg-[#0D111B] flex flex-wrap items-center gap-3">
          <label className="relative flex-1 min-w-[220px]">
            <span className="sr-only">Search SFX catalog</span>
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by ID or description (e.g. swoosh, glass, impact, rain)..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-[#111622] border border-slate-800 rounded-md text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
            />
          </label>

          <label className="flex items-center gap-2 text-xs text-slate-400">
            <span>Pitch</span>
            <input
              type="range"
              min={0.6}
              max={1.6}
              step={0.05}
              value={pitch}
              onChange={(e) => setPitch(Number(e.target.value))}
              className="w-20 accent-sky-400"
            />
            <span className="font-mono text-[11px] text-slate-300 w-9 tabular-nums">{pitch.toFixed(2)}x</span>
          </label>

          <label className="flex items-center gap-2 text-xs text-slate-400">
            <span>Reverb</span>
            <select
              value={reverb}
              onChange={(e) => setReverb(e.target.value as SfxReverbMode)}
              className="px-2 py-1 text-xs bg-[#111622] border border-slate-800 rounded text-slate-200"
            >
              <option value="none">Dry</option>
              <option value="room">Room</option>
              <option value="hall">Hall</option>
              <option value="underwater">Underwater</option>
            </select>
          </label>
        </div>

        {/* Category Filter Tabs */}
        <div className="px-5 py-2 border-b border-slate-800/70 flex items-center gap-1.5 overflow-x-auto">
          <button
            type="button"
            onClick={() => setCategory('ALL')}
            className={`px-2.5 py-1 text-[11px] font-medium rounded whitespace-nowrap cursor-pointer ${
              category === 'ALL' ? 'bg-sky-500/20 text-sky-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            All ({results.length})
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`px-2.5 py-1 text-[11px] font-medium rounded whitespace-nowrap cursor-pointer ${
                category === cat.id ? 'bg-sky-500/20 text-sky-300' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {cat.title} ({cat.count})
            </button>
          ))}
        </div>

        {/* Body: Procedural BGM Strip + SFX List */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {category === 'ALL' && !query && (
            <section>
              <h3 className="text-xs font-semibold text-slate-300 mb-2">
                Offline Procedural BGM Composer (6 Presets)
              </h3>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                {BGM_PRESETS.filter((b) => b.id !== 'none').map((bgm) => (
                  <div
                    key={bgm.id}
                    className="p-2.5 rounded-md bg-[#0D111B] border border-slate-800 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-200 truncate">{bgm.title}</div>
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums">{bgm.bpm} BPM</div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void playAuditionBgm(bgm.id)}
                        aria-label={`Preview BGM ${bgm.title}`}
                        className="p-1.5 rounded bg-[#182032] hover:bg-[#222D45] text-emerald-400 cursor-pointer"
                      >
                        <Play className="w-3 h-3" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          updateAudioConfig({ musicBed: bgm.id, bgmFilePath: null });
                          showToast(`Set Procedural BGM: ${bgm.title}`);
                        }}
                        className="px-2 py-1 text-[11px] rounded bg-[#182032] hover:bg-sky-500/20 text-sky-300 cursor-pointer"
                      >
                        Use
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-semibold text-slate-300">
                Catalog Entries ({results.length})
              </h3>
              <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                Playhead: {playheadSec.toFixed(2)}s
              </span>
            </div>

            <div className="divide-y divide-slate-800/60 border border-slate-800/80 rounded-md overflow-hidden">
              {results.map((entry) => {
                const isWav = BUNDLED_WAV_SET.has(entry.id.toLowerCase());
                return (
                  <div
                    key={entry.id}
                    className="px-3 py-2 bg-[#0D111B] hover:bg-[#141B2B] flex items-center justify-between gap-3 transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-slate-100">{entry.id}</span>
                        <span className="text-[10px] text-slate-500">
                          {entry.categoryTitle} · {isWav ? 'Bundled WAV' : '48 kHz DSP'}
                          {entry.isImpact ? ' · Impact' : ''}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 truncate mt-0.5">{entry.desc}</div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void playAuditionSfx(entry.id, { pitch, reverb, gain: 0.9 })}
                        aria-label={`Audition ${entry.id}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#182032] hover:bg-[#222D45] text-slate-200 text-[11px] cursor-pointer"
                      >
                        <Volume2 className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                        <span>Play</span>
                      </button>

                      {entry.isAmbience ? (
                        <button
                          type="button"
                          onClick={() => {
                            updateAudioConfig({ ambienceType: entry.id });
                            showToast(`Set Ambience Bed: ${entry.id}`);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 text-[11px] font-medium cursor-pointer"
                        >
                          <span>Set Bed</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            addSfxCue({
                              atSec: playheadSec,
                              type: entry.id,
                              gain: 0.85,
                              pan: 0,
                              pitch,
                              reverb,
                            });
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 text-[11px] font-medium cursor-pointer"
                        >
                          <Plus className="w-3 h-3" aria-hidden="true" />
                          <span>Add @{playheadSec.toFixed(1)}s</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
