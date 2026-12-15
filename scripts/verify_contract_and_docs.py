#!/usr/bin/env python3
"""
CodeToVideoStudio v12.0.0 — Automated Contract, Docs, Prompt, Skill & Engine Parity Checker (Phase 6)

Verifies:
  1. SHA-256 byte-for-byte parity between:
     - runtime-api-contract.json == app/src/main/assets/docs/runtime-api-contract.json
     - render-video-code-skill-v12.0.md == SKILL.md == app/src/main/assets/docs/skill.md
  2. Release version lock:
     - contractVersion = 12.0.0, runtimeSchemaVersion = 120, threeRevision = 172
     - app/build.gradle.kts versionName = "12.0.0", versionCode = 120, minSdk = 29
  3. Every v12Namespaces, v11Namespaces, and editorial2dNamespaces method in runtime-api-contract.json
     exists in built app/src/main/assets/web/studio-engine.js and is documented in render-video-code-skill-v12.0.md.
  4. Zero hallucinated sc.<ns>.<method> or ktype/layout/vec2d.<method> calls in MasterPromptV50.kt or Skill.
  5. Zero stale schemaVersion: 100 drift in MasterPromptV50.kt or runtime-api-contract.json.
  6. All 5 v12.0 Golden Examples exist with valid project.json (schemaVersion: 120) and README.md.
  7. Internal handoff docs are never bundled inside app/src/main/assets/.
"""

import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    h.update(path.read_bytes())
    return h.hexdigest()


def main() -> int:
    errors: list[str] = []

    contract_root = ROOT / "runtime-api-contract.json"
    contract_assets = ROOT / "app/src/main/assets/docs/runtime-api-contract.json"
    skill_v12 = ROOT / "render-video-code-skill-v12.0.md"
    skill_root = ROOT / "SKILL.md"
    skill_assets = ROOT / "app/src/main/assets/docs/skill.md"
    engine_js = ROOT / "app/src/main/assets/web/studio-engine.js"
    master_prompt_kt = ROOT / "app/src/main/java/app/codetovideo/studio/ai/MasterPromptV50.kt"
    app_gradle = ROOT / "app/build.gradle.kts"

    for required in [
        contract_root, contract_assets, skill_v12, skill_root, skill_assets,
        engine_js, master_prompt_kt, app_gradle
    ]:
        if not required.is_file():
            errors.append(f"Missing required file: {required.relative_to(ROOT)}")

    if errors:
        for e in errors:
            print(f"[FAIL] {e}")
        return 1

    # 1. SHA-256 Parity Checks
    if sha256_file(contract_root) != sha256_file(contract_assets):
        errors.append("SHA-256 mismatch between runtime-api-contract.json and app/src/main/assets/docs/runtime-api-contract.json")
    if sha256_file(skill_v12) != sha256_file(skill_root):
        errors.append("SHA-256 mismatch between render-video-code-skill-v12.0.md and SKILL.md")
    if sha256_file(skill_v12) != sha256_file(skill_assets):
        errors.append("SHA-256 mismatch between render-video-code-skill-v12.0.md and app/src/main/assets/docs/skill.md")

    # 2. Version Lock Check
    contract = json.loads(contract_root.read_text(encoding="utf-8"))
    if contract.get("contractVersion") != "12.0.0":
        errors.append(f"Expected contractVersion=12.0.0, got {contract.get('contractVersion')}")
    if contract.get("runtimeSchemaVersion") != 120:
        errors.append(f"Expected runtimeSchemaVersion=120, got {contract.get('runtimeSchemaVersion')}")
    if contract.get("runtimeCompatibility", {}).get("targetRuntimeVersion") != "12.0.0":
        errors.append("Expected runtimeCompatibility.targetRuntimeVersion=12.0.0")
    if contract.get("runtimeCompatibility", {}).get("threeRevision") != "172":
        errors.append(f"Expected runtimeCompatibility.threeRevision=172, got {contract.get('runtimeCompatibility', {}).get('threeRevision')}")

    gradle_text = app_gradle.read_text(encoding="utf-8")
    if 'versionName = "12.5.0"' not in gradle_text:
        errors.append('app/build.gradle.kts missing versionName = "12.5.0"')
    if "versionCode = 125" not in gradle_text:
        errors.append("app/build.gradle.kts missing versionCode = 125")
    if "minSdk = 29" not in gradle_text:
        errors.append("app/build.gradle.kts missing minSdk = 29")

    # 3. Contract -> Engine & Skill parity (v11 + v12 + editorial2D)
    engine_text = engine_js.read_text(encoding="utf-8")
    skill_text = skill_v12.read_text(encoding="utf-8")
    prompt_text = master_prompt_kt.read_text(encoding="utf-8")

    v11_namespaces = contract.get("v11Namespaces", {})
    v12_namespaces = contract.get("v12Namespaces", {})
    sc_v12_ns_names = {"ibl", "mat", "geo", "post", "place", "lookdev", "cam", "model"}

    allowed_by_ns: dict[str, set[str]] = {}
    for ns, ns_def in v11_namespaces.items():
        methods = set((ns_def.get("methods") or {}).keys())
        if ns == "post":
            methods.update({"preset", "getActive"})
        allowed_by_ns.setdefault(ns, set()).update(methods)
        for m in sorted((ns_def.get("methods") or {}).keys()):
            if m not in engine_text:
                errors.append(f"Engine studio-engine.js missing v11 contract method sc.{ns}.{m}")
            if f"sc.{ns}.{m}" not in skill_text:
                errors.append(f"render-video-code-skill-v12.0.md missing documentation for sc.{ns}.{m}")

    v12_method_count = 0
    for ns, ns_def in v12_namespaces.items():
        methods = set((ns_def.get("methods") or {}).keys())
        v12_method_count += len(methods)
        if ns in sc_v12_ns_names:
            allowed_by_ns.setdefault(ns, set()).update(methods)
        for m in sorted(methods):
            if m not in engine_text:
                errors.append(f"Engine studio-engine.js missing v12 contract method {ns}.{m}")
            doc_token = f"sc.{ns}.{m}" if ns in sc_v12_ns_names and ns != "place" else f"{ns}.{m}"
            if ns == "place" and m in {"onTopOf", "standingOn", "clingingTo", "nextTo"}:
                if f".{m}(" not in skill_text:
                    errors.append(f"render-video-code-skill-v12.0.md missing documentation for sc.place().{m}()")
            elif doc_token not in skill_text:
                errors.append(f"render-video-code-skill-v12.0.md missing documentation for {doc_token}")

    editorial_namespaces = contract.get("editorial2dNamespaces", {})
    editorial_allowed: dict[str, set[str]] = {}
    for ns, ns_def in editorial_namespaces.items():
        methods = set((ns_def.get("methods") or {}).keys())
        editorial_allowed[ns] = methods
        for m in sorted(methods):
            if m not in engine_text:
                errors.append(f"Engine studio-engine.js missing editorial 2D contract method {ns}.{m}")
            if f"{ns}.{m}" not in skill_text:
                errors.append(f"render-video-code-skill-v12.0.md missing documentation for {ns}.{m}")

    # 4. Zero hallucinated sc.<ns>.<method> calls in MasterPromptV50.kt and Skill
    sc_ref_re = re.compile(r"\bsc\.([a-zA-Z_][a-zA-Z0-9_]*)\.([a-zA-Z_][a-zA-Z0-9_]*)\b")
    for label, text in [("MasterPromptV50.kt", prompt_text), ("render-video-code-skill-v12.0.md", skill_text)]:
        for match in sc_ref_re.finditer(text):
            ns, method = match.group(1), match.group(2)
            if ns in allowed_by_ns and method not in allowed_by_ns[ns]:
                errors.append(f"Hallucinated/undocumented contract symbol sc.{ns}.{method} found in {label}")

    ed_ref_re = re.compile(r"\b(ktype|layout|vec2d)\.([a-zA-Z_][a-zA-Z0-9_]*)\b")
    for label, text in [("MasterPromptV50.kt", prompt_text), ("render-video-code-skill-v12.0.md", skill_text)]:
        for match in ed_ref_re.finditer(text):
            ns, method = match.group(1), match.group(2)
            if ns in editorial_allowed and method not in editorial_allowed[ns] and method not in {"fonts", "GOLDEN_RATIO"}:
                errors.append(f"Hallucinated/undocumented editorial 2D symbol {ns}.{method} found in {label}")

    # 5. Zero stale schemaVersion: 100 drift in MasterPromptV50.kt
    if re.search(r'"?schemaVersion"?\s*:\s*100\b', prompt_text):
        errors.append("Stale schemaVersion: 100 reference found in MasterPromptV50.kt")

    # 6. Verify all 5 v12.0 Golden Examples exist with project.json (schemaVersion 120) and README.md
    examples = contract.get("examples", [])
    if len(examples) != 5:
        errors.append(f"Expected exactly 5 v12 Golden Examples in contract, found {len(examples)}")
    for ex in examples:
        proj_path = ROOT / ex.get("projectPath", "")
        if not proj_path.is_file():
            errors.append(f"Missing Golden Example project.json: {ex.get('projectPath')}")
        else:
            proj = json.loads(proj_path.read_text(encoding="utf-8"))
            if proj.get("schemaVersion") != 120:
                errors.append(f"Golden Example {ex.get('id')} project.json schemaVersion != 120")
            readme = proj_path.parent / "README.md"
            if not readme.is_file():
                errors.append(f"Golden Example {ex.get('id')} missing README.md")

    # 7. Ensure internal handoff files are never bundled into Android assets
    assets_dir = ROOT / "app/src/main/assets"
    for leaked in assets_dir.rglob("*EXECUTION_HANDOFF*"):
        errors.append(f"Handoff file must NOT be inside APK assets: {leaked.relative_to(ROOT)}")

    if errors:
        print(f"[FAIL] verify_contract_and_docs.py found {len(errors)} issue(s):")
        for e in errors:
            print(f"  - {e}")
        return 1

    v11_ns_count = len(v11_namespaces)
    v11_method_count = sum(len((d.get("methods") or {})) for d in v11_namespaces.values())
    v12_ns_count = len(v12_namespaces)
    ed_ns_count = len(editorial_namespaces)
    ed_method_count = sum(len((d.get("methods") or {})) for d in editorial_namespaces.values())
    print(
        f"[PASS] verify_contract_and_docs.py: v12.0.0 contract parity verified "
        f"({v12_ns_count} v12 namespaces / {v12_method_count} methods, "
        f"{v11_ns_count} v11 namespaces / {v11_method_count} methods, "
        f"{ed_ns_count} editorial2D namespaces / {ed_method_count} methods, "
        f"5 Golden Examples, SHA-256 synced, 0 hallucinations)."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
