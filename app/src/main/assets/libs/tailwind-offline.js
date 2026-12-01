/**
 * CodeToVideoStudio v6.0 — Offline Tailwind CSS Runtime JIT Engine (100% Offline)
 * Compiles Tailwind utility classes & arbitrary values (e.g. bg-[#1A1A1A], text-[#F7F4EE],
 * w-[320px], tracking-[0.2em], backdrop-blur-md, grid-cols-3, etc.) found inside
 * #dom-stage into an inline <style id="studio-tailwind-jit"> sheet synchronously before frame capture.
 */
(function () {
  "use strict";

  const PALETTE = {
    transparent: "transparent",
    current: "currentColor",
    black: "#000000",
    white: "#ffffff",
    "slate-50": "#f8fafc", "slate-100": "#f1f5f9", "slate-200": "#e2e8f0", "slate-300": "#cbd5e1",
    "slate-400": "#94a3b8", "slate-500": "#64748b", "slate-600": "#475569", "slate-700": "#334155",
    "slate-800": "#1e293b", "slate-900": "#0f172a", "slate-950": "#020617",
    "zinc-50": "#fafafa", "zinc-100": "#f4f4f5", "zinc-200": "#e4e4e7", "zinc-300": "#d4d4d8",
    "zinc-400": "#a1a1aa", "zinc-500": "#71717a", "zinc-600": "#52525b", "zinc-700": "#3f3f46",
    "zinc-800": "#27272a", "zinc-900": "#18181b", "zinc-950": "#09090b",
    "neutral-50": "#fafafa", "neutral-100": "#f5f5f5", "neutral-200": "#e5e5e5", "neutral-300": "#d4d4d4",
    "neutral-400": "#a3a3a3", "neutral-500": "#737373", "neutral-600": "#525252", "neutral-700": "#404040",
    "neutral-800": "#262626", "neutral-900": "#171717", "neutral-950": "#0a0a0a",
    "stone-50": "#fafaf9", "stone-100": "#f5f5f4", "stone-200": "#e7e5e4", "stone-300": "#d6d3d1",
    "stone-400": "#a8a29e", "stone-500": "#78716c", "stone-600": "#57534e", "stone-700": "#44403c",
    "stone-800": "#292524", "stone-900": "#1c1917", "stone-950": "#0c0a09",
    "red-400": "#f87171", "red-500": "#ef4444", "red-600": "#dc2626",
    "amber-300": "#fcd34d", "amber-400": "#fbbf24", "amber-500": "#f59e0b", "amber-600": "#d97706",
    "yellow-300": "#fde047", "yellow-400": "#facc15", "yellow-500": "#eab308",
    "emerald-400": "#34d399", "emerald-500": "#10b981", "emerald-600": "#059669",
    "green-400": "#4ade80", "green-500": "#22c55e", "green-600": "#16a34a",
    "cyan-400": "#22d3ee", "cyan-500": "#06b6d4",
    "sky-400": "#38bdf8", "sky-500": "#0ea5e9",
    "blue-400": "#60a5fa", "blue-500": "#3b82f6", "blue-600": "#2563eb",
    "indigo-400": "#818cf8", "indigo-500": "#6366f1", "indigo-600": "#4f46e5",
    "violet-400": "#a78bfa", "violet-500": "#8b5cf6",
    "purple-400": "#c084fc", "purple-500": "#a855f7",
    "pink-400": "#f472b6", "pink-500": "#ec4899",
    "rose-400": "#fb7185", "rose-500": "#f43f5e", "rose-600": "#e11d48"
  };

  const FONT_SIZES = {
    xs: ["0.75rem", "1rem"],
    sm: ["0.875rem", "1.25rem"],
    base: ["1rem", "1.5rem"],
    lg: ["1.125rem", "1.75rem"],
    xl: ["1.25rem", "1.75rem"],
    "2xl": ["1.5rem", "2rem"],
    "3xl": ["1.875rem", "2.25rem"],
    "4xl": ["2.25rem", "2.5rem"],
    "5xl": ["3rem", "1.05"],
    "6xl": ["3.75rem", "1.05"],
    "7xl": ["4.5rem", "1.02"],
    "8xl": ["6rem", "1"],
    "9xl": ["8rem", "1"]
  };

  const STATIC_RULES = {
    flex: "display:flex;",
    "inline-flex": "display:inline-flex;",
    grid: "display:grid;",
    block: "display:block;",
    "inline-block": "display:inline-block;",
    hidden: "display:none;",
    relative: "position:relative;",
    absolute: "position:absolute;",
    fixed: "position:fixed;",
    "inset-0": "top:0;right:0;bottom:0;left:0;",
    "flex-row": "flex-direction:row;",
    "flex-col": "flex-direction:column;",
    "flex-wrap": "flex-wrap:wrap;",
    "flex-1": "flex:1 1 0%;",
    "items-center": "align-items:center;",
    "items-start": "align-items:flex-start;",
    "items-end": "align-items:flex-end;",
    "items-baseline": "align-items:baseline;",
    "items-stretch": "align-items:stretch;",
    "justify-center": "justify-content:center;",
    "justify-between": "justify-content:space-between;",
    "justify-around": "justify-content:space-around;",
    "justify-evenly": "justify-content:space-evenly;",
    "justify-start": "justify-content:flex-start;",
    "justify-end": "justify-content:flex-end;",
    "text-left": "text-align:left;",
    "text-center": "text-align:center;",
    "text-right": "text-align:right;",
    uppercase: "text-transform:uppercase;",
    lowercase: "text-transform:lowercase;",
    capitalize: "text-transform:capitalize;",
    italic: "font-style:italic;",
    "not-italic": "font-style:normal;",
    underline: "text-decoration:underline;",
    "line-through": "text-decoration:line-through;",
    "no-underline": "text-decoration:none;",
    truncate: "overflow:hidden;text-overflow:ellipsis;white-space:nowrap;",
    "whitespace-nowrap": "white-space:nowrap;",
    "whitespace-pre-wrap": "white-space:pre-wrap;",
    "overflow-hidden": "overflow:hidden;",
    "overflow-visible": "overflow:visible;",
    "w-full": "width:100%;",
    "h-full": "height:100%;",
    "w-screen": "width:100%;",
    "h-screen": "height:100%;",
    "min-h-full": "min-height:100%;",
    "max-w-full": "max-width:100%;",
    "font-thin": "font-weight:100;",
    "font-light": "font-weight:300;",
    "font-normal": "font-weight:400;",
    "font-medium": "font-weight:500;",
    "font-semibold": "font-weight:600;",
    "font-bold": "font-weight:700;",
    "font-extrabold": "font-weight:800;",
    "font-black": "font-weight:900;",
    "font-sans": "font-family:'Plus Jakarta Sans','Inter',system-ui,sans-serif;",
    "font-serif": "font-family:'Playfair Display',Georgia,serif;",
    "font-mono": "font-family:'JetBrains Mono',monospace;",
    "leading-none": "line-height:1;",
    "leading-tight": "line-height:1.15;",
    "leading-snug": "line-height:1.3;",
    "leading-normal": "line-height:1.5;",
    "leading-relaxed": "line-height:1.65;",
    "tracking-tighter": "letter-spacing:-0.05em;",
    "tracking-tight": "letter-spacing:-0.025em;",
    "tracking-normal": "letter-spacing:0em;",
    "tracking-wide": "letter-spacing:0.04em;",
    "tracking-wider": "letter-spacing:0.08em;",
    "tracking-widest": "letter-spacing:0.16em;",
    "rounded-none": "border-radius:0px;",
    "rounded-sm": "border-radius:0.125rem;",
    rounded: "border-radius:0.25rem;",
    "rounded-md": "border-radius:0.375rem;",
    "rounded-lg": "border-radius:0.5rem;",
    "rounded-xl": "border-radius:0.75rem;",
    "rounded-2xl": "border-radius:1rem;",
    "rounded-3xl": "border-radius:1.5rem;",
    "rounded-full": "border-radius:9999px;",
    border: "border-width:1px;border-style:solid;",
    "border-0": "border-width:0px;",
    "border-2": "border-width:2px;border-style:solid;",
    "border-4": "border-width:4px;border-style:solid;",
    "border-t": "border-top-width:1px;border-top-style:solid;",
    "border-b": "border-bottom-width:1px;border-bottom-style:solid;",
    "border-l": "border-left-width:1px;border-left-style:solid;",
    "border-r": "border-right-width:1px;border-right-style:solid;",
    "shadow-sm": "box-shadow:0 1px 2px 0 rgba(0,0,0,0.08);",
    shadow: "box-shadow:0 4px 12px -2px rgba(0,0,0,0.16);",
    "shadow-md": "box-shadow:0 8px 20px -4px rgba(0,0,0,0.22);",
    "shadow-lg": "box-shadow:0 14px 30px -6px rgba(0,0,0,0.28);",
    "shadow-xl": "box-shadow:0 22px 44px -10px rgba(0,0,0,0.36);",
    "shadow-2xl": "box-shadow:0 28px 64px -12px rgba(0,0,0,0.48);",
    "shadow-none": "box-shadow:none;",
    "backdrop-blur-xs": "backdrop-filter:blur(2px);-webkit-backdrop-filter:blur(2px);",
    "backdrop-blur-sm": "backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);",
    "backdrop-blur": "backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);",
    "backdrop-blur-md": "backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);",
    "backdrop-blur-lg": "backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);",
    "backdrop-blur-xl": "backdrop-filter:blur(24px);-webkit-backdrop-filter:blur(24px);",
    "object-cover": "object-fit:cover;",
    "object-contain": "object-fit:contain;",
    "pointer-events-none": "pointer-events:none;",
    "select-none": "user-select:none;",
    "mx-auto": "margin-left:auto;margin-right:auto;",
    "my-auto": "margin-top:auto;margin-bottom:auto;",
    "ml-auto": "margin-left:auto;",
    "mr-auto": "margin-right:auto;",
    "mt-auto": "margin-top:auto;",
    "mb-auto": "margin-bottom:auto;"
  };

  const compiledCache = new Map();

  function escapeSelector(cls) {
    return cls.replace(/([^A-Za-z0-9_-])/g, "\\$1");
  }

  function hexToRgba(hex, alpha) {
    const clean = hex.replace("#", "").trim();
    if (clean.length === 3) {
      const r = parseInt(clean[0] + clean[0], 16);
      const g = parseInt(clean[1] + clean[1], 16);
      const b = parseInt(clean[2] + clean[2], 16);
      return `rgba(${r},${g},${b},${alpha})`;
    }
    if (clean.length === 6) {
      const r = parseInt(clean.slice(0, 2), 16);
      const g = parseInt(clean.slice(2, 4), 16);
      const b = parseInt(clean.slice(4, 6), 16);
      return `rgba(${r},${g},${b},${alpha})`;
    }
    return hex;
  }

  function resolveColorToken(token) {
    if (!token) return null;
    let raw = token;
    let alpha = null;
    if (raw.includes("/")) {
      const parts = raw.split("/");
      raw = parts[0];
      const pct = parseFloat(parts[1]);
      if (Number.isFinite(pct)) alpha = pct > 1 ? pct / 100 : pct;
    }
    if (raw.startsWith("[") && raw.endsWith("]")) {
      const inner = raw.slice(1, -1).replace(/_/g, " ");
      return alpha !== null && inner.startsWith("#") ? hexToRgba(inner, alpha) : inner;
    }
    const mapped = PALETTE[raw];
    if (!mapped) return null;
    if (alpha !== null && mapped.startsWith("#")) return hexToRgba(mapped, alpha);
    return mapped;
  }

  function resolveSpacingValue(val) {
    if (!val) return null;
    if (val.startsWith("[") && val.endsWith("]")) {
      return val.slice(1, -1).replace(/_/g, " ");
    }
    if (val === "px") return "1px";
    if (val === "full") return "100%";
    if (val === "screen") return "100%";
    if (val === "auto") return "auto";
    if (val.includes("/")) {
      const [a, b] = val.split("/").map(Number);
      if (Number.isFinite(a) && Number.isFinite(b) && b !== 0) {
        return `${((a / b) * 100).toFixed(4)}%`;
      }
    }
    const num = parseFloat(val);
    if (Number.isFinite(num)) return `${num * 0.25}rem`;
    return null;
  }

  function compileClass(cls) {
    if (STATIC_RULES[cls]) return STATIC_RULES[cls];

    // Arbitrary property: [mask-image:linear-gradient(...)]
    if (cls.startsWith("[") && cls.endsWith("]") && cls.includes(":")) {
      const inner = cls.slice(1, -1).replace(/_/g, " ");
      return `${inner};`;
    }

    // Negative prefix
    let neg = false;
    let token = cls;
    if (token.startsWith("-")) {
      neg = true;
      token = token.slice(1);
    }

    // Spacing: p-*, px-*, py-*, pt-*, pr-*, pb-*, pl-*, m-*, mx-*, my-*, mt-*, mr-*, mb-*, ml-*, gap-*
    const spMatch = token.match(/^(p|px|py|pt|pr|pb|pl|m|mx|my|mt|mr|mb|ml|gap|gap-x|gap-y|top|right|bottom|left|inset|w|h|min-w|min-h|max-w|max-h|size)-(.+)$/);
    if (spMatch) {
      const dir = spMatch[1];
      let val = resolveSpacingValue(spMatch[2]);
      if (val) {
        if (neg && !val.startsWith("-")) val = `-${val}`;
        switch (dir) {
          case "p": return `padding:${val};`;
          case "px": return `padding-left:${val};padding-right:${val};`;
          case "py": return `padding-top:${val};padding-bottom:${val};`;
          case "pt": return `padding-top:${val};`;
          case "pr": return `padding-right:${val};`;
          case "pb": return `padding-bottom:${val};`;
          case "pl": return `padding-left:${val};`;
          case "m": return `margin:${val};`;
          case "mx": return `margin-left:${val};margin-right:${val};`;
          case "my": return `margin-top:${val};margin-bottom:${val};`;
          case "mt": return `margin-top:${val};`;
          case "mr": return `margin-right:${val};`;
          case "mb": return `margin-bottom:${val};`;
          case "ml": return `margin-left:${val};`;
          case "gap": return `gap:${val};`;
          case "gap-x": return `column-gap:${val};`;
          case "gap-y": return `row-gap:${val};`;
          case "top": return `top:${val};`;
          case "right": return `right:${val};`;
          case "bottom": return `bottom:${val};`;
          case "left": return `left:${val};`;
          case "inset": return `top:${val};right:${val};bottom:${val};left:${val};`;
          case "w": return `width:${val};`;
          case "h": return `height:${val};`;
          case "min-w": return `min-width:${val};`;
          case "min-h": return `min-height:${val};`;
          case "max-w": return `max-width:${val};`;
          case "max-h": return `max-height:${val};`;
          case "size": return `width:${val};height:${val};`;
        }
      }
    }

    // Background color: bg-*
    if (token.startsWith("bg-")) {
      const rest = token.slice(3);
      const col = resolveColorToken(rest);
      if (col) return `background-color:${col};`;
    }

    // Text size or color: text-*
    if (token.startsWith("text-")) {
      const rest = token.slice(5);
      if (FONT_SIZES[rest]) {
        const [sz, lh] = FONT_SIZES[rest];
        return `font-size:${sz};line-height:${lh};`;
      }
      if (rest.startsWith("[") && rest.endsWith("]")) {
        const inner = rest.slice(1, -1).replace(/_/g, " ");
        if (/^\d/.test(inner) || inner.endsWith("px") || inner.endsWith("rem") || inner.endsWith("em") || inner.endsWith("vh") || inner.endsWith("vw")) {
          return `font-size:${inner};`;
        }
        return `color:${inner};`;
      }
      const col = resolveColorToken(rest);
      if (col) return `color:${col};`;
    }

    // Border color or width: border-*
    if (token.startsWith("border-")) {
      const rest = token.slice(7);
      if (rest.startsWith("[") && rest.endsWith("]")) {
        const inner = rest.slice(1, -1).replace(/_/g, " ");
        if (/^\d/.test(inner)) return `border-width:${inner};border-style:solid;`;
        return `border-color:${inner};`;
      }
      const col = resolveColorToken(rest);
      if (col) return `border-color:${col};`;
    }

    // Rounded arbitrary: rounded-[24px]
    if (token.startsWith("rounded-[") && token.endsWith("]")) {
      return `border-radius:${token.slice(9, -1)};`;
    }

    // Tracking / Leading arbitrary
    if (token.startsWith("tracking-[") && token.endsWith("]")) {
      return `letter-spacing:${token.slice(10, -1)};`;
    }
    if (token.startsWith("leading-[") && token.endsWith("]")) {
      return `line-height:${token.slice(9, -1)};`;
    }

    // Opacity: opacity-*
    if (token.startsWith("opacity-")) {
      const rest = token.slice(8);
      if (rest.startsWith("[") && rest.endsWith("]")) return `opacity:${rest.slice(1, -1)};`;
      const num = parseFloat(rest);
      if (Number.isFinite(num)) return `opacity:${num / 100};`;
    }

    // Z-index: z-*
    if (token.startsWith("z-")) {
      const rest = token.slice(2);
      const val = rest.startsWith("[") && rest.endsWith("]") ? rest.slice(1, -1) : rest;
      return `z-index:${neg ? "-" + val : val};`;
    }

    // Grid columns: grid-cols-*
    if (token.startsWith("grid-cols-")) {
      const rest = token.slice(10);
      if (rest.startsWith("[") && rest.endsWith("]")) {
        return `grid-template-columns:${rest.slice(1, -1).replace(/_/g, " ")};`;
      }
      const n = parseInt(rest, 10);
      if (Number.isFinite(n) && n > 0) return `grid-template-columns:repeat(${n},minmax(0,1fr));`;
    }

    return null;
  }

  function ensureStyleElement() {
    if (typeof document === "undefined") return null;
    let el = document.getElementById("studio-tailwind-jit");
    if (!el) {
      el = document.createElement("style");
      el.id = "studio-tailwind-jit";
      document.head.appendChild(el);
    }
    return el;
  }

  function refresh(rootEl) {
    if (typeof document === "undefined") return;
    const stage = rootEl || document.getElementById("dom-stage") || document.body;
    if (!stage) return;

    const nodes = stage.querySelectorAll("[class]");
    let added = false;
    for (let i = 0; i < nodes.length; i++) {
      const rawClass = nodes[i].getAttribute("class");
      if (!rawClass) continue;
      const tokens = rawClass.trim().split(/\s+/);
      for (let j = 0; j < tokens.length; j++) {
        const cls = tokens[j];
        if (!cls || compiledCache.has(cls)) continue;
        const decl = compileClass(cls);
        compiledCache.set(cls, decl);
        if (decl) added = true;
      }
    }

    if (added) {
      const styleEl = ensureStyleElement();
      if (styleEl) {
        const rules = [];
        compiledCache.forEach((decl, cls) => {
          if (decl) rules.push(`.${escapeSelector(cls)}{${decl}}`);
        });
        styleEl.textContent = rules.join("\n");
      }
    }
  }

  const TailwindOffline = {
    refresh,
    compileClass
  };

  if (typeof window !== "undefined") window.TailwindOffline = TailwindOffline;
  if (typeof globalThis !== "undefined") globalThis.TailwindOffline = TailwindOffline;
})();
