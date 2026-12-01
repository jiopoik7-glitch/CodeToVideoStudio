#!/usr/bin/env python3
"""
CodeToVideoStudio v6.0 — Offline Runtime Library Vendor & Bundler.
Vendors real minified offline libraries into app/src/main/assets/libs/ so that
the Android APK runs 100% OFFLINE with zero external CDN requests at runtime.

Bundled Libraries:
- react.production.min.js (React 18.3.1 UMD)
- react-dom.production.min.js (ReactDOM 18.3.1 UMD)
- sucrase.min.js (Real Sucrase JSX/TSX + TypeScript + ESM-to-CJS compiler)
- gsap.min.js (GSAP 3.12.5 core UMD)
- p5.min.js (p5.js 1.9.4 minified)
"""
import json
import os
import shutil
import subprocess
import tempfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LIBS_DIR = ROOT / "app" / "src" / "main" / "assets" / "libs"


def fetch_npm_tarball_file(pkg_name: str, version: str, inner_path: str, dest: Path):
    url = f"https://registry.npmjs.org/{pkg_name}/-/{pkg_name.split('/')[-1]}-{version}.tgz"
    print(f"[vendor] Fetching {pkg_name}@{version} -> {dest.name} ...")
    with tempfile.TemporaryDirectory() as tmp:
        tgz_path = Path(tmp) / "pkg.tgz"
        urllib.request.urlretrieve(url, tgz_path)
        subprocess.run(["tar", "-xzf", str(tgz_path), "-C", tmp], check=True)
        extracted = Path(tmp) / "package" / inner_path
        if not extracted.exists():
            raise FileNotFoundError(f"{inner_path} not found inside {pkg_name}@{version}")
        shutil.copyfile(extracted, dest)
    print(f"[vendor] Saved {dest.name} ({dest.stat().st_size:,} bytes)")


def build_sucrase_browser_bundle(dest: Path):
    print("[vendor] Building Sucrase browser bundle (JSX/TSX + TypeScript + imports) ...")
    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)
        subprocess.run(
            ["npm", "init", "-y"],
            cwd=tmp,
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        subprocess.run(
            ["npm", "install", "sucrase@3.35.0", "esbuild@0.25.4", "--no-audit", "--no-fund"],
            cwd=tmp,
            check=True,
            stdout=subprocess.DEVNULL,
        )
        entry_js = tmp_path / "entry.js"
        entry_js.write_text(
            'import { transform } from "sucrase";\n'
            'globalThis.Sucrase = { transform };\n'
            'if (typeof window !== "undefined") window.Sucrase = globalThis.Sucrase;\n',
            encoding="utf-8",
        )
        subprocess.run(
            [
                str(tmp_path / "node_modules" / ".bin" / "esbuild"),
                str(entry_js),
                "--bundle",
                "--minify",
                "--format=iife",
                "--target=es2020",
                f"--outfile={dest}",
            ],
            cwd=tmp,
            check=True,
        )
    print(f"[vendor] Built {dest.name} ({dest.stat().st_size:,} bytes)")


def main():
    LIBS_DIR.mkdir(parents=True, exist_ok=True)
    fetch_npm_tarball_file("react", "18.3.1", "umd/react.production.min.js", LIBS_DIR / "react.production.min.js")
    fetch_npm_tarball_file("react-dom", "18.3.1", "umd/react-dom.production.min.js", LIBS_DIR / "react-dom.production.min.js")
    fetch_npm_tarball_file("gsap", "3.12.5", "dist/gsap.min.js", LIBS_DIR / "gsap.min.js")
    fetch_npm_tarball_file("p5", "1.9.4", "lib/p5.min.js", LIBS_DIR / "p5.min.js")
    build_sucrase_browser_bundle(LIBS_DIR / "sucrase.min.js")
    print("[vendor] All offline libraries vendored successfully.")


if __name__ == "__main__":
    main()
