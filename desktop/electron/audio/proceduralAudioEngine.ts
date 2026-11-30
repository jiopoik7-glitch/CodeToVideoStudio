import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { SfxCue, SfxReverbMode, StudioAudioConfig } from '../../src/shared/projectTypes';
import { isImpactSfx } from '../../src/shared/sfxCatalog';
import {
  decodeWavBufferToStereo,
  encodeStereoPcm16Wav,
  resampleStereo,
  type DecodedWavStereo,
} from './wavEncoder';

const execFileAsync = promisify(execFile);

export const DESKTOP_AUDIO_SAMPLE_RATE = 48_000;

/**
 * Deterministic Fast Xorshift32 PRNG matching ProceduralAudioEngine.kt FastRng
 */
class FastRng {
  private state: number;
  constructor(seed: number) {
    this.state = (seed | 0) === 0 ? 0x6d2b79f5 : seed | 0;
  }
  nextU32(): number {
    let x = this.state;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.state = x;
    return x >>> 0;
  }
  nextFloat(): number {
    return this.nextU32() / 4294967296;
  }
  nextSigned(): number {
    return this.nextFloat() * 2 - 1;
  }
}

function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 1337;
}

/**
 * 2-pole SVF low-pass / band-pass filter parameterized strictly by sampleRate (48 kHz).
 */
class StateVariableFilter {
  private ic1 = 0;
  private ic2 = 0;
  process(input: number, cutoffHz: number, q: number, sampleRate: number): { lp: number; bp: number; hp: number } {
    const fc = Math.max(20, Math.min(sampleRate * 0.44, cutoffHz));
    const g = Math.tan((Math.PI * fc) / sampleRate);
    const k = 1 / Math.max(0.5, q);
    const a1 = 1 / (1 + g * (g + k));
    const a2 = g * a1;
    const a3 = g * a2;
    const v3 = input - this.ic2;
    const v1 = a1 * this.ic1 + a2 * v3;
    const v2 = this.ic2 + a2 * this.ic1 + a3 * v3;
    this.ic1 = 2 * v1 - this.ic1;
    this.ic2 = 2 * v2 - this.ic2;
    const hp = input - k * v1 - v2;
    return { lp: v2, bp: v1, hp };
  }
}

class DampedComb {
  private readonly buf: Float32Array;
  private idx = 0;
  private filterStore = 0;
  constructor(delaySamples: number, private readonly feedback: number, private readonly damp: number) {
    this.buf = new Float32Array(Math.max(16, Math.round(delaySamples)));
  }
  process(input: number): number {
    const output = this.buf[this.idx];
    this.filterStore = output * (1 - this.damp) + this.filterStore * this.damp;
    this.buf[this.idx] = input + this.filterStore * this.feedback;
    this.idx = (this.idx + 1) % this.buf.length;
    return output;
  }
}

class AllpassFilter {
  private readonly buf: Float32Array;
  private idx = 0;
  constructor(delaySamples: number, private readonly feedback = 0.5) {
    this.buf = new Float32Array(Math.max(8, Math.round(delaySamples)));
  }
  process(input: number): number {
    const bufOut = this.buf[this.idx];
    const output = -input + bufOut;
    this.buf[this.idx] = input + bufOut * this.feedback;
    this.idx = (this.idx + 1) % this.buf.length;
    return output;
  }
}

/**
 * Freeverb stereo reverb parameterized for 48 kHz (scaled from 44.1 kHz Schroeder lengths).
 */
class StereoReverb {
  private readonly combsL: DampedComb[];
  private readonly combsR: DampedComb[];
  private readonly allpassL: AllpassFilter[];
  private readonly allpassR: AllpassFilter[];

  constructor(sampleRate: number) {
    const scale = sampleRate / 44100;
    const combLengths = [1116, 1188, 1277, 1356];
    const apLengths = [556, 441];
    this.combsL = combLengths.map((len) => new DampedComb(len * scale, 0.78, 0.28));
    this.combsR = combLengths.map((len) => new DampedComb((len + 23) * scale, 0.78, 0.28));
    this.allpassL = apLengths.map((len) => new AllpassFilter(len * scale, 0.5));
    this.allpassR = apLengths.map((len) => new AllpassFilter((len + 23) * scale, 0.5));
  }

  processSample(inL: number, inR: number): [number, number] {
    const mono = (inL + inR) * 0.5;
    let outL = 0;
    let outR = 0;
    for (let i = 0; i < this.combsL.length; i++) {
      outL += this.combsL[i].process(mono);
      outR += this.combsR[i].process(mono);
    }
    outL *= 0.25;
    outR *= 0.25;
    for (let i = 0; i < this.allpassL.length; i++) {
      outL = this.allpassL[i].process(outL);
      outR = this.allpassR[i].process(outR);
    }
    return [outL, outR];
  }
}

function softLimit(x: number): number {
  const abs = Math.abs(x);
  if (abs <= 0.85) return x;
  return Math.sign(x) * (0.85 + 0.14 * Math.tanh((abs - 0.85) / 0.14));
}

export interface RenderedAudioMix {
  sampleRate: number;
  totalSamples: number;
  durationSeconds: number;
  masterLeft: Float32Array;
  masterRight: Float32Array;
  voLeft: Float32Array;
  voRight: Float32Array;
  bgmLeft: Float32Array;
  bgmRight: Float32Array;
  wavBuffer: Buffer;
}

export interface AudioEngineOptions {
  sfxDir: string;
  ffmpegPath?: string | null;
  sampleRate?: number;
}

export class ProceduralAudioEngineDesktop {
  public readonly sampleRate: number;
  private readonly sfxDir: string;
  private readonly ffmpegPath: string | null;
  private readonly wavCache = new Map<string, DecodedWavStereo>();

  constructor(opts: AudioEngineOptions) {
    this.sfxDir = opts.sfxDir;
    this.ffmpegPath = opts.ffmpegPath ?? null;
    this.sampleRate = opts.sampleRate ?? DESKTOP_AUDIO_SAMPLE_RATE;
  }

  private loadBundledWav(sfxId: string): DecodedWavStereo | null {
    const key = sfxId.trim().toLowerCase();
    if (this.wavCache.has(key)) return this.wavCache.get(key)!;
    const wavPath = path.join(this.sfxDir, `${key}.wav`);
    if (!fs.existsSync(wavPath)) return null;
    try {
      const buf = fs.readFileSync(wavPath);
      const decoded = decodeWavBufferToStereo(buf);
      if (decoded) {
        this.wavCache.set(key, decoded);
        return decoded;
      }
    } catch {
      // fall through to procedural synthesis
    }
    return null;
  }

  /**
   * Decodes any external audio file (WAV, MP3, AAC, M4A, OGG) into 48 kHz Stereo Float32.
   */
  public async decodeExternalAudioFile(filePath: string): Promise<DecodedWavStereo | null> {
    if (!filePath || !fs.existsSync(filePath)) return null;

    // Fast path for native WAV files
    if (filePath.toLowerCase().endsWith('.wav')) {
      try {
        const decoded = decodeWavBufferToStereo(fs.readFileSync(filePath));
        if (decoded) {
          return resampleStereo(decoded, this.sampleRate, 1.0);
        }
      } catch {
        // fall back to ffmpeg decode
      }
    }

    if (!this.ffmpegPath) return null;
    try {
      const { stdout } = await execFileAsync(
        this.ffmpegPath,
        [
          '-v',
          'error',
          '-i',
          filePath,
          '-f',
          's16le',
          '-acodec',
          'pcm_s16le',
          '-ac',
          '2',
          '-ar',
          String(this.sampleRate),
          'pipe:1',
        ],
        { encoding: 'buffer', maxBuffer: 128 * 1024 * 1024 }
      );
      const frames = Math.floor(stdout.length / 4);
      const left = new Float32Array(frames);
      const right = new Float32Array(frames);
      for (let i = 0; i < frames; i++) {
        left[i] = stdout.readInt16LE(i * 4) / 32768;
        right[i] = stdout.readInt16LE(i * 4 + 2) / 32768;
      }
      return { sampleRate: this.sampleRate, left, right };
    } catch {
      return null;
    }
  }

  /**
   * Physical-modeling procedural synthesis covering all 296 SFX IDs in SfxCatalog.kt
   * parameterized strictly for 48 kHz sampleRate.
   */
  public synthesizeProceduralSfx(sfxId: string, pitch = 1.0): DecodedWavStereo {
    const id = sfxId.trim().toLowerCase();
    const sr = this.sampleRate;
    const p = Math.max(0.5, Math.min(2.0, pitch || 1.0));

    // Check bundled WAV first (24 core studio WAVs)
    const bundled = this.loadBundledWav(id);
    if (bundled) {
      return resampleStereo(bundled, sr, p);
    }

    const rng = new FastRng(hashString(id));
    const svf = new StateVariableFilter();

    // Classify sound archetype deterministically by semantic ID tokens (matching ProceduralAudioEngine.kt families)
    let durationSec = 0.42;
    if (/whoosh|swoosh|whip|swipe|slide|wind|sweep|riser|build|swell/.test(id)) durationSec = 0.68;
    else if (/boom|impact|sub|drop|thunder|hit|slam|thud|explosion|punch/.test(id)) durationSec = 0.92;
    else if (/chime|bell|sparkle|ding|piano|harp|marimba|kalimba|chord|mnemonic|unlock|badge|success/.test(id))
      durationSec = 0.85;
    else if (/tick|click|tap|thock|key|snap|pop|bubble|switch|toggle|haptic|shutter|mouse/.test(id))
      durationSec = 0.22;
    else if (/water|rain|drop|splash|leaf|rustle|paper|page|pencil|sketch|footstep|wood|glass|ceramic/.test(id))
      durationSec = 0.48;
    else if (/glitch|static|digital|beep|alert|error|warning|scan|radar|laser|ui|notif/.test(id))
      durationSec = 0.36;

    const total = Math.max(256, Math.round(durationSec * sr));
    const left = new Float32Array(total);
    const right = new Float32Array(total);
    const seedFreqOffset = 0.92 + (hashString(id) % 1000) / 6000;

    if (/boom|impact|sub|drop|thunder|slam|thud|punch/.test(id)) {
      // Sub-bass cinematic impact + transient punch
      let phase = 0;
      const startFreq = (135 + (hashString(id) % 55)) * p;
      const endFreq = 36 * p;
      for (let i = 0; i < total; i++) {
        const t = i / sr;
        const env = Math.exp(-t * 4.2) * (1 - Math.exp(-t * 280));
        const freq = endFreq + (startFreq - endFreq) * Math.exp(-t * 14);
        phase += (2 * Math.PI * freq) / sr;
        const body = Math.sin(phase) * 0.78 + Math.sin(phase * 2.01) * 0.16 * Math.exp(-t * 12);
        const noise = svf.process(rng.nextSigned(), 420 + 1800 * Math.exp(-t * 18), 0.9, sr).lp * Math.exp(-t * 16) * 0.45;
        const val = (body + noise) * env;
        left[i] = val;
        right[i] = val * 0.98 + noise * 0.05;
      }
    } else if (/whoosh|swoosh|whip|swipe|slide|riser|sweep|wind/.test(id)) {
      // Silky bandpass air sweep
      const isRiser = /riser|swell|build|up/.test(id);
      for (let i = 0; i < total; i++) {
        const u = i / total;
        const env = isRiser ? Math.pow(u, 1.5) * Math.sin(Math.min(1, (1 - u) * 8) * (Math.PI / 2)) : Math.sin(Math.PI * Math.pow(u, 0.85));
        const cutoff = isRiser
          ? (260 + u * u * 3800) * p
          : (320 + Math.sin(u * Math.PI) * 2800 * seedFreqOffset) * p;
        const nL = svf.process(rng.nextSigned(), cutoff, 2.2, sr).bp;
        const nR = svf.process(rng.nextSigned(), cutoff * 1.04, 2.0, sr).bp;
        left[i] = nL * env * 0.85;
        right[i] = nR * env * 0.85;
      }
    } else if (/chime|bell|sparkle|ding|piano|harp|marimba|kalimba|chord|mnemonic|unlock|badge|success|apple|confirm/.test(id)) {
      // Harmonic modal bell / chord
      const baseFreq = (523.25 * seedFreqOffset) * p;
      const ratios = /sparkle|chime|mnemonic|unlock/.test(id) ? [1, 1.25, 1.5, 2.0, 2.5] : [1, 1.5, 2.0, 3.01];
      for (let i = 0; i < total; i++) {
        const t = i / sr;
        let sumL = 0;
        let sumR = 0;
        for (let r = 0; r < ratios.length; r++) {
          const delay = r * 0.035;
          if (t < delay) continue;
          const lt = t - delay;
          const env = Math.exp(-lt * (3.2 + r * 1.1)) * (1 - Math.exp(-lt * 450));
          const f = baseFreq * ratios[r];
          const s = Math.sin(2 * Math.PI * f * lt);
          const stereo = r % 2 === 0 ? 0.62 : 0.38;
          sumL += s * env * stereo;
          sumR += s * env * (1 - stereo);
        }
        left[i] = sumL * 0.45;
        right[i] = sumR * 0.45;
      }
    } else if (/boing|spring|elastic|jump|bounce/.test(id)) {
      // Pitch-modulated elastic spring
      let phase = 0;
      const base = (/high/.test(id) ? 340 : /low/.test(id) ? 140 : 220) * p;
      for (let i = 0; i < total; i++) {
        const t = i / sr;
        const env = Math.exp(-t * 6.5) * (1 - Math.exp(-t * 350));
        const freq = base * (1 + 0.45 * Math.sin(2 * Math.PI * 14 * t) * Math.exp(-t * 5));
        phase += (2 * Math.PI * freq) / sr;
        const v = (Math.sin(phase) + 0.25 * Math.sin(phase * 2)) * env * 0.65;
        left[i] = v;
        right[i] = v;
      }
    } else if (/pop|bubble|water|drop/.test(id)) {
      // Upward-chirp resonant droplet / bubble pop
      let phase = 0;
      const f0 = (320 * seedFreqOffset) * p;
      const f1 = f0 * 2.4;
      for (let i = 0; i < total; i++) {
        const t = i / sr;
        const env = Math.exp(-t * 24) * (1 - Math.exp(-t * 700));
        const freq = f0 + (f1 - f0) * (1 - Math.exp(-t * 38));
        phase += (2 * Math.PI * freq) / sr;
        const v = Math.sin(phase) * env * 0.85;
        left[i] = v;
        right[i] = v;
      }
    } else if (/glitch|digital|laser|scan|alert|error|warning|beep/.test(id)) {
      // Crisp FM/digital transient
      const base = (640 * seedFreqOffset) * p;
      for (let i = 0; i < total; i++) {
        const t = i / sr;
        const env = Math.exp(-t * 11) * (1 - Math.exp(-t * 500));
        const mod = Math.sin(2 * Math.PI * base * 0.25 * t) * 140;
        const s = Math.sin(2 * Math.PI * (base + mod) * t);
        const burst = ((i >> 8) & 1) === 0 ? 1 : 0.45;
        left[i] = s * env * burst * 0.55;
        right[i] = s * env * (1.2 - burst * 0.4) * 0.55;
      }
    } else {
      // Tactile foley / paper / glass / click / wooden tap (modal resonance + filtered micro-impulse)
      const f1 = (980 * seedFreqOffset) * p;
      const f2 = f1 * 2.31;
      for (let i = 0; i < total; i++) {
        const t = i / sr;
        const clickEnv = Math.exp(-t * 68);
        const bodyEnv = Math.exp(-t * 22);
        const noise = svf.process(rng.nextSigned(), 2400 * p, 1.6, sr).bp * clickEnv * 0.65;
        const modal = (Math.sin(2 * Math.PI * f1 * t) * 0.5 + Math.sin(2 * Math.PI * f2 * t) * 0.28) * bodyEnv * 0.48;
        const v = noise + modal;
        left[i] = v;
        right[i] = v * 0.96 + noise * 0.08;
      }
    }

    return { sampleRate: sr, left, right };
  }

  /**
   * Renders Track 4: Offline Procedural Ambience & Weather Beds (all 21 IDs).
   */
  public renderAmbienceBed(
    ambienceId: string,
    totalSamples: number,
    outL: Float32Array,
    outR: Float32Array,
    gain: number
  ): void {
    const id = ambienceId.trim().toLowerCase();
    if (!id || id === 'none' || gain <= 0.001) return;

    const sr = this.sampleRate;
    const rng = new FastRng(hashString(`amb_${id}`));
    const svfL = new StateVariableFilter();
    const svfR = new StateVariableFilter();

    const isRainOrWater = /rain|water|bubble|storm|thunder/.test(id);
    const isWindOrNature = /wind|soil|botanical|cricket|garden/.test(id);
    const isDark = /dark|space|drone/.test(id);

    const baseNote = isDark ? 65.41 : /keynote|glass|tech/.test(id) ? 130.81 : 110.0;
    const chordRatios = isDark ? [1, 1.5, 2.0] : [1, 1.25, 1.5, 1.875];

    for (let i = 0; i < totalSamples; i++) {
      const t = i / sr;
      const fadeIn = Math.min(1, t / 0.8);
      const fadeOut = Math.min(1, (totalSamples - 1 - i) / (sr * 0.8));
      const env = fadeIn * fadeOut * gain;

      let l = 0;
      let r = 0;

      if (isRainOrWater) {
        const cut = /underwater/.test(id) ? 460 : 1850 + Math.sin(t * 0.6) * 350;
        const nL = svfL.process(rng.nextSigned(), cut, 0.9, sr).lp;
        const nR = svfR.process(rng.nextSigned(), cut * 1.05, 0.9, sr).lp;
        l += nL * 0.42;
        r += nR * 0.42;
        if (/thunder/.test(id)) {
          const rumble = Math.sin(2 * Math.PI * 44 * t) * (0.25 + 0.25 * Math.sin(t * 0.9));
          l += rumble * 0.35;
          r += rumble * 0.35;
        }
      } else if (isWindOrNature) {
        const swell = 0.55 + 0.45 * Math.sin(t * 0.45);
        const cut = 520 + swell * 640;
        l += svfL.process(rng.nextSigned(), cut, 1.4, sr).bp * 0.38 * swell;
        r += svfR.process(rng.nextSigned(), cut * 1.07, 1.4, sr).bp * 0.38 * swell;
        if (/cricket/.test(id)) {
          const chirpEnv = Math.max(0, Math.sin(t * Math.PI * 6)) * Math.max(0, Math.sin(t * 1.8));
          const chirp = Math.sin(2 * Math.PI * 4250 * t) * chirpEnv * 0.08;
          l += chirp;
          r += chirp * 0.85;
        }
      }

      // Warm harmonic bed underneath (subtle for rain/wind, primary for pads/drones)
      const padWeight = isRainOrWater ? 0.09 : isWindOrNature ? 0.14 : 0.34;
      const breathe = 0.82 + 0.18 * Math.sin(t * 0.7);
      for (let c = 0; c < chordRatios.length; c++) {
        const freq = baseNote * chordRatios[c];
        const detune = c % 2 === 0 ? 1.0018 : 0.9982;
        l += Math.sin(2 * Math.PI * freq * t) * padWeight * breathe * 0.3;
        r += Math.sin(2 * Math.PI * freq * detune * t + c * 0.4) * padWeight * breathe * 0.3;
      }

      outL[i] += l * env;
      outR[i] += r * env;
    }
  }

  /**
   * Renders Track 2: Offline Procedural BGM Composer (all 6 presets from SfxCatalog.kt).
   */
  public renderProceduralBgm(
    presetId: string,
    totalSamples: number,
    outL: Float32Array,
    outR: Float32Array,
    gain: number,
    fadeInSec = 0.5,
    fadeOutSec = 1.0
  ): void {
    const id = presetId.trim().toLowerCase();
    if (!id || id === 'none' || gain <= 0.001) return;

    const sr = this.sampleRate;
    const presetConfig: Record<string, { bpm: number; roots: number[]; scale: number[]; bright: number }> = {
      lofi_warm_piano: { bpm: 84, roots: [130.81, 146.83, 164.81, 174.61], scale: [1, 1.25, 1.5, 1.875], bright: 0.35 },
      editorial_minimal_pad: { bpm: 108, roots: [110.0, 130.81, 146.83, 164.81], scale: [1, 1.5, 2.0, 2.5], bright: 0.48 },
      upbeat_explainer_marimba: { bpm: 116, roots: [196.0, 220.0, 261.63, 293.66], scale: [1, 1.25, 1.5, 2.0], bright: 0.78 },
      dark_suspense_pulse: { bpm: 96, roots: [65.41, 73.42, 61.74, 65.41], scale: [1, 1.2, 1.5, 1.8], bright: 0.28 },
      cinematic_emotional_strings: { bpm: 78, roots: [98.0, 110.0, 130.81, 146.83], scale: [1, 1.25, 1.5, 2.0], bright: 0.42 },
      playful_toon_plucks: { bpm: 120, roots: [220.0, 261.63, 293.66, 329.63], scale: [1, 1.25, 1.5, 2.0], bright: 0.85 },
    };

    const cfg = presetConfig[id] ?? presetConfig.editorial_minimal_pad;
    const beatSec = 60 / cfg.bpm;
    const barSec = beatSec * 4;
    const stepSec = beatSec * 0.5; // eighth-note pulse

    for (let i = 0; i < totalSamples; i++) {
      const t = i / sr;
      const barIdx = Math.floor(t / barSec) % cfg.roots.length;
      const root = cfg.roots[barIdx];
      const beatLocal = t % beatSec;
      const stepIdx = Math.floor(t / stepSec);
      const stepLocal = t % stepSec;

      // Soft kick/pulse on beats
      const kickEnv = Math.exp(-beatLocal * 16);
      const kickFreq = 48 + 75 * Math.exp(-beatLocal * 35);
      const kick = Math.sin(2 * Math.PI * kickFreq * beatLocal) * kickEnv * (id === 'dark_suspense_pulse' ? 0.42 : 0.24);

      // Arpeggio / pluck / piano voice
      const noteRatio = cfg.scale[stepIdx % cfg.scale.length];
      const noteFreq = root * 2 * noteRatio;
      const pluckDecay = id.includes('strings') ? 2.4 : id.includes('marimba') || id.includes('toon') ? 9.5 : 5.2;
      const pluckEnv = Math.exp(-stepLocal * pluckDecay) * (1 - Math.exp(-stepLocal * 220));
      const pluck =
        (Math.sin(2 * Math.PI * noteFreq * stepLocal) +
          cfg.bright * 0.28 * Math.sin(2 * Math.PI * noteFreq * 2 * stepLocal)) *
        pluckEnv *
        0.26;

      // Warm sustained chord pad
      let padL = 0;
      let padR = 0;
      for (let c = 0; c < 3; c++) {
        const f = root * cfg.scale[c];
        padL += Math.sin(2 * Math.PI * f * t) * 0.09;
        padR += Math.sin(2 * Math.PI * f * (1 + (c - 1) * 0.002) * t + c * 0.7) * 0.09;
      }

      const fadeIn = fadeInSec > 0 ? Math.min(1, t / fadeInSec) : 1;
      const remaining = (totalSamples - 1 - i) / sr;
      const fadeOut = fadeOutSec > 0 ? Math.min(1, remaining / fadeOutSec) : 1;
      const env = fadeIn * fadeOut * gain;

      const panL = stepIdx % 2 === 0 ? 0.62 : 0.38;
      const panR = 1 - panL;

      outL[i] += (kick + padL + pluck * panL) * env;
      outR[i] += (kick + padR + pluck * panR) * env;
    }
  }

  /**
   * Renders a short audition WAV buffer (48 kHz Stereo 16-bit) for SFX Studio Modal.
   */
  public renderAuditionSfxWav(
    sfxId: string,
    opts?: { pitch?: number; reverb?: SfxReverbMode; gain?: number }
  ): Buffer {
    const pitch = opts?.pitch ?? 1.0;
    const reverbMode = opts?.reverb ?? 'none';
    const gain = opts?.gain ?? 0.9;
    const raw = this.synthesizeProceduralSfx(sfxId, pitch);
    const tailSamples = reverbMode === 'none' ? 0 : Math.round(this.sampleRate * 0.9);
    const total = raw.left.length + tailSamples;
    const outL = new Float32Array(total);
    const outR = new Float32Array(total);
    const verb = reverbMode !== 'none' ? new StereoReverb(this.sampleRate) : null;
    const lp = new StateVariableFilter();
    const wetAmount = reverbMode === 'hall' ? 0.42 : reverbMode === 'underwater' ? 0.38 : reverbMode === 'room' ? 0.24 : 0;

    for (let i = 0; i < total; i++) {
      let l = i < raw.left.length ? raw.left[i] * gain : 0;
      let r = i < raw.right.length ? raw.right[i] * gain : 0;
      if (reverbMode === 'underwater') {
        l = lp.process(l, 720, 0.8, this.sampleRate).lp;
        r = lp.process(r, 720, 0.8, this.sampleRate).lp;
      }
      if (verb) {
        const [wl, wr] = verb.processSample(l, r);
        l += wl * wetAmount;
        r += wr * wetAmount;
      }
      outL[i] = softLimit(l);
      outR[i] = softLimit(r);
    }
    return encodeStereoPcm16Wav(outL, outR, this.sampleRate);
  }

  public renderAuditionBgmWav(presetId: string, durationSec = 5.0): Buffer {
    const total = Math.max(1024, Math.round(Math.max(1, Math.min(15, durationSec)) * this.sampleRate));
    const l = new Float32Array(total);
    const r = new Float32Array(total);
    this.renderProceduralBgm(presetId, total, l, r, 0.85, 0.25, 0.5);
    for (let i = 0; i < total; i++) {
      l[i] = softLimit(l[i]);
      r[i] = softLimit(r[i]);
    }
    return encodeStereoPcm16Wav(l, r, this.sampleRate);
  }

  /**
   * Full 4-Track Offline Mastering Pipeline (48 kHz Stereo 16-bit PCM WAV):
   * Track 1: Voice Over (VO)
   * Track 2: BGM (External file OR 6 Procedural BGM presets)
   * Track 3: SFX Timeline Cues (up to 256 cues, pan/pitch/reverb/gain)
   * Track 4: Ambience Bed (21 procedural atmosphere beds)
   * + Dynamic Sidechain Ducking + Stereo Freeverb + Soft Brickwall Limiter
   */
  public async renderFullProjectMix(
    audio: StudioAudioConfig,
    durationSeconds: number
  ): Promise<RenderedAudioMix> {
    const sr = this.sampleRate;
    const safeDuration = Math.max(0.5, Math.min(180, durationSeconds));
    const totalSamples = Math.max(1024, Math.round(safeDuration * sr));

    const voL = new Float32Array(totalSamples);
    const voR = new Float32Array(totalSamples);
    const bgmL = new Float32Array(totalSamples);
    const bgmR = new Float32Array(totalSamples);
    const sfxDryL = new Float32Array(totalSamples);
    const sfxDryR = new Float32Array(totalSamples);
    const sfxWetSendL = new Float32Array(totalSamples);
    const sfxWetSendR = new Float32Array(totalSamples);
    const ambL = new Float32Array(totalSamples);
    const ambR = new Float32Array(totalSamples);
    const impactMask = new Float32Array(totalSamples);

    if (!audio.enabled) {
      const masterLeft = new Float32Array(totalSamples);
      const masterRight = new Float32Array(totalSamples);
      return {
        sampleRate: sr,
        totalSamples,
        durationSeconds: safeDuration,
        masterLeft,
        masterRight,
        voLeft: voL,
        voRight: voR,
        bgmLeft: bgmL,
        bgmRight: bgmR,
        wavBuffer: encodeStereoPcm16Wav(masterLeft, masterRight, sr),
      };
    }

    // Track 1: Voice Over
    if (audio.voFilePath) {
      const decodedVo = await this.decodeExternalAudioFile(audio.voFilePath);
      if (decodedVo) {
        const startOffset = Math.max(0, Math.round(audio.voTrimStartSec * sr));
        const copyLen = Math.min(totalSamples, Math.max(0, decodedVo.left.length - startOffset));
        for (let i = 0; i < copyLen; i++) {
          voL[i] = decodedVo.left[startOffset + i] * audio.voGain;
          voR[i] = decodedVo.right[startOffset + i] * audio.voGain;
        }
      }
    }

    // Track 2: BGM (External audio file takes priority; otherwise procedural BGM preset)
    if (audio.bgmFilePath) {
      const decodedBgm = await this.decodeExternalAudioFile(audio.bgmFilePath);
      if (decodedBgm && decodedBgm.left.length > 0) {
        const startOffset = Math.max(0, Math.round(audio.bgmTrimStartSec * sr)) % decodedBgm.left.length;
        for (let i = 0; i < totalSamples; i++) {
          const srcIdx = (startOffset + i) % decodedBgm.left.length;
          const t = i / sr;
          const fadeIn = audio.bgmFadeInSec > 0 ? Math.min(1, t / audio.bgmFadeInSec) : 1;
          const rem = (totalSamples - 1 - i) / sr;
          const fadeOut = audio.bgmFadeOutSec > 0 ? Math.min(1, rem / audio.bgmFadeOutSec) : 1;
          const g = audio.bgmGain * fadeIn * fadeOut;
          bgmL[i] = decodedBgm.left[srcIdx] * g;
          bgmR[i] = decodedBgm.right[srcIdx] * g;
        }
      }
    } else if (audio.musicBed && audio.musicBed !== 'none') {
      this.renderProceduralBgm(
        audio.musicBed,
        totalSamples,
        bgmL,
        bgmR,
        audio.bgmGain,
        audio.bgmFadeInSec,
        audio.bgmFadeOutSec
      );
    }

    // Track 4: Ambience Bed
    if (audio.ambienceType && audio.ambienceType !== 'none') {
      this.renderAmbienceBed(audio.ambienceType, totalSamples, ambL, ambR, audio.ambienceGain);
    }

    // Track 3: SFX Timeline Cues
    const cues: readonly SfxCue[] = audio.sfxCues.slice(0, 256);
    for (const cue of cues) {
      const startSample = Math.round(cue.atSec * sr);
      if (startSample >= totalSamples || startSample < 0) continue;
      const sample = this.synthesizeProceduralSfx(cue.type, cue.pitch);
      const pan = Math.max(-1, Math.min(1, cue.pan));
      const panAngle = ((pan + 1) * Math.PI) / 4;
      const gainL = Math.cos(panAngle) * cue.gain;
      const gainR = Math.sin(panAngle) * cue.gain;

      const reverbSend =
        cue.reverb === 'hall'
          ? 0.58
          : cue.reverb === 'underwater'
            ? 0.48
            : cue.reverb === 'room'
              ? 0.3
              : 0;
      const isUnderwater = cue.reverb === 'underwater';
      const uwFilterL = isUnderwater ? new StateVariableFilter() : null;
      const uwFilterR = isUnderwater ? new StateVariableFilter() : null;
      const impact = isImpactSfx(cue.type);

      const len = Math.min(sample.left.length, totalSamples - startSample);
      for (let i = 0; i < len; i++) {
        let sl = sample.left[i] * gainL;
        let srVal = sample.right[i] * gainR;
        if (uwFilterL && uwFilterR) {
          sl = uwFilterL.process(sl, 720, 0.8, sr).lp;
          srVal = uwFilterR.process(srVal, 720, 0.8, sr).lp;
        }
        const idx = startSample + i;
        sfxDryL[idx] += sl;
        sfxDryR[idx] += srVal;
        if (reverbSend > 0) {
          sfxWetSendL[idx] += sl * reverbSend;
          sfxWetSendR[idx] += srVal * reverbSend;
        }
        if (impact) {
          impactMask[idx] = Math.min(1, impactMask[idx] + Math.max(Math.abs(sl), Math.abs(srVal)));
        }
      }
    }

    // Master bus: Freeverb on wet send + Sidechain Ducking (VO + Impact SFX -> BGM & Ambience) + Soft Limiter
    const reverb = new StereoReverb(sr);
    const masterLeft = new Float32Array(totalSamples);
    const masterRight = new Float32Array(totalSamples);

    // Parameterized attack/release for 48 kHz (scaled from Android 44.1 kHz coeffs 0.008 / 0.00022)
    const attackCoeff = 0.008 * (44100 / sr);
    const releaseCoeff = 0.00022 * (44100 / sr);
    const maxDuck = Math.max(0, Math.min(0.85, audio.duckingDepth || 0.72));
    let sidechainEnv = 0;

    for (let i = 0; i < totalSamples; i++) {
      const voLevel = Math.max(Math.abs(voL[i]), Math.abs(voR[i]));
      const trigger = Math.min(1, voLevel * 2.4 + impactMask[i] * 0.75);
      const coeff = trigger > sidechainEnv ? attackCoeff : releaseCoeff;
      sidechainEnv += (trigger - sidechainEnv) * coeff;

      const duckGain = audio.sidechainDucking ? 1 - Math.min(maxDuck, sidechainEnv * maxDuck * 1.35) : 1;

      const [wetL, wetR] = reverb.processSample(sfxWetSendL[i], sfxWetSendR[i]);

      const sumL = (voL[i] + sfxDryL[i] + wetL * 0.42 + (bgmL[i] + ambL[i]) * duckGain) * audio.masterGain;
      const sumR = (voR[i] + sfxDryR[i] + wetR * 0.42 + (bgmR[i] + ambR[i]) * duckGain) * audio.masterGain;

      masterLeft[i] = softLimit(sumL);
      masterRight[i] = softLimit(sumR);
    }

    const wavBuffer = encodeStereoPcm16Wav(masterLeft, masterRight, sr);
    return {
      sampleRate: sr,
      totalSamples,
      durationSeconds: safeDuration,
      masterLeft,
      masterRight,
      voLeft: voL,
      voRight: voR,
      bgmLeft: bgmL,
      bgmRight: bgmR,
      wavBuffer,
    };
  }
}
