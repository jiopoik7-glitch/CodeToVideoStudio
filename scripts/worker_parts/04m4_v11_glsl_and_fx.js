// =======================================================
// CODETOVIDEO STUDIO v11.0.0 — GLSL DIAGNOSTICS & MATERIAL FX
// Scope-aware GLSL ES 3.00 validator, generated-to-user line
// mapper, leak-free shader compiler/linker, procedural Voronoi
// glass fracture material, and lightweight procedural light shaft.
// 100% offline-first with honest capability reporting.
// =======================================================

const V11_GLSL_RESERVED_SYMBOLS = Object.freeze([
  "__studioFragColor",
  "iResolution",
  "iTime",
  "iTimeDelta",
  "iFrame",
  "iMouse",
  "iChannel0",
  "a_pos"
]);

const V11_GLSL_RESERVED_SET = new Set(V11_GLSL_RESERVED_SYMBOLS);

const V11_GLSL_TYPE_KEYWORDS = new Set([
  "void", "bool", "int", "uint", "float", "double",
  "vec2", "vec3", "vec4", "bvec2", "bvec3", "bvec4",
  "ivec2", "ivec3", "ivec4", "uvec2", "uvec3", "uvec4",
  "mat2", "mat3", "mat4", "mat2x2", "mat2x3", "mat2x4",
  "mat3x2", "mat3x3", "mat3x4", "mat4x2", "mat4x3", "mat4x4",
  "sampler2D", "sampler3D", "samplerCube", "sampler2DShadow",
  "samplerCubeShadow", "sampler2DArray", "isampler2D", "usampler2D"
]);

const V11_GLSL_QUALIFIER_KEYWORDS = new Set([
  "const", "in", "out", "inout", "uniform", "centroid", "flat", "smooth",
  "lowp", "mediump", "highp", "invariant", "varying", "attribute", "layout"
]);

const V11_GLSL_CONTROL_KEYWORDS = new Set([
  "if", "else", "for", "while", "do", "switch", "case", "default",
  "return", "break", "continue", "discard", "struct", "precision"
]);

function tokenizeGlslSource(source) {
  const src = String(source || "");
  const tokens = [];
  const preprocessorDirectives = [];
  const len = src.length;
  let i = 0;
  let line = 1;
  let col = 1;
  let atLineStart = true;

  while (i < len) {
    const ch = src[i];
    const next = i + 1 < len ? src[i + 1] : "";

    // Newlines
    if (ch === "\r") {
      if (next === "\n") i++;
      i++;
      line++;
      col = 1;
      atLineStart = true;
      continue;
    }
    if (ch === "\n") {
      i++;
      line++;
      col = 1;
      atLineStart = true;
      continue;
    }

    // Whitespace
    if (ch === " " || ch === "\t" || ch === "\f" || ch === "\v") {
      i++;
      col++;
      continue;
    }

    // Line comment
    if (ch === "/" && next === "/") {
      i += 2;
      col += 2;
      while (i < len && src[i] !== "\n" && src[i] !== "\r") {
        i++;
        col++;
      }
      continue;
    }

    // Block comment
    if (ch === "/" && next === "*") {
      i += 2;
      col += 2;
      while (i < len) {
        if (src[i] === "*" && src[i + 1] === "/") {
          i += 2;
          col += 2;
          break;
        }
        if (src[i] === "\r") {
          if (src[i + 1] === "\n") i++;
          i++;
          line++;
          col = 1;
          atLineStart = true;
        } else if (src[i] === "\n") {
          i++;
          line++;
          col = 1;
          atLineStart = true;
        } else {
          i++;
          col++;
        }
      }
      continue;
    }

    // Preprocessor directive at start of line
    if (ch === "#" && atLineStart) {
      const startLine = line;
      let text = "";
      while (i < len && src[i] !== "\n" && src[i] !== "\r") {
        // Handle line continuation backslash
        if (src[i] === "\\" && (src[i + 1] === "\n" || (src[i + 1] === "\r" && src[i + 2] === "\n"))) {
          text += " ";
          i += src[i + 1] === "\r" ? 3 : 2;
          line++;
          col = 1;
          continue;
        }
        text += src[i];
        i++;
        col++;
      }
      preprocessorDirectives.push({ line: startLine, text: text.trim() });
      atLineStart = false;
      continue;
    }

    atLineStart = false;

    // Identifier / keyword
    if ((ch >= "a" && ch <= "z") || (ch >= "A" && ch <= "Z") || ch === "_") {
      const startCol = col;
      let val = "";
      while (
        i < len &&
        ((src[i] >= "a" && src[i] <= "z") ||
          (src[i] >= "A" && src[i] <= "Z") ||
          (src[i] >= "0" && src[i] <= "9") ||
          src[i] === "_")
      ) {
        val += src[i];
        i++;
        col++;
      }
      tokens.push({ type: "ident", value: val, line, col: startCol });
      continue;
    }

    // Number literal
    if ((ch >= "0" && ch <= "9") || (ch === "." && next >= "0" && next <= "9")) {
      const startCol = col;
      let val = "";
      while (i < len && /[0-9a-fA-FxX.eE+-]/.test(src[i])) {
        if ((src[i] === "+" || src[i] === "-") && !/[eE]$/.test(val)) break;
        val += src[i];
        i++;
        col++;
      }
      tokens.push({ type: "number", value: val, line, col: startCol });
      continue;
    }

    // Punctuation / operator
    tokens.push({ type: "punct", value: ch, line, col });
    i++;
    col++;
  }

  return { tokens, preprocessorDirectives };
}

function getSourceLineSnippet(source, lineNum) {
  const lines = String(source || "").split(/\r?\n/);
  const idx = (lineNum | 0) - 1;
  if (idx < 0 || idx >= lines.length) return "";
  return lines[idx].trim().slice(0, 160);
}

/**
 * Scope-aware GLSL ES 3.00 / WebGL1 static analyzer.
 * Distinguishes struct fields and function-local variables from top-level global
 * declarations so valid GLSL structs/locals never produce false positives.
 */
function validateGlslSource(source, opts) {
  const o = opts || {};
  const isWebGL2 = o.isWebGL2 !== false;
  const isWrapperMode = o.wrapperMode !== false;
  const src = String(source || "");
  const errors = [];
  const warnings = [];

  if (!src.trim()) {
    errors.push({
      code: "E_GLSL_EMPTY_SOURCE",
      line: 1,
      message: "GLSL shader source is empty.",
      snippet: ""
    });
    return {
      valid: false,
      errors,
      warnings,
      hasMain: false,
      hasMainImage: false,
      hasVersionDirective: false,
      userOutputName: null,
      declaredUniforms: new Map(),
      declaredGlobals: new Map()
    };
  }

  const { tokens, preprocessorDirectives } = tokenizeGlslSource(src);
  let hasVersionDirective = false;
  for (let i = 0; i < preprocessorDirectives.length; i++) {
    const dir = preprocessorDirectives[i];
    if (/^#\s*version\b/.test(dir.text)) {
      hasVersionDirective = true;
      if (isWebGL2 && !/^#\s*version\s+300\s+es\b/.test(dir.text)) {
        warnings.push({
          code: "W_GLSL_VERSION_DIRECTIVE",
          line: dir.line,
          message: `Directive '${dir.text}' will be normalized to '#version 300 es' for WebGL2.`,
          snippet: getSourceLineSnippet(src, dir.line)
        });
      }
    }
  }

  const structTypes = new Set();
  const declaredGlobals = new Map(); // name -> { kind, type, line }
  const declaredUniforms = new Map(); // name -> { type, line }
  const declaredPrecisions = new Map(); // type -> line
  const declaredOutputs = []; // { name, line }
  let hasMain = false;
  let hasMainImage = false;

  // Scope stack: "global" | "struct" | "block"
  const scopeStack = [];
  let parenDepth = 0;
  let braceBalance = 0;
  let idx = 0;
  const n = tokens.length;

  const isTypeToken = (tok) =>
    tok && tok.type === "ident" && (V11_GLSL_TYPE_KEYWORDS.has(tok.value) || structTypes.has(tok.value));

  const currentScope = () => (scopeStack.length === 0 ? "global" : scopeStack[scopeStack.length - 1]);

  // First check legacy WebGL1 identifiers & brace balance across all tokens
  for (let tIdx = 0; tIdx < n; tIdx++) {
    const tk = tokens[tIdx];
    if (tk.type === "punct") {
      if (tk.value === "{") braceBalance++;
      else if (tk.value === "}") {
        braceBalance--;
        if (braceBalance < 0) {
          errors.push({
            code: "E_GLSL_UNBALANCED_BRACES",
            line: tk.line,
            message: "Unexpected closing '}' without matching opening '{'.",
            snippet: getSourceLineSnippet(src, tk.line)
          });
          braceBalance = 0;
        }
      }
    } else if (isWebGL2 && tk.type === "ident") {
      if (tk.value === "gl_FragColor" || tk.value === "texture2D" || tk.value === "varying" || tk.value === "attribute") {
        // Allow `attribute`/`varying` only if not followed by `(` and not member access `.varying`
        const prev = tIdx > 0 ? tokens[tIdx - 1] : null;
        if (!prev || prev.value !== ".") {
          errors.push({
            code: "E_GLSL_LEGACY_WEBGL1",
            line: tk.line,
            message: `Legacy WebGL1 symbol '${tk.value}' is not valid in GLSL ES 3.00.`,
            snippet: getSourceLineSnippet(src, tk.line)
          });
        }
      }
    }
  }
  if (braceBalance > 0) {
    const lastTok = tokens[n - 1];
    errors.push({
      code: "E_GLSL_UNBALANCED_BRACES",
      line: lastTok ? lastTok.line : 1,
      message: `Unclosed '{' detected (${braceBalance} block(s) missing closing '}').`,
      snippet: getSourceLineSnippet(src, lastTok ? lastTok.line : 1)
    });
  }

  // Wrapper pre-declared uniform types for conflict checks
  const wrapperUniformTypes = new Map([
    ["iResolution", "vec3"],
    ["iTime", "float"],
    ["iTimeDelta", "float"],
    ["iFrame", "int"],
    ["iMouse", "vec4"],
    ["iChannel0", "sampler2D"]
  ]);

  // Statement-level scope-aware parse
  while (idx < n) {
    const tok = tokens[idx];

    if (tok.type === "punct") {
      if (tok.value === "{") {
        scopeStack.push("block");
        idx++;
        continue;
      }
      if (tok.value === "}") {
        if (scopeStack.length > 0) scopeStack.pop();
        idx++;
        continue;
      }
      if (tok.value === "(") parenDepth++;
      else if (tok.value === ")") parenDepth = Math.max(0, parenDepth - 1);
      idx++;
      continue;
    }

    // Only parse top-level declarations when in global scope and outside parentheses
    if (currentScope() !== "global" || parenDepth > 0) {
      idx++;
      continue;
    }

    // 1. precision <qual> <type>;
    if (tok.type === "ident" && tok.value === "precision") {
      const qual = tokens[idx + 1];
      const typeTok = tokens[idx + 2];
      if (qual && typeTok && typeTok.type === "ident") {
        const key = typeTok.value;
        if (declaredPrecisions.has(key)) {
          errors.push({
            code: "E_GLSL_DUPLICATE_PRECISION",
            line: tok.line,
            message: `Duplicate precision qualifier for '${key}' (first declared on line ${declaredPrecisions.get(key)}).`,
            snippet: getSourceLineSnippet(src, tok.line)
          });
        } else {
          declaredPrecisions.set(key, tok.line);
        }
      }
      while (idx < n && !(tokens[idx].type === "punct" && tokens[idx].value === ";")) idx++;
      idx++;
      continue;
    }

    // 2. struct Name { fieldDecls }; (skip struct field names from global scope!)
    if (tok.type === "ident" && tok.value === "struct") {
      const nameTok = tokens[idx + 1];
      if (nameTok && nameTok.type === "ident") {
        structTypes.add(nameTok.value);
      }
      // Advance to opening '{'
      while (idx < n && !(tokens[idx].type === "punct" && tokens[idx].value === "{")) idx++;
      if (idx < n && tokens[idx].value === "{") {
        let structDepth = 1;
        idx++;
        while (idx < n && structDepth > 0) {
          if (tokens[idx].type === "punct") {
            if (tokens[idx].value === "{") structDepth++;
            else if (tokens[idx].value === "}") structDepth--;
          }
          idx++;
        }
      }
      // Consume optional trailing struct variable declaration up to ';'
      while (idx < n && !(tokens[idx].type === "punct" && tokens[idx].value === ";")) idx++;
      idx++;
      continue;
    }

    // 3. Top-level qualifiers + type + identifier (uniform, out, in, global var, or function)
    const startIdx = idx;
    const qualifiers = [];
    while (idx < n && tokens[idx].type === "ident" && V11_GLSL_QUALIFIER_KEYWORDS.has(tokens[idx].value)) {
      const q = tokens[idx].value;
      qualifiers.push(q);
      idx++;
      // Skip layout(...) qualifier arguments
      if (q === "layout" && idx < n && tokens[idx].value === "(") {
        let pd = 1;
        idx++;
        while (idx < n && pd > 0) {
          if (tokens[idx].value === "(") pd++;
          else if (tokens[idx].value === ")") pd--;
          idx++;
        }
      }
    }

    if (idx >= n || !isTypeToken(tokens[idx])) {
      idx = startIdx + 1;
      continue;
    }

    const typeTok = tokens[idx];
    const declType = typeTok.value;
    idx++;

    if (idx >= n || tokens[idx].type !== "ident") {
      continue;
    }

    const nameTok = tokens[idx];
    const declName = nameTok.value;
    const nextTok = tokens[idx + 1];

    // Function declaration / definition: `<type> <name> ( ... ) { ... }`
    if (nextTok && nextTok.type === "punct" && nextTok.value === "(") {
      if (declName === "main") hasMain = true;
      if (declName === "mainImage") hasMainImage = true;
      // Advance past parameter list
      idx += 2;
      let pd = 1;
      while (idx < n && pd > 0) {
        if (tokens[idx].value === "(") pd++;
        else if (tokens[idx].value === ")") pd--;
        idx++;
      }
      // If function body `{`, push block scope (locals inside are ignored for global duplicate checks)
      if (idx < n && tokens[idx].value === "{") {
        scopeStack.push("block");
        idx++;
      } else if (idx < n && tokens[idx].value === ";") {
        idx++;
      }
      continue;
    }

    // Variable / Uniform / Output declaration(s): `uniform float a, b;`
    const isUniform = qualifiers.includes("uniform");
    const isOut = qualifiers.includes("out");
    const isIn = qualifiers.includes("in");
    const kind = isUniform ? "uniform" : isOut ? "out" : isIn ? "in" : "global";

    // Collect comma-separated declarators until ';'
    while (idx < n) {
      const cur = tokens[idx];
      if (!cur || cur.type !== "ident") break;
      const varName = cur.value;
      const varLine = cur.line;

      // Reserved wrapper internal symbol checks
      if (isWrapperMode && varName === "__studioFragColor") {
        errors.push({
          code: "E_GLSL_RESERVED_SYMBOL",
          line: varLine,
          message: "Symbol '__studioFragColor' is reserved by the Studio GLSL runtime wrapper.",
          snippet: getSourceLineSnippet(src, varLine)
        });
      }

      if (isWrapperMode && isUniform && wrapperUniformTypes.has(varName)) {
        const expectedType = wrapperUniformTypes.get(varName);
        if (declType !== expectedType) {
          errors.push({
            code: "E_GLSL_UNIFORM_CONFLICT",
            line: varLine,
            message: `Uniform '${varName}' declared as '${declType}' conflicts with runtime wrapper type '${expectedType}'.`,
            snippet: getSourceLineSnippet(src, varLine)
          });
        }
      }

      if (isUniform) {
        if (declaredUniforms.has(varName)) {
          const prev = declaredUniforms.get(varName);
          const code = prev.type !== declType ? "E_GLSL_UNIFORM_CONFLICT" : "E_GLSL_DUPLICATE_DECL";
          errors.push({
            code,
            line: varLine,
            message: `Duplicate uniform '${varName}' (previously declared as '${prev.type}' on line ${prev.line}).`,
            snippet: getSourceLineSnippet(src, varLine)
          });
        } else {
          declaredUniforms.set(varName, { type: declType, line: varLine });
        }
      }

      if (isOut) {
        declaredOutputs.push({ name: varName, type: declType, line: varLine });
        if (declaredOutputs.length > 1) {
          errors.push({
            code: "E_GLSL_DUPLICATE_OUTPUT",
            line: varLine,
            message: `Multiple fragment 'out' declarations detected ('${varName}' conflicts with '${declaredOutputs[0].name}' on line ${declaredOutputs[0].line}).`,
            snippet: getSourceLineSnippet(src, varLine)
          });
        }
      }

      if (declaredGlobals.has(varName)) {
        const prev = declaredGlobals.get(varName);
        // Avoid double-reporting if uniform duplicate already recorded above
        if (!(isUniform && prev.kind === "uniform")) {
          errors.push({
            code: "E_GLSL_DUPLICATE_DECL",
            line: varLine,
            message: `Duplicate global declaration '${varName}' (previously declared as ${prev.kind} on line ${prev.line}).`,
            snippet: getSourceLineSnippet(src, varLine)
          });
        }
      } else {
        declaredGlobals.set(varName, { kind, type: declType, line: varLine });
      }

      // Skip array brackets and initializer expression up to ',' or ';'
      idx++;
      let initParen = 0;
      let initBrace = 0;
      while (idx < n) {
        const t = tokens[idx];
        if (t.type === "punct") {
          if (t.value === "(") initParen++;
          else if (t.value === ")") initParen = Math.max(0, initParen - 1);
          else if (t.value === "{") initBrace++;
          else if (t.value === "}") initBrace = Math.max(0, initBrace - 1);
          else if (t.value === "," && initParen === 0 && initBrace === 0) {
            idx++;
            break;
          } else if (t.value === ";" && initParen === 0 && initBrace === 0) {
            break;
          }
        }
        idx++;
      }
      if (idx < n && tokens[idx].type === "punct" && tokens[idx].value === ";") {
        idx++;
        break;
      }
    }
  }

  if (!hasMain && !hasMainImage) {
    errors.push({
      code: "E_GLSL_MISSING_ENTRY",
      line: 1,
      message: "GLSL shader must define either 'void main()' or Shadertoy 'void mainImage(out vec4 fragColor, in vec2 fragCoord)'.",
      snippet: getSourceLineSnippet(src, 1)
    });
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    hasMain,
    hasMainImage,
    hasVersionDirective,
    userOutputName: declaredOutputs.length > 0 ? declaredOutputs[0].name : null,
    declaredUniforms,
    declaredGlobals
  };
}

/**
 * Generates wrapped WebGL2 / WebGL1 fragment shader with an exact generated-line -> user-line map.
 * Never duplicates uniforms or fragment outputs that the user already declared compatibly.
 */
function buildGlslFragmentWithLineMap(rawUserBody, opts) {
  const o = opts || {};
  const isWebGL2 = o.isWebGL2 !== false;
  const userSource = String(rawUserBody || "");
  const validation = o.validation || validateGlslSource(userSource, { isWebGL2, wrapperMode: true });
  const declaredUniforms = validation.declaredUniforms || new Map();

  // Strip user #version directive lines in-place (replace with empty comment so line count stays 1:1!)
  const userLines = userSource.split(/\r?\n/);
  const cleanedUserLines = userLines.map((ln) =>
    /^\s*#\s*version\b/.test(ln) ? "// [stripped user #version for wrapper]" : ln
  );

  const headerLines = [];
  if (isWebGL2) {
    headerLines.push("#version 300 es");
  }
  if (!userSource.match(/^\s*precision\s+(?:lowp|mediump|highp)\s+float\s*;/m)) {
    headerLines.push("precision highp float;");
  }

  const wrapperUniforms = [
    ["iResolution", "uniform vec3 iResolution;"],
    ["iTime", "uniform float iTime;"],
    ["iTimeDelta", "uniform float iTimeDelta;"],
    ["iFrame", "uniform int iFrame;"],
    ["iMouse", "uniform vec4 iMouse;"],
    ["iChannel0", "uniform sampler2D iChannel0;"]
  ];
  for (let i = 0; i < wrapperUniforms.length; i++) {
    const [uName, uDecl] = wrapperUniforms[i];
    if (!declaredUniforms.has(uName)) {
      headerLines.push(uDecl);
    }
  }

  const needsSyntheticOutput = isWebGL2 && !validation.userOutputName;
  if (needsSyntheticOutput) {
    headerLines.push("out vec4 __studioFragColor;");
  }

  const prefixLineCount = headerLines.length;
  const trailerLines = [];
  if (validation.hasMainImage && !validation.hasMain) {
    const outSym = isWebGL2 ? (validation.userOutputName || "__studioFragColor") : "gl_FragColor";
    trailerLines.push(
      `void main() { vec4 col = vec4(0.0, 0.0, 0.0, 1.0); mainImage(col, gl_FragCoord.xy); ${outSym} = col; }`
    );
  }

  const allLines = headerLines.concat(cleanedUserLines, trailerLines);
  const fragmentSource = allLines.join("\n");

  return {
    fragmentSource,
    prefixLineCount,
    userLineCount: userLines.length,
    totalLineCount: allLines.length,
    validation,
    mapGeneratedLineToUserLine(genLine) {
      const g = Number(genLine) | 0;
      if (g <= 0) return { userLine: 1, region: "unknown" };
      if (g <= prefixLineCount) {
        return { userLine: 1, region: "wrapper_header" };
      }
      const uLine = g - prefixLineCount;
      if (uLine <= userLines.length) {
        return { userLine: uLine, region: "user" };
      }
      return { userLine: Math.max(1, userLines.length), region: "wrapper_footer" };
    }
  };
}

function mapGlslInfoLog(rawLog, lineMap, rawUserSource) {
  const logStr = String(rawLog || "").trim();
  if (!logStr) {
    return { formatted: "Unknown GLSL error", diagnostics: [] };
  }
  const lines = logStr.split(/\r?\n/).filter((s) => s.trim().length > 0);
  const diagnostics = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    // Match ANGLE/Chromium ("ERROR: 0:18: msg"), Mesa ("0:18(4): error: msg"), or Adreno ("ERROR: 0:18: ...")
    const m =
      line.match(/^(ERROR|WARNING)\s*:\s*\d+\s*:\s*(\d+)\s*:\s*(.*)$/i) ||
      line.match(/^\d+\s*:\s*(\d+)\s*(?:\(\d+\))?\s*:\s*(error|warning)\s*:\s*(.*)$/i);

    let severity = "ERROR";
    let generatedLine = null;
    let msg = line;
    if (m) {
      if (/^(ERROR|WARNING)$/i.test(m[1])) {
        severity = m[1].toUpperCase();
        generatedLine = parseInt(m[2], 10);
        msg = m[3].trim();
      } else {
        generatedLine = parseInt(m[1], 10);
        severity = m[2].toUpperCase();
        msg = m[3].trim();
      }
    }

    let userLine = null;
    let region = "unknown";
    let snippet = "";
    if (generatedLine !== null && lineMap && typeof lineMap.mapGeneratedLineToUserLine === "function") {
      const mapped = lineMap.mapGeneratedLineToUserLine(generatedLine);
      userLine = mapped.userLine;
      region = mapped.region;
      snippet = getSourceLineSnippet(rawUserSource, userLine);
    }

    diagnostics.push({
      severity,
      generatedLine,
      userLine,
      region,
      message: msg,
      snippet
    });
  }

  const first = diagnostics[0];
  let formatted = logStr;
  if (first && first.userLine !== null) {
    formatted = `[GLSL ${first.severity}] Line ${first.userLine}: ${first.message}` +
      (first.snippet ? ` | Source: ${first.snippet}` : "");
  }
  return { formatted, diagnostics };
}

/**
 * Safely compiles vertex & fragment shaders and links a WebGL program.
 * Always deletes temporary shader objects and failed program handles on any failure.
 */
function compileAndLinkGlslProgram(gl, vsSource, fsSource, lineMap, rawUserSource) {
  if (!gl) {
    const err = new Error("[E_GLSL_NO_CONTEXT] WebGL context is unavailable.");
    err.code = "E_GLSL_NO_CONTEXT";
    throw err;
  }

  let vs = null;
  let fs = null;
  let prog = null;

  try {
    vs = gl.createShader(gl.VERTEX_SHADER);
    if (!vs) {
      const err = new Error("[E_GLSL_VERTEX_COMPILE] Failed to allocate vertex shader handle.");
      err.code = "E_GLSL_VERTEX_COMPILE";
      throw err;
    }
    gl.shaderSource(vs, vsSource);
    gl.compileShader(vs);
    if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) {
      const driverLog = gl.getShaderInfoLog(vs) || "Vertex shader compilation failed.";
      const err = new Error(`[E_GLSL_VERTEX_COMPILE] Vertex Shader Error: ${driverLog}`);
      err.code = "E_GLSL_VERTEX_COMPILE";
      err.stage = "vertex";
      err.driverLog = driverLog;
      throw err;
    }

    fs = gl.createShader(gl.FRAGMENT_SHADER);
    if (!fs) {
      const err = new Error("[E_GLSL_FRAGMENT_COMPILE] Failed to allocate fragment shader handle.");
      err.code = "E_GLSL_FRAGMENT_COMPILE";
      throw err;
    }
    gl.shaderSource(fs, fsSource);
    gl.compileShader(fs);
    if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
      const driverLog = gl.getShaderInfoLog(fs) || "Fragment shader compilation failed.";
      const mapped = mapGlslInfoLog(driverLog, lineMap, rawUserSource);
      const first = mapped.diagnostics[0] || null;
      const err = new Error(`[E_GLSL_FRAGMENT_COMPILE] ${mapped.formatted}`);
      err.code = "E_GLSL_FRAGMENT_COMPILE";
      err.stage = "fragment";
      err.driverLog = driverLog;
      err.userLine = first ? first.userLine : null;
      err.snippet = first ? first.snippet : "";
      err.diagnostics = mapped.diagnostics;
      throw err;
    }

    prog = gl.createProgram();
    if (!prog) {
      const err = new Error("[E_GLSL_LINK] Failed to allocate WebGL program handle.");
      err.code = "E_GLSL_LINK";
      throw err;
    }
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);

    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const driverLog = gl.getProgramInfoLog(prog) || "Program link failed.";
      const err = new Error(`[E_GLSL_LINK] GLSL Link Error: ${driverLog}`);
      err.code = "E_GLSL_LINK";
      err.stage = "link";
      err.driverLog = driverLog;
      throw err;
    }

    const linkedProgram = prog;
    prog = null; // Ownership transferred to caller
    return linkedProgram;
  } finally {
    if (vs) {
      try { gl.deleteShader(vs); } catch (_) {}
    }
    if (fs) {
      try { gl.deleteShader(fs); } catch (_) {}
    }
    if (prog) {
      try { gl.deleteProgram(prog); } catch (_) {}
    }
  }
}

// =======================================================
// sc.fx — Procedural Glass Fracture & Lightweight Light Shafts
// 100% offline-first, seeded, honest capability metadata
// =======================================================

const V11_GLASS_FRACTURE_VERT = `
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec3 vLocalPos;
varying vec2 vUv;

void main() {
  vUv = uv;
  vLocalPos = position;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const V11_GLASS_FRACTURE_FRAG = `
precision highp float;

uniform vec3 uBaseColor;
uniform vec3 uEdgeColor;
uniform vec3 uCrackColor;
uniform float uSeedOffset;
uniform float uCellScale;
uniform float uCrackWidth;
uniform float uCrackIntensity;
uniform float uFresnelPower;
uniform float uFresnelStrength;
uniform float uRoughness;
uniform float uOpacity;
uniform float uEnvIntensity;
uniform vec3 uKeyDir;
uniform vec3 uRimDir;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec3 vLocalPos;
varying vec2 vUv;

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

// Returns vec4(minDist1, edgeDist_F2_minus_F1, cellIdX, cellIdY)
vec4 voronoiCrack(vec2 x, float seedOff) {
  vec2 n = floor(x);
  vec2 f = fract(x);

  float md1 = 8.0;
  float md2 = 8.0;
  vec2 mr = vec2(0.0);
  vec2 mg = vec2(0.0);
  vec2 bestCell = vec2(0.0);

  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = hash22(n + g + vec2(seedOff, seedOff * 1.37));
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < md1) {
        md2 = md1;
        md1 = d;
        mr = r;
        mg = g;
        bestCell = n + g;
      } else if (d < md2) {
        md2 = d;
      }
    }
  }

  // Exact distance to closest Voronoi cell border
  float edgeDist = 8.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = mg + vec2(float(i), float(j));
      vec2 o = hash22(n + g + vec2(seedOff, seedOff * 1.37));
      vec2 r = g + o - f;
      if (dot(mr - r, mr - r) > 0.00001) {
        edgeDist = min(edgeDist, dot(0.5 * (mr + r), normalize(r - mr)));
      }
    }
  }
  return vec4(sqrt(md1), edgeDist, bestCell.x, bestCell.y);
}

vec3 sampleProceduralStudioEnv(vec3 reflDir) {
  vec3 d = normalize(reflDir);
  float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 horizon = vec3(0.28, 0.34, 0.44);
  vec3 zenith = vec3(0.10, 0.14, 0.22);
  vec3 ground = vec3(0.06, 0.08, 0.12);
  vec3 env = mix(ground, horizon, smoothstep(0.0, 0.52, h));
  env = mix(env, zenith, smoothstep(0.52, 1.0, h));
  // Softbox studio strip highlights
  float stripA = pow(max(dot(d, normalize(vec3(0.6, 0.72, 0.35))), 0.0), 18.0);
  float stripB = pow(max(dot(d, normalize(vec3(-0.7, 0.45, -0.55))), 0.0), 12.0);
  env += vec3(0.95, 0.98, 1.0) * stripA * 0.85;
  env += vec3(0.55, 0.80, 1.0) * stripB * 0.45;
  return env;
}

void main() {
  vec3 N = normalize(vWorldNormal);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(cameraPosition - vWorldPos);

  // Triplanar-inspired UV projection mixed with local coordinates for seamless fracture
  vec2 pCoord = (vUv * 0.65 + (vLocalPos.xy + vLocalPos.zy * 0.45) * 0.35) * uCellScale;
  vec4 vPrimary = voronoiCrack(pCoord, uSeedOffset);
  vec4 vSecondary = voronoiCrack(pCoord * 2.35 + vec2(4.1, -2.7), uSeedOffset + 19.3);

  float primaryCrack = 1.0 - smoothstep(0.0, max(0.002, uCrackWidth), vPrimary.y);
  float microCrack = (1.0 - smoothstep(0.0, max(0.001, uCrackWidth * 0.55), vSecondary.y)) * 0.55;
  float crackMask = clamp((primaryCrack + microCrack) * uCrackIntensity, 0.0, 1.0);

  // Deterministic facet normal tilt per Voronoi crystal cell
  vec2 cellRand = hash22(vPrimary.zw + vec2(uSeedOffset));
  vec3 facetJitter = normalize(vec3((cellRand.x - 0.5) * 0.28, (cellRand.y - 0.5) * 0.28, 1.0));
  vec3 perturbedN = normalize(mix(N, normalize(N + facetJitter * 0.35), 0.45));

  // Schlick Fresnel rim
  float ndotv = clamp(dot(perturbedN, V), 0.0, 1.0);
  float fresnel = pow(1.0 - ndotv, max(1.0, uFresnelPower)) * uFresnelStrength;

  // Procedural offline studio reflection & crisp specular glints
  vec3 R = reflect(-V, perturbedN);
  vec3 envCol = sampleProceduralStudioEnv(R) * uEnvIntensity * (1.0 - uRoughness * 0.65);

  vec3 Hkey = normalize(uKeyDir + V);
  vec3 Hrim = normalize(uRimDir + V);
  float specExp = mix(140.0, 18.0, clamp(uRoughness, 0.0, 1.0));
  float specKey = pow(max(dot(perturbedN, Hkey), 0.0), specExp);
  float specRim = pow(max(dot(perturbedN, Hrim), 0.0), specExp * 0.65) * 0.6;
  float glint = pow(max(dot(perturbedN, Hkey), 0.0), 180.0) * (0.45 + cellRand.x * 0.85);

  vec3 facetTint = uBaseColor * (0.88 + 0.24 * cellRand.y);
  vec3 color = facetTint * 0.42 + envCol * 0.62;
  color += uEdgeColor * fresnel * 0.95;
  color += vec3(1.0, 0.98, 0.96) * (specKey * 0.85 + specRim * 0.45 + glint * 0.65);
  color = mix(color, uCrackColor * (1.15 + fresnel * 0.5), crackMask);

  float alpha = clamp(uOpacity + fresnel * 0.38 + crackMask * 0.35, 0.12, 0.98);
  gl_FragColor = vec4(color, alpha);
}
`;

const V11_LIGHT_SHAFT_VERT = `
varying vec2 vUv;
varying vec3 vNormalView;
varying vec3 vViewPos;

void main() {
  vUv = uv;
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  vViewPos = -mvPos.xyz;
  vNormalView = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * mvPos;
}
`;

const V11_LIGHT_SHAFT_FRAG = `
precision highp float;

uniform vec3 uColor;
uniform float uOpacity;
uniform float uSeedOffset;
uniform float uNoiseStrength;
uniform float uFadePower;

varying vec2 vUv;
varying vec3 vNormalView;
varying vec3 vViewPos;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec3 N = normalize(vNormalView);
  vec3 V = normalize(vViewPos);
  // Soft silhouette falloff (brightest through center of cone, fades at grazing edge)
  float edgeSoft = pow(abs(dot(N, V)), max(0.5, uFadePower));
  // Longitudinal fade: strong near source (vUv.y = 1), soft fade toward tip (vUv.y = 0)
  float axialFade = smoothstep(0.0, 0.28, vUv.y) * (1.0 - smoothstep(0.72, 1.0, vUv.y));
  // Subtle deterministic ray streaks
  float streak = 0.5 + 0.5 * sin(vUv.x * 37.699 + uSeedOffset * 6.2831 + hash12(vec2(floor(vUv.x * 16.0), uSeedOffset)) * 2.0);
  float modNoise = mix(1.0, 0.65 + 0.35 * streak, clamp(uNoiseStrength, 0.0, 1.0));
  float alpha = clamp(edgeSoft * axialFade * modNoise * uOpacity, 0.0, 1.0);
  gl_FragColor = vec4(uColor * alpha, alpha);
}
`;

function createGlassFractureMaterial(options) {
  if (typeof THREE === "undefined") {
    throw new Error("[E_FX_NO_THREE] THREE is unavailable for sc.fx.createGlassFractureMaterial.");
  }
  const o = options && typeof options === "object" ? options : {};
  const seed = Number.isFinite(Number(o.seed)) ? (Number(o.seed) | 0) : 1107;
  const rng = createIsolatedPrngStream(seed, "glass_fracture");
  const seedOffset = rng() * 100.0;

  const baseColor = new THREE.Color(o.color || "#B8DCFF");
  const edgeColor = new THREE.Color(o.edgeColor || "#E4F4FF");
  const crackColor = new THREE.Color(o.crackColor || "#FFFFFF");
  const cellScale = clampNum(Number(o.cellScale ?? 6.5), 1.0, 32.0);
  const crackWidth = clampNum(Number(o.crackWidth ?? 0.045), 0.005, 0.25);
  const crackIntensity = clampNum(Number(o.crackIntensity ?? 0.92), 0.0, 1.5);
  const roughness = clampNum(Number(o.roughness ?? 0.14), 0.02, 0.95);
  const fresnelPower = clampNum(Number(o.fresnelPower ?? 3.2), 1.0, 8.0);
  const fresnelStrength = clampNum(Number(o.fresnelStrength ?? 0.95), 0.0, 2.0);
  const opacity = clampNum(Number(o.opacity ?? 0.58), 0.1, 1.0);
  const envIntensity = clampNum(Number(o.envMapIntensity ?? 1.05), 0.0, 2.5);
  const side = o.side !== undefined ? o.side : THREE.FrontSide;
  const forceFallback = o.forceFallback === true;

  let mat = null;
  let fallbackModeActive = false;
  let shaderCompilationStatus = "ready";

  if (!forceFallback) {
    try {
      mat = new THREE.ShaderMaterial({
        uniforms: {
          uBaseColor: { value: baseColor },
          uEdgeColor: { value: edgeColor },
          uCrackColor: { value: crackColor },
          uSeedOffset: { value: seedOffset },
          uCellScale: { value: cellScale },
          uCrackWidth: { value: crackWidth },
          uCrackIntensity: { value: crackIntensity },
          uFresnelPower: { value: fresnelPower },
          uFresnelStrength: { value: fresnelStrength },
          uRoughness: { value: roughness },
          uOpacity: { value: opacity },
          uEnvIntensity: { value: envIntensity },
          uKeyDir: { value: new THREE.Vector3(0.55, 0.72, 0.42).normalize() },
          uRimDir: { value: new THREE.Vector3(-0.65, 0.45, -0.60).normalize() }
        },
        vertexShader: V11_GLASS_FRACTURE_VERT,
        fragmentShader: V11_GLASS_FRACTURE_FRAG,
        transparent: true,
        depthWrite: o.depthWrite === true,
        side
      });
    } catch (_) {
      fallbackModeActive = true;
      shaderCompilationStatus = "fallback";
    }
  } else {
    fallbackModeActive = true;
    shaderCompilationStatus = "fallback";
  }

  if (!mat) {
    const FallbackCtor = THREE.MeshPhysicalMaterial || THREE.MeshStandardMaterial;
    mat = new FallbackCtor({
      color: baseColor,
      roughness,
      metalness: clampNum(Number(o.metalness ?? 0.12), 0, 1),
      transparent: true,
      opacity: clampNum(opacity + 0.15, 0.2, 0.95),
      side
    });
    fallbackModeActive = true;
    shaderCompilationStatus = "fallback";
  }

  const capabilities = Object.freeze({
    voronoiFracture: !fallbackModeActive,
    multiScaleCracks: !fallbackModeActive,
    fresnelRim: true,
    specularGlints: true,
    proceduralOfflineEnv: true,
    trueSceneRefraction: false
  });

  mat.userData = Object.assign({}, mat.userData || {}, {
    proceduralGlassActive: !fallbackModeActive,
    environmentReflectionAvailable: true,
    trueSceneRefractionAvailable: false,
    fallbackModeActive,
    shaderCompilationStatus,
    capabilities,
    seed,
    __v11Kind: "glass_fracture",
    __ownership: "user"
  });

  return mat;
}

function createLightShaft(options, attachScene) {
  if (typeof THREE === "undefined") {
    throw new Error("[E_FX_NO_THREE] THREE is unavailable for sc.fx.createLightShaft.");
  }
  const o = options && typeof options === "object" ? options : {};
  const seed = Number.isFinite(Number(o.seed)) ? (Number(o.seed) | 0) : 2203;
  const rng = createIsolatedPrngStream(seed, "light_shaft");
  const seedOffset = rng() * 25.0;

  const length = clampNum(Number(o.length ?? 6.0), 0.25, 80.0);
  const topRadius = clampNum(Number(o.topRadius ?? 0.35), 0.02, 20.0);
  const bottomRadius = clampNum(Number(o.bottomRadius ?? 1.85), 0.05, 40.0);
  const radialSegments = Math.max(8, Math.min(48, Math.round(Number(o.radialSegments ?? 24))));
  const color = new THREE.Color(o.color || "#FFE8B8");
  const opacity = clampNum(Number(o.opacity ?? 0.26), 0.01, 0.9);
  const noiseStrength = clampNum(Number(o.noiseStrength ?? 0.45), 0.0, 1.0);
  const fadePower = clampNum(Number(o.fadePower ?? 1.65), 0.5, 6.0);

  const geo = new THREE.CylinderGeometry(topRadius, bottomRadius, length, radialSegments, 1, true);
  // Shift pivot so top source sits at local (0, 0, 0) and shaft extends down -Y
  geo.translate(0, -length * 0.5, 0);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: color },
      uOpacity: { value: opacity },
      uSeedOffset: { value: seedOffset },
      uNoiseStrength: { value: noiseStrength },
      uFadePower: { value: fadePower }
    },
    vertexShader: V11_LIGHT_SHAFT_VERT,
    fragmentShader: V11_LIGHT_SHAFT_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = String(o.name || "v11_light_shaft");
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = 2;

  if (Array.isArray(o.position) && o.position.length >= 3) {
    mesh.position.set(Number(o.position[0]) || 0, Number(o.position[1]) || 0, Number(o.position[2]) || 0);
  } else if (o.position && typeof o.position === "object") {
    mesh.position.set(Number(o.position.x) || 0, Number(o.position.y) || 0, Number(o.position.z) || 0);
  }
  if (Array.isArray(o.rotation) && o.rotation.length >= 3) {
    mesh.rotation.set(Number(o.rotation[0]) || 0, Number(o.rotation[1]) || 0, Number(o.rotation[2]) || 0);
  }

  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    if (mesh.parent) mesh.parent.remove(mesh);
    try { geo.dispose(); } catch (_) {}
    try { mat.dispose(); } catch (_) {}
  };

  mesh.userData = {
    isVolumetricRayMarch: false,
    technique: "procedural_translucent_cone",
    seed,
    __v11Kind: "light_shaft",
    __ownership: "user",
    noOutline: true,
    dispose
  };

  if (attachScene && o.attach !== false && typeof attachScene.add === "function") {
    attachScene.add(mesh);
  }

  return mesh;
}

function makeV11FxNamespace(attachScene) {
  return Object.freeze({
    createGlassFractureMaterial,
    createLightShaft: (options) => createLightShaft(options, attachScene)
  });
}

const V11_FX_NAMESPACE = makeV11FxNamespace(null);
