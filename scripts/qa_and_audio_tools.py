#!/usr/bin/env python3
"""
All-in-one Kinetic Mograph Audio & QA Tool (CodeToVideoStudio v3.1.0):
1. Extract 30 fps RMS audio envelope JSON (for rm.drawWaveform & beat sync)
2. Generate 2 fps / 6 fps contact sheets for reference dissection & visual QA
3. Measure smoothness metrics at explicit sampling FPS (e.g. 10 fps or 30 fps)
   on BOTH full-frame AND center-crop (default 50%x50%) so drifting background
   gradients cannot mask a static main subject!

Usage:
  python3 qa_and_audio_tools.py audio <input.mp4> <out_audio.mp3> <out_wave.json> [fps=30]
  python3 qa_and_audio_tools.py sheet <input.mp4> <out_sheet.png> [fps=2] [cols=8] [rows=6]
  python3 qa_and_audio_tools.py metrics <video.mp4> [--fps 10] [--center 0.5] [--thresh 0.15]
"""
import argparse
import array
import json
import math
import subprocess
import sys

try:
    import numpy as np  # type: ignore
except ImportError:
    np = None


def extract_audio_and_rms(video_path: str, out_mp3: str, out_json: str, fps: int = 30):
    subprocess.run(
        ["ffmpeg", "-y", "-i", video_path, "-vn", "-c:a", "libmp3lame", "-b:a", "192k", out_mp3],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    sr = 16000
    proc = subprocess.run(
        ["ffmpeg", "-i", out_mp3, "-f", "f32le", "-ac", "1", "-ar", str(sr), "-"],
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        check=True,
    )
    step = int(sr / fps)
    rms = []
    if np is not None:
        samples = np.frombuffer(proc.stdout, dtype=np.float32)
        n_frames = max(1, len(samples) // step)
        for i in range(n_frames):
            chunk = samples[i * step : (i + 1) * step]
            val = float(np.sqrt(np.mean(chunk**2))) if len(chunk) else 0.0
            rms.append(val)
    else:
        samples = array.array("f")
        samples.frombytes(proc.stdout)
        n_frames = max(1, len(samples) // step)
        for i in range(n_frames):
            chunk = samples[i * step : (i + 1) * step]
            val = math.sqrt(sum(v * v for v in chunk) / len(chunk)) if chunk else 0.0
            rms.append(val)

    peak = max(rms) if rms else 1.0
    norm = [round(min(1.0, v / (peak + 1e-6)), 4) for v in rms]
    with open(out_json, "w", encoding="utf-8") as f:
        json.dump({"fps": fps, "frames": len(norm), "rms": norm}, f)
    print(f"Saved {out_mp3} & {out_json} ({len(norm)} frames @ {fps} fps)")


def make_contact_sheet(video_path: str, out_png: str, fps: float = 2, cols: int = 8, rows: int = 6):
    vf = f"fps={fps},scale=320:-1,tile={cols}x{rows}"
    subprocess.run(
        ["ffmpeg", "-y", "-i", video_path, "-vf", vf, "-frames:v", "1", out_png],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    print(f"Saved contact sheet: {out_png} ({fps} fps, {cols}x{rows})")


def _compute_stats_np(frames, thresh: float):
    diffs = np.mean(np.abs(frames[1:] - frames[:-1]), axis=(1, 2))
    near_static = float(np.mean(diffs < thresh) * 100.0)
    jerk = float(np.mean(np.abs(np.diff(diffs, n=2)))) if len(diffs) > 2 else 0.0
    return float(np.mean(diffs)), near_static, jerk


def _compute_stats_stdlib(raw_bytes: bytes, size: int, margin: int, thresh: float):
    frame_len = size * size
    n_frames = len(raw_bytes) // frame_len
    if n_frames < 2:
        return (0.0, 100.0, 0.0), (0.0, 100.0, 0.0), n_frames

    full_diffs = []
    ctr_diffs = []
    c0, c1 = margin, size - margin
    c_span = max(1, c1 - c0)
    c_area = float(c_span * c_span)
    f_area = float(frame_len)

    for i in range(1, n_frames):
        prev = raw_bytes[(i - 1) * frame_len : i * frame_len]
        curr = raw_bytes[i * frame_len : (i + 1) * frame_len]
        f_sum = 0
        c_sum = 0
        for r in range(size):
            row_off = r * size
            in_row = c0 <= r < c1
            for c in range(size):
                d = abs(curr[row_off + c] - prev[row_off + c])
                f_sum += d
                if in_row and c0 <= c < c1:
                    c_sum += d
        full_diffs.append(f_sum / f_area)
        ctr_diffs.append(c_sum / c_area)

    def summarize(diffs):
        mean_d = sum(diffs) / len(diffs)
        near_s = (sum(1 for d in diffs if d < thresh) / len(diffs)) * 100.0
        if len(diffs) > 2:
            d2 = [abs((diffs[k + 2] - diffs[k + 1]) - (diffs[k + 1] - diffs[k])) for k in range(len(diffs) - 2)]
            jerk = sum(d2) / len(d2)
        else:
            jerk = 0.0
        return mean_d, near_s, jerk

    return summarize(full_diffs), summarize(ctr_diffs), n_frames


def measure_metrics(video_path: str, sample_fps: float = 10.0, center_ratio: float = 0.5, thresh: float = 0.15):
    size = 160
    vf = f"fps={sample_fps},scale={size}:{size},format=gray"
    proc = subprocess.run(
        ["ffmpeg", "-i", video_path, "-vf", vf, "-f", "rawvideo", "-"],
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        check=True,
    )
    margin = int(size * (1.0 - center_ratio) / 2.0)
    if np is not None:
        frames = np.frombuffer(proc.stdout, dtype=np.uint8).reshape(-1, size, size).astype(np.float32)
        n_frames = len(frames)
        full_diff, full_static, full_jerk = _compute_stats_np(frames, thresh)
        center_frames = frames[:, margin : size - margin, margin : size - margin]
        ctr_diff, ctr_static, ctr_jerk = _compute_stats_np(center_frames, thresh)
    else:
        (full_diff, full_static, full_jerk), (ctr_diff, ctr_static, ctr_jerk), n_frames = _compute_stats_stdlib(
            proc.stdout, size, margin, thresh
        )

    print(
        f"[{video_path}] sample_fps={sample_fps:g} | frames={n_frames} | thresh={thresh}\n"
        f"  FULL FRAME         : mean_diff={full_diff:.3f}, near_static={full_static:.2f}%, mean_jerk={full_jerk:.3f}\n"
        f"  CENTER ({int(center_ratio*100)}%x{int(center_ratio*100)}%) : mean_diff={ctr_diff:.3f}, near_static={ctr_static:.2f}%, mean_jerk={ctr_jerk:.3f}"
    )


if __name__ == "__main__":
    if len(sys.argv) < 2 or sys.argv[1] in ("-h", "--help"):
        print(__doc__)
        sys.exit(0)
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(1)
    cmd = sys.argv[1]
    if cmd == "audio":
        extract_audio_and_rms(
            sys.argv[2], sys.argv[3], sys.argv[4], int(sys.argv[5]) if len(sys.argv) > 5 else 30
        )
    elif cmd == "sheet":
        make_contact_sheet(
            sys.argv[2],
            sys.argv[3],
            float(sys.argv[4]) if len(sys.argv) > 4 else 2.0,
            int(sys.argv[5]) if len(sys.argv) > 5 else 8,
            int(sys.argv[6]) if len(sys.argv) > 6 else 6,
        )
    elif cmd == "metrics":
        parser = argparse.ArgumentParser()
        parser.add_argument("video")
        parser.add_argument("--fps", type=float, default=10.0)
        parser.add_argument("--center", type=float, default=0.5)
        parser.add_argument("--thresh", type=float, default=0.15)
        args = parser.parse_args(sys.argv[2:])
        measure_metrics(args.video, sample_fps=args.fps, center_ratio=args.center, thresh=args.thresh)
    else:
        print(f"Unknown command: {cmd}")
        sys.exit(1)
