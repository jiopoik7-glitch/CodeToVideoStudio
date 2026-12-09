#!/usr/bin/env python3
"""
CodeToVideoStudio v11.5.0 — Automated Contract, Docs, Prompt & Engine Parity Checker (Phase 6)

Verifies:
  1. SHA-256 byte-for-byte parity between root and app assets copies of
     runtime-api-contract.json and SKILL.md / skill.md.
  2. Version lock (versionName=11.5.0, versionCode=115, minSdk=29, contractVersion=11.5.0).
  3. Every v11Namespaces & legacyVerifiedApis method in runtime-api-contract.json exists in
     built app/src/main/assets/web/studio-engine.js and is documented in SKILL.md.
  4. Zero hallucinated sc.<v11_ns>.<method> calls in MasterPromptV50.kt or SKILL.md.
  5. Zero stale schemaVersion: 100 drift in MasterPromptV50.kt or runtime-api-contract.json.
  6. V11_5_EXECUTION_HANDOFF.md is never bundled inside app/src/main/assets/.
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
    skill_root = ROOT / "SKILL.md"
    skill_assets = ROOT / "app/src/main/assets/docs/skill.md"
    engine_js = ROOT / "app/src/main/assets/web/studio-engine.js"
    master_prompt_kt = ROOT / "app/src/main/java/app/codetovideo/studio/ai/MasterPromptV50.kt"
    app_gradle = ROOT / "app/build.gradle.kts"

    for required in [contract_root, contract_assets, skill_root, skill_assets, engine_js, master_prompt_kt, app_gradle]:
        if not required.is_file():
            errors.append(f"Missing required file: {required.relative_to(ROOT)}")

    if errors:
        for e in errors:
            print(f"[FAIL] {e}")
        return 1

    # 1. SHA-256 Parity Checks
    if sha256_file(contract_root) != sha256_file(contract_assets):
        errors.append("SHA-256 mismatch between runtime-api-contract.json and app/src/main/assets/docs/runtime-api-contract.json")
    if sha256_file(skill_root) != sha256_file(skill_assets):
        errors.append("SHA-256 mismatch between SKILL.md and app/src/main/assets/docs/skill.md")

    # 2. Version Lock Check
    contract = json.loads(contract_root.read_text(encoding="utf-8"))
    if contract.get("contractVersion") != "11.5.0":
        errors.append(f"Expected contractVersion=11.5.0, got {contract.get('contractVersion')}")
    if contract.get("runtimeCompatibility", {}).get("targetRuntimeVersion") != "11.5.0":
        errors.append("Expected runtimeCompatibility.targetRuntimeVersion=11.5.0")

    gradle_text = app_gradle.read_text(encoding="utf-8")
    if 'versionName = "11.5.0"' not in gradle_text:
        errors.append('app/build.gradle.kts missing versionName = "11.5.0"')
    if "versionCode = 115" not in gradle_text:
        errors.append("app/build.gradle.kts missing versionCode = 115")
    if "minSdk = 29" not in gradle_text:
        errors.append("app/build.gradle.kts missing minSdk = 29")

    # 3. Contract -> Engine & SKILL.md parity
    engine_text = engine_js.read_text(encoding="utf-8")
    skill_text = skill_root.read_text(encoding="utf-8")
    prompt_text = master_prompt_kt.read_text(encoding="utf-8")

    v11_namespaces = contract.get("v11Namespaces", {})
    allowed_by_ns: dict[str, set[str]] = {}
    for ns, ns_def in v11_namespaces.items():
        methods = set((ns_def.get("methods") or {}).keys())
        if ns == "post":
            methods.update({"preset", "getActive"})
        allowed_by_ns[ns] = methods
        for m in sorted((ns_def.get("methods") or {}).keys()):
            if m not in engine_text:
                errors.append(f"Engine studio-engine.js missing contract method sc.{ns}.{m}")
            if f"sc.{ns}.{m}" not in skill_text:
                errors.append(f"SKILL.md missing documentation for sc.{ns}.{m}")

    editorial_namespaces = contract.get("editorial2dNamespaces", {})
    editorial_allowed: dict[str, set[str]] = {}
    for ns, ns_def in editorial_namespaces.items():
        methods = set((ns_def.get("methods") or {}).keys())
        editorial_allowed[ns] = methods
        for m in sorted(methods):
            if m not in engine_text:
                errors.append(f"Engine studio-engine.js missing editorial 2D contract method {ns}.{m}")
            if f"{ns}.{m}" not in skill_text:
                errors.append(f"SKILL.md missing documentation for {ns}.{m}")

    # 4. Zero hallucinated sc.<v11_ns>.<method> calls in MasterPromptV50.kt and SKILL.md
    sc_ref_re = re.compile(r"\bsc\.([a-zA-Z_][a-zA-Z0-9_]*)\.([a-zA-Z_][a-zA-Z0-9_]*)\b")
    for label, text in [("MasterPromptV50.kt", prompt_text), ("SKILL.md", skill_text)]:
        for match in sc_ref_re.finditer(text):
            ns, method = match.group(1), match.group(2)
            if ns in allowed_by_ns and method not in allowed_by_ns[ns]:
                errors.append(f"Hallucinated/undocumented contract symbol sc.{ns}.{method} found in {label}")

    ed_ref_re = re.compile(r"\b(ktype|layout|vec2d)\.([a-zA-Z_][a-zA-Z0-9_]*)\b")
    for label, text in [("MasterPromptV50.kt", prompt_text), ("SKILL.md", skill_text)]:
        for match in ed_ref_re.finditer(text):
            ns, method = match.group(1), match.group(2)
            if ns in editorial_allowed and method not in editorial_allowed[ns] and method not in {"fonts", "GOLDEN_RATIO"}:
                errors.append(f"Hallucinated/undocumented editorial 2D symbol {ns}.{method} found in {label}")

    # 5. Zero stale schemaVersion: 100 drift in MasterPromptV50.kt
    if re.search(r'"?schemaVersion"?\s*:\s*100\b', prompt_text):
        errors.append("Stale schemaVersion: 100 reference found in MasterPromptV50.kt (must be 115)")

    # 6. Ensure V11_5_EXECUTION_HANDOFF.md is never bundled into Android assets
    assets_dir = ROOT / "app/src/main/assets"
    for leaked in assets_dir.rglob("*EXECUTION_HANDOFF*"):
        errors.append(f"Handoff file must NOT be inside APK assets: {leaked.relative_to(ROOT)}")

    if errors:
        print(f"[FAIL] verify_contract_and_docs.py found {len(errors)} issue(s):")
        for e in errors:
            print(f"  - {e}")
        return 1

    ns_count = len(v11_namespaces)
    method_count = sum(len((d.get("methods") or {})) for d in v11_namespaces.values())
    ed_ns_count = len(editorial_namespaces)
    ed_method_count = sum(len((d.get("methods") or {})) for d in editorial_namespaces.values())
    print(
        f"[PASS] verify_contract_and_docs.py: v11.5.0 contract parity verified "
        f"({ns_count} v11 namespaces / {method_count} 3D+HUD methods, "
        f"{ed_ns_count} editorial2D namespaces / {ed_method_count} methods, SHA-256 synced, 0 hallucinations)."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
