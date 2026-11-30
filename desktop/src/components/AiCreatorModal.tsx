import React, { useMemo, useState } from 'react';
import { BookOpen, Check, Copy, Play, Sparkles, X } from 'lucide-react';
import { useStudioStore } from '../store/studioStore';
import {
  buildWizardPromptV50,
  FEATURE_DEMOS,
  SKILL_DOCUMENTATION,
  WIZARD_FEATURES,
  WIZARD_STYLES,
} from '../shared/masterPromptV50';
import type { AspectRatioId } from '../shared/projectTypes';

type AiTab = 'wizard' | 'demos' | 'skill';

export const AiCreatorModal: React.FC = () => {
  const activeModal = useStudioStore((s) => s.activeModal);
  const setActiveModal = useStudioStore((s) => s.setActiveModal);
  const createProjectFromTemplate = useStudioStore((s) => s.createProjectFromTemplate);
  const showToast = useStudioStore((s) => s.showToast);

  const [tab, setTab] = useState<AiTab>('wizard');
  const [topic, setTopic] = useState('Explainer modern 3D tentang cara kerja mesin roket hemat bahan bakar');
  const [aspectRatio, setAspectRatio] = useState<AspectRatioId>('9:16');
  const [durationSeconds, setDurationSeconds] = useState(18);
  const [styleIndex, setStyleIndex] = useState(1);
  const [selectedFeatureIds, setSelectedFeatureIds] = useState<string[]>([
    'safe_layout',
    'smart_transitions',
    'studio3d_toon',
    'karaoke_subs',
    'studio_sfx',
  ]);
  const [extraNotes, setExtraNotes] = useState('');
  const [copied, setCopied] = useState(false);

  const generatedPrompt = useMemo(
    () =>
      buildWizardPromptV50({
        topic,
        aspectRatio,
        durationSeconds,
        styleIndex,
        selectedFeatureIds,
        extraNotes,
      }),
    [topic, aspectRatio, durationSeconds, styleIndex, selectedFeatureIds, extraNotes]
  );

  if (activeModal !== 'ai') return null;

  const toggleFeature = (id: string) => {
    setSelectedFeatureIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(generatedPrompt);
      setCopied(true);
      showToast('Master Prompt v5.0 copied to clipboard.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Clipboard copy blocked — select and copy text manually.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="AI Creator Master Prompt v5.0 Studio"
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-6"
    >
      <div className="w-full max-w-5xl h-[84vh] bg-[#111622] border border-slate-800 rounded-lg flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Sparkles className="w-4 h-4 text-sky-400" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-white">AI Creator · Master Prompt v5.0</h2>
              <p className="text-xs text-slate-400">
                Synced directly from Android MasterPromptV50.kt & skill.md
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div role="tablist" aria-label="AI Creator views" className="flex items-center gap-1 p-0.5 rounded bg-[#0B0E14]">
              {(
                [
                  { id: 'wizard', label: 'Prompt Wizard' },
                  { id: 'demos', label: '6 Feature Demos' },
                  { id: 'skill', label: 'skill.md Spec' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  role="tab"
                  type="button"
                  aria-selected={tab === t.id}
                  onClick={() => setTab(t.id)}
                  className={`px-3 py-1 text-xs font-medium rounded cursor-pointer ${
                    tab === t.id ? 'bg-[#1D2538] text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setActiveModal(null)}
              aria-label="Close AI Creator"
              className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-[#1B2436] cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* TAB 1: WIZARD */}
        {tab === 'wizard' && (
          <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 min-h-0">
            {/* Left Controls */}
            <div className="p-5 overflow-y-auto space-y-4 border-r border-slate-800/80 text-xs">
              <label className="block space-y-1">
                <span className="font-medium text-slate-200">Video Topic / Story Brief</span>
                <textarea
                  rows={2}
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  className="w-full p-2.5 bg-[#0B0E14] border border-slate-800 rounded text-slate-200 focus:outline-none focus:border-sky-500"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-medium text-slate-200">Aspect Ratio</span>
                  <select
                    value={aspectRatio}
                    onChange={(e) => setAspectRatio(e.target.value as AspectRatioId)}
                    className="w-full px-2.5 py-1.5 bg-[#0B0E14] border border-slate-800 rounded text-slate-200"
                  >
                    <option value="9:16">9:16 Vertical (Reels / TikTok)</option>
                    <option value="16:9">16:9 Widescreen (YouTube)</option>
                    <option value="1:1">1:1 Square</option>
                    <option value="4:5">4:5 Social Feed</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="font-medium text-slate-200">Target Duration (seconds)</span>
                  <input
                    type="number"
                    min={4}
                    max={180}
                    value={durationSeconds}
                    onChange={(e) => setDurationSeconds(Math.max(4, Math.min(180, Number(e.target.value) || 12)))}
                    className="w-full px-2.5 py-1.5 font-mono bg-[#0B0E14] border border-slate-800 rounded text-slate-200 tabular-nums"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="font-medium text-slate-200">Visual Style Preset</span>
                <select
                  value={styleIndex}
                  onChange={(e) => setStyleIndex(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 bg-[#0B0E14] border border-slate-800 rounded text-slate-200"
                >
                  {WIZARD_STYLES.map((st, idx) => (
                    <option key={st.label} value={idx}>
                      {st.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="space-y-2">
                <div className="font-medium text-slate-200">
                  Engine v5.0 Capabilities ({selectedFeatureIds.length}/{WIZARD_FEATURES.length} selected)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {WIZARD_FEATURES.map((feat) => {
                    const active = selectedFeatureIds.includes(feat.id);
                    return (
                      <button
                        key={feat.id}
                        type="button"
                        onClick={() => toggleFeature(feat.id)}
                        className={`text-left p-2 rounded border transition-colors cursor-pointer ${
                          active
                            ? 'bg-sky-500/15 border-sky-500/60 text-slate-100'
                            : 'bg-[#0D111B] border-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <div className="text-[11px] font-semibold">{feat.label}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5 line-clamp-2">{feat.shortDesc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block space-y-1">
                <span className="font-medium text-slate-200">Director Notes (Optional)</span>
                <input
                  type="text"
                  value={extraNotes}
                  onChange={(e) => setExtraNotes(e.target.value)}
                  placeholder="Custom brand color, language, pacing..."
                  className="w-full px-2.5 py-1.5 bg-[#0B0E14] border border-slate-800 rounded text-slate-200 focus:outline-none focus:border-sky-500"
                />
              </label>
            </div>

            {/* Right Output Prompt */}
            <div className="p-5 flex flex-col min-h-0 bg-[#0D111B]">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-200">
                  Generated Master Prompt v5.0 ({generatedPrompt.length.toLocaleString()} chars)
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyPrompt()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy Prompt'}</span>
                </button>
              </div>
              <textarea
                readOnly
                aria-label="Generated Master Prompt v5.0 output"
                value={generatedPrompt}
                className="flex-1 w-full p-3 font-mono text-[11px] leading-relaxed bg-[#090C12] border border-slate-800 rounded text-slate-300 resize-none focus:outline-none"
              />
            </div>
          </div>
        )}

        {/* TAB 2: 6 FEATURE DEMOS */}
        {tab === 'demos' && (
          <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            {FEATURE_DEMOS.map((demo) => (
              <div
                key={demo.id}
                className="p-4 rounded-md bg-[#0D111B] border border-slate-800 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="text-[11px] font-mono text-sky-400">
                    {demo.category} · {demo.apiTag}
                  </div>
                  <h3 className="text-sm font-semibold text-white mt-1">{demo.title}</h3>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">{demo.purpose}</p>
                  <pre className="mt-3 p-2.5 rounded bg-[#080B11] border border-slate-800/80 text-[11px] font-mono text-slate-300 overflow-x-auto">
                    {demo.snippet}
                  </pre>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    void createProjectFromTemplate(demo.demoScript, demo.title);
                    setActiveModal(null);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Load Demo in Studio</span>
                </button>
              </div>
            ))}
          </div>
        )}

        {/* TAB 3: SKILL.MD SPEC */}
        {tab === 'skill' && (
          <div className="flex-1 overflow-y-auto p-5 bg-[#0D111B]">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-300 mb-3">
              <BookOpen className="w-4 h-4 text-sky-400" aria-hidden="true" />
              <span>app/src/main/assets/docs/skill.md (Read-Only Synced Specification)</span>
            </div>
            <pre className="p-4 rounded bg-[#090C12] border border-slate-800 font-mono text-[11px] leading-relaxed text-slate-300 whitespace-pre-wrap">
              {SKILL_DOCUMENTATION}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
};
