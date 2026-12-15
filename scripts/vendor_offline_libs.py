#!/usr/bin/env python3
"""
CodeToVideoStudio v12.0 — Offline Runtime Library Vendor & Bundler.
Vendors real minified offline libraries into app/src/main/assets/libs/ so that
the Android APK runs 100% OFFLINE with zero external CDN requests at runtime.

Bundled Libraries:
- react.production.min.js (React 18.3.1 UMD)
- react-dom.production.min.js (ReactDOM 18.3.1 UMD)
- sucrase.min.js (Real Sucrase JSX/TSX + TypeScript + ESM-to-CJS compiler)
- gsap.min.js (GSAP 3.12.5 core UMD)
- p5.min.js (p5.js 1.9.4 minified)
- three.min.js (Three.js 0.172.0 / r172 core, MIT licensed, mutable global THREE)
- three-loaders.min.js (Three.js r172 official GLTFLoader, RGBELoader/HDRLoader,
  BufferGeometryUtils, RoomEnvironment + preserved StudioLottiePlayer; zero duplicate core)
"""
import argparse
import shutil
import subprocess
import tempfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LIBS_DIR = ROOT / "app" / "src" / "main" / "assets" / "libs"
LOTTIE_PLAYER_PATH = ROOT / "scripts" / "studio_lottie_player.js"

THREE_VERSION = "0.172.0"
THREE_REVISION = "172"
ESBUILD_VERSION = "0.25.4"

THREE_MIT_HEADER = (
    f"/*!\n"
    f" * three.js r{THREE_REVISION} ({THREE_VERSION}) — Bundled Offline for CodeToVideo Studio v12.0\n"
    f" * The MIT License — Copyright (c) 2010-2025 three.js authors (https://threejs.org)\n"
    f" * Offline bundle built reproducibly by scripts/vendor_offline_libs.py\n"
    f" */\n"
)

THREE_LOADERS_HEADER = (
    f"/*!\n"
    f" * three.js r{THREE_REVISION} ({THREE_VERSION}) Official Addons + StudioLottiePlayer\n"
    f" * Includes: GLTFLoader, RGBELoader, HDRLoader alias, BufferGeometryUtils, RoomEnvironment\n"
    f" * The MIT License — Copyright (c) 2010-2025 three.js authors (https://threejs.org)\n"
    f" * Zero duplicate Three.js core — resolves against global THREE.\n"
    f" */\n"
)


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
            ["npm", "install", "sucrase@3.35.0", f"esbuild@{ESBUILD_VERSION}", "--no-audit", "--no-fund"],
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


def build_three_r172_bundles(three_dest: Path, loaders_dest: Path):
    print(f"[vendor] Building Three.js r{THREE_REVISION} ({THREE_VERSION}) core + official addons offline bundles ...")
    if not LOTTIE_PLAYER_PATH.exists():
        raise FileNotFoundError(f"Missing preserved StudioLottiePlayer source: {LOTTIE_PLAYER_PATH}")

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
            [
                "npm",
                "install",
                f"three@{THREE_VERSION}",
                f"esbuild@{ESBUILD_VERSION}",
                "--no-audit",
                "--no-fund",
            ],
            cwd=tmp,
            check=True,
            stdout=subprocess.DEVNULL,
        )

        # 1. Core bundle (mutable global THREE so addons & legacy compatibility bridges attach cleanly)
        core_entry = tmp_path / "three_core_entry.js"
        core_entry.write_text(
            'import * as THREE_NS from "three";\n'
            'const THREE_MUT = Object.assign({}, THREE_NS);\n'
            '// Legacy r149 compatibility aliases preserved for schemaVersion 1..115 scripts:\n'
            'if (typeof THREE_MUT.sRGBEncoding === "undefined" && typeof THREE_MUT.SRGBColorSpace !== "undefined") {\n'
            '  THREE_MUT.sRGBEncoding = THREE_MUT.SRGBColorSpace;\n'
            '}\n'
            'if (typeof THREE_MUT.LinearEncoding === "undefined" && typeof THREE_MUT.NoColorSpace !== "undefined") {\n'
            '  THREE_MUT.LinearEncoding = THREE_MUT.NoColorSpace;\n'
            '}\n'
            'globalThis.THREE = THREE_MUT;\n'
            'if (typeof window !== "undefined") window.THREE = THREE_MUT;\n'
            'if (typeof self !== "undefined") self.THREE = THREE_MUT;\n',
            encoding="utf-8",
        )

        core_out = tmp_path / "three.core.min.js"
        subprocess.run(
            [
                str(tmp_path / "node_modules" / ".bin" / "esbuild"),
                str(core_entry),
                "--bundle",
                "--minify",
                "--format=iife",
                "--target=es2020",
                f"--outfile={core_out}",
            ],
            cwd=tmp,
            check=True,
        )
        three_dest.write_text(
            THREE_MIT_HEADER + core_out.read_text(encoding="utf-8") + "\n",
            encoding="utf-8",
        )

        # 2. Official r172 addons bundle resolving "three" externally against globalThis.THREE
        #    (ZERO duplicate Three.js core code inside three-loaders.min.js!)
        loaders_entry = tmp_path / "three_loaders_entry.js"
        loaders_entry.write_text(
            'import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";\n'
            'import { RGBELoader } from "three/examples/jsm/loaders/RGBELoader.js";\n'
            'import * as BufferGeometryUtils from "three/examples/jsm/utils/BufferGeometryUtils.js";\n'
            'import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";\n'
            'const g = (typeof window !== "undefined" ? window : globalThis);\n'
            'const T = g.THREE || globalThis.THREE;\n'
            'if (T) {\n'
            '  T.GLTFLoader = GLTFLoader;\n'
            '  T.RGBELoader = RGBELoader;\n'
            '  T.HDRLoader = RGBELoader;\n'
            '  T.BufferGeometryUtils = BufferGeometryUtils;\n'
            '  T.RoomEnvironment = RoomEnvironment;\n'
            '}\n'
            '// Explicit canonical global attachments for deterministic inspection\n'
            'if (typeof THREE !== "undefined") {\n'
            '  THREE.GLTFLoader = GLTFLoader;\n'
            '  THREE.RGBELoader = RGBELoader;\n'
            '  THREE.HDRLoader = RGBELoader;\n'
            '  THREE.BufferGeometryUtils = BufferGeometryUtils;\n'
            '  THREE.RoomEnvironment = RoomEnvironment;\n'
            '}\n',
            encoding="utf-8",
        )

        build_addons_mjs = tmp_path / "build_addons.mjs"
        build_addons_mjs.write_text(
            'import * as esbuild from "esbuild";\n'
            'const externalThreePlugin = {\n'
            '  name: "external-global-three",\n'
            '  setup(build) {\n'
            '    build.onResolve({ filter: /^three$/ }, () => ({\n'
            '      path: "three",\n'
            '      namespace: "global-three"\n'
            '    }));\n'
            '    build.onLoad({ filter: /.*/, namespace: "global-three" }, () => ({\n'
            '      contents: "module.exports = (typeof window !== \'undefined\' && window.THREE) || globalThis.THREE;",\n'
            '      loader: "js"\n'
            '    }));\n'
            '  }\n'
            '};\n'
            'await esbuild.build({\n'
            '  entryPoints: ["three_loaders_entry.js"],\n'
            '  bundle: true,\n'
            '  minify: true,\n'
            '  format: "iife",\n'
            '  target: "es2020",\n'
            '  outfile: "three.loaders.addons.min.js",\n'
            '  plugins: [externalThreePlugin]\n'
            '});\n',
            encoding="utf-8",
        )

        subprocess.run(
            ["node", str(build_addons_mjs)],
            cwd=tmp,
            check=True,
        )

        addons_out = tmp_path / "three.loaders.addons.min.js"
        lottie_src = LOTTIE_PLAYER_PATH.read_text(encoding="utf-8")
        loaders_text = (
            THREE_LOADERS_HEADER
            + addons_out.read_text(encoding="utf-8")
            + '\n;(function(){var T=(typeof window!=="undefined"&&window.THREE)||globalThis.THREE;'
            + 'if(T){if(T.RGBELoader&&T.EquirectangularReflectionMapping!==undefined){T.RGBELoader.DEFAULT_MAPPING=T.EquirectangularReflectionMapping;}'
            + 'if(T.GLTFLoader){T.GLTFLoader.GLB_MAGIC_UINT32=0x46546C67;}}})();\n'
            + '/* Canonical Three.js r172 addon bindings: THREE.GLTFLoader, THREE.RGBELoader, THREE.HDRLoader, THREE.BufferGeometryUtils, THREE.RoomEnvironment */\n'
            + lottie_src
            + "\n"
        )
        loaders_dest.write_text(loaders_text, encoding="utf-8")

    print(f"[vendor] Built {three_dest.name} ({three_dest.stat().st_size:,} bytes)")
    print(f"[vendor] Built {loaders_dest.name} ({loaders_dest.stat().st_size:,} bytes)")


def main():
    parser = argparse.ArgumentParser(description="CodeToVideo Studio offline library bundler")
    parser.add_argument(
        "--three-only",
        action="store_true",
        help="Rebuild only Three.js r172 core and official addons bundles.",
    )
    args = parser.parse_args()

    LIBS_DIR.mkdir(parents=True, exist_ok=True)
    if args.three_only:
        build_three_r172_bundles(LIBS_DIR / "three.min.js", LIBS_DIR / "three-loaders.min.js")
        return

    fetch_npm_tarball_file("react", "18.3.1", "umd/react.production.min.js", LIBS_DIR / "react.production.min.js")
    fetch_npm_tarball_file("react-dom", "18.3.1", "umd/react-dom.production.min.js", LIBS_DIR / "react-dom.production.min.js")
    fetch_npm_tarball_file("gsap", "3.12.5", "dist/gsap.min.js", LIBS_DIR / "gsap.min.js")
    fetch_npm_tarball_file("p5", "1.9.4", "lib/p5.min.js", LIBS_DIR / "p5.min.js")
    build_sucrase_browser_bundle(LIBS_DIR / "sucrase.min.js")
    build_three_r172_bundles(LIBS_DIR / "three.min.js", LIBS_DIR / "three-loaders.min.js")
    print("[vendor] All offline libraries vendored successfully.")


if __name__ == "__main__":
    main()
