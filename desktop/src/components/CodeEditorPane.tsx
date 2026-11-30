import React, { useMemo, useRef } from 'react';
import { AlertTriangle, CheckCircle2, Code2, XCircle } from 'lucide-react';
import { useStudioStore } from '../store/studioStore';

const API_SNIPPETS: Array<{ label: string; code: string }> = [
  {
    label: '+ safeRect',
    code: '\nconst safe = ui.safeRect(W, H);\n',
  },
  {
    label: '+ studio3D',
    code: "\nconst sc = studio3D.createScene({ mode: 'toon', lightingPreset: 'toon_day' });\nsc.renderTo(ctx);\n",
  },
  {
    label: '+ rm.fx',
    code: '\nconst springVal = rm.spring({ frame, fps, config: { damping: 14, stiffness: 120 } });\n',
  },
  {
    label: '+ audio.react',
    code: '\nconst vo = audio.react.vo(frame);\nconst bgm = audio.react.bgm(frame);\n',
  },
  {
    label: '+ fx.grade',
    code: "\nfx.grade(ctx, W, H, 'apple_clean', 0.65);\n",
  },
];

export const CodeEditorPane: React.FC = () => {
  const projects = useStudioStore((s) => s.projects);
  const activeProjectId = useStudioStore((s) => s.activeProjectId);
  const updateScript = useStudioStore((s) => s.updateScript);
  const saveActiveProject = useStudioStore((s) => s.saveActiveProject);
  const healthReport = useStudioStore((s) => s.healthReport);

  const activeProject = projects.find((p) => p.projectId === activeProjectId) ?? projects[0] ?? null;
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);

  const script = activeProject?.script ?? '';

  const lineNumbers = useMemo(() => {
    const count = Math.max(1, script.split('\n').length);
    return Array.from({ length: count }, (_, i) => i + 1);
  }, [script]);

  const handleInsertSnippet = (snippet: string) => {
    const el = textareaRef.current;
    if (!el || !activeProject) return;
    const start = el.selectionStart ?? script.length;
    const end = el.selectionEnd ?? script.length;
    const next = script.slice(0, start) + snippet + script.slice(end);
    updateScript(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + snippet.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const handleScroll = () => {
    if (textareaRef.current && gutterRef.current) {
      gutterRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      void saveActiveProject();
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      handleInsertSnippet('  ');
    }
  };

  return (
    <section
      aria-label="Script editor"
      className="flex-1 min-w-[340px] flex flex-col bg-[#0E131F] border-r border-slate-800/90 min-h-0"
    >
      {/* Editor Sub-Header & Quick API Snippets */}
      <div className="h-9 shrink-0 px-3 border-b border-slate-800/80 flex items-center justify-between gap-2 bg-[#111622]">
        <div className="flex items-center gap-2 min-w-0">
          <Code2 className="w-3.5 h-3.5 text-sky-400 shrink-0" aria-hidden="true" />
          <span className="text-xs font-medium text-slate-200 truncate">
            {activeProject?.name ?? 'Script'}
          </span>
          <span className="text-[11px] text-slate-500 font-mono tabular-nums shrink-0">
            {healthReport.lineCount} lines · {healthReport.uses3d ? '3D + 2D' : '2D'}
          </span>
        </div>

        <div className="flex items-center gap-1 overflow-x-auto">
          {API_SNIPPETS.map((snip) => (
            <button
              key={snip.label}
              type="button"
              onClick={() => handleInsertSnippet(snip.code)}
              className="px-2 py-0.5 text-[11px] font-mono text-slate-400 hover:text-sky-300 hover:bg-[#192234] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {snip.label}
            </button>
          ))}
        </div>
      </div>

      {/* Code Surface with Synchronized Line Gutter */}
      <div className="flex-1 flex min-h-0 relative overflow-hidden">
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="w-11 shrink-0 bg-[#0B0F19] border-r border-slate-800/60 py-3 pr-2 text-right font-mono text-[11px] leading-[1.6] text-slate-600 select-none overflow-hidden tabular-nums"
        >
          {lineNumbers.map((ln) => (
            <div key={ln}>{ln}</div>
          ))}
        </div>

        <textarea
          ref={textareaRef}
          aria-label="Video script JavaScript source"
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          value={script}
          onChange={(e) => updateScript(e.target.value)}
          onScroll={handleScroll}
          onKeyDown={handleKeyDown}
          className="flex-1 w-full h-full resize-none bg-[#0D111B] text-slate-100 font-mono text-[12px] leading-[1.6] p-3 focus:outline-none whitespace-pre overflow-auto"
        />
      </div>

      {/* Live Script Health Validator Bar */}
      <div className="shrink-0 px-3 py-1.5 border-t border-slate-800/80 bg-[#111622] flex items-center justify-between gap-3 text-[11px]">
        <div className="flex items-center gap-2 min-w-0">
          {healthReport.status === 'OK' && (
            <>
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
              <span className="text-emerald-300 truncate">Script healthy · Sandbox validated</span>
            </>
          )}
          {healthReport.status === 'WARNING' && (
            <>
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
              <span className="text-amber-300 truncate">
                Warning: {healthReport.issues[0]?.message}
              </span>
            </>
          )}
          {healthReport.status === 'ERROR' && (
            <>
              <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" aria-hidden="true" />
              <span className="text-rose-300 truncate">
                Error{healthReport.issues[0]?.line ? ` (L${healthReport.issues[0].line})` : ''}:{' '}
                {healthReport.issues[0]?.message}
              </span>
            </>
          )}
        </div>
        <span className="text-slate-500 font-mono tabular-nums shrink-0">
          schema v{activeProject?.schemaVersion ?? 50}
        </span>
      </div>
    </section>
  );
};
