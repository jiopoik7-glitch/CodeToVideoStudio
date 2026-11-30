import React, { useMemo, useState } from 'react';
import {
  Copy,
  FileDown,
  FileUp,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  Music,
  Plus,
  Search,
  Trash2,
  Video,
} from 'lucide-react';
import { useStudioStore, type LeftRailTab } from '../store/studioStore';
import { ALL_TEMPLATES, FEATURE_DEMOS } from '../shared/masterPromptV50';

export const ProjectSidebar: React.FC = () => {
  const leftRailTab = useStudioStore((s) => s.leftRailTab);
  const setLeftRailTab = useStudioStore((s) => s.setLeftRailTab);
  const projects = useStudioStore((s) => s.projects);
  const activeProjectId = useStudioStore((s) => s.activeProjectId);
  const selectProject = useStudioStore((s) => s.selectProject);
  const createProjectFromTemplate = useStudioStore((s) => s.createProjectFromTemplate);
  const duplicateActiveProject = useStudioStore((s) => s.duplicateActiveProject);
  const deleteProjectById = useStudioStore((s) => s.deleteProjectById);
  const importProjectJson = useStudioStore((s) => s.importProjectJson);
  const exportProjectJson = useStudioStore((s) => s.exportProjectJson);
  const addMediaAsset = useStudioStore((s) => s.addMediaAsset);
  const removeMediaAsset = useStudioStore((s) => s.removeMediaAsset);
  const showToast = useStudioStore((s) => s.showToast);

  const activeProject = projects.find((p) => p.projectId === activeProjectId) ?? projects[0] ?? null;
  const [search, setSearch] = useState('');

  const filteredDemos = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return FEATURE_DEMOS;
    return FEATURE_DEMOS.filter(
      (d) =>
        d.title.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q) ||
        d.apiTag.toLowerCase().includes(q)
    );
  }, [search]);

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return ALL_TEMPLATES;
    return ALL_TEMPLATES.filter(
      (t) => t.title.toLowerCase().includes(q) || t.id.toLowerCase().includes(q) || t.versionTag.toLowerCase().includes(q)
    );
  }, [search]);

  const handleImportMedia = async (kind: 'image' | 'audio' | 'video') => {
    if (!window.studio) {
      showToast('Native media file picker runs inside the Electron desktop app.');
      return;
    }
    const asset = await window.studio.pickMediaFile(kind);
    if (asset) addMediaAsset(asset);
  };

  const tabs: Array<{ id: LeftRailTab; label: string }> = [
    { id: 'templates', label: 'Templates' },
    { id: 'projects', label: 'Projects' },
    { id: 'media', label: 'Media' },
  ];

  return (
    <aside
      aria-label="Project and template explorer"
      className="w-60 shrink-0 bg-[#111622] border-r border-slate-800/90 flex flex-col min-h-0"
    >
      {/* Segmented Rail Switcher */}
      <div className="p-2 border-b border-slate-800/80">
        <div role="tablist" aria-label="Explorer sections" className="grid grid-cols-3 gap-1 p-0.5 rounded-md bg-[#0B0E14]">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={leftRailTab === tab.id}
              onClick={() => setLeftRailTab(tab.id)}
              className={`py-1.5 text-[11px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                leftRailTab === tab.id
                  ? 'bg-[#1D2538] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Templates & v5.0 Demos */}
      {leftRailTab === 'templates' && (
        <div className="flex-1 flex flex-col min-h-0">
          <div className="p-2.5 border-b border-slate-800/70">
            <label className="relative block">
              <span className="sr-only">Filter templates</span>
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search 25 templates..."
                className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-[#0B0E14] border border-slate-800 rounded-md text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
              />
            </label>
          </div>

          <div className="flex-1 overflow-y-auto px-2 py-2 space-y-4">
            <section>
              <h2 className="px-2 pb-1.5 text-[11px] font-semibold text-slate-400">
                Studio Craft v5.0 Demos ({filteredDemos.length})
              </h2>
              <div className="space-y-1">
                {filteredDemos.map((demo) => (
                  <button
                    key={demo.id}
                    type="button"
                    onClick={() => void createProjectFromTemplate(demo.demoScript, demo.title)}
                    className="w-full text-left px-2.5 py-2 rounded-md hover:bg-[#1A2234] transition-colors cursor-pointer group"
                  >
                    <div className="text-xs font-medium text-slate-200 group-hover:text-white truncate">
                      {demo.title}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 truncate">
                      {demo.category} · {demo.apiTag}
                    </div>
                  </button>
                ))}
              </div>
            </section>

            <section>
              <h2 className="px-2 pb-1.5 text-[11px] font-semibold text-slate-400">
                Engine Presets v2.0–v4.0 ({filteredTemplates.length})
              </h2>
              <div className="space-y-1">
                {filteredTemplates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => void createProjectFromTemplate(tpl.script, tpl.title)}
                    className="w-full text-left px-2.5 py-2 rounded-md hover:bg-[#1A2234] transition-colors cursor-pointer group"
                  >
                    <div className="text-xs font-medium text-slate-200 group-hover:text-white truncate">
                      {tpl.title}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 font-mono tabular-nums truncate">
                      v{tpl.schemaVersion} · {tpl.durationSeconds}s
                    </div>
                  </button>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* Local Projects */}
      {leftRailTab === 'projects' && (
        <div className="flex-1 flex flex-col min-h-0">
          <div className="p-2.5 border-b border-slate-800/70 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void duplicateActiveProject()}
              className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-2 text-[11px] font-medium rounded-md bg-[#182032] hover:bg-[#222D45] text-slate-200 transition-colors cursor-pointer"
              title="Duplicate active project"
            >
              <Copy className="w-3 h-3" aria-hidden="true" />
              <span>Duplicate</span>
            </button>
            <button
              type="button"
              onClick={() => void importProjectJson()}
              className="p-1.5 rounded-md bg-[#182032] hover:bg-[#222D45] text-slate-300 transition-colors cursor-pointer"
              aria-label="Import project JSON"
              title="Import project JSON"
            >
              <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => void exportProjectJson()}
              className="p-1.5 rounded-md bg-[#182032] hover:bg-[#222D45] text-slate-300 transition-colors cursor-pointer"
              aria-label="Export project JSON"
              title="Export project JSON"
            >
              <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {projects.map((proj) => {
              const isActive = proj.projectId === activeProject?.projectId;
              return (
                <div
                  key={proj.projectId}
                  className={`flex items-center gap-1.5 px-2 py-2 rounded-md transition-colors ${
                    isActive ? 'bg-[#1B2538] text-white' : 'text-slate-300 hover:bg-[#161D2D]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => selectProject(proj.projectId)}
                    className="flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <div className="text-xs font-medium truncate">{proj.name}</div>
                    <div className="mt-0.5 text-[11px] text-slate-500 font-mono tabular-nums truncate">
                      {proj.width}×{proj.height} · {proj.fps}fps · {proj.durationSeconds}s
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteProjectById(proj.projectId)}
                    aria-label={`Delete project ${proj.name}`}
                    className="p-1 text-slate-500 hover:text-rose-400 transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Local Media Assets */}
      {leftRailTab === 'media' && (
        <div className="flex-1 flex flex-col min-h-0">
          <div className="p-2.5 border-b border-slate-800/70 grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => void handleImportMedia('image')}
              className="flex flex-col items-center gap-1 py-2 rounded-md bg-[#182032] hover:bg-[#222D45] text-[11px] text-slate-200 cursor-pointer"
            >
              <ImageIcon className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
              <span>Image</span>
            </button>
            <button
              type="button"
              onClick={() => void handleImportMedia('audio')}
              className="flex flex-col items-center gap-1 py-2 rounded-md bg-[#182032] hover:bg-[#222D45] text-[11px] text-slate-200 cursor-pointer"
            >
              <Music className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              <span>Audio</span>
            </button>
            <button
              type="button"
              onClick={() => void handleImportMedia('video')}
              className="flex flex-col items-center gap-1 py-2 rounded-md bg-[#182032] hover:bg-[#222D45] text-[11px] text-slate-200 cursor-pointer"
            >
              <Video className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
              <span>Video</span>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-2.5">
            {!activeProject || activeProject.mediaAssets.length === 0 ? (
              <div className="py-8 px-3 text-center">
                <FolderOpen className="w-6 h-6 text-slate-600 mx-auto mb-2" aria-hidden="true" />
                <p className="text-xs text-slate-400">No local media imported</p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Import images, audio, or clips to reference via <span className="font-mono">media.*</span>
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                {activeProject.mediaAssets.map((asset) => (
                  <div
                    key={asset.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-md bg-[#0E131F] border border-slate-800/80"
                  >
                    <div className="min-w-0">
                      <div className="text-xs text-slate-200 truncate">{asset.fileName}</div>
                      <div className="text-[11px] text-slate-500 font-mono truncate">
                        media.{asset.alias} · {(asset.bytes / 1024).toFixed(0)} KB
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeMediaAsset(asset.id)}
                      aria-label={`Remove media ${asset.fileName}`}
                      className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Quiet Footer Info */}
      <div className="px-3 py-2 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500 font-mono tabular-nums">
        <span className="inline-flex items-center gap-1">
          <Layers className="w-3 h-3" aria-hidden="true" />
          v5.0 Shared Engine
        </span>
        <button
          type="button"
          onClick={() =>
            void createProjectFromTemplate(
              FEATURE_DEMOS[0]?.demoScript ?? ALL_TEMPLATES[0]?.script ?? '',
              'New Video Project'
            )
          }
          className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 cursor-pointer"
          aria-label="New project"
        >
          <Plus className="w-3 h-3" aria-hidden="true" />
          <span>New</span>
        </button>
      </div>
    </aside>
  );
};
