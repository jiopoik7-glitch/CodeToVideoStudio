import { parentPort, workerData } from 'node:worker_threads';
import { ProceduralAudioEngineDesktop } from './proceduralAudioEngine';
import { analyzeAudioEnvelopesAoS } from './envelopeAnalyzer';
import type { StudioAudioConfig } from '../../src/shared/projectTypes';

interface AudioWorkerPayload {
  sfxDir: string;
  ffmpegPath: string | null;
  audio: StudioAudioConfig;
  durationSeconds: number;
  fps: number;
  outWavPath?: string;
}

async function run(): Promise<void> {
  if (!parentPort) return;
  try {
    const data = workerData as AudioWorkerPayload;
    const engine = new ProceduralAudioEngineDesktop({
      sfxDir: data.sfxDir,
      ffmpegPath: data.ffmpegPath,
      sampleRate: 48_000,
    });
    const mix = await engine.renderFullProjectMix(data.audio, data.durationSeconds);
    const totalFrames = Math.max(1, Math.round(data.durationSeconds * data.fps));
    const envelope = analyzeAudioEnvelopesAoS({
      sampleRate: mix.sampleRate,
      fps: data.fps,
      totalFrames,
      voLeft: mix.voLeft,
      voRight: mix.voRight,
      bgmLeft: mix.bgmLeft,
      bgmRight: mix.bgmRight,
    });

    if (data.outWavPath) {
      const fs = await import('node:fs');
      fs.writeFileSync(data.outWavPath, mix.wavBuffer);
      parentPort.postMessage({ ok: true, wavPath: data.outWavPath, wavBytes: mix.wavBuffer.length, envelope });
    } else {
      parentPort.postMessage({ ok: true, wavBuffer: mix.wavBuffer, envelope });
    }
  } catch (err) {
    parentPort.postMessage({ ok: false, error: (err as Error).message });
  }
}

void run();
