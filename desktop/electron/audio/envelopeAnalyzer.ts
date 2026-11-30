import type {
  AudioReactFrameBgm,
  AudioReactFrameVo,
  AudioReactTableAoS,
} from '../../src/shared/ipcTypes';

/**
 * Analyzes rendered 48 kHz Stereo VO & BGM buffers into per-frame AoS (Array-of-Objects)
 * tables matching StudioEngine's makeAudioReactRuntime() in scripts/worker_parts/05_studio_2d_entry.js.
 */
export function analyzeAudioEnvelopesAoS(opts: {
  sampleRate: number;
  fps: number;
  totalFrames: number;
  voLeft: Float32Array;
  voRight: Float32Array;
  bgmLeft: Float32Array;
  bgmRight: Float32Array;
}): AudioReactTableAoS {
  const { sampleRate, fps, totalFrames, voLeft, voRight, bgmLeft, bgmRight } = opts;
  const safeFrames = Math.max(1, Math.round(totalFrames));
  const samplesPerFrame = sampleRate / Math.max(1, fps);

  const vo: AudioReactFrameVo[] = new Array(safeFrames);
  const bgm: AudioReactFrameBgm[] = new Array(safeFrames);
  const energy: number[] = new Array(safeFrames);

  // Simple 1-pole crossover states for bass (<220Hz), mid (220-2400Hz), treble (>2400Hz)
  const alphaBass = 1 - Math.exp((-2 * Math.PI * 220) / sampleRate);
  const alphaMid = 1 - Math.exp((-2 * Math.PI * 2400) / sampleRate);

  let lpBass = 0;
  let lpMid = 0;
  let prevVoRms = 0;
  let smoothMouth = 0;
  let rollingBassAvg = 0.05;
  let prevBgmRms = 0;

  for (let f = 0; f < safeFrames; f++) {
    const s0 = Math.floor(f * samplesPerFrame);
    const s1 = Math.min(Math.max(voLeft.length, bgmLeft.length), Math.floor((f + 1) * samplesPerFrame));
    const count = Math.max(1, s1 - s0);

    let voSq = 0;
    let voPeak = 0;
    let bgmSq = 0;
    let bassSq = 0;
    let midSq = 0;
    let trebSq = 0;

    for (let i = s0; i < s1; i++) {
      const vl = i < voLeft.length ? (voLeft[i] + voRight[i]) * 0.5 : 0;
      const va = Math.abs(vl);
      voSq += vl * vl;
      if (va > voPeak) voPeak = va;

      const bl = i < bgmLeft.length ? (bgmLeft[i] + bgmRight[i]) * 0.5 : 0;
      bgmSq += bl * bl;

      lpBass += alphaBass * (bl - lpBass);
      lpMid += alphaMid * (bl - lpMid);
      const bassSample = lpBass;
      const midSample = lpMid - lpBass;
      const trebSample = bl - lpMid;

      bassSq += bassSample * bassSample;
      midSq += midSample * midSample;
      trebSq += trebSample * trebSample;
    }

    const voRms = Math.min(1, Math.sqrt(voSq / count) * 2.6);
    const voActive = voRms > 0.045;
    const targetMouth = voActive ? Math.min(1, Math.pow(voRms, 0.72) * 1.25) : 0;
    smoothMouth = smoothMouth * 0.45 + targetMouth * 0.55;
    const syllablePulse = Math.max(0, Math.min(1, (voRms - prevVoRms) * 3.8));
    prevVoRms = voRms;

    vo[f] = {
      rms: Number(voRms.toFixed(4)),
      peak: Number(Math.min(1, voPeak).toFixed(4)),
      active: voActive,
      mouthOpen: Number(smoothMouth.toFixed(4)),
      syllablePulse: Number(syllablePulse.toFixed(4)),
    };

    const bgmRms = Math.min(1, Math.sqrt(bgmSq / count) * 2.8);
    const bass = Math.min(1, Math.sqrt(bassSq / count) * 3.8);
    const mid = Math.min(1, Math.sqrt(midSq / count) * 3.4);
    const treble = Math.min(1, Math.sqrt(trebSq / count) * 4.2);

    rollingBassAvg = rollingBassAvg * 0.92 + bass * 0.08;
    const beatIntensity = Math.max(0, Math.min(1, (bass - rollingBassAvg * 1.15) * 3.2));
    const beat = beatIntensity > 0.22;
    const onset = Math.max(0, Math.min(1, (bgmRms - prevBgmRms) * 4.5));
    prevBgmRms = bgmRms;

    bgm[f] = {
      rms: Number(bgmRms.toFixed(4)),
      bass: Number(bass.toFixed(4)),
      mid: Number(mid.toFixed(4)),
      treble: Number(treble.toFixed(4)),
      beat,
      beatIntensity: Number(beatIntensity.toFixed(4)),
      onset: Number(onset.toFixed(4)),
    };

    energy[f] = Number(Math.min(1, Math.max(voRms, bgmRms)).toFixed(4));
  }

  return {
    fps,
    totalFrames: safeFrames,
    vo,
    bgm,
    energy,
  };
}
